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
  ['words', 'What customers search', 60],
  ['rivals', 'Biggest competitors', 120],
];

// The same types as /start (start/index.html and api/start.js). The engine maps each to an industry.
const TYPES = ['Esthetician or spa', 'Hair salon or barber', 'Plumber', 'Electrician', 'HVAC', 'Restaurant or food', 'Retail', 'Property management', 'Professional services', 'Something else'];

const MIN_FILL_MS = 3000;
// The engine allows itself 150 seconds: ChatGPT can take up to two minutes (check v4).
const ENGINE_WAIT_MS = 140000;
const FOREIGN_SCRIPT = /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u;
const LINK = /:\/\/|\bwww\.|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}\/\S*/i;
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const GUIDE_PATH = /^\/guides\/[a-z0-9-]+\/$/;
// The service pages a problem can point to (check v3). Only these are linked; tests/check.test.js checks each exists.
export const SERVICE_PATHS = ['/google-business-profile-management/', '/review-response-service/', '/local-business-website-design/', '/local-seo-for-small-business/', '/instagram-facebook-posting-service/'];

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
    + '<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700..800&amp;family=Source+Sans+3:wght@400;600;700&amp;display=swap" rel="stylesheet">'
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

const count = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v).toLocaleString('en-US') : 'Not shown');
const yesNo = (v) => (v === true ? 'Yes' : v === false ? 'No' : 'Not shown');
const rankWords = (r) => (typeof r === 'number' ? '#' + r : 'Not in top 100');
const rating = (v) => (typeof v === 'number' ? v.toFixed(1) : 'Not shown');
const isPace = (p) => p && typeof p.newIn90 === 'number' && typeof p.replied === 'number' && typeof p.repliedOf === 'number';
const newReviews = (p) => (isPace(p) ? String(p.newIn90) + (p.atLeast ? '+' : '') : 'Not shown');
const answered = (p) => (isPace(p) && p.repliedOf > 0 ? p.replied + ' of ' + p.repliedOf : 'Not shown');

// You and the three nearby businesses from your own Google Maps search, side by side. Stacks on a phone.
function compareTable(check, data) {
  // A competitor they named shows even when it is not in their own search's top 100.
  const rivals = Array.isArray(check.rivals) ? check.rivals.filter((r) => r && typeof r.name === 'string' && (typeof r.rank === 'number' || r.named === true)) : [];
  const named = rivals.some((r) => r.named === true);
  if (!rivals.length) return '';
  const self = check.maps && check.maps.self;
  const listing = check.listing || {};
  const pace = check.pace || null;
  const you = self
    ? { name: 'You', rank: self.rank, rating: self.rating, reviews: self.reviews, pace, photos: self.photos, website: self.website, booking: self.booking }
    : { name: 'You', rank: check.maps ? check.maps.rank : null, rating: listing.rating, reviews: listing.reviews, pace, photos: null, website: listing.website ? true : (check.site ? true : false), booking: null };
  const paced = [check.pace].concat(rivals.map((r) => r.pace)).some(isPace);
  const row = (r, mine) => '<tr' + (mine ? ' class="total"' : '') + '><th scope="row">' + esc(r.name) + (r.named === true ? ' <span class="compare-note">(you named)</span>' : '') + '</th>'
    + '<td data-label="Maps rank">' + esc(rankWords(r.rank) + (r.wider === true ? ' (wider area)' : '')) + '</td>'
    + '<td data-label="Rating">' + esc(rating(r.rating)) + '</td>'
    + '<td data-label="Reviews">' + esc(count(r.reviews)) + '</td>'
    // Seven columns fit the page: with reviews read from Google's queue, its two columns take photos' and booking's place.
    + (paced
      ? '<td data-label="New reviews, 90 days">' + esc(newReviews(r.pace)) + '</td><td data-label="Answered">' + esc(answered(r.pace)) + '</td>'
      : '<td data-label="Photos">' + esc(count(r.photos)) + '</td>')
    + '<td data-label="Website">' + esc(yesNo(r.website)) + '</td>'
    + (paced ? '' : '<td data-label="Online booking">' + esc(yesNo(r.booking)) + '</td>') + '</tr>';
  const term = check.maps && typeof check.maps.term === 'string' ? check.maps.term : '';
  return '<div class="compare check-compare"><h2>' + (named ? 'You and the ' + (isCommunity(check) ? 'communities' : 'businesses') + ' you compete with' : 'You and three nearby') + '</h2>'
    + (term ? '<p class="compare-note">' + (named ? 'The ones you named first, then the rest from your' : 'From your') + ' own Google Maps search for &ldquo;' + esc(term) + '&rdquo;. ' + (named ? 'Other chains' : 'Chains') + ' and directories are left out.</p>' : '')
    + '<div class="table-wrap"><table><caption class="sr">' + esc(data.business || 'Your business') + ' next to three nearby businesses</caption>'
    + '<thead><tr><th scope="col">Business</th><th scope="col">Maps rank</th><th scope="col">Rating</th><th scope="col">Reviews</th>'
    + (paced ? '<th scope="col">New reviews, 90 days</th><th scope="col">Answered</th><th scope="col">Website</th>' : '<th scope="col">Photos</th><th scope="col">Website</th><th scope="col">Online booking</th>') + '</tr></thead>'
    + '<tbody>' + row(you, true) + rivals.slice(0, 3).map((r) => row(r, false)).join('') + '</tbody></table></div></div>';
}

