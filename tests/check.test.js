// The free online check's server side and pages (Miloe plan: claude/gpm-free-check-plan.md, Phase 2).
// Run with: node --test tests/
// No dependencies: a fake fetch stands in for Turnstile, the engine and Resend, and counts the calls.
import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import handler from '../api/check.js';

const TYPES = ['Esthetician or spa', 'Hair salon or barber', 'Plumber', 'Electrician', 'HVAC', 'Restaurant or food', 'Retail', 'Professional services', 'Something else'];
const SECRET = 'k'.repeat(40);
const ENGINE = 'https://engine.test/api/check';
const GOOD = { business: 'Glow Studio', town: 'Buckeye, AZ', type: 'Esthetician or spa', name: 'Pat Lee', email: 'pat@example.com', website: '', ms: '8000', 'cf-turnstile-response': 'tok' };
const FINDINGS = [
  { key: 'reviews', area: 'google', state: 'fix', line: 'You have 4 Google reviews, rated 4.8. Nearby businesses like yours have about 30.', guide: { title: 'Get more Google reviews', path: '/guides/get-more-google-reviews/' } },
  { key: 'hours', area: 'google', state: 'good', line: 'Your hours are on your listing.', guide: null },
  { key: 'on_the_call', area: 'call', state: 'not_checked', line: 'Not checked here: how often you post.', guide: null },
];
const ANSWER = { id: 'lead-1', reused: false, busy: false, check: { version: 1, findings: FINDINGS } };

const KEYS = ['TURNSTILE_SECRET', 'LEADS_INTAKE_SECRET', 'ENGINE_CHECK_URL', 'RESEND_API_KEY', 'NOTIFY_TO'];
const saved = {};
beforeEach(() => {
  for (const k of KEYS) saved[k] = process.env[k];
  process.env.TURNSTILE_SECRET = 'ts';
  process.env.LEADS_INTAKE_SECRET = SECRET;
  process.env.ENGINE_CHECK_URL = ENGINE;
  process.env.RESEND_API_KEY = 'rk';
  process.env.NOTIFY_TO = 'owner@example.com';
  saved.fetch = globalThis.fetch;
  saved.error = console.error;
  console.error = () => {};
});
afterEach(() => {
  for (const k of KEYS) {
    if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k];
  }
  globalThis.fetch = saved.fetch;
  console.error = saved.error;
});

function installFetch({ turnstile = true, engine = 200, answer = ANSWER, resend = true } = {}) {
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    calls.push({ url: u, init });
    if (u.includes('challenges.cloudflare.com')) return { ok: true, json: async () => ({ success: turnstile }) };
    if (u === ENGINE) {
      if (engine === 'down') throw new Error('timeout');
      return { ok: engine >= 200 && engine < 300, status: engine, json: async () => answer };
    }
    if (u.includes('api.resend.com')) return { ok: resend, status: resend ? 200 : 500, text: async () => '' };
    throw new Error('unexpected fetch ' + u);
  };
  return calls;
}

function fakeRes() {
  const r = { statusCode: 0, headers: {}, body: '' };
  r.setHeader = (k, v) => { r.headers[k] = v; return r; };
  r.status = (c) => { r.statusCode = c; return r; };
  r.send = (b) => { r.body = String(b); return r; };
  r.end = () => r;
  return r;
}

async function post(body) {
  const res = fakeRes();
  await handler({ method: 'POST', body }, res);
  return res;
}

const toEngine = (calls) => calls.filter((c) => c.url === ENGINE);

test('a good check goes to the engine once, signed the way the engine checks it, with only the check fields', async () => {
  const calls = installFetch();
  const res = await post({ ...GOOD, website: 'glowstudio.com' });
  assert.equal(res.statusCode, 200);
  assert.equal(toEngine(calls).length, 1);
  const { init } = toEngine(calls)[0];
  assert.deepEqual(Object.keys(JSON.parse(init.body)), ['business', 'town', 'type', 'name', 'email', 'website']);
  const ts = init.headers['X-Intake-Timestamp'];
  assert.equal(init.headers['X-Intake-Signature'], crypto.createHmac('sha256', SECRET).update(ts + '.' + init.body).digest('hex'));
});

