// The Get started form's server side and page (Plan: Get started intake, phase 2).
// Run with: node --test tests/
// No dependencies: a fake fetch stands in for Turnstile, the engine and Resend, and counts the calls.
import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import handler, { thanksEmail } from '../api/start.js';
import { readTicket } from '../api/start-files.js';

// These two lists are pinned in the engine's tests too (apps/engine/tests/leads-answers.test.js and
// leads-pure.test.ts in the miloe repo). Change them in both repos, engine first.
const TYPES = ['Esthetician or spa', 'Hair salon or barber', 'Plumber', 'Electrician', 'HVAC', 'Restaurant or food', 'Retail', 'Property management', 'Professional services', 'Something else'];
const ANSWER_KEYS = ['phone', 'doWhat', 'otherSocial', 'likedSites', 'admired', 'branding', 'photos', 'goal', 'customers'];
const PAYLOAD_KEYS = ['source', 'business', 'name', 'email', 'type', 'website', 'google', 'instagram', 'facebook', 'fix', 'heard', ...ANSWER_KEYS];

const LEAD = 'f65e1690-e982-45c8-8c68-2732f4dc5c2e';
const SECRET = 'k'.repeat(40);
const ENGINE = 'https://engine.test/api/intake';
const GOOD = { business: 'Sunrise Plumbing', name: 'Dana Reyes', email: 'dana@example.com', type: 'Plumber', ms: '8000', 'cf-turnstile-response': 'tok' };
const ALL_ANSWERS = {
  phone: '555 0100', doWhat: 'Plumbing and water heaters', otherSocial: 'TikTok @sunriseplumbing', likedSites: 'joesplumbing.com, clean photos',
  admired: 'Joe\'s Plumbing', branding: 'Navy and gold, logo at https://example.com/logo.png', photos: 'https://drive.google.com/drive/folders/abc',
  goal: 'More calls', customers: 'Homeowners in Buckeye with older water heaters',
};

const saved = {};
beforeEach(() => {
  for (const k of ['TURNSTILE_SECRET', 'LEADS_INTAKE_SECRET', 'ENGINE_INTAKE_URL', 'RESEND_API_KEY', 'NOTIFY_TO']) saved[k] = process.env[k];
  process.env.TURNSTILE_SECRET = 'ts';
  process.env.LEADS_INTAKE_SECRET = SECRET;
  process.env.ENGINE_INTAKE_URL = ENGINE;
  process.env.RESEND_API_KEY = 'rk';
  process.env.NOTIFY_TO = 'owner@example.com';
  saved.fetch = globalThis.fetch;
  saved.error = console.error;
  console.error = () => {};
});
afterEach(() => {
  for (const k of ['TURNSTILE_SECRET', 'LEADS_INTAKE_SECRET', 'ENGINE_INTAKE_URL', 'RESEND_API_KEY', 'NOTIFY_TO']) {
    if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k];
  }
  globalThis.fetch = saved.fetch;
  console.error = saved.error;
});