// What the visitor typed, kept in this browser tab so the setup form starts filled in. Never in the address.
// Every < is written as <, so nothing typed can end the script early.
function prefill(data) {
  const keep = { business: data.business, name: data.name, email: data.email, type: data.type, website: data.website };
  const json = JSON.stringify(keep).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, (c) => (c === '\u2028' ? '\\u2028' : '\\u2029'));
  return '<script>try { sessionStorage.setItem("gpm-check", JSON.stringify(' + json + ')); } catch (e) {}</script>';
}

const BOOK = '<div class="check-book"><h2>Want these fixed for you?</h2><p>On a setup call we go through each one and what we would do first. Your answers are already filled in.</p><p><a class="btn" href="/start/">Book a setup call</a></p></div>';

const lines = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x).slice(0, 8) : []);

// A property management check reports on one community, the way a renter sees it (Miloe plan: claude/gpm-pm-check-plan.md).
// Its report is the one place on the site that links to the hidden property management page (Ryan, Dec 18 2026).
const COMMUNITY_PAGE = '/industries/property-management/';
const isCommunity = (check) => !!check && check.kind === 'community';
// What each type's report calls the person looking for them (Miloe plan: claude/gpm-check-by-type-plan.md).
const WHO = { community: 'renter', beauty: 'client', food: 'diner', home: 'customer' };
const whoOf = (check) => (check && Object.hasOwn(WHO, check.kind) ? WHO[check.kind] : 'customer');

// Their first 90 days, from their own problems (the engine's plan). No price on the report (Ryan, Dec 18 2026).
function planBlock(check) {
  const plan = check.plan || {};
  const setup = lines(plan.setup);
  const monthly = lines(plan.monthly);
  if (!setup.length && !monthly.length) return '';
  const list = (title, items) => (items.length ? '<div><h3>' + title + '</h3><ul>' + items.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></div>' : '');
  return '<div class="check-plan"><h2>Your first 90 days with Grid Pulse Media</h2>'
    + '<div class="check-plan-cols">' + list('At setup', setup) + list('Every month', monthly) + '</div>'
    + (isCommunity(check) ? '<p><a href="' + COMMUNITY_PAGE + '">See everything we do for property managers</a></p>' : '') + '</div>';
}

// What the check read, in words: "Google Maps, AI answers, your Google listing and your website".
function sources(check) {
  const parts = [];
  if (check.maps) parts.push('Google Maps');
  if (Array.isArray(check.ai) && check.ai.length) parts.push('AI answers');
  if (check.listing) parts.push('your Google listing');
  if (check.site) parts.push(isCommunity(check) ? 'your community\'s page' : 'your website');
  if (!parts.length) parts.push('public pages');
  return parts.length < 2 ? parts.join('') : parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1];
}

// Short names for each problem, so the cards can be scanned (v3 layout, Ryan Nov 29: "a dump of data, hard to scan").
const TITLES = {
  listing_missing: 'Google listing', maps_rank: 'Google Maps rank', ai: 'AI answers', review_pace: 'New reviews', reviews: 'Total reviews',
  review_replies: 'Answering reviews', google_posts: 'Posts on Google', photos: 'Photos', no_website: 'Website', listing_website: 'Website on your listing',
  review_themes: 'What reviews say', site_speed: 'Speed on a phone', directories: 'Directory listings', map_reach: 'Across town', organic: 'Regular Google results', hours: 'Hours', listing_phone: 'Phone on your listing', https: 'Secure website', phone_ready: 'Website on a phone', site_phone: 'Phone number match', social: 'Instagram and Facebook',
  // v5 (Miloe plan: claude/competitor-gaps-plan.md, Phase 2).
  ai_crawlers: 'AI tools reading your site', ai_markup: 'Business details for AI', instagram_activity: 'Instagram posts', review_score: 'Review score',
  // A trade's report (spas and salons, restaurants, home services).
  trade_page: 'What your website shows', service_searches: 'Your services on Google Maps',
  // A community's report.
  phone_numbers: 'Your phone number', community_page: 'Your community\'s page', renter_sites: 'Sites renters search',
};

