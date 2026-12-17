// Photos and files on the Get started form (Plan: claude/gpm-start-phone-plan.md in the Miloe project).
import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import handler, { readTicket, signTicket, TICKET_MS } from '../api/start-files.js';

const SECRET = 'k'.repeat(40);
const LEAD = 'f65e1690-e982-45c8-8c68-2732f4dc5c2e';
const photo = { name: 'IMG_1.jpg', size: 1000 };
const saved = {};
let calls;
let engine;

beforeEach(() => {
  for (const k of ['LEADS_INTAKE_SECRET', 'ENGINE_INTAKE_URL']) saved[k] = process.env[k];
  process.env.LEADS_INTAKE_SECRET = SECRET;
  process.env.ENGINE_INTAKE_URL = 'https://engine.test/api/intake';
  Object.assign(saved, { fetch: globalThis.fetch, error: console.error });
  console.error = () => {};
  calls = [];
  engine = { ok: true, status: 200, json: async () => ({ files: [{ url: 'https://store.test/a', contentType: 'image/jpeg' }] }) };
  globalThis.fetch = async (url, init) => { calls.push({ url: String(url), init }); return engine; };
});
afterEach(() => {
  for (const k of ['LEADS_INTAKE_SECRET', 'ENGINE_INTAKE_URL']) if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k];
  globalThis.fetch = saved.fetch;
  console.error = saved.error;
});

async function post(body, method = 'POST') {
  const r = { statusCode: 0, body: '' };
  r.setHeader = () => r;
  r.status = (c) => { r.statusCode = c; return r; };
  r.send = (b) => { r.body = String(b); return r; };
  await handler({ method, body }, r);
  return { status: r.statusCode, value: JSON.parse(r.body) };
}

test('a ticket reads back as its request until its time is up, and only with our secret', () => {
  const t = signTicket(LEAD, SECRET, 1_790_000_000_000);
  assert.equal(readTicket(t, SECRET, 1_790_000_000_000 + TICKET_MS), LEAD);
  assert.equal(readTicket(t, SECRET, 1_790_000_000_001 + TICKET_MS), '');
  assert.equal(readTicket(t, 'z'.repeat(40), 1_790_000_000_000), '');
  assert.equal(readTicket(t, undefined, 1_790_000_000_000), '');
  for (const bad of ['', null, {}, 'a.b.c', t.replace('f65e', 'f65f'), t + '0']) assert.equal(readTicket(bad, SECRET, 1_790_000_000_000), '');
});

test('good names go to the engine for the ticket\'s own request, signed, and its answer comes back', async () => {
  const res = await post({ ticket: signTicket(LEAD, SECRET), leadId: 'other', files: [{ ...photo, extra: 1 }] });
  assert.equal(res.status, 200);
  assert.equal(res.value.files[0].url, 'https://store.test/a');
  assert.equal(calls[0].url, 'https://engine.test/api/intake/files');
  const { headers, body } = calls[0].init;
  assert.deepEqual(JSON.parse(body), { leadId: LEAD, files: [photo] });
  assert.equal(headers['X-Intake-Signature'], crypto.createHmac('sha256', SECRET).update(headers['X-Intake-Timestamp'] + '.' + body).digest('hex'));
});

test('a bad ticket, no files or too many never reach the engine', async () => {
  const ticket = signTicket(LEAD, SECRET);
  assert.equal((await post({ ticket: 'x', files: [photo] })).status, 401);
  for (const files of [undefined, [], Array(21).fill(photo)]) assert.equal((await post({ ticket, files })).status, 400);
  assert.equal((await post({}, 'GET')).status, 405);
  assert.equal(calls.length, 0);
});

test('an engine that does not answer gives a plain reason', async () => {
  engine = { ok: false, status: 500 };
  const res = await post({ ticket: signTicket(LEAD, SECRET), files: [photo] });
  assert.equal(res.status, 502);
  assert.match(res.value.error, /could not be sent/);
});
