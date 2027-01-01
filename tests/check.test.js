// The free online check's server side and pages (Miloe plan: claude/gpm-free-check-plan.md, Phase 2).
// Run with: node --test tests/
// No dependencies: a fake fetch stands in for Turnstile, the engine and Resend, and counts the calls.
import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import vm from 'node:vm';
import handler, { SERVICE_PATHS, visitorOf } from '../api/check.js';

const TYPES = ['Esthetician or spa', 'Hair salon or barber', 'Plumber', 'Electrician', 'HVAC', 'Restaurant or food', 'Retail', 'Property management', 'Professional services', 'Something else'];
const SECRET = 'k'.repeat(40);
const ENGINE = 'https://engine.test/api/check';
const GOOD = { business: 'Glow Studio', town: 'Buckeye, AZ', type: 'Esthetician or spa', name: 'Pat Lee', email: 'pat@example.com', website: '', ms: '8000', 'cf-turnstile-response': 'tok' };
const FINDINGS = [
  { key: 'maps_rank', area: 'maps', state: 'fix', line: 'You show up #9 on Google Maps when people near you search "hair salon". Most people pick from the first three. Ahead of you: Salon Bella and Studio K.', guide: { title: 'Local search in plain words', path: '/guides/local-seo-in-plain-words/' }, does: 'We keep your Google listing complete and active with posts on a schedule.', service: { title: 'Local SEO', path: '/local-seo-for-small-business/' } },
  { key: 'reviews', area: 'google', state: 'fix', line: 'You have 4 Google reviews, rated 4.8. The nearby businesses below have about 30.', guide: { title: 'Get more Google reviews', path: '/guides/get-more-google-reviews/' }, does: 'We answer every review in your voice.', service: { title: 'Review response', path: '/review-response-service/' } },
  { key: 'site_unread', area: 'website', state: 'not_checked', line: 'We could not read your website home page, so we left it out.', guide: null },
  { key: 'hours', area: 'google', state: 'good', line: 'Your hours are on your listing.', guide: null },
];
const PLAN = {
  setup: ['A setup call to learn your business, in your words.', 'Your first 90-day plan, with every post written out for you to approve.'],
  monthly: ['A reply to every review, in your voice.', 'An hour each quarter to plan the next 90 days.'],
};
const CHECK = {
  version: 3,
  headline: '8 businesses show up before you on Google Maps for "hair salon" in Buckeye, Arizona',
  sub: "You're #9. Here is what puts them ahead of you.",
  plan: PLAN,
  pace: { newIn90: 2, atLeast: false, lastDays: 10, replied: 1, repliedOf: 4 },
  findings: FINDINGS,
  search: { term: 'hair salon', where: 'Buckeye, Arizona', monthly: 880 },
  maps: { term: 'hair salon', rank: 9, ahead: ['Salon Bella', 'Studio K'], aheadCount: 8, self: { rank: 9, rating: 4.8, reviews: 4, photos: 10, website: true, booking: false } },
  ai: [{ engine: 'claude', named: false, others: [] }],
  listing: { name: 'Glow Studio', rating: 4.8, reviews: 4, website: 'https://glowstudio.com/' },
  site: { read: false },
  rivals: [
    { name: 'Salon Bella', rank: 2, rating: 4.9, reviews: 120, photos: 80, website: true, booking: true, pace: { newIn90: 20, atLeast: true, lastDays: 1, replied: 9, repliedOf: 10 } },
    { name: 'Studio K', rank: 4, rating: 4.6, reviews: 30, photos: 40, website: true, booking: false },
    { name: 'Fade <Co>', rank: 11, rating: null, reviews: null, photos: null, website: false, booking: false },
  ],
};
const ANSWER = { id: 'lead-1', reused: false, busy: false, check: CHECK };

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

async function post(body, headers = {}) {
  const res = fakeRes();
  await handler({ method: 'POST', body, headers }, res);
  return res;
}

const toEngine = (calls) => calls.filter((c) => c.url === ENGINE);

test('a trade report shows its own cards, words and sites', async () => {
  const guide = { title: 'Write a service page that answers your customers', path: '/guides/write-a-service-page-that-answers-your-customers/' };
  const check = {
    ...CHECK,
    kind: 'food',
    site: { read: true, offers: { items: { menu: false, order: true, hours: true }, second: true } },
    services: [{ term: 'tacos', rank: 2 }, { term: 'birria', rank: null }],
    grid: { size: 5, radiusKm: 6, answered: 25, top3: 4, spots: Array.from({ length: 25 }, (_, i) => ({ row: Math.floor(i / 5), col: i % 5, rank: i < 4 ? 1 : null })) },
    directories: { listings: [{ directory: 'TripAdvisor', url: 'https://www.tripadvisor.com/x', state: 'matches', differs: [], rating: 4.5, reviews: 12 }], notFound: ['DoorDash'] },
    findings: [
      { key: 'trade_page', area: 'website', state: 'fix', line: 'We did not find your menu in words.', guide, does: 'We build your website as part of setup.' },
      { key: 'service_searches', area: 'maps', state: 'fix', line: 'You are #2 for "tacos" and not in the first 100 for "birria".', guide, does: 'We build pages.' },
    ],
  };
  installFetch({ answer: { ...ANSWER, check } });
  const { body } = await post(GOOD);
  assert.match(body, /What your website shows<\/h3><span class="cr-stat">2 of 3 there/);
  assert.match(body, /Your services on Google Maps<\/h3><span class="cr-stat">Top 3 for 1 of 2/);
  assert.match(body, /one place a diner could be/);
  assert.match(body, /<b>TripAdvisor<\/b><span>4\.5 stars from 12 reviews\. Matches your Google listing/);
  assert.match(body, /<b>DoorDash<\/b><span>Our search did not turn it up/);
  assert.doesNotMatch(body, /property-management/);
  assert.ok(existsSync(new URL('../content/guides/write-a-service-page-that-answers-your-customers.md', import.meta.url)));
});