function middle(values) {
  const n = values.filter((v) => typeof v === 'number' && Number.isFinite(v)).sort((a, b) => a - b);
  if (!n.length) return null;
  const m = Math.floor(n.length / 2);
  return n.length % 2 ? n[m] : Math.round((n[m - 1] + n[m]) / 2);
}
const paceCount = (p) => (isPace(p) ? String(p.newIn90) + (p.atLeast ? '+' : '') : null);
const rivalsOf = (check) => (Array.isArray(check.rivals) ? check.rivals.filter((r) => r && typeof r.name === 'string') : []);
function leaderOf(check) {
  return rivalsOf(check).filter((r) => isPace(r.pace)).sort((a, b) => b.pace.newIn90 - a.pace.newIn90)[0] || null;
}
function ago(days) {
  if (days < 14) return days + ' days';
  if (days < 60) return Math.round(days / 7) + ' weeks';
  return Math.round(days / 30) + ' months';
}

// The one number that sums up a problem, "3 vs 20+", or null when the check has none to show. Only what the check read.
function statFor(f, check) {
  const listing = check.listing || {};
  const self = (check.maps && check.maps.self) || {};
  const rivals = rivalsOf(check);
  const vs = (a, b) => (typeof a === 'number' && typeof b === 'number' ? count(a) + ' vs ' + count(b) : null);
  switch (f.key) {
    case 'maps_rank': return check.maps ? rankWords(check.maps.rank) : null;
    case 'ai': {
      const ai = Array.isArray(check.ai) ? check.ai : [];
      return ai.length ? ai.filter((a) => a && a.named).length + ' of ' + ai.length + ' name you' : null;
    }
    case 'review_pace': {
      const own = paceCount(check.pace);
      const lead = leaderOf(check);
      return own === null ? null : lead ? own + ' vs ' + paceCount(lead.pace) : own;
    }
    case 'reviews': return vs(listing.reviews, middle(rivals.map((r) => r.reviews)));
    case 'review_replies': return isPace(check.pace) && check.pace.repliedOf ? check.pace.replied + ' of ' + check.pace.repliedOf : null;
    case 'google_posts': {
      const p = check.posts;
      if (!p || typeof p.count !== 'number') return null;
      return p.count === 0 || typeof p.lastDays !== 'number' ? 'None found' : ago(p.lastDays) + ' ago';
    }
    case 'photos': return vs(self.photos, middle(rivals.map((r) => r.photos)));
    case 'no_website': return 'None found';
    case 'directories': {
      const rows = check.directories && Array.isArray(check.directories.listings) ? check.directories.listings : [];
      const off = rows.filter((l) => l && l.state === 'conflict').length;
      return off ? off + ' of ' + rows.length + ' differ' : null;
    }
    case 'phone_numbers': {
      const places = phoneSources(check);
      const all = new Set(places.flatMap((s) => s.numbers));
      return places.length ? all.size + (all.size === 1 ? ' number' : ' numbers') : null;
    }
    case 'renter_sites': {
      const r = check.renterSites;
      return r && Array.isArray(r.found) && Array.isArray(r.notFound) ? r.found.length + ' of ' + (r.found.length + r.notFound.length) + ' found' : null;
    }
    case 'community_page': {
      const shows = check.site && check.site.shows;
      const items = shows && typeof shows === 'object' ? Object.values(shows) : [];
      return items.length ? items.filter((x) => x === true).length + ' of ' + items.length + ' there' : check.site ? null : 'None found';
    }
    case 'trade_page': {
      const offers = check.site && check.site.offers;
      const items = offers && offers.items && typeof offers.items === 'object' ? Object.values(offers.items) : [];
      return items.length ? items.filter((x) => x === true).length + ' of ' + items.length + ' there' : null;
    }
    case 'service_searches': {
      const rows = Array.isArray(check.services) ? check.services : [];
      return rows.length ? 'Top 3 for ' + rows.filter((x) => x && typeof x.rank === 'number' && x.rank <= 3).length + ' of ' + rows.length : null;
    }
    case 'site_speed': {
      const own = check.speed && check.speed.own;
      return own && typeof own.score === 'number' ? own.score + ' of 100' : null;
    }
    case 'review_themes': {
      const t = check.themes && check.themes.own;
      const worst = t && Array.isArray(t.themes) ? t.themes.reduce((m, x) => Math.max(m, x.complaint || 0), 0) : 0;
      return worst ? worst + ' complaints' : null;
    }
    case 'map_reach': return check.grid && typeof check.grid.top3 === 'number' ? check.grid.top3 + ' of ' + check.grid.answered + ' spots' : null;
    case 'organic': return check.organic ? (typeof check.organic.rank === 'number' ? '#' + check.organic.rank : 'Not in top 20') : null;
    case 'ai_crawlers': {
      const blocked = check.site && Array.isArray(check.site.answerBlocked) ? check.site.answerBlocked.length : null;
      return blocked ? blocked + ' blocked' : null;
    }
    case 'ai_markup': {
      const nodes = check.site && Array.isArray(check.site.markup) ? check.site.markup : null;
      if (!nodes) return null;
      if (!nodes.length) return 'Missing';
      if (!nodes.some((n) => n && (n.telephone || n.street))) return 'No phone or address';
      return f.state === 'fix' ? 'Differs' : 'Matches';
    }
    case 'instagram_activity': return check.instagram && typeof check.instagram.posts30 === 'number' ? check.instagram.posts30 + ' in 30 days' : null;
    case 'review_score': return check.reviewScore && typeof check.reviewScore.total === 'number' ? check.reviewScore.total + ' of 100' : null;
    default: return null;
  }
}