function installFetch({ turnstile = true, engine = 201, resend = 200 } = {}) {
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    calls.push({ url: u, init });
    if (u.includes('challenges.cloudflare.com')) return { ok: true, json: async () => ({ success: turnstile }) };
    if (u === ENGINE) return { ok: engine >= 200 && engine < 300, status: engine, text: async () => '', json: async () => ({ id: LEAD, duplicate: false }) };
    if (u.includes('api.resend.com')) return { ok: resend === 200, status: resend, text: async () => '' };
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

async function post(body, headers) {
  const res = fakeRes();
  await handler({ method: 'POST', body, headers }, res);
  return res;
}

const mails = (calls) => calls.filter((c) => c.url.includes('api.resend.com')).map((c) => JSON.parse(c.init.body));
const toEngine = (calls) => calls.filter((c) => c.url === ENGINE);
const payloadOf = (calls) => JSON.parse(toEngine(calls)[0].init.body);
const isThanks = (res) => res.statusCode === 303 && res.headers.Location === '/start/thanks/';

test('a good submission goes to the engine once and lands on the thank-you page', async () => {
  const calls = installFetch();
  const res = await post({ ...GOOD });
  assert.ok(isThanks(res));
  assert.equal(toEngine(calls).length, 1);
});

test('the engine payload carries the 11 original keys and the 9 optional answers, in this order', async () => {
  const calls = installFetch();
  await post({ ...GOOD, ...ALL_ANSWERS, website: 'sunrise.com', google: 'g', instagram: '@s', facebook: 'f', fix: 'More calls', heard: 'A friend' });
  const payload = payloadOf(calls);
  assert.deepEqual(Object.keys(payload), PAYLOAD_KEYS);
  assert.equal(payload.source, 'grid-pulse-media');
  for (const [k, v] of Object.entries(ALL_ANSWERS)) assert.equal(payload[k], v, k);
  assert.equal('ms' in payload, false);
  assert.equal('fax' in payload, false);
});

test('the payload is signed the way the engine checks it', async () => {
  const calls = installFetch();
  await post({ ...GOOD });
  const { init } = toEngine(calls)[0];
  const ts = init.headers['X-Intake-Timestamp'];
  const expected = crypto.createHmac('sha256', SECRET).update(ts + '.' + init.body).digest('hex');
  assert.equal(init.headers['X-Intake-Signature'], expected);
});

test('only business, name, email and type are needed; every optional answer arrives empty', async () => {
  const calls = installFetch();
  const res = await post({ ...GOOD });
  assert.ok(isThanks(res));
  const payload = payloadOf(calls);
  for (const k of [...ANSWER_KEYS, 'website', 'google', 'instagram', 'facebook', 'fix', 'heard']) assert.equal(payload[k], '', k);
});

test('a filled trap field gets a quiet thank-you and nothing is sent anywhere', async () => {
  const calls = installFetch();
  const res = await post({ ...GOOD, fax: 'x' });
  assert.ok(isThanks(res));
  assert.equal(calls.length, 0);
});

test('a send under 3 seconds gets a friendly "go back" page and nothing is sent', async () => {
  for (const ms of ['0', '1', '2999']) {
    const calls = installFetch();
    const res = await post({ ...GOOD, ms });
    assert.equal(res.statusCode, 400, ms);
    assert.match(res.body, /too fast/i, ms);
    assert.match(res.body, /press Send again/i, ms);
    assert.match(res.body, /history\.back/, ms);
    assert.equal(calls.length, 0, ms);
  }
});

test('a send with no usable timing gets a "reload the form" page and nothing is sent', async () => {
  for (const ms of [undefined, '', 'abc', '-5', 'NaN', '1e9x', '1234567890123']) {
    const calls = installFetch();
    const body = { ...GOOD };
    if (ms === undefined) delete body.ms; else body.ms = ms;
    const res = await post(body);
    assert.equal(res.statusCode, 400, String(ms));
    assert.match(res.body, /reload the form/i, String(ms));
    assert.doesNotMatch(res.body, /history\.back/, String(ms));
    assert.equal(calls.length, 0, String(ms));
  }
});

test('3 seconds exactly, and a long time on the page, both go through', async () => {
  for (const ms of ['3000', '3001', '600000']) {
    const calls = installFetch();
    assert.ok(isThanks(await post({ ...GOOD, ms })), ms);
    assert.equal(toEngine(calls).length, 1);
  }
});

test('the trap is checked before the timing, so a bot gets the quiet answer, not a hint', async () => {
  installFetch();
  const res = await post({ ...GOOD, fax: 'x', ms: '10' });
  assert.ok(isThanks(res));
});

test('type is required and must be one of the 9 on the form', async () => {
  for (const type of [undefined, '', 'Home services', 'Beauty, spa or wellness', 'plumber', 'Plumber ', 'Other']) {
    const calls = installFetch();
    const body = { ...GOOD };
    if (type === undefined) delete body.type; else body.type = type;
    const res = await post(body);
    if (type === 'Plumber ') { assert.ok(isThanks(res), 'outer spaces are trimmed'); continue; }
    assert.equal(res.statusCode, 400, String(type));
    assert.match(res.body, /type of business/i);
    assert.equal(calls.length, 0, String(type));
  }
});

test('each of the 9 types goes to the engine exactly as written', async () => {
  for (const type of TYPES) {
    const calls = installFetch();
    assert.ok(isThanks(await post({ ...GOOD, type })), type);
    assert.equal(payloadOf(calls).type, type);
  }
});

test('business, name and email are still required', async () => {
  for (const patch of [{ business: '' }, { name: '  ' }, { email: 'nope' }, { email: '' }]) {
    const calls = installFetch();
    const res = await post({ ...GOOD, ...patch });
    assert.equal(res.statusCode, 400, JSON.stringify(patch));
    assert.equal(calls.length, 0);
  }
});

test('junk text is refused before anything is sent: other alphabets anywhere typed, links in business or name', async () => {
  const junk = [
    { business: 'Компания' }, { name: 'Вам перевод https://x.sslip.io' }, { business: 'Visit www.example.com now' }, { name: 'example.com/win' },
    { fix: 'مرحبا' }, { heard: '你好' },
    { doWhat: 'Сантехник' }, { phone: '٥٥٥' }, { otherSocial: 'مرحبا' }, { likedSites: '我喜欢' }, { admired: 'Σοφία' }, { branding: 'Logo 标志' },
  ];
  for (const patch of junk) {
    const calls = installFetch();
    const res = await post({ ...GOOD, ...patch });
    assert.equal(res.statusCode, 400, JSON.stringify(patch));
    assert.equal(calls.length, 0, JSON.stringify(patch));
  }
});

test('links are fine in the answers meant to hold them, and accents and emoji are fine in text', async () => {
  const calls = installFetch();
  const res = await post({ ...GOOD, likedSites: 'https://joesplumbing.com looks clean', admired: 'www.rival.com', photos: 'https://example.com/фото', fix: 'More bookings 🙂', name: 'José Núñez' });
  assert.ok(isThanks(res));
  assert.equal(toEngine(calls).length, 1);
});

test('a failed bot check sends nothing to the engine', async () => {
  const calls = installFetch({ turnstile: false });
  const res = await post({ ...GOOD });
  assert.equal(res.statusCode, 400);
  assert.match(res.body, /person/i);
  assert.equal(toEngine(calls).length, 0);
});

test('with no Turnstile secret nothing is let through', async () => {
  delete process.env.TURNSTILE_SECRET;
  const calls = installFetch();
  const res = await post({ ...GOOD });
  assert.equal(res.statusCode, 500);
  assert.equal(calls.length, 0);
});

test('each answer is cut to its limit and control characters are removed', async () => {
  const calls = installFetch();
  await post({ ...GOOD, phone: '5'.repeat(90), doWhat: 'd'.repeat(300), likedSites: 'one\u0000\u0001\r\ntwo\u007f', business: 'b'.repeat(300) });
  const p = payloadOf(calls);
  assert.equal(p.phone.length, 40);
  assert.equal(p.doWhat.length, 200);
  assert.equal(p.likedSites, 'one\ntwo');
  assert.equal(p.business.length, 200);
});

test('every field at its longest still fits the engine\'s 20,000 byte limit, even with accents', async () => {
  const calls = installFetch();
  const max = { business: 200, name: 200, type: 0, website: 500, google: 500, instagram: 500, facebook: 500, fix: 2000, heard: 500, phone: 40, doWhat: 200, otherSocial: 500, likedSites: 1000, admired: 500, branding: 500, photos: 500 };
  const body = { ...GOOD, email: 'e'.repeat(240) + '@ex.com' };
  for (const [k, n] of Object.entries(max)) if (n) body[k] = 'é'.repeat(n);
  assert.ok(isThanks(await post(body)));
  const raw = toEngine(calls)[0].init.body;
  assert.ok(Buffer.byteLength(raw) < 20000, 'body is ' + Buffer.byteLength(raw) + ' bytes');
});

test('when the engine does not take it, the owner is emailed every answer under its label', async () => {
  const calls = installFetch({ engine: 500 });
  const res = await post({ ...GOOD, ...ALL_ANSWERS, fix: 'More calls' });
  assert.ok(isThanks(res));
  const [mail, thanks] = mails(calls);
  assert.deepEqual(mail.to, ['owner@example.com'], 'the email fallback ran');
  assert.deepEqual(thanks.to, [GOOD.email], 'and the person still hears we got it');
  const text = mail.text;
  for (const label of ['Type of business', 'Phone', 'What they do', 'Other social links', 'Links they like', 'Businesses they admire or compete with', 'Branding', 'Photos link']) {
    assert.ok(text.includes(label + ': '), label);
  }
  for (const v of Object.values(ALL_ANSWERS)) assert.ok(text.includes(v), v);
  assert.ok(text.includes('Plumber'));
});

test('a send the engine takes emails the person only that we got it and will be in touch', async () => {
  const calls = installFetch();
  assert.ok(isThanks(await post({ ...GOOD })));
  const sent = mails(calls);
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0], thanksEmail(GOOD));
  assert.deepEqual(sent[0].to, ['dana@example.com']);
  assert.equal(sent[0].from, 'Grid Pulse Media <hello@gridpulsemedia.com>');
  assert.equal(sent[0].reply_to, 'ryan@gridpulsemedia.com');
  assert.match(sent[0].text, /^Hi Dana,\n/);
  assert.match(sent[0].text, /Sunrise Plumbing/);
  assert.match(sent[0].text, /We got everything you sent, and we will be in touch soon\./);
  assert.doesNotMatch(sent[0].text, /http|schedul|pick a time|business day|[\u2013\u2014]/);
});

