// The free online check (Miloe plan: claude/gpm-free-check-plan.md, Phase 2). Receives the /check/ form, sends it
// to the engine as a signed POST (ENGINE_CHECK_URL, signed with LEADS_INTAKE_SECRET, the same secret /start uses),
// and shows what comes back as a page. The engine saves the visitor as a lead and keeps the result for the call.
// The engine decides every line on the page; this file only checks the form and lays the lines out.
// Same guards as /start: a hidden trap field, a fill-time check, junk filters and Cloudflare Turnstile.
// If the engine does not answer, the answers are emailed to the owner through Resend so nobody is lost.

import crypto from 'node:crypto';

// The form's fields and the longest value kept. Town is the check's own field; the rest match /start.
const FIELDS = [
  ['business', 'Business', 200],
  ['town', 'Town', 100],
  ['type', 'Type of business', 200],
  ['name', 'Name', 200],
  ['email', 'Email', 254],
  ['website', 'Website', 500],
];

// The same types as /start (start/index.html and api/start.js). The engine maps each to an industry.
const TYPES = ['Esthetician or spa', 'Hair salon or barber', 'Plumber', 'Electrician', 'HVAC', 'Restaurant or food', 'Retail', 'Professional services', 'Something else'];

const MIN_FILL_MS = 3000;
const ENGINE_WAIT_MS = 55000;
const FOREIGN_SCRIPT = /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u;
const LINK = /:\/\/|\bwww\.|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}\/\S*/i;
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const GUIDE_PATH = /^\/guides\/[a-z0-9-]+\/$/;

function clean(v, max = 2000) {
  return String(v == null ? '' : v).replace(/\r/g, '').replace(CONTROL, '').trim().slice(0, max);
}

function esc(v) {
  return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const BRAND = '<a class="brand" href="/"><svg viewBox="160 168 680 680" aria-hidden="true"><rect x="205" y="220" width="275" height="260" rx="40" fill="#294634"/><rect x="512" y="220" width="270" height="260" rx="40" fill="#294634"/><rect x="205" y="543" width="275" height="254" rx="40" fill="#294634"/><rect x="512" y="543" width="270" height="254" rx="40" fill="#294634"/><path d="M205 512H340L372 462L430 622L496 365L560 604L634 468L662 512H793" fill="none" stroke="#F6F2EA" stroke-width="60" stroke-linecap="round" stroke-linejoin="round"/><path d="M205 512H340L372 462L430 622L496 365L560 604L634 468L662 512H793" fill="none" stroke="#BB5A23" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Grid Pulse Media</span></a>';

function shell(title, inner, extraScript = '') {
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">'
    + '<title>' + esc(title) + ' | Grid Pulse Media</title><link rel="icon" href="/favicon.svg" type="image/svg+xml">'
    + '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>'
    + '<link href="https://fonts.googleapis.com/css2?family=Bitter:wght@700&amp;family=Source+Sans+3:wght@400;600;700&amp;display=swap" rel="stylesheet">'
    + '<link rel="stylesheet" href="/styles.css"></head><body><a class="skip" href="#main">Skip to content</a>'
    + '<header class="site-header"><div class="wrap bar">' + BRAND + '<nav class="nav" aria-label="Main"><a href="/">Back to home</a></nav></div></header>'
    + '<main id="main"><section class="start"><div class="wrap start-wrap">' + inner + '</div></section></main>'
    + extraScript
    + '<footer class="site-footer"><div class="wrap foot-bar">' + BRAND + '<a href="/guides/">Guides</a><a href="/privacy/">Privacy</a><a href="/terms/">Terms</a><div>&copy; 2026 Grid Pulse Media</div></div></footer></body></html>';
}

// back: send the person to the page they just left (their answers are still in it) instead of a fresh form.
function problem(status, message, back) {
  const link = back
    ? '<a href="/check/" onclick="history.back();return false">Go back to the check</a>'
    : '<a href="/check/">Back to the check</a>';
  return { status, html: shell('Free online check', '<div class="start-intro"><h1>' + esc(message) + '</h1><p>' + link + '</p></div>') };
}

function send(res, p) {
  return res.status(p.status).setHeader('Content-Type', 'text/html; charset=utf-8').setHeader('Cache-Control', 'no-store').send(p.html);
}

function fillTime(v) {
  const s = clean(v, 12);
  return /^\d{1,9}$/.test(s) ? Number(s) : null;
}

function item(f) {
  const guide = f.guide && typeof f.guide.path === 'string' && GUIDE_PATH.test(f.guide.path) && typeof f.guide.title === 'string'
    ? ' <a href="' + esc(f.guide.path) + '">How to fix it: ' + esc(f.guide.title) + '</a>'
    : '';
  return '<li>' + esc(f.line) + guide + '</li>';
}

function group(title, findings, empty) {
  if (!findings.length && !empty) return '';
  return '<h2>' + esc(title) + '</h2>' + (findings.length ? '<ul class="check-list">' + findings.map(item).join('') + '</ul>' : '<p>' + esc(empty) + '</p>');
}

// What the visitor typed, kept in this browser tab so the setup form starts filled in. Never in the address.
// Every < is written as <, so nothing typed can end the script early.
function prefill(data) {
  const keep = { business: data.business, name: data.name, email: data.email, type: data.type, website: data.website };
  const json = JSON.stringify(keep).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, (c) => (c === '\u2028' ? '\\u2028' : '\\u2029'));
  return '<script>try { sessionStorage.setItem("gpm-check", JSON.stringify(' + json + ')); } catch (e) {}</script>';
}