// One problem as a card: its name and number, what we found, and what we do about it.
function card(f, check) {
  const title = TITLES[f.key] || 'To fix';
  const stat = statFor(f, check);
  const service = f.service && typeof f.service.path === 'string' && SERVICE_PATHS.includes(f.service.path) && typeof f.service.title === 'string' ? f.service : null;
  const guide = f.guide && typeof f.guide.path === 'string' && GUIDE_PATH.test(f.guide.path) && typeof f.guide.title === 'string' ? f.guide : null;
  return '<li class="cr-card"><div class="cr-card-top"><h3>' + esc(title) + '</h3>' + (stat ? '<span class="cr-stat">' + esc(stat) + '</span>' : '') + '</div>'
    + '<p class="cr-found">' + esc(f.line) + '</p>'
    + (typeof f.does === 'string' && f.does
      ? '<p class="cr-do"><b>What we do:</b> ' + esc(f.does) + (service ? ' <a href="' + esc(service.path) + '">' + esc(service.title) + '</a>' : '') + '</p>'
        + (guide ? '<p class="cr-diy">Fix it yourself: <a href="' + esc(guide.path) + '">' + esc(guide.title) + '</a></p>' : '')
      : guide ? '<p class="cr-do"><a href="' + esc(guide.path) + '">How to fix it: ' + esc(guide.title) + '</a></p>' : '')
    + '</li>';
}

// What people near them search, by how many a month (v4): their own search first, then the related ones.
function wordsBlock(check) {
  const s = check.search;
  if (!s || typeof s.term !== 'string') return '';
  const related = Array.isArray(s.related) ? s.related.filter((r) => r && typeof r.term === 'string' && typeof r.monthly === 'number').slice(0, 5) : [];
  if (!related.length) return '';
  const row = (term, n) => '<li><span class="cr-wnum">' + esc(count(n)) + '</span><span>' + esc(term) + '</span></li>';
  return '<div class="cr-words"><h2>What ' + (isCommunity(check) ? 'renters' : 'people') + ' near you search</h2><p class="compare-note">Searches a month in ' + esc(s.where || '') + ', from Google.</p><ul>'
    + (typeof s.monthly === 'number' && s.monthly > 0 ? row(s.term + ' (and near me)', s.monthly) : '')
    + related.map((r) => row(r.term, r.monthly)).join('') + '</ul></div>';
}