test('an email that does not go never blocks the thank-you, and a refused send emails nobody', async () => {
  const calls = installFetch({ resend: 403 });
  assert.ok(isThanks(await post({ ...GOOD })));
  assert.equal(toEngine(calls).length, 1);
  for (const [body, opts] of [[{ ...GOOD, email: 'nope' }, {}], [{ ...GOOD, fax: 'x' }, {}], [GOOD, { turnstile: false }]]) {
    const none = installFetch(opts);
    await post(body);
    assert.equal(mails(none).length, 0);
  }
});

test('with no NOTIFY_TO set, a request the engine did not take still reaches Ryan', async () => {
  delete process.env.NOTIFY_TO;
  const calls = installFetch({ engine: 500 });
  assert.ok(isThanks(await post({ ...GOOD })));
  assert.deepEqual(mails(calls)[0].to, ['ryan@gridpulsemedia.com']);
  assert.equal(mails(calls)[0].from, 'Grid Pulse Media <hello@gridpulsemedia.com>');
});

const JSON_HEADERS = { accept: 'application/json' };

test('the page script gets a ticket for the saved request, or the reason it was refused', async () => {
  installFetch();
  const ok = await post({ ...GOOD }, JSON_HEADERS);
  assert.equal(ok.statusCode, 200);
  const answer = JSON.parse(ok.body);
  assert.equal(answer.ok, true);
  assert.equal(readTicket(answer.ticket, SECRET), LEAD);

  const refused = await post({ ...GOOD, type: '' }, JSON_HEADERS);
  assert.equal(refused.statusCode, 400);
  assert.deepEqual(JSON.parse(refused.body), { ok: false, message: 'Please choose your type of business.' });
});