const BOOK = '<div class="check-book"><h2>Want this handled for you?</h2><p>On a setup call we go through what we found, and what to do first. Your answers are already filled in.</p><p><a class="btn" href="/start/">Book a setup call</a></p></div>';

export function resultPage(data, answer) {
  const check = answer && answer.check;
  if (!check || !Array.isArray(check.findings)) {
    const inner = '<div class="start-intro"><h1>The check is busy right now</h1>'
      + '<p class="lede">We saved your details. Please try again in a few hours, or book a setup call and we will go through it together.</p></div>' + BOOK;
    return { status: 200, html: shell('Free online check', inner, prefill(data)) };
  }
  const findings = check.findings.filter((f) => f && typeof f.line === 'string');
  const fix = findings.filter((f) => f.state === 'fix');
  const notChecked = findings.filter((f) => f.state === 'not_checked');
  const good = findings.filter((f) => f.state === 'good');
  const inner = '<div class="start-intro"><h1>Your free online check</h1>'
    + '<p class="lede">What we found for ' + esc(data.business) + ' in ' + esc(data.town) + ', from your public Google listing and your website.</p></div>'
    + '<div class="guide-body check-result">'
    + group('What to fix', fix, 'Nothing to fix from what we could see.')
    + group('Looks good', good)
    + group('Not checked here', notChecked)
    + '</div>' + BOOK;
  return { status: 200, html: shell('Your free online check', inner, prefill(data)) };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).send('Method not allowed');
  }
  const body = typeof req.body === 'object' && req.body ? req.body : {};

  // Hidden trap field: a bot gets a quiet busy page and nothing is sent.
  if (clean(body.fax)) return send(res, resultPage({}, null));

  const filled = fillTime(body.ms);
  if (filled === null) return send(res, problem(400, 'This page is out of date. Please reload the check and send it again.'));
  if (filled < MIN_FILL_MS) return send(res, problem(400, 'That went through too fast. Please go back and press Check again.', true));

  const data = {};
  FIELDS.forEach(([key, , max]) => { data[key] = clean(body[key], max); });

  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email);
  if (!data.business || !data.town || !data.name || !emailOk) return send(res, problem(400, 'Please add your business name, your town, your name and a valid email.', true));
  if (!TYPES.includes(data.type)) return send(res, problem(400, 'Please choose your type of business.', true));
  const junk = [data.business, data.name, data.town].some((v) => LINK.test(v))
    || ['business', 'name', 'town'].some((key) => FOREIGN_SCRIPT.test(data[key]));
  if (junk) return send(res, problem(400, 'Please use English letters and numbers, and no web links in your business, name or town.', true));

  const secret = process.env.TURNSTILE_SECRET;
  if (!secret) {
    console.error('TURNSTILE_SECRET is not set: refusing every check');
    return send(res, problem(500, 'Something went wrong on our end. Please try again soon.'));
  }
  {
    const token = clean(body['cf-turnstile-response']);
    let ok = false;
    try {
      const v = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ secret, response: token }).toString(),
      });
      ok = !!token && v.ok && (await v.json()).success === true;
    } catch (e) {
      console.error('Turnstile check failed', e);
    }
    if (!ok) return send(res, problem(400, 'We could not confirm you are a person. Please go back and try again.', true));
  }

  const engineUrl = process.env.ENGINE_CHECK_URL || 'https://engine.miloe.ai/api/check';
  const engineSecret = process.env.LEADS_INTAKE_SECRET;
  if (engineSecret) {
    try {
      const payload = JSON.stringify(data);
      const ts = String(Date.now());
      const sig = crypto.createHmac('sha256', engineSecret).update(ts + '.' + payload).digest('hex');
      const r = await fetch(engineUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Intake-Timestamp': ts, 'X-Intake-Signature': sig },
        body: payload,
        signal: AbortSignal.timeout(ENGINE_WAIT_MS),
      });
      if (r.ok) return send(res, resultPage(data, await r.json()));
      if (r.status === 422) return send(res, problem(400, 'Please check your answers and try again.', true));
      console.error('Engine check answered', r.status);
    } catch (e) {
      console.error('Engine check failed', e);
    }
  }

  // The engine did not take it: email the owner so the person is not lost, and say the check is busy.
  const key = process.env.RESEND_API_KEY;
  const to = process.env.NOTIFY_TO;
  if (!key || !to) {
    console.error('Check not saved: the engine did not take it and Resend is not set up');
    return send(res, problem(500, 'Something went wrong on our end. Please try again soon.'));
  }
  let emailed = false;
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'Grid Pulse Media <onboarding@resend.dev>',
        to: [to],
        reply_to: data.email,
        subject: 'Free check (engine did not answer): ' + data.business,
        text: FIELDS.map(([k, label]) => label + ': ' + (data[k] || '(blank)')).join('\n\n'),
      }),
    });
    emailed = r.ok;
    if (!r.ok) console.error('Resend error', r.status);
  } catch (e) {
    console.error('Send failed', e);
  }
  if (!emailed) return send(res, problem(502, 'Something went wrong on our end. Please try again soon.'));
  return send(res, resultPage(data, null));
}