// The heat map: their rank from each of 25 spots around town, green in the top 3 (v4).
function mapBlock(check) {
  const g = check.grid;
  if (!g || !Array.isArray(g.spots) || g.size !== 5 || g.spots.length !== 25 || !check.maps) return '';
  const cls = (r) => (typeof r !== 'number' ? 'is-none' : r <= 3 ? 'is-top' : r <= 10 ? 'is-mid' : 'is-low');
  const cells = g.spots.slice().sort((a, b) => a.row - b.row || a.col - b.col)
    // A spot whose search failed is left blank, never shown as a miss (engine check/reach.ts marks it).
    .map((s) => s.failed === true ? '<span class="cr-cell is-blank"></span>' : '<span class="cr-cell ' + cls(s.rank) + '">' + esc(typeof s.rank === 'number' ? '#' + s.rank : 'None') + '</span>').join('');
  const miles = Math.round((g.radiusKm || 6) * 0.621);
  const who = whoOf(check);
  const ranks = g.spots.map((s) => s.rank).filter((r) => typeof r === 'number');
  // A spot that did not answer is never counted against them.
  const unseen = Math.max(0, g.answered - ranks.length);
  const spots = (n) => n + (n === 1 ? ' spot' : ' spots');
  const key = (c, label, words) => '<li><span class="cr-cell ' + c + '" aria-hidden="true">' + label + '</span><span>' + words + '</span></li>';
  // The boxes are a zoomed-out search and the rank up top a close one, so the middle box can say something else.
  const middleRank = (g.spots.find((s) => s.row === 2 && s.col === 2) || {}).rank;
  const close = g.atListing === true && typeof check.maps.rank === 'number' && middleRank !== check.maps.rank
    ? '<p>This is the zoomed-out view, where you are up against the whole area. Zoomed in close to you, you are #' + esc(check.maps.rank) + '.</p>' : '';
  // Said in plain words for an owner who has never seen one (Ryan, Dec 18 2026).
  return '<div class="cr-map"><h2>Where you show up across town</h2>'
    + '<p>Google Maps shows a different list depending on where a person is standing. So we searched &ldquo;' + esc(check.maps.term) + '&rdquo; from 25 places around you, about ' + esc(miles) + ' miles out in each direction.</p>'
    + '<p>Think of the boxes as a map, with north at the top' + (g.atListing === true ? ' and you in the middle' : '') + '. Each box is one place a ' + who + ' could be. The number is how far down the list you are there.</p>'
    + close
    + '<p class="cr-sum"><b>You are near the top in ' + esc(g.top3) + ' of the ' + esc(g.answered) + ' spots.' + (unseen ? ' In ' + esc(spots(unseen)) + ', a ' + who + ' never sees you at all.' : '') + '</b></p>'
    + '<div class="cr-grid" role="img" aria-label="' + esc('Top 3 in ' + g.top3 + ' of ' + g.answered + ' spots') + '">' + cells + '</div>'
    + '<ul class="cr-key">'
    + key('is-top', '#1', '<b>#1 to #3.</b> Seen first. Most people pick from these.')
    + key('is-mid', '#4', '<b>#4 to #10.</b> They have to scroll to find you.')
    + key('is-low', '#11', '<b>#11 and lower.</b> Few people look this far down.')
    + key('is-none', 'None', '<b>None.</b> You are not in the first 100, so they never see you.')
    + (g.spots.some((s) => s.failed === true) ? key('is-blank', '', '<b>Blank.</b> Our search from there did not come back, so we left it out.') : '')
    + '</ul></div>';
}

// What each AI said when a stranger asked for the best one in town (v4): named them, or who it named instead.
const AI_LABELS = { google_ai_mode: "Google's AI", claude: 'Claude', chatgpt: 'ChatGPT', perplexity: 'Perplexity' };
function aiBlock(check) {
  const ai = Array.isArray(check.ai) ? check.ai.filter((a) => a && AI_LABELS[a.engine]) : [];
  if (!ai.length || !check.search) return '';
  // A community is asked about the way its renters ask; the engine sends that question word for word (aiAsked).
  const asked = typeof check.aiAsked === 'string' && check.aiAsked
    ? '&quot;' + esc(check.aiAsked) + '&quot;, the way a renter would'
    : 'the best ' + esc(check.search.term) + ' in ' + esc(check.search.where || '') + ', the way a stranger would';
  const row = (a) => '<li class="' + (a.named ? 'is-good' : 'is-bad') + '"><b>' + esc(AI_LABELS[a.engine]) + '</b><span>'
    + (a.named ? 'Named you' : 'Did not name you' + (Array.isArray(a.others) && a.others.length ? '. Named ' + esc(a.others.slice(0, 3).join(', ')) : '')) + '</span></li>';
  return '<div class="cr-ai"><h2>What AI answers say</h2><p>Some people now ask an AI tool instead of searching Google. We asked each one for ' + asked + '. When it does not name you, that person does not hear about you.</p><ul>' + ai.map(row).join('') + '</ul></div>';
}

// What their newest reviews praise and complain about, counted by theme (v4); no reviewer is named or quoted.
function themesBlock(check) {
  const t = check.themes && check.themes.own;
  const rows = t && Array.isArray(t.themes) ? t.themes.filter((x) => x && typeof x.theme === 'string') : [];
  if (!rows.length) return '';
  const row = (x) => '<li><b>' + esc(x.theme) + '</b><span>' + esc(count(x.praise)) + ' praise' + (x.complaint ? ', ' + esc(count(x.complaint)) + (x.complaint === 1 ? ' complaint' : ' complaints') : '') + '</span></li>';
  return '<div class="cr-ai cr-themes"><h2>What your reviews say</h2><p class="compare-note">From your newest ' + esc(count(t.read)) + ' Google reviews, sorted by what each one is about.</p><ul>' + rows.map(row).join('') + '</ul></div>';
}