test('no ticket is given when the engine did not save the request, or to a bot', async () => {
  installFetch({ engine: 500 });
  assert.deepEqual(JSON.parse((await post({ ...GOOD }, JSON_HEADERS)).body), { ok: true, ticket: '' });
  installFetch();
  assert.deepEqual(JSON.parse((await post({ ...GOOD, fax: 'x' }, JSON_HEADERS)).body), { ok: true, ticket: '' });
});

// The page itself.
const html = readFileSync(new URL('../start/index.html', import.meta.url), 'utf8');

test('the page offers the same 9 types, requires one, and has a field for every answer and the timing value', () => {
  const select = /<select id="type"([^>]*)>([\s\S]*?)<\/select>/.exec(html);
  assert.ok(select, 'type select');
  assert.match(select[1], /\brequired\b/);
  const options = [...select[2].matchAll(/<option([^>]*)>([^<]*)<\/option>/g)].map((m) => ({ attrs: m[1], text: m[2].trim() }));
  assert.equal(options[0].text, 'Choose one');
  assert.match(options[0].attrs, /value=""/);
  assert.deepEqual(options.slice(1).map((o) => o.text), TYPES);
  for (const name of ['business', 'name', 'email', 'type', 'website', 'google', 'instagram', 'facebook', 'fix', 'heard', 'fax', 'ms', ...ANSWER_KEYS]) {
    assert.match(html, new RegExp('name="' + name + '"'), name);
  }
});

