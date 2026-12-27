// The property management page is a hidden page Ryan sends to firms after a conversation, as "everything we do".
// It must stay out of search, the sitemap and the site's own links, carry no Grid Pulse Media price, and list every
// item agreed on Dec 9 2026 (see claude/pm-industry-page-plan.md in the Marketing project).
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const PAGE = 'industries/property-management/index.html';
let html = '';
let sitemap = '';

before(() => {
  execFileSync('node', ['scripts/build-guides.mjs'], { stdio: 'ignore' });
  sitemap = readFileSync('sitemap.xml', 'utf8');
  html = existsSync(PAGE) ? readFileSync(PAGE, 'utf8') : '';
});

const text = (s) => s.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&rsquo;/g, "'").replace(/\s+/g, ' ').trim();

test('the page exists, has a viewport tag and tells search engines to skip it', () => {
  assert.ok(html, `${PAGE} exists`);
  assert.match(html, /<meta name="viewport" content="width=device-width, initial-scale=1">/);
  assert.match(html, /<meta name="robots" content="noindex">/);
});

test('the sections run in the agreed order', () => {
  const h1 = /<h1>([\s\S]*?)<\/h1>/.exec(html);
  assert.ok(h1, 'the page has a headline');
  assert.equal(text(h1[1]), 'Fuller communities. Better reviews. More doors.');
  const h2s = [...html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].map((m) => text(m[1]));
  // Dec 9 2026: Ryan took "What this costs elsewhere" off this page (no price of ours to set it against).
  assert.deepEqual(h2s, [
    'Sound familiar?',
    'For every community you manage',
    'For your firm',
    'We own apartments too',
    'How it works',
    'Questions',
    'Spend an hour with us. Leave with a plan.',
  ]);
});

test('the sitemap and every other file in the site leave the page out', () => {
  assert.doesNotMatch(sitemap, /industries/);
  const hits = [];
  const skip = new Set(['.git', 'node_modules', 'tests', 'industries']);
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      if (skip.has(name)) continue;
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(html|md|mjs|js|xml|txt|json)$/.test(name) && readFileSync(p, 'utf8').includes('/industries/')) hits.push(p);
    }
  };
  walk('.');
  // Only the property management check's own report links to it (Ryan, Dec 18 2026); that page is never indexed.
  assert.deepEqual(hits, [join('api', 'check.js')]);
});

test('no price of any kind is on the page, ours or a vendor\'s', () => {
  assert.doesNotMatch(text(html), /\$|per month/);
  assert.doesNotMatch(html, /costs elsewhere|class="compare"/);
});

test('the page styles stay scoped to the page, so the home page is unchanged', () => {
  assert.match(html, /<body class="pm">/);
  const css = readFileSync('styles.css', 'utf8');
  const block = /\/\* The property management page[\s\S]*?\*\/\n([\s\S]+)$/.exec(css);
  assert.ok(block, 'the page block is in styles.css');
  for (const line of block[1].trim().split('\n')) assert.match(line, /^(?:  )?\.pm( |,)|^@media |^}$|^\/\* .+ \*\/$/, line);
  assert.doesNotMatch(readFileSync('index.html', 'utf8'), /class="pm"/);
});

test('every agreed item is on the page', () => {
  const t = text(html).toLowerCase();
  const items = [
    "each community's google listing", 'apple maps', 'ai answers', 'a page of its own', 'floor plans', 'pet policy',
    'tour link', 'every review answered', 'after move-in', 'work order', 'renewal', 'check-in', 'facebook and instagram',
    'fair housing', 'chat', 'text back', 'missed calls, handled by text', 'tour link sent', 'complete request', 'water leak', 'on-call person', 'can step in', "firm's site", 'owners looking for a manager', 'linkedin', '90-day plan',
    'weekly note for each community', 'every 90 days', 'we own apartment',
  ];
  for (const i of items) assert.ok(t.includes(i), i);
});

test('the page uses no em or en dashes and names no client', () => {
  assert.doesNotMatch(html, /[‒–—―]/);
  assert.doesNotMatch(html, /Ironstone|51 Flats|Fifty One|Megan|Tulsa/i);
});