// Speed on a phone, theirs first, then the nearby businesses tested (v4); scores and seconds only.
function speedBlock(check) {
  const sp = check.speed;
  if (!sp || !sp.own || typeof sp.own.score !== 'number') return '';
  const secs = (ms) => (typeof ms === 'number' ? ', ' + (ms / 1000).toFixed(1) + ' seconds to show' : '');
  const best = Math.max(0, ...(Array.isArray(sp.rivals) ? sp.rivals : []).map((r) => r.score || 0));
  const row = (name, x, mine) => '<li class="' + (mine ? (x.score >= 50 && best - x.score < 20 ? 'is-good' : 'is-bad') : '') + '"><b>' + esc(name) + '</b><span>' + esc(String(x.score)) + ' of 100' + secs(x.lcpMs) + '</span></li>';
  const rows = [row('Your website', sp.own, true), ...(Array.isArray(sp.rivals) ? sp.rivals.filter((r) => r && typeof r.score === 'number').map((r) => row(r.name, r, false)) : [])];
  return '<div class="cr-ai cr-speed"><h2>Speed on a phone</h2><p class="compare-note">Google\'s speed test on each home page, the way a phone loads it.</p><ul>' + rows.join('') + '</ul></div>';
}

// Each directory listing found and whether it matches the Google listing (v4).
function directoriesBlock(check) {
  const d = check.directories || {};
  const rows = Array.isArray(d.listings) ? d.listings.filter((l) => l && typeof l.directory === 'string') : [];
  if (!rows.length) return '';
  const stars = (l) => (typeof l.rating === 'number' && typeof l.reviews === 'number' ? l.rating.toFixed(1) + ' stars from ' + count(l.reviews) + (l.reviews === 1 ? ' review' : ' reviews') + '. ' : '');
  const words = (l) => stars(l) + (l.state === 'conflict' && Array.isArray(l.differs) && l.differs.length ? 'Different ' + l.differs.map(String).join(', ') : l.state === 'matches' ? 'Matches your Google listing' : 'Shows no phone or street to compare');
  const row = (l) => '<li class="' + (l.state === 'conflict' ? 'is-bad' : l.state === 'matches' ? 'is-good' : '') + '"><b>' + esc(l.directory) + '</b><span>' + esc(words(l)) + '</span></li>';
  // A trade's own sites the search did not turn up: said that way, never as "you are not on it".
  const missing = (Array.isArray(d.notFound) ? d.notFound : []).filter((n) => typeof n === 'string').map((n) => '<li><b>' + esc(n) + '</b><span>Our search did not turn it up</span></li>').join('');
  return '<div class="cr-ai cr-dirs"><h2>Your directory listings</h2><p class="compare-note">The listings a web search found for you, next to your Google listing.</p><ul>' + rows.map(row).join('') + missing + '</ul></div>';
}

const phoneWords = (d) => '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6);
function phoneSources(check) {
  const rows = check.phoneNumbers && Array.isArray(check.phoneNumbers.sources) ? check.phoneNumbers.sources : [];
  return rows.filter((s) => s && typeof s.source === 'string' && Array.isArray(s.numbers)).map((s) => ({ source: s.source, numbers: s.numbers.filter((n) => /^\d{10}$/.test(n)) })).filter((s) => s.numbers.length);
}
// The phone number a renter gets from each place they would look, marked when it is not the Google listing's.
function phonesBlock(check) {
  const rows = phoneSources(check);
  if (rows.length < 2) return '';
  const listed = check.phoneNumbers.listed;
  const row = (s) => '<li class="' + (!listed ? '' : s.numbers.includes(listed) ? 'is-good' : 'is-bad') + '"><b>' + esc(s.source) + '</b><span>' + esc(s.numbers.map(phoneWords).join(' or ')) + '</span></li>';
  return '<div class="cr-ai cr-phones"><h2>The phone number renters get</h2><p>These are the places a renter looks for a number to call. They should all show the same one.' + (listed ? ' The red ones do not match your Google listing.' : '') + ' Call each one to hear what a renter hears.</p><ul>' + rows.map(row).join('') + '</ul></div>';
}

// The sites renters search, in place of directories: the rating there, and what differs from the Google listing.
function renterSitesBlock(check) {
  const r = check.renterSites;
  const found = r && Array.isArray(r.found) ? r.found.filter((f) => f && typeof f.site === 'string') : [];
  if (!found.length) return '';
  const words = (f) => [
    typeof f.rating === 'number' && typeof f.reviews === 'number' ? f.rating.toFixed(1) + ' stars from ' + count(f.reviews) + (f.reviews === 1 ? ' review' : ' reviews') : 'No renter rating shown',
    Array.isArray(f.differs) && f.differs.length ? 'different ' + f.differs.map(String).join(' and ') + (f.differs.includes('address') && typeof f.address === 'string' ? ': ' + f.address : '') : '',
  ].filter(Boolean).join(', ');
  const row = (f) => '<li class="' + (Array.isArray(f.differs) && f.differs.length ? 'is-bad' : '') + '"><b>' + esc(f.site) + '</b><span>' + esc(words(f)) + '</span></li>';
  const missing = (Array.isArray(r.notFound) ? r.notFound : []).map((n) => '<li><b>' + esc(n) + '</b><span>Our search did not turn it up</span></li>').join('');
  return '<div class="cr-ai cr-dirs"><h2>The sites renters search</h2><p class="compare-note">What a web search found for your community, next to your Google listing.</p><ul>' + found.map(row).join('') + missing + '</ul></div>';
}