test('exactly four fields say Required, and the optional section is introduced once', () => {
  assert.equal((html.match(/<span class="req">Required<\/span>/g) || []).length, 4);
  assert.equal((html.match(/Anything you share here helps us prepare for our first call/g) || []).length, 1);
});

test('the timing value is filled in by script when the form is sent', () => {
  assert.match(html, /<input[^>]*type="hidden"[^>]*name="ms"|<input[^>]*name="ms"[^>]*type="hidden"/);
  assert.match(html, /getElementById\('ms'\)/);
  assert.match(html, /addEventListener\('submit'/);
});

test('the page says nothing is charged until the plan and website are approved, launch is usually under a week and reviews are on the owner', () => {
  const after = /<h2>What happens after you send this<\/h2>([\s\S]*?)<h2>/.exec(html);
  assert.ok(after, 'the section is there');
  const [call, ...rest] = after[1].split('</p>');
  const later = rest.join(' ');
  assert.match(call, /pick a time for a call, usually within one business day/);
  assert.match(call, /Before the call we design a few starting points for your website/);
  assert.doesNotMatch(call, /90-day/);
  assert.match(later, /pick a launch date/);
  assert.doesNotMatch(later, /after you pay/i);
  assert.match(later, /Nothing is charged until you approve the plan and your website\./);
  assert.match(later, /couple of days/);
  assert.match(later, /first 90-day marketing plan arrives within a couple of days: every post, and exactly what goes out on each channel/);
  assert.match(later, /the plan, the website and everything else/);
  assert.match(later, /usually in less than a week/);
  assert.match(later, /how quickly you review/);
});

test('no page text or server message uses an em dash or an en dash', () => {
  const server = readFileSync(new URL('../api/start.js', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /[\u2013\u2014]/);
  assert.doesNotMatch(server, /[\u2013\u2014]/);
});

// On a phone (Zac, Dec 17 2026): short to start, room for photos, files and any link.
test('the basics show first and the rest sit under Tell us more', () => {
  const more = /<details class="more">([\s\S]*?)<\/details>/.exec(html);
  assert.ok(more);
  const names = (part) => [...part.matchAll(/ name="([^"]+)"/g)].map((m) => m[1]);
  const inside = names(more[1]);
  assert.deepEqual([...inside].sort(), ['admired', 'branding', 'customers', 'doWhat', 'facebook', 'fix', 'google', 'heard', 'otherSocial', 'photos'].sort());
  const form = /<form class="start-form"[\s\S]*?<\/form>/.exec(html)[0].replace(more[0], '');
  assert.deepEqual(names(form), ['business', 'name', 'email', 'type', 'phone', 'website', 'instagram', 'goal', 'likedSites', 'fax', 'ms']);
  assert.match(more[1], />What does your business do\?</);
  assert.doesNotMatch(more[1], /\brequired\b/);
});

test('any link is welcome, phones do not change what is typed in a link box, and the two script-only parts start hidden', () => {
  assert.match(html, /<label for="likedSites">Links you like<\/label>/);
  assert.match(html, /Websites, Instagram or TikTok posts/);
  for (const id of ['website', 'instagram', 'google', 'facebook', 'photos', 'likedSites', 'otherSocial']) {
    assert.match(html, new RegExp('<(?:input|textarea) id="' + id + '"[^>]*autocapitalize="off" autocorrect="off" spellcheck="false"'), id);
  }
  assert.match(html, /id="paste-link" hidden/);
  assert.match(html, /id="file-field" hidden/);
  assert.match(html, /<script src="\/js\/start\.js"><\/script>/);
});

test('the file picker is never sent with the form and leaves HEIC out, so an iPhone hands over a JPEG', () => {
  const picker = /<input id="files"[^>]*>/.exec(html)[0];
  assert.doesNotMatch(picker, / name=/);
  assert.match(picker, / multiple/);
  assert.doesNotMatch(picker, /heic/i);
  const script = readFileSync(new URL('../js/start.js', import.meta.url), 'utf8');
  assert.doesNotMatch(script, /[\u2013\u2014]/);
});
