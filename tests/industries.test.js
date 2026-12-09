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
  assert.match(html, /<h1>Fuller communities\. Better reviews\. More doors\.<\/h1>/);
  const h2s = [...html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].map((m) => text(m[1]));
  assert.deepEqual(h2s, [
    'Sound familiar?',
    'For every community you manage',
    'For your firm',
    'We own apartments too',
    'How it works',
    'What this costs elsewhere',
    'Questions',
    'Spend an hour with us. Leave with a plan for every community.',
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
  assert.deepEqual(hits, []);
});

test('no Grid Pulse Media price is on the page, and every outside price links to the company that publishes it', () => {
  assert.doesNotMatch(html, /\$999|per month/);
  const rest = html.replace(/<td class="who"[\s\S]*?<\/td>/g, '').replace(/<tr class="total">[\s\S]*?<\/tr>/g, '');
  assert.doesNotMatch(rest, /\$/, 'a dollar amount sits outside the vendor cells');
  const cells = [...html.matchAll(/<td class="who" data-label="Who sells it">([\s\S]*?)<\/td>/g)].map((m) => m[1]);
  assert.ok(cells.length >= 3);
  for (const c of cells) {
    for (const li of c.match(/<li>[\s\S]*?<\/li>/g) || []) {
      assert.match(li, /<a href="https:\/\/[^"]+" target="_blank" rel="noopener">/, li);
    }
  }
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