// The rank is one search, and Google's order moves between searches (the engine's own scans, under an hour apart).
const MOVES = "Google's order changes through the day, so your Maps rank can move a spot or two from one search to the next.";
const movesLine = (check) => (check.maps && typeof check.maps.rank === 'number' ? '<p class="cr-moves">' + esc(MOVES) + '</p>' : '');

// The numbers at the top: where they rank, how many search, new reviews, AI answers. Each colored by its finding.
function tiles(check, findings) {
  const stateOf = (key) => {
    const f = findings.find((x) => x.key === key);
    return f ? (f.state === 'fix' ? ' is-bad' : f.state === 'good' ? ' is-good' : '') : '';
  };
  const out = [];
  const tile = (num, label, cls) => '<li class="cr-tile' + cls + '"><span class="cr-num">' + esc(num) + '</span><span class="cr-label">' + label + '</span></li>';
  if (check.maps && typeof check.maps.term === 'string') out.push(tile(rankWords(check.maps.rank), 'on Google Maps for &ldquo;' + esc(check.maps.term) + '&rdquo;', stateOf('maps_rank')));
  const s = check.search;
  if (s && typeof s.monthly === 'number' && s.monthly > 0) out.push(tile(count(s.monthly), 'searches a month in ' + esc(s.where || ''), ''));
  const own = paceCount(check.pace);
  if (own !== null) {
    const lead = leaderOf(check);
    out.push(tile(own, 'new reviews in 90 days' + (lead ? ' (' + esc(lead.name) + ': ' + esc(paceCount(lead.pace)) + ')' : ''), stateOf('review_pace')));
  }
  const g = check.grid;
  if (g && typeof g.top3 === 'number' && typeof g.answered === 'number' && g.answered > 0) out.push(tile(g.top3 + ' of ' + g.answered, 'spots around town where you are top 3', stateOf('map_reach')));
  const ai = Array.isArray(check.ai) ? check.ai : [];
  if (ai.length) out.push(tile(ai.filter((a) => a && a.named).length + ' of ' + ai.length, 'AI answers name you', stateOf('ai')));
  return out.length ? '<ul class="cr-tiles">' + out.join('') + '</ul>' : '';
}

// Past a visitor's or an email's free checks (engine limits: 2 a day and 5 a month per visitor, 3 a month per email).
const LIMITED = '<div class="start-intro"><h1>You have used your free checks for now</h1>'
  + '<p class="lede">The free check runs a couple of times a day and a few times a month for each person. Want us to go through it with you? Book a setup call and we will start from what the check found.</p></div>' + BOOK;

// The visitor, as a hash of their internet address with the intake secret, so the engine can count checks per
// visitor without ever seeing or storing the address. Vercel sets x-real-ip and x-forwarded-for.
export function visitorOf(headers, secret) {
  const h = headers || {};
  const forwarded = clean(h['x-forwarded-for'], 200).split(',')[0];
  const ip = clean(h['x-real-ip'], 100) || clean(forwarded, 100);
  if (!ip || !secret) return '';
  return crypto.createHmac('sha256', secret).update('visitor:' + ip).digest('hex');
}

// The results as a PDF (Miloe plan: claude/gpm-check-pdf-plan.md, Phase 2). The engine draws it and sends it with the
// check as base64; the page offers it as a download and the same file goes to the visitor by email through Resend.
const PDF_MAX = 3 * 1024 * 1024;
export const EMAIL_FROM = 'Grid Pulse Media <check@gridpulsemedia.com>';
export const EMAIL_REPLY_TO = 'ryan@gridpulsemedia.com';

function pdfOf(answer) {
  const pdf = answer && typeof answer.pdf === 'string' ? answer.pdf : '';
  return pdf && pdf.length < PDF_MAX && /^[A-Za-z0-9+/]+={0,2}$/.test(pdf) ? pdf : '';
}

// The same file name the engine gives it: letters, digits and dashes ("CCP-Housing-free-check.pdf").
export function pdfName(business) {
  const base = String(business || '').normalize('NFKD').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  return (base || 'Your') + '-free-check.pdf';
}

// One try. A failed send is logged and never blocks the results page.
export async function emailResults(data, answer) {
  const pdf = pdfOf(answer);
  const key = process.env.RESEND_API_KEY;
  if (!key) console.error('Results email not sent: RESEND_API_KEY is not set');
  if (!pdf || !key) return false;
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: EMAIL_FROM,
        to: [data.email],
        reply_to: EMAIL_REPLY_TO,
        subject: 'Your free online check: ' + data.business,
        text: 'Hi ' + (data.name || 'there') + ',\n\nYour free online check for ' + data.business + ' is attached as a PDF. Each problem in it links to a free guide to fix it yourself.\n\n'
          + 'Want us to do it for you? Start here: https://www.gridpulsemedia.com/start/\n\nGrid Pulse Media',
        attachments: [{ filename: pdfName(data.business), content: pdf }],
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) console.error('Results email not sent', r.status);
    return r.ok;
  } catch (e) {
    console.error('Results email failed', e);
    return false;
  }
}

