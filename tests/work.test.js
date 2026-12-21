import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { END, START, readItems, stripHtml, withStrip } from '../scripts/build-work.mjs';

// Client posts strip (Miloe plan claude/social-proof-plan.md, Phase 4): the page shows the strip from the engine's
// content/work.json, and nothing when the file is missing, empty, an unknown version or has a bad entry.

const root = mkdtempSync(join(tmpdir(), 'posts-'));
mkdirSync(join(root, 'images/client-posts'), { recursive: true });
const name = (i) => `${'0'.repeat(22)}0${i}`;
for (let i = 1; i <= 7; i++) writeFileSync(join(root, `images/client-posts/${name(i)}.jpg`), 'x');
const item = (i) => ({ image: `/images/client-posts/${name(i)}.jpg`, label: 'Restaurant', channel: 'Instagram', kind: 'Photo', month: 'December 2026', caption: `Taco night ${i} at [business] <b>.` });
const file = (items, version = 1) => JSON.stringify({ version, items });

test('the build puts one card per post between the markers, every word escaped', () => {
  const items = readItems(file([1, 2, 3, 4, 5, 6, 7].map(item)), root);
  assert.equal(items.length, 7);
  const html = stripHtml(items);
  assert.equal((html.match(/<li class="post-card">/g) || []).length, 7);
  assert.match(html, /<h2 id="posts-title">Posts we've made for clients lately<\/h2>/);
  assert.match(html, /Taco night 1 at \[business\] &lt;b&gt;\./);
  assert.ok(!/href="https?:/.test(html), 'no links out');
  const page = withStrip(`a${START}\n${END}b`, html);
  assert.ok(page.startsWith(`a${START}\n<section class="section posts" id="posts"`));
  assert.ok(page.endsWith(`</section>\n${END}b`));
});

test('no file, an empty list, an unknown version or a bad entry shows nothing', () => {
  assert.deepEqual(readItems('', root), []);
  assert.deepEqual(readItems(file([]), root), []);
  assert.deepEqual(readItems(file([item(1)], 2), root), []);
  assert.deepEqual(readItems(file([item(1), { ...item(2), image: 'https://example.com/x.jpg' }]), root), []);
  assert.deepEqual(readItems(file([item(1), { ...item(2), image: `/images/client-posts/${'f'.repeat(24)}.jpg` }]), root), [], 'a picture that is not there');
  assert.deepEqual(readItems(file([{ ...item(1), label: 'Casa — de Leyva' }]), root), []);
  assert.equal(withStrip(`a${START}\nold\n${END}b`, stripHtml([])), `a${START}${END}b`);
});

test('the home page has the markers after the proof section, and the build runs this step', () => {
  const home = readFileSync('index.html', 'utf8');
  const at = home.indexOf(START);
  assert.ok(at > home.indexOf('id="see"') && at < home.indexOf('id="how"'), 'right after the proof section');
  assert.match(readFileSync('vercel.json', 'utf8'), /node scripts\/build-work\.mjs/);
  assert.match(readFileSync('styles.css', 'utf8'), /\.post-card img \{[^}]*aspect-ratio: 4 \/ 5;/);
});
