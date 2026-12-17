// Upload addresses for the photos and files added to the Get started form (Plan: claude/gpm-start-phone-plan.md in the
// Miloe project). When the engine saves a request, api/start.js gives the page a ticket: the request's id and an end
// time, signed with LEADS_INTAKE_SECRET. The page trades the ticket and its file names here, the engine answers with one
// address per file, and the phone sends each file straight to storage. No file passes through this site.

import crypto from 'node:crypto';

export const TICKET_MS = 2 * 60 * 60 * 1000;
export const MAX_FILES = 20;

const sign = (id, until, secret) => crypto.createHmac('sha256', secret).update('start-files:' + id + '.' + until).digest('hex');

export function signTicket(id, secret, now = Date.now()) {
  const until = now + TICKET_MS;
  return id + '.' + until + '.' + sign(id, until, secret);
}

// The request's id, or '' when the ticket is not ours or is too old.
export function readTicket(ticket, secret, now = Date.now()) {
  const m = /^([0-9a-fA-F-]{36})\.(\d{13})\.([0-9a-f]{64})$/.exec(typeof ticket === 'string' ? ticket : '');
  if (!m || !secret || Number(m[2]) < now) return '';
  return crypto.timingSafeEqual(Buffer.from(m[3], 'hex'), Buffer.from(sign(m[1], m[2], secret), 'hex')) ? m[1] : '';
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const answer = (status, value) => res.status(status).setHeader('Content-Type', 'application/json; charset=utf-8').send(JSON.stringify(value));
  if (req.method !== 'POST') return answer(405, { error: 'Method not allowed' });
  const body = typeof req.body === 'object' && req.body ? req.body : {};
  const secret = process.env.LEADS_INTAKE_SECRET;
  const leadId = readTicket(body.ticket, secret);
  if (!leadId) return answer(401, { error: 'This page is out of date.' });
  if (!Array.isArray(body.files) || !body.files.length || body.files.length > MAX_FILES) return answer(400, { error: 'Up to ' + MAX_FILES + ' files can be added.' });
  const files = body.files.map((f) => ({ name: String((f && f.name) || '').slice(0, 200), size: Number(f && f.size) || 0 }));

  const engineUrl = (process.env.ENGINE_INTAKE_URL || 'https://engine.miloe.ai/api/intake') + '/files';
  try {
    const payload = JSON.stringify({ leadId, files });
    const ts = String(Date.now());
    const sig = crypto.createHmac('sha256', secret).update(ts + '.' + payload).digest('hex');
    const r = await fetch(engineUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Intake-Timestamp': ts, 'X-Intake-Signature': sig },
      body: payload,
    });
    if (r.ok) return answer(200, await r.json());
    console.error('Engine files answered', r.status);
  } catch (e) {
    console.error('Engine files failed', e);
  }
  return answer(502, { error: 'The files could not be sent just now.' });
}