function pdfBlock(data, answer, emailed) {
  const pdf = pdfOf(answer);
  if (!pdf) return '';
  return '<p class="cr-pdf"><a class="btn btn-line" download="' + esc(pdfName(data.business)) + '" href="data:application/pdf;base64,' + pdf + '">Download your results (PDF)</a></p>'
    + (emailed ? '<p class="compare-note">We also emailed a copy to ' + esc(data.email) + '.</p>' : '');
}

export function resultPage(data, answer, emailed = false) {
  if (answer && answer.limited === true) return { status: 200, html: shell('Free online check', LIMITED, prefill(data)) };
  const check = answer && answer.check;
  if (!check || !Array.isArray(check.findings)) {
    const inner = '<div class="start-intro"><h1>The check is busy right now</h1>'
      + '<p class="lede">We saved your details. Please try again in a few hours, or book a setup call and we will go through it together.</p></div>' + BOOK;
    return { status: 200, html: shell('Free online check', inner, prefill(data)) };
  }
  const findings = check.findings.filter((f) => f && typeof f.line === 'string');
  const fix = findings.filter((f) => f.state === 'fix');
  const notes = findings.filter((f) => f.state === 'not_checked');
  const headline = typeof check.headline === 'string' && check.headline ? check.headline : 'Your free online check';
  const sub = typeof check.sub === 'string' && check.sub ? '<p class="lede">' + esc(check.sub) + '</p>' : '';
  const read = '<p class="compare-note">What we found for ' + esc(data.business) + ' in ' + esc(data.town) + ', from ' + esc(sources(check)) + '.</p>';
  const inner = '<div class="start-intro cr-head"><h1>' + esc(headline) + '</h1>' + sub + tiles(check, findings) + movesLine(check) + read
    + '<p><a class="btn" href="/start/">Book a setup call</a></p>' + pdfBlock(data, answer, emailed) + '</div>'
    + '<div class="cr-fix">'
    + (fix.length
      ? '<h2>' + (fix.length === 1 ? '1 thing to fix' : fix.length + ' things to fix') + ', and what we do about each</h2><ul class="cr-cards">' + fix.map((f) => card(f, check)).join('') + '</ul>'
      : '<p>Nothing big. You show up well where ' + whoOf(check) + 's look.</p>')
    + (notes.length ? '<p class="compare-note">' + notes.map((f) => esc(f.line)).join(' ') + '</p>' : '')
    + '</div>'
    + phonesBlock(check)
    + mapBlock(check)
    + aiBlock(check)
    + themesBlock(check)
    + speedBlock(check)
    + directoriesBlock(check)
    + renterSitesBlock(check)
    + wordsBlock(check)
    + compareTable(check, data)
    + planBlock(check)
    + BOOK;
  return { status: 200, html: shell(headline, inner, prefill(data)) };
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
  const junk = [data.business, data.name, data.town, data.words, data.rivals].some((v) => LINK.test(v))
    || ['business', 'name', 'town', 'words', 'rivals'].some((key) => FOREIGN_SCRIPT.test(data[key]));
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
      const visitor = visitorOf(req.headers, engineSecret);
      const payload = JSON.stringify(visitor ? { ...data, visitor } : data);
      const ts = String(Date.now());
      const sig = crypto.createHmac('sha256', engineSecret).update(ts + '.' + payload).digest('hex');
      const r = await fetch(engineUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Intake-Timestamp': ts, 'X-Intake-Signature': sig },
        body: payload,
        signal: AbortSignal.timeout(ENGINE_WAIT_MS),
      });
      if (r.ok) {
        const answer = await r.json();
        const emailed = answer && answer.check ? await emailResults(data, answer) : false;
        return send(res, resultPage(data, answer, emailed));
      }
      if (r.status === 422) return send(res, problem(400, 'Please check your answers and try again.', true));
      console.error('Engine check answered', r.status);
    } catch (e) {
      console.error('Engine check failed', e);
    }
  }

  // The engine did not take it: email the owner so the person is not lost, and say the check is busy.
  const key = process.env.RESEND_API_KEY;
  const to = process.env.NOTIFY_TO || EMAIL_REPLY_TO;
  if (!key) {
    console.error('Check not saved: the engine did not take it and Resend is not set up');
    return send(res, problem(500, 'Something went wrong on our end. Please try again soon.'));
  }
  let emailed = false;
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: EMAIL_FROM,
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
