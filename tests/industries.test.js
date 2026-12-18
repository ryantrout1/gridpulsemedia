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
  for (const line of block[1].trim().split('\n')) assert.match(line, /^(?:  )?\.pm( |,)|^@media |^}$/, line);
  assert.doesNotMatch(readFileSync('index.html', 'utf8'), /class="pm"/);
});

test('every agreed item is on the page', () => {
  const t = text(html).toLowerCase();
  const items = [
    "each community's google listing", 'apple maps', 'ai answers', 'a page of its own', 'floor plans', 'pet policy',
    'tour link', 'every review answered', 'after move-in', 'work order', 'renewal', 'check-in', 'facebook and instagram',
    'fair housing', 'chat', 'text back', "firm's site", 'owners looking for a manager', 'linkedin', '90-day plan',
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
  assert.match(html, /<img class="pm-owners-pic" src="https:\/\/images\.unsplash\.com\/photo-/);
});

// Ryan, Dec 18 2026: the hero had no room around it and the steps slid over each other in three columns, because home page
// styles written later in the file won. The page's own styles come last and set both.
test('the page keeps its own spacing and one column of steps, whatever the home page does', () => {
  const css = readFileSync('styles.css', 'utf8');
  const own = css.slice(css.indexOf('/* The property management page'));
  assert.match(own, /\.pm \.hero \{ padding: clamp\(32px/);
  assert.match(own, /\.pm \.familiar\.section \{[^}]*padding: clamp\(56px/);
  assert.match(own, /\.pm #how \.how-steps \{ display: flex; flex-direction: column;/);
  assert.doesNotMatch(css.slice(0, css.length - own.length), /^\.pm /m);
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