// Photos and a sample listing in the hero (Ryan, Dec 9 2026): the made-up Cedar Park Apartments, labeled as a sample.
test('the hero shows a building photo with a labeled sample listing, and the owners block has a photo', () => {
  assert.match(html, /<div class="pm-pic" role="img" aria-label="Sample: a made-up community, Cedar Park Apartments/);
  assert.match(html, /<span class="hp-tag" aria-hidden="true">Sample: a made-up community<\/span>/);
  assert.match(html, /<img src="https:\/\/images\.unsplash\.com\/photo-[^"]+" alt="" width="1100"/);
  // The owners photo is our own property, never named on the page, in the file name or in the alt text (Ryan, Dec 27 2026).
  assert.match(html, /<img class="pm-owners-pic" src="\/images\/our-apartments\.webp" alt="Our apartment buildings from above"/);
  assert.ok(existsSync('images/our-apartments.webp'));
});

// Ryan, Dec 27 2026: the home page hero went dark on Dec 21 and turned the white card's words white on this page. The page now
// uses the home page's parts as they are, and a light card inside the dark hero sets its own text color.
test('the page is built from the home page parts, so it matches it', () => {
  const home = readFileSync('index.html', 'utf8');
  for (const part of ['<link rel="stylesheet" href="/css/scrollcraft.css">', '<header class="site-header glass">', '<a class="m-bar" href="/check/">', '<p class="hero-for">',
    '<div class="wrap hero-grid">', '<div class="ticker"', 
    '<div class="how-pic m-fold">', '<span class="num">5</span>', 'class="m-more"', '<script src="/js/site.js"']) {
    assert.ok(home.includes(part), 'home: ' + part);
    assert.ok(html.includes(part), 'property management: ' + part);
  }
  const css = readFileSync('styles.css', 'utf8');
  const own = css.slice(css.indexOf('/* The property management page'));
  assert.doesNotMatch(own, /^\.pm \.(section|familiar|outcome)\b(?!s)|\.pm #how/m, 'no layout of its own for a home page section');
  assert.doesNotMatch(css.slice(0, css.length - own.length), /^\.pm /m);
});

test('the phone number card sets dark text on its white background', () => {
  assert.match(readFileSync('styles.css', 'utf8'), /\.pm \.pm-ask \{[^}]*background: var\(--surface\); color: var\(--ink\);/);
});

test('the hero shows a renter getting different phone numbers, all of them made up, and says so to a screen reader', () => {
  const ask = /<div class="pm-ask"[\s\S]*?<\/div>/.exec(html)[0];
  const numbers = ask.match(/\(\d{3}\) \d{3}-\d{4}/g);
  assert.equal(new Set(numbers).size, 4);
  for (const n of numbers) assert.match(n, /^\(602\) 555-01\d\d$/);
  assert.match(html, /aria-label="Sample: a made-up community[^"]*five places[^"]*"/);
  assert.equal((ask.match(/<li/g) || []).length, 5);
});

test('the sample label on the hero shows at every width', () => {
  const css = readFileSync('styles.css', 'utf8');
  assert.match(css, /\.pm \.pm-pic \.hp-tag \{ display: block;/);
  assert.doesNotMatch(css, /\.pm \.pm-pic \.hp-tag \{ display: none/);
});

// Dec 27 2026: "Apartments.com" ran into its phone number near 1024 px and on 320 to 360 px phones.
test('a place name and its phone number have room at narrow widths', () => {
  const css = readFileSync('styles.css', 'utf8');
  assert.match(css, /@media \(min-width: 901px\) and \(max-width: 1200px\) \{\n  \.pm \.pm-pic \{ padding-left: 40px; \}\n  \.pm \.pm-ask li \{ grid-template-columns: minmax\(0, 1fr\) auto;/);
  assert.match(css, /@media \(max-width: 380px\) \{[\s\S]*?\.pm \.pm-ask \{ margin: 0;/);
});

// Ryan, Dec 27 2026: this page is phone first, since prospects will open it on a phone.
test('phone first: each service shows its promise, with the details one tap away in its own block', () => {
  const i = html.indexOf('id="communities"');
  const part = html.slice(i, html.indexOf('</section>', i));
  assert.equal((part.match(/<div class="outcome" data-fold>/g) || []).length, 4);
  assert.equal((part.match(/<div class="outcome-cards m-fold">/g) || []).length, 4);
  const labels = [...part.matchAll(/class="m-more" aria-expanded="false" data-more="([^"]+)">([^<]+)</g)];
  assert.equal(labels.length, 4);
  assert.equal(new Set(labels.map((m) => m[1])).size, 4, 'each button says what it opens');
  for (const m of labels) assert.equal(m[1], m[2]);
  assert.match(readFileSync('js/site.js', 'utf8'), /closest\('\[data-fold\], section'\)/);
});

// Ryan, Dec 27 2026: "this does not look good". The headline broke in two on a wide screen, and the one-at-a-time worries
// left a screen of empty green, worse when the window was narrowed.
test('nothing on the page is pinned or waits to appear, and each headline line stays whole', () => {
  assert.doesNotMatch(html, /data-sc-|scrollcraft\.js|ScrollCraft/);
  assert.equal((/<ul class="pm-worries">([\s\S]*?)<\/ul>/.exec(html)[1].match(/<li>/g) || []).length, 3);
  const css = readFileSync('styles.css', 'utf8');
  assert.match(css, /\.pm \.hero h1 span \{ display: block; white-space: nowrap; \}/);
  assert.match(css, /\.pm \.inc-card\.inc-card\.inc-card \{ opacity: 1; animation: none; \}/);
});