test('a good check goes to the engine once, signed the way the engine checks it, with only the check fields', async () => {
  const calls = installFetch();
  const res = await post({ ...GOOD, website: 'glowstudio.com' });
  assert.equal(res.statusCode, 200);
  assert.equal(toEngine(calls).length, 1);
  const { init } = toEngine(calls)[0];
  assert.deepEqual(Object.keys(JSON.parse(init.body)), ['business', 'town', 'type', 'name', 'email', 'website', 'words', 'rivals']);
  const ts = init.headers['X-Intake-Timestamp'];
  assert.equal(init.headers['X-Intake-Signature'], crypto.createHmac('sha256', SECRET).update(ts + '.' + init.body).digest('hex'));
});

test('the visitor goes to the engine as a hash of their internet address, never the address itself', async () => {
  const calls = installFetch();
  await post(GOOD, { 'x-real-ip': '203.0.113.7', 'x-forwarded-for': '203.0.113.7, 10.0.0.1' });
  const sent = toEngine(calls)[0].init.body;
  const { visitor } = JSON.parse(sent);
  assert.match(visitor, /^[a-f0-9]{64}$/);
  assert.equal(visitor, crypto.createHmac('sha256', SECRET).update('visitor:203.0.113.7').digest('hex'));
  assert.doesNotMatch(sent, /203\.0\.113\.7/);
  // Same address, same hash; no x-real-ip falls back to the first forwarded address; nothing, nothing sent.
  assert.equal(visitorOf({ 'x-forwarded-for': '203.0.113.7, 10.0.0.1' }, SECRET), visitor);
  assert.equal(visitorOf({}, SECRET), '');
});

