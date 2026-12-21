import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

// The design stories moved off the home page to /designs/ (Ryan, Dec 21 2026, claude/gpm-home-convert-plan.md Phase 2).
const page = readFileSync('designs/index.html', 'utf8');
const home = readFileSync('index.html', 'utf8');

test('/designs/ is its own page with the stories, a headline, the page script and a way to start', () => {
  assert.match(page, /<link rel="canonical" href="https:\/\/www\.gridpulsemedia\.com\/designs\/">/);
  assert.match(page, /<meta name="viewport"/);
  assert.match(page, /<h1 id="design-title">How your website gets designed<\/h1>/);
  assert.match(page, /<p class="dp-access"><b>Built for everyone\.<\/b>/, 'the accessibility line moved with the stories');
  assert.match(page, /<a class="btn" href="\/start\/">Get started<\/a>/);
  assert.doesNotMatch(page, /data-sc-in|data-sc-stagger/, 'nothing waits on the scroll script, which this page does not load');
  assert.doesNotMatch(page, /[\u2012-\u2015]/);
});

test('a link to /designs/#law opens that story, and every home page story link names a tab that exists', () => {
  assert.match(page, /const fromHash = \(\) => \{ const t = document\.getElementById\('dp-tab-' \+ location\.hash\.slice\(1\)\);/);
  assert.match(page, /window\.addEventListener\('hashchange', fromHash\);/);
  const tabs = new Set([...page.matchAll(/id="dp-tab-([a-z]+)"/g)].map((m) => m[1]));
  assert.deepEqual([...tabs].sort(), ['auto', 'law', 'pm', 'pt']);
  const links = [...home.matchAll(/<a class="work-story" href="\/designs\/#([a-z]+)"/g)].map((m) => m[1]);
  assert.equal(links.length, 24);
  for (const l of links) assert.ok(tabs.has(l), l);
  assert.match(home, /<a href="\/designs\/">Read the stories<\/a>/);
});

test('/designs/ is in the sitemap', () => {
  assert.match(readFileSync('scripts/build-guides.mjs', 'utf8'), /const urls = \["\/", "\/check\/", "\/start\/", "\/designs\/",/);
});

test('the design section tells four proposal stories: what they told us, three directions with who each is for and why, where it stands', () => {
  const design = page.slice(page.indexOf('<section class="section design" id="design"'), page.indexOf('</section>', page.indexOf('id="design"')));
  assert.equal((design.match(/role="tab"/g) || []).length, 4);
  const frames = [...design.matchAll(/<iframe data-src="(\/samples\/[a-z-]+\/)"/g)].map((m) => m[1]);
  assert.equal(frames.length, 12);
  frames.forEach((f) => assert.ok(existsSync('.' + f + 'index.html'), f + ' exists'));
  const panels = design.split('class="dp-panel"').slice(1);
  assert.equal(panels.length, 4);
  for (const p of panels) {
    assert.match(p, /<div class="dp-brief"><h3>What they told us<\/h3><p>[^<]{40,}<\/p><\/div>/);
    assert.equal((p.match(/<p class="dp-for"><b>Built for<\/b> [^<]+<\/p>/g) || []).length, 3);
    assert.equal((p.match(/<p class="dp-why"><b>Why it could win<\/b> [^<]+<\/p>/g) || []).length, 3);
    assert.match(p, /<p class="dp-stand"><b>Where it stands:<\/b> Proposed\./);
  }
  assert.doesNotMatch(design, /picked one|built it out together/i, 'never says a proposal was chosen or built');
  assert.doesNotMatch(design, /<a /, 'nothing in the section links to a design');
  assert.doesNotMatch(design, /[—–]/);
  assert.match(design, /Names, people, places and numbers are changed\./);
});

test('direction 1 has color swatches, each tied to a color set the sample defines', () => {
  const home = page;
  const css = readFileSync('samples/oakline-front-desk/style.css', 'utf8');
  const sets = [...home.matchAll(/class="dp-swatch" data-theme="([a-z]+)"/g)].map((m) => m[1]);
  assert.deepEqual(sets.slice(0, 4), ['base', 'red', 'gold', 'blue']);
  const own = readFileSync('samples/oakline-front-desk/index.html', 'utf8');
  for (const t of ['red', 'gold', 'blue']) assert.match(own, new RegExp(`:root\\[data-theme="${t}"\\]`));
  assert.match(home, /Every direction comes in your colors, a few ways/);
});

test('all twelve directions have four color swatches, and every set exists in its sample', () => {
  const home = page;
  const cards = [...home.matchAll(/data-src="\/samples\/([a-z-]+)\/"[\s\S]*?<div class="dp-colors"[^>]*>([\s\S]*?)<\/div>/g)];
  assert.equal(cards.length, 12);
  for (const [, sample, group] of cards) {
    const sets = [...group.matchAll(/data-theme="([a-z]+)"/g)].map((m) => m[1]);
    assert.equal(sets.length, 4, sample);
    const html = readFileSync(`samples/${sample}/index.html`, 'utf8') + (existsSync(`samples/${sample}/style.css`) ? readFileSync(`samples/${sample}/style.css`, 'utf8') : '');
    assert.equal(sets[0], 'base', sample);
    for (const t of sets.slice(1)) assert.match(html, new RegExp(`:root\\[data-theme="${t}"\\]`), `${sample} ${t}`);
  }
});