test('the result page lists what to fix first with its guide, then what looks good, then what was not checked', async () => {
  installFetch();
  const { body } = await post(GOOD);
  const fix = body.indexOf('<h2>What to fix</h2>');
  const good = body.indexOf('<h2>Looks good</h2>');
  const not = body.indexOf('<h2>Not checked here</h2>');
  assert.ok(fix > 0 && fix < good && good < not);
  assert.match(body, /<a href="\/guides\/get-more-google-reviews\/">How to fix it: Get more Google reviews<\/a>/);
  assert.match(body, /What we found for Glow Studio in Buckeye, AZ/);
  assert.match(body, /<a class="btn" href="\/start\/">Book a setup call<\/a>/);
  assert.match(body, /<meta name="viewport" content="width=device-width, initial-scale=1">/);
  assert.match(body, /<meta name="robots" content="noindex">/);
});

test('everything from the engine and the visitor is escaped, and only the site\'s own guides become links', async () => {
  installFetch({ answer: { ...ANSWER, check: { version: 1, findings: [
    { key: 'x', area: 'google', state: 'fix', line: '<img src=x onerror=alert(1)>', guide: { title: 'Bad', path: 'https://evil.example/' } },
    { key: 'y', area: 'google', state: 'fix', line: 'ok', guide: { title: '<b>t</b>', path: '/guides/javascript:alert(1)/' } },
  ] } } });
  const { body } = await post({ ...GOOD, business: 'Glow "Studio" & Co' });
  assert.doesNotMatch(body, /<img src=x/);
  assert.match(body, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.doesNotMatch(body, /evil\.example/);
  assert.doesNotMatch(body, /javascript:/);
  assert.match(body, /Glow &quot;Studio&quot; &amp; Co/);
});

test('the result keeps what they typed in this browser tab for the setup form, never in the address, and nothing typed can end the script', async () => {
  installFetch();
  const { body } = await post({ ...GOOD, business: 'Glow</script><script>alert(1)</script>' });
  assert.doesNotMatch(body, /href="\/start\/\?/);
  const script = /<script>(try \{ sessionStorage[\s\S]*?)<\/script>/.exec(body);
  assert.ok(script, 'the prefill script');
  assert.doesNotMatch(script[1], /<\/script/i);
  const store = {};
  vm.runInNewContext(script[1], { sessionStorage: { setItem: (k, v) => { store[k] = v; } }, JSON });
  assert.deepEqual(JSON.parse(store['gpm-check']), { business: 'Glow</script><script>alert(1)</script>', name: 'Pat Lee', email: 'pat@example.com', type: 'Esthetician or spa', website: '' });
});

test('a busy engine says so, offers the call, and still keeps their answers for the setup form', async () => {
  installFetch({ answer: { id: 'lead-1', check: null, reused: false, busy: true } });
  const { statusCode, body } = await post(GOOD);
  assert.equal(statusCode, 200);
  assert.match(body, /The check is busy right now/);
  assert.match(body, /href="\/start\/"/);
  assert.match(body, /sessionStorage/);
});

test('when the engine does not answer, the owner is emailed the answers and the visitor sees the busy page', async () => {
  for (const engine of [500, 'down']) {
    const calls = installFetch({ engine });
    const { body } = await post({ ...GOOD, website: 'glowstudio.com' });
    const mail = calls.find((c) => c.url.includes('api.resend.com'));
    assert.ok(mail, 'the email fallback ran');
    const text = JSON.parse(mail.init.body).text;
    for (const v of ['Glow Studio', 'Buckeye, AZ', 'Esthetician or spa', 'pat@example.com', 'glowstudio.com']) assert.ok(text.includes(v), v);
    assert.match(body, /The check is busy right now/);
  }
  installFetch({ engine: 500, resend: false });
  assert.equal((await post(GOOD)).statusCode, 502);
});

test('answers the engine refuses send the visitor back to fix them, without emailing anyone', async () => {
  const calls = installFetch({ engine: 422 });
  const res = await post(GOOD);
  assert.equal(res.statusCode, 400);
  assert.equal(calls.some((c) => c.url.includes('api.resend.com')), false);
});

test('business, town, name, a valid email and one of the 9 types are needed; nothing is sent without them', async () => {
  for (const drop of ['business', 'town', 'name', 'email']) {
    const calls = installFetch();
    assert.equal((await post({ ...GOOD, [drop]: '' })).statusCode, 400, drop);
    assert.equal(calls.length, 0);
  }
  for (const type of ['', 'Bakery']) {
    const calls = installFetch();
    assert.equal((await post({ ...GOOD, type })).statusCode, 400);
    assert.equal(calls.length, 0);
  }
  for (const type of TYPES) {
    const calls = installFetch();
    assert.equal((await post({ ...GOOD, type })).statusCode, 200, type);
    assert.equal(JSON.parse(toEngine(calls)[0].init.body).type, type);
  }
});

test('the trap, the timing, junk text and the bot check stop a send before the engine', async () => {
  for (const body of [{ ...GOOD, fax: 'x' }, { ...GOOD, ms: '100' }, { ...GOOD, ms: '' }, { ...GOOD, town: 'https://spam.example/' }, { ...GOOD, name: 'Пат' }]) {
    const calls = installFetch();
    await post(body);
    assert.equal(toEngine(calls).length, 0, JSON.stringify(body));
  }
  const calls = installFetch({ turnstile: false });
  assert.equal((await post(GOOD)).statusCode, 400);
  assert.equal(toEngine(calls).length, 0);
  delete process.env.TURNSTILE_SECRET;
  const none = installFetch();
  assert.equal((await post(GOOD)).statusCode, 500);
  assert.equal(none.length, 0);
});

test('only POST is answered', async () => {
  const res = fakeRes();
  await handler({ method: 'GET' }, res);
  assert.equal(res.statusCode, 405);
});

// The pages.
const page = readFileSync(new URL('../check/index.html', import.meta.url), 'utf8');
const start = readFileSync(new URL('../start/index.html', import.meta.url), 'utf8');
const home = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('the check page posts to /api/check with the 6 fields, the trap, the timing and the bot check, and the same 9 types', () => {
  assert.match(page, /<form class="start-form" method="post" action="\/api\/check">/);
  for (const name of ['business', 'town', 'type', 'name', 'email', 'website', 'fax', 'ms']) assert.match(page, new RegExp('name="' + name + '"'), name);
  assert.equal((page.match(/<span class="req">Required<\/span>/g) || []).length, 5);
  const select = /<select id="type"([^>]*)>([\s\S]*?)<\/select>/.exec(page);
  assert.deepEqual([...select[2].matchAll(/<option[^>]*>([^<]*)<\/option>/g)].map((m) => m[1].trim()).slice(1), TYPES);
  assert.match(page, /TURNSTILE_SITE_KEY = '0x4AAAAAAFNo6ZbcBxbSyfvk'/);
  assert.match(page, /<link rel="canonical" href="https:\/\/www\.gridpulsemedia\.com\/check\/">/);
  assert.match(page, /<meta name="viewport" content="width=device-width, initial-scale=1">/);
  assert.doesNotMatch(page, /restaurant only|restaurants only/i);
});

test('the home page leads with the free check, with Get started beside it', () => {
  assert.match(home, /<div class="cta-row"><a class="btn" href="\/check\/">Free online check<\/a><a class="btn btn-line" href="\/start\/">Get started<\/a><\/div>/);
});

test('the setup form keeps every question and fills only empty fields from the check, from this tab only', () => {
  for (const name of ['business', 'name', 'email', 'type', 'website', 'google', 'instagram', 'facebook', 'fix', 'heard', 'phone', 'doWhat', 'otherSocial', 'likedSites', 'admired', 'branding', 'photos']) {
    assert.match(start, new RegExp('name="' + name + '"'), name);
  }
  const script = /<script>\n\/\/ What someone typed on the free check[\s\S]*?\n(try \{[\s\S]*?\} catch \(e\) \{\})\n<\/script>/.exec(start);
  assert.ok(script, 'the prefill script');
  assert.doesNotMatch(script[1], /location|URLSearchParams/);
  const field = (value = '') => ({ tagName: 'INPUT', value });
  const els = { business: field(), name: field('Already typed'), email: field(), website: field(), type: { tagName: 'SELECT', value: '', selectedIndex: 0, options: [{ text: 'Choose one', disabled: true }, ...TYPES.map((t) => ({ text: t, disabled: false }))] } };
  const kept = { business: 'Glow Studio', name: 'Pat Lee', email: 'pat@example.com', type: 'Plumber', website: '' };
  vm.runInNewContext(script[1], { sessionStorage: { getItem: () => JSON.stringify(kept) }, document: { getElementById: (id) => els[id] || null }, JSON });
  assert.equal(els.business.value, 'Glow Studio');
  assert.equal(els.name.value, 'Already typed');
  assert.equal(els.email.value, 'pat@example.com');
  assert.equal(els.type.selectedIndex, 1 + TYPES.indexOf('Plumber'));
});

test('no page text or server message on the check uses an em dash or an en dash', () => {
  const server = readFileSync(new URL('../api/check.js', import.meta.url), 'utf8');
  for (const text of [page, server, start, home]) assert.doesNotMatch(text, /[–—]/);
});