test('past the free check limits, the page says so and offers the setup call, with their answers kept for the form', async () => {
  installFetch({ answer: { id: 'lead-1', check: null, reused: false, busy: false, limited: true } });
  const { body, statusCode } = await post(GOOD);
  assert.equal(statusCode, 200);
  assert.match(body, /<h1>You have used your free checks for now<\/h1>/);
  assert.match(body, /<a class="btn" href="\/start\/">Book a setup call<\/a>/);
  assert.match(body, /sessionStorage\.setItem\("gpm-check"/);
  assert.doesNotMatch(body, /cr-tiles|check-busy|busy right now/);
});

test('the result page leads with the race, then the numbers as tiles, then each problem as a card with what we do about it', async () => {
  installFetch();
  const { body } = await post(GOOD);
  assert.match(body, /<h1>8 businesses show up before you on Google Maps for &quot;hair salon&quot; in Buckeye, Arizona<\/h1><p class="lede">You&#39;re #9\. Here is what puts them ahead of you\.<\/p>/);
  // The tiles: where they rank (a problem), the searches a month, new reviews against the busiest nearby, AI answers.
  const tiles = /<ul class="cr-tiles">([\s\S]*?)<\/ul>/.exec(body)[1];
  assert.match(tiles, /<li class="cr-tile is-bad"><span class="cr-num">#9<\/span><span class="cr-label">on Google Maps for &ldquo;hair salon&rdquo;<\/span><\/li>/);
  assert.match(tiles, /<li class="cr-tile"><span class="cr-num">880<\/span><span class="cr-label">searches a month in Buckeye, Arizona<\/span><\/li>/);
  assert.match(tiles, /<span class="cr-num">2<\/span><span class="cr-label">new reviews in 90 days \(Salon Bella: 20\+\)<\/span>/);
  assert.match(tiles, /<span class="cr-num">0 of 1<\/span><span class="cr-label">AI answers name you<\/span>/);
  assert.match(body, /What we found for Glow Studio in Buckeye, AZ, from Google Maps, AI answers, your Google listing and your website\./);
  assert.match(body, /<h2>2 things to fix, and what we do about each<\/h2>/);
  assert.match(body, /<li class="cr-card"><div class="cr-card-top"><h3>Total reviews<\/h3><span class="cr-stat">4 vs 75<\/span><\/div><p class="cr-found">You have 4 Google reviews, rated 4\.8\. The nearby businesses below have about 30\.<\/p><p class="cr-do"><b>What we do:<\/b> We answer every review in your voice\. <a href="\/review-response-service\/">Review response<\/a><\/p><p class="cr-diy">Fix it yourself: <a href="\/guides\/get-more-google-reviews\/">Get more Google reviews<\/a><\/p><\/li>/);
  assert.match(body, /<h3>Google Maps rank<\/h3><span class="cr-stat">#9<\/span>/);
  // A problem says what we do; the do-it-yourself guide is not offered beside it.
  assert.doesNotMatch(body, /How to fix it/);
  assert.ok(body.indexOf('<h3>Google Maps rank') < body.indexOf('<h3>Total reviews'));
  assert.doesNotMatch(body, /Looks good|Not checked here|Your hours are on your listing/);
  assert.match(body, /<p class="compare-note">We could not read your website home page, so we left it out\.<\/p>/);
  assert.equal((body.match(/<a class="btn" href="\/start\/">Book a setup call<\/a>/g) || []).length, 2);
  assert.match(body, /<meta name="viewport" content="width=device-width, initial-scale=1">/);
  assert.match(body, /<meta name="robots" content="noindex">/);
});

test('it ends with their first 90 days, with no price, before the setup call', async () => {
  installFetch();
  const { body } = await post(GOOD);
  const plan = /<div class="check-plan">([\s\S]*?)<\/div><div class="check-book">/.exec(body);
  assert.ok(plan, 'the plan, right before the call');
  assert.match(plan[1], /<h2>Your first 90 days with Grid Pulse Media<\/h2>/);
  assert.match(plan[1], /<h3>At setup<\/h3><ul><li>A setup call to learn your business, in your words\.<\/li><li>Your first 90-day plan, with every post written out for you to approve\.<\/li><\/ul>/);
  assert.match(plan[1], /<h3>Every month<\/h3><ul><li>A reply to every review, in your voice\.<\/li>/);
  // No price on the report, for any type (Ryan, Dec 18 2026).
  assert.doesNotMatch(body, /\$\s?\d|setup fee/);
  installFetch({ answer: { ...ANSWER, check: { ...CHECK, plan: undefined } } });
  assert.doesNotMatch((await post(GOOD)).body, /check-plan/);
});

test('only the site\'s own service pages become links, and each one exists', async () => {
  for (const path of SERVICE_PATHS) assert.ok(existsSync('.' + path + 'index.html'), path);
  installFetch({ answer: { ...ANSWER, check: { ...CHECK, findings: [{ key: 'x', area: 'google', state: 'fix', line: 'x', guide: null, does: 'We do <b>it</b>.', service: { title: 'Bad', path: '/evil/' } }] } } });
  const { body } = await post(GOOD);
  assert.match(body, /<b>What we do:<\/b> We do &lt;b&gt;it&lt;\/b&gt;\.<\/p>/);
  assert.doesNotMatch(body, /href="\/evil\/"/);
});

test('the side by side table shows you first, then the three nearby, every cell labeled so it stacks on a phone', async () => {
  installFetch();
  const { body } = await post(GOOD);
  const table = /<div class="compare check-compare">([\s\S]*?)<\/table>/.exec(body);
  assert.ok(table, 'the table');
  const rows = [...table[1].matchAll(/<tr( class="total")?><th scope="row">([^<]*)<\/th>([\s\S]*?)<\/tr>/g)];
  assert.deepEqual(rows.map((r) => r[2]), ['You', 'Salon Bella', 'Studio K', 'Fade &lt;Co&gt;']);
  assert.equal(rows[0][1], ' class="total"');
  assert.match(rows[0][3], /<td data-label="Maps rank">#9<\/td><td data-label="Rating">4\.8<\/td><td data-label="Reviews">4<\/td><td data-label="New reviews, 90 days">2<\/td><td data-label="Answered">1 of 4<\/td><td data-label="Website">Yes<\/td>$/);
  assert.match(rows[1][3], /<td data-label="New reviews, 90 days">20\+<\/td><td data-label="Answered">9 of 10<\/td>/);
  assert.match(rows[2][3], /<td data-label="New reviews, 90 days">Not shown<\/td>/);
  assert.match(rows[3][3], /<td data-label="Rating">Not shown<\/td>/);
  assert.match(table[1], /<th scope="col">New reviews, 90 days<\/th><th scope="col">Answered<\/th>/);
  assert.match(table[1], /Chains and directories are left out/);
  // With no reviews read from Google's queue, the two columns are left out, not filled with "Not shown".
  installFetch({ answer: { ...ANSWER, check: { ...CHECK, pace: null, rivals: CHECK.rivals.map(({ pace, ...r }) => r) } } });
  const plain = (await post(GOOD)).body;
  assert.doesNotMatch(plain, /New reviews, 90 days/);
  assert.match(plain, /<td data-label="Photos">10<\/td><td data-label="Website">Yes<\/td><td data-label="Online booking">No<\/td>/);
});

test('the AI part prints the question the engine asked a community, and the best one in town for everyone else', async () => {
  installFetch({ answer: { ...ANSWER, check: { ...CHECK, aiAsked: '1 bedroom apartments in Shawnee, Kansas under $1,200 that allow <pets>' } } });
  assert.match((await post(GOOD)).body, /We asked each one for &quot;1 bedroom apartments in Shawnee, Kansas under \$1,200 that allow &lt;pets&gt;&quot;, the way a renter would\./);
  installFetch();
  assert.match((await post(GOOD)).body, /We asked each one for the best [^<]+ in [^<]+, the way a stranger would\./);
});

test('a check with nothing to fix says so, and a check with no nearby businesses has no table', async () => {
  installFetch({ answer: { ...ANSWER, check: { ...CHECK, headline: 'Nothing big is sending customers to someone else', findings: [FINDINGS[3]], rivals: [], maps: null, ai: [], search: null } } });
  const { body } = await post(GOOD);
  assert.match(body, /Nothing big\. You show up well where customers look\./);
  assert.doesNotMatch(body, /check-compare|searches a month/);
  assert.match(body, /from your Google listing and your website\./);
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

test('while the check runs, the page lights its steps one at a time and shows a fact from a guide that opens in a new tab', () => {
  const page = readFileSync('check/index.html', 'utf8');
  const steps = [.../<ol class="wait-steps" id="wait-steps">([\s\S]*?)<\/ol>/.exec(page)[1].matchAll(/<li>([^<]+)<\/li>/g)].map((m) => m[1]);
  assert.equal(steps.length, 16);
  assert.match(page, /var STEP_MS = 8000;/);
  assert.equal(steps[steps.length - 1], 'Putting your results together');
  assert.match(page, /<div class="check-wait" id="check-wait" hidden>/);
  assert.match(page, /<a id="wait-tip-link" href="\/guides\/" target="_blank" rel="noopener">Read the guide<\/a>/);
  assert.match(page, /<p class="sr" aria-live="polite" id="wait-now"><\/p>/);
  const tips = [...page.matchAll(/\['([^']+)', '(\/guides\/[a-z0-9-]+\/)'\]/g)];
  assert.ok(tips.length >= 8, 'at least eight facts');
  for (const [, text, path] of tips) {
    assert.ok(existsSync('.' + path + 'index.html'), path);
    assert.doesNotMatch(text, /[\u2013\u2014]/);
  }
  // Back from the result shows the form again.
  assert.match(page, /addEventListener\('pageshow'/);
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

test('what people near them search shows their own search and the related ones by how many a month, and a wider-area rank says so', async () => {
  const search = { ...CHECK.search, related: [{ term: 'barber shop', monthly: 720 }, { term: 'hair salon <b>', monthly: 90 }] };
  const rivals = CHECK.rivals.map((r, i) => (i === 2 ? { ...r, wider: true } : r));
  installFetch({ answer: { ...ANSWER, check: { ...CHECK, search, rivals } } });
  const { body } = await post(GOOD);
  const block = /<div class="cr-words">([\s\S]*?)<\/div>/.exec(body)[1];
  assert.match(block, /<h2>What people near you search<\/h2>/);
  assert.match(block, /<li><span class="cr-wnum">880<\/span><span>hair salon \(and near me\)<\/span><\/li><li><span class="cr-wnum">720<\/span><span>barber shop<\/span><\/li><li><span class="cr-wnum">90<\/span><span>hair salon &lt;b&gt;<\/span><\/li>/);
  assert.match(body, /<td data-label="Maps rank">#11 \(wider area\)<\/td>/);
  installFetch();
  assert.doesNotMatch((await post(GOOD)).body, /cr-words/);
});

test('the form asks, optionally, what a customer would search, and a link or another script there is turned away', async () => {
  const page = readFileSync('check/index.html', 'utf8');
  assert.match(page, /<label for="words">What would a customer search to find you\? <span class="req">Optional<\/span><\/label>/);
  assert.match(page, /<input id="words" name="words" type="text" maxlength="60"/);
  for (const words of ['https://spam.example/x', 'Пат']) {
    const calls = installFetch();
    await post({ ...GOOD, words });
    assert.equal(toEngine(calls).length, 0, words);
  }
  const calls = installFetch();
  await post({ ...GOOD, words: 'UTV accessories' });
  assert.equal(JSON.parse(toEngine(calls)[0].init.body).words, 'UTV accessories');
});

test('the heat map shows their rank from 25 spots, green in the top 3, with a tile and a card', async () => {
  const spots = Array.from({ length: 25 }, (_, i) => ({ row: Math.floor(i / 5), col: i % 5, rank: i < 9 ? 2 : i < 20 ? 7 : null }));
  const findings = [...CHECK.findings, { key: 'map_reach', area: 'maps', state: 'fix', line: 'You show up in the top 3 in 9 of 25 spots around town when people search "hair salon".', guide: null, does: 'We keep your listing active.', service: { title: 'Local SEO', path: '/local-seo-for-small-business/' } }];
  installFetch({ answer: { ...ANSWER, check: { ...CHECK, findings, grid: { size: 5, radiusKm: 6, spots, answered: 25, top3: 9 } } } });
  const { body } = await post(GOOD);
  const grid = /<div class="cr-grid"[^>]*>([\s\S]*?)<\/div>/.exec(body)[1];
  assert.equal((grid.match(/class="cr-cell is-top">#2</g) || []).length, 9);
  assert.equal((grid.match(/class="cr-cell is-mid">#7</g) || []).length, 11);
  assert.equal((grid.match(/class="cr-cell is-none">None</g) || []).length, 5);
  assert.match(body, /<h2>Where you show up across town<\/h2>/);
  // Said for an owner who has never seen one (Ryan, Dec 18 2026): what a box is, what the number means, the total, a key.
  assert.match(body, /from 25 places around you, about 4 miles out in each direction\./);
  assert.match(body, /Each box is one place a customer could be\. The number is how far down the list you are there\./);
  assert.match(body, /<b>You are near the top in 9 of the 25 spots\. In 5 spots, a customer never sees you at all\.<\/b>/);
  assert.equal((/<ul class="cr-key">([\s\S]*?)<\/ul>/.exec(body)[1].match(/<li>/g) || []).length, 4);
  assert.doesNotMatch(body, /you in the middle/);
  assert.match(body, /<span class="cr-num">9 of 25<\/span><span class="cr-label">spots around town where you are top 3<\/span>/);
  assert.match(body, /<h3>Across town<\/h3><span class="cr-stat">9 of 25 spots<\/span>/);
});

test('what each AI said is one row per AI: named them, or who it named instead', async () => {
  const ai = [{ engine: 'google_ai_mode', named: true, others: [] }, { engine: 'chatgpt', named: false, others: ['Salon Bella', 'Studio K'] }, { engine: 'perplexity', named: false, others: [] }];
  installFetch({ answer: { ...ANSWER, check: { ...CHECK, ai } } });
  const { body } = await post(GOOD);
  const block = /<div class="cr-ai">([\s\S]*?)<\/div>/.exec(body)[1];
  assert.match(block, /<li class="is-good"><b>Google&#39;s AI<\/b><span>Named you<\/span><\/li>/);
  assert.match(block, /<li class="is-bad"><b>ChatGPT<\/b><span>Did not name you\. Named Salon Bella, Studio K<\/span><\/li>/);
  assert.match(block, /<li class="is-bad"><b>Perplexity<\/b><span>Did not name you<\/span><\/li>/);
  assert.match(body, /<span class="cr-num">1 of 3<\/span><span class="cr-label">AI answers name you<\/span>/);
});

test('what reviews say counts praise and complaints by theme, with a card', async () => {
  const themes = { own: { read: 20, themes: [{ theme: 'the staff', praise: 12, complaint: 0 }, { theme: 'waiting or speed', praise: 1, complaint: 4 }] }, leader: null };
  const findings = [...CHECK.findings, { key: 'review_themes', area: 'google', state: 'fix', line: 'In your last 20 Google reviews, people praise the staff (12). 4 complain about waiting or speed.', guide: null, does: 'We answer every review.', service: { title: 'Review response', path: '/review-response-service/' } }];
  installFetch({ answer: { ...ANSWER, check: { ...CHECK, themes, findings } } });
  const { body } = await post(GOOD);
  assert.match(body, /<h2>What your reviews say<\/h2><p class="compare-note">From your newest 20 Google reviews/);
  assert.match(body, /<li><b>the staff<\/b><span>12 praise<\/span><\/li><li><b>waiting or speed<\/b><span>1 praise, 4 complaints<\/span><\/li>/);
  assert.match(body, /<h3>What reviews say<\/h3><span class="cr-stat">4 complaints<\/span>/);
});

test('speed on a phone shows its score on the card', async () => {
  const speed = { own: { score: 42, lcpMs: 5200 }, rivals: [{ name: 'A', score: 91, lcpMs: 1800 }] };
  const findings = [...CHECK.findings, { key: 'site_speed', area: 'website', state: 'fix', line: "On a phone, your website scores 42 out of 100 on Google's speed test and takes 5.2 seconds to show its main content. A scores 91.", guide: null, does: 'We build your website as part of setup, matching your Google listing.', service: { title: 'Local business website design', path: '/local-business-website-design/' } }];
  installFetch({ answer: { ...ANSWER, check: { ...CHECK, speed, findings } } });
  const { body } = await post(GOOD);
  assert.match(body, /<h3>Speed on a phone<\/h3><span class="cr-stat">42 of 100<\/span>/);
  assert.match(body, /your website scores 42 out of 100 on Google&#39;s speed test/);
});

test('directory listings show how many differ from the Google listing', async () => {
  const directories = { listings: [{ directory: 'Yelp', url: 'https://www.yelp.com/biz/x', state: 'conflict', differs: ['phone number'] }, { directory: 'Facebook', url: 'https://www.facebook.com/x', state: 'matches', differs: [] }] };
  const findings = [...CHECK.findings, { key: 'directories', area: 'match', state: 'fix', line: 'We found your business on Yelp and Facebook. Yelp shows a different phone number from your Google listing.', guide: { title: 'Make your name, address and phone match', path: '/guides/make-your-name-address-and-phone-match/' }, does: 'We make sure your Google listing, website and directory listings all say the same thing.', service: { title: 'Local SEO', path: '/local-seo-for-small-business/' } }];
  installFetch({ answer: { ...ANSWER, check: { ...CHECK, directories, findings } } });
  const { body } = await post(GOOD);
  assert.match(body, /<h3>Directory listings<\/h3><span class="cr-stat">1 of 2 differ<\/span>/);
  assert.match(body, /href="\/guides\/make-your-name-address-and-phone-match\/"/);
});

test('speed and directory sections list each site and listing', async () => {
  const speed = { own: { score: 42, lcpMs: 5200 }, rivals: [{ name: 'A <b>', score: 91, lcpMs: 1800 }] };
  const directories = { listings: [{ directory: 'Yelp', url: 'https://www.yelp.com/biz/x', state: 'conflict', differs: ['phone number'] }, { directory: 'BBB', url: 'https://www.bbb.org/x', state: 'unconfirmed', differs: [] }] };
  installFetch({ answer: { ...ANSWER, check: { ...CHECK, speed, directories } } });
  const { body } = await post(GOOD);
  assert.match(body, /<h2>Speed on a phone<\/h2>.*<li class="is-bad"><b>Your website<\/b><span>42 of 100, 5.2 seconds to show<\/span><\/li><li class=""><b>A &lt;b&gt;<\/b><span>91 of 100, 1.8 seconds to show<\/span><\/li>/s);
  assert.match(body, /<h2>Your directory listings<\/h2>.*<li class="is-bad"><b>Yelp<\/b><span>Different phone number<\/span><\/li><li class=""><b>BBB<\/b><span>Shows no phone or street to compare<\/span><\/li>/s);
});

test('the competitors they name go to the engine and sit first in the table, marked, even with no rank', async () => {
  const page = readFileSync('check/index.html', 'utf8');
  assert.match(page, /<input id="rivals" name="rivals" type="text" maxlength="120" aria-describedby="rivals-h">/);
  for (const rivals of ['https://spam.example/x', 'Пат']) {
    const calls = installFetch();
    await post({ ...GOOD, rivals });
    assert.equal(toEngine(calls).length, 0, rivals);
  }
  const calls = installFetch();
  await post({ ...GOOD, rivals: 'Nash Powersports, RideNow' });
  assert.equal(JSON.parse(toEngine(calls)[0].init.body).rivals, 'Nash Powersports, RideNow');
  const rivals = [{ name: 'Nash Powersports - Phoenix', placeId: 'n', rating: 4.2, reviews: 900, website: true, named: true }, { name: 'Level Up UTV', placeId: 'l', rank: 1, rating: 4.9, reviews: 105, website: true }];
  installFetch({ answer: { ...ANSWER, check: { ...CHECK, rivals } } });
  const { body } = await post(GOOD);
  assert.match(body, /<h2>You and the businesses you compete with<\/h2><p class="compare-note">The ones you named first, then the rest from your own Google Maps search/);
  assert.match(body, /<th scope="row">Nash Powersports - Phoenix <span class="compare-note">\(you named\)<\/span><\/th><td data-label="Maps rank">Not in top 100<\/td>/);
});

// Miloe plan: claude/competitor-gaps-plan.md, Phase 2 (criterion 7): the four v5 cards and their numbers.
test('the v5 cards name AI tools reading the site, business details for AI, Instagram posts and the review score', async () => {
  const site = { url: 'https://glow.com/', read: true, https: true, phoneReady: true, phones: [], instagram: true, facebook: false, answerBlocked: ['OAI-SearchBot', 'PerplexityBot'], markup: [], instagramAccount: 'glow.studio' };
  const instagram = { handle: 'glow.studio', followers: 812, posts30: 1, lastDays: 12, read: 25 };
  const reviewScore = { total: 19, parts: [{ key: 'sentiment', label: 'Stars', points: 18, words: 'x' }, { key: 'recency', label: 'Fresh reviews', points: 0, words: 'x' }, { key: 'replies', label: 'Replies', points: 0, words: 'x' }, { key: 'consistency', label: 'Same details everywhere', points: 1, words: 'x' }] };
  const fix = (key, area, line) => ({ key, area, state: 'fix', line, guide: null, does: 'We build your website as part of setup, matching your Google listing.', service: { title: 'Local business website design', path: '/local-business-website-design/' } });
  const findings = [
    ...CHECK.findings,
    fix('ai_crawlers', 'ai', "Your website tells ChatGPT search and Perplexity not to read it, so those tools can't use your pages when they answer."),
    fix('ai_markup', 'ai', "Your home page doesn't spell out your business name, phone and address in the form search engines and AI tools read."),
    fix('instagram_activity', 'social', 'Your Instagram (@glow.studio) posted 1 time in the last 30 days. About once a week keeps you in front of the people who follow you.'),
    fix('review_score', 'google', 'Your review score is 19 out of 100. What holds it down most: fresh reviews. 0 new Google reviews in the last 90 days, against a goal of 1 (what nearby businesses get).'),
  ];
  installFetch({ answer: { ...ANSWER, check: { ...CHECK, version: 5, site, instagram, reviewScore, findings } } });
  const { body } = await post(GOOD);
  assert.match(body, /<h3>AI tools reading your site<\/h3><span class="cr-stat">2 blocked<\/span>/);
  assert.match(body, /<h3>Business details for AI<\/h3><span class="cr-stat">Missing<\/span>/);
  assert.match(body, /<h3>Instagram posts<\/h3><span class="cr-stat">1 in 30 days<\/span>/);
  assert.match(body, /<h3>Review score<\/h3><span class="cr-stat">19 of 100<\/span>/);
});

// The results as a PDF (Miloe plan: claude/gpm-check-pdf-plan.md, Phase 2, criteria 4 and 5).
const PDF64 = Buffer.from('%PDF-1.3 test').toString('base64');

test('with a PDF from the engine, the page offers it as a download and emails it to the visitor', async () => {
  const calls = installFetch({ answer: { ...ANSWER, pdf: PDF64 } });
  const res = await post(GOOD);
  assert.match(res.body, new RegExp('<a class="btn btn-line" download="Glow-Studio-free-check.pdf" href="data:application/pdf;base64,' + PDF64.replace(/[+/=]/g, '\\$&') + '">Download your results \\(PDF\\)</a>'));
  assert.match(res.body, /We also emailed a copy to pat@example\.com\./);
  const mail = calls.filter((c) => c.url.includes('api.resend.com'));
  assert.equal(mail.length, 1);
  const sent = JSON.parse(mail[0].init.body);
  assert.deepEqual(sent.to, ['pat@example.com']);
  assert.equal(sent.from, 'Grid Pulse Media <check@gridpulsemedia.com>');
  assert.equal(sent.reply_to, 'ryan@gridpulsemedia.com');
  assert.equal(sent.subject, 'Your free online check: Glow Studio');
  assert.deepEqual(sent.attachments, [{ filename: 'Glow-Studio-free-check.pdf', content: PDF64 }]);
});

test('a failed email still shows the results and the download, without saying it was emailed', async () => {
  installFetch({ answer: { ...ANSWER, pdf: PDF64 }, resend: false });
  const res = await post(GOOD);
  assert.match(res.body, /Download your results \(PDF\)/);
  assert.doesNotMatch(res.body, /We also emailed/);
});

test('with no PDF, or a malformed one, there is no download and no email', async () => {
  for (const pdf of [undefined, null, 'not base64 <script>']) {
    const calls = installFetch({ answer: { ...ANSWER, pdf } });
    const res = await post(GOOD);
    assert.doesNotMatch(res.body, /Download your results/);
    assert.equal(calls.filter((c) => c.url.includes('api.resend.com')).length, 0);
  }
});

// Property management (Miloe plan: claude/gpm-pm-check-plan.md; Ryan, Dec 18 2026): one community, as a renter sees it.
const COMMUNITY_CHECK = {
  ...CHECK,
  kind: 'community',
  site: { read: true, shows: { phone: false, address: false, floorPlans: false, amenities: false, pets: false, tour: true } },
  phoneNumbers: { listed: '9189019869', sources: [
    { source: 'Google Maps', kind: 'listing', numbers: ['9189019869'] },
    { source: 'ChatGPT', kind: 'ai', numbers: ['9185550101', 'bad'] },
    { source: 'Claude', kind: 'ai', numbers: ['9189019869'] },
  ] },
  renterSites: { found: [{ site: 'Apartments.com', url: 'https://www.apartments.com/x/a1b2c3d', phone: null, rating: 4.1, reviews: 5, differs: ['phone number'] }], notFound: ['Zillow', 'ApartmentRatings', 'Trulia'] },
  findings: [
    { key: 'phone_numbers', area: 'call', state: 'fix', line: 'Three places gave 2 different numbers.', guide: null, does: 'We put one number everywhere.', service: null },
    { key: 'community_page', area: 'website', state: 'fix', line: 'We did not find a pet policy.', guide: null, does: null, service: null },
    { key: 'renter_sites', area: 'match', state: 'fix', line: 'We found your community on Apartments.com.', guide: null, does: null, service: null },
  ],
};

test('a community report shows the number each place gives, the sites renters search, and the property management page', async () => {
  installFetch({ answer: { ...ANSWER, check: COMMUNITY_CHECK } });
  const { body } = await post({ ...GOOD, type: 'Property management' });
  assert.match(body, /<h3>Your phone number<\/h3><span class="cr-stat">2 numbers<\/span>/);
  assert.match(body, /<h3>Your community&#39;s page<\/h3><span class="cr-stat">1 of 6 there<\/span>/);
  assert.match(body, /<h3>Sites renters search<\/h3><span class="cr-stat">1 of 4 found<\/span>/);
  assert.match(body, /<li class="is-bad"><b>ChatGPT<\/b><span>\(918\) 555-0101<\/span>/);
  assert.match(body, /<li class="is-good"><b>Claude<\/b><span>\(918\) 901-9869<\/span>/);
  assert.match(body, /<b>Apartments\.com<\/b><span>4\.1 stars from 5 reviews, different phone number<\/span>/);
  assert.match(body, /<a href="\/industries\/property-management\/">See everything we do for property managers<\/a>/);
  assert.doesNotMatch(body, /\$\s?\d|setup fee|Your directory listings/);
});

test('the map says why its middle box can differ from the rank up top', async () => {
  const spots = Array.from({ length: 25 }, (_, i) => ({ row: Math.floor(i / 5), col: i % 5, rank: i === 12 ? 13 : 2 }));
  const grid = { size: 5, radiusKm: 6, spots, answered: 25, top3: 24, atListing: true };
  installFetch({ answer: { ...ANSWER, check: { ...CHECK, grid } } });
  assert.match((await post(GOOD)).body, /you in the middle[\s\S]*Zoomed in close to you, you are #9\./);
  installFetch({ answer: { ...ANSWER, check: { ...CHECK, grid: { ...grid, spots: spots.map((s) => ({ ...s, rank: 9 })) } } } });
  assert.doesNotMatch((await post(GOOD)).body, /Zoomed in/);
});

// Backlog 46: the rank is one search, and Google's order moves between searches (Dec 20 2026).
test('the page says the Maps rank can move, only when there is a rank to move', async () => {
  const line = /<p class="cr-moves">Google&#39;s order changes through the day, so your Maps rank can move a spot or two from one search to the next\.<\/p>/;
  installFetch();
  assert.match((await post(GOOD)).body, line);
  installFetch({ answer: { ...ANSWER, check: { ...CHECK, maps: { ...CHECK.maps, rank: null } } } });
  assert.doesNotMatch((await post(GOOD)).body, /cr-moves/);
  installFetch({ answer: { ...ANSWER, check: { ...CHECK, maps: null } } });
  assert.doesNotMatch((await post(GOOD)).body, /cr-moves/);
});

// Backlog 50: a search that did not come back is not a miss.
test('a spot whose search failed is blank with its own key line, and None stays for a real miss', async () => {
  const spots = Array.from({ length: 25 }, (_, i) => ({ row: Math.floor(i / 5), col: i % 5, rank: i < 20 ? 2 : null, ...(i >= 22 ? { failed: true } : {}) }));
  const grid = { size: 5, radiusKm: 6, spots, answered: 22, top3: 20 };
  installFetch({ answer: { ...ANSWER, check: { ...CHECK, grid } } });
  const { body } = await post(GOOD);
  const cells = /<div class="cr-grid"[^>]*>([\s\S]*?)<\/div>/.exec(body)[1];
  assert.equal((cells.match(/class="cr-cell is-none">None</g) || []).length, 2);
  assert.equal((cells.match(/class="cr-cell is-blank"><\/span>/g) || []).length, 3);
  assert.match(body, /<b>You are near the top in 20 of the 22 spots\. In 2 spots, a customer never sees you at all\.<\/b>/);
  const key = (b) => /<ul class="cr-key">([\s\S]*?)<\/ul>/.exec(b)[1];
  assert.match(key(body), /<b>Blank\.<\/b> Our search from there did not come back, so we left it out\./);
  installFetch({ answer: { ...ANSWER, check: { ...CHECK, grid: { ...grid, answered: 25, spots: spots.map(({ failed, ...s }) => s) } } } });
  assert.doesNotMatch(key((await post(GOOD)).body), /Blank/);
});

test('every other report has none of it', async () => {
  installFetch();
  const { body } = await post(GOOD);
  assert.doesNotMatch(body, /industries|renters|communit/i);
});

test('choosing property management changes the hints and steps, and changing back restores them', () => {
  const page = readFileSync('check/index.html', 'utf8');
  const script = /<script>\n\/\/ Property management checks one community[\s\S]*?<\/script>/.exec(page)[0].replace(/<\/?script>/g, '');
  const ids = Object.fromEntries(['business-h', 'website-h', 'words-h', 'rivals-h'].map((id) => [id, { textContent: 'plain ' + id }]));
  const li = { textContent: 'Looking up your listings on Yelp, Facebook and other directories' };
  assert.ok(page.includes('<li>' + li.textContent + '</li>'));
  let change;
  const type = { value: 'Plumber', addEventListener: (_, f) => { change = f; } };
  vm.runInNewContext(script, { window: { addEventListener() {} }, document: { getElementById: (id) => (id === 'type' ? type : ids[id]), querySelectorAll: () => [li] } });
  assert.equal(ids['business-h'].textContent, 'plain business-h');
  type.value = 'Property management'; change();
  assert.match(ids['business-h'].textContent, /One community at a time/);
  assert.match(li.textContent, /Apartments\.com, Zillow, ApartmentRatings and Trulia/);
  type.value = 'Plumber'; change();
  assert.equal(ids['business-h'].textContent, 'plain business-h');
  assert.match(li.textContent, /Yelp/);
});
