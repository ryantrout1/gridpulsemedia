import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Phone layout guards. A browser audit at 320 to 430 px wide found the cost table cut off, the header wrapping,
// the page links hidden, and a section wider than a 320 px screen. These checks keep those fixed.
const css = readFileSync('styles.css', 'utf8');
const home = readFileSync('index.html', 'utf8');

test('every page template has a viewport meta tag', () => {
  for (const f of ['index.html', 'start/index.html', 'start/thanks/index.html', 'scripts/build-guides.mjs']) {
    assert.match(readFileSync(f, 'utf8'), /<meta name="viewport" content="width=device-width, initial-scale=1">/, f);
  }
});

test('the cost table stacks on phones instead of scrolling sideways, and every cell has a label', () => {
  assert.doesNotMatch(css, /\.compare table \{ min-width: 560px; \}/);
  assert.match(css, /@media \(max-width: 640px\) \{[^@]*\.compare td::before \{ content: attr\(data-label\)/);
  const cells = [...home.matchAll(/<tr[^>]*><th scope="row">[^<]*<\/th>(<td[^>]*>)[\s\S]*?<\/td>(<td[^>]*>)/g)];
  assert.equal(cells.length, 8);
  for (const [, a, b] of cells) {
    assert.equal(a, '<td class="who" data-label="Lowest price">');
    assert.match(b, /^<td( class="us")? data-label="With us">$/);
  }
});

test('the header keeps the page links on phones instead of hiding them', () => {
  assert.doesNotMatch(css, /\.nav a:not\(\.btn\) \{ display: none; \}/);
  assert.match(css, /@media \(max-width: 820px\) \{[^@]*\.nav \{ display: contents; \}/);
});

test('tap targets on phones are at least 44 px', () => {
  assert.match(css, /\.site-footer a \{[^}]*min-height: 44px/);
});

test('the search box, the chips and the clear button are at least 44 px tall, and the search text is at least 16 px so phones do not zoom', () => {
  assert.match(css, /\.chip \{[^}]*min-height: 44px/);
  assert.match(css, /\.finder-input \{[^}]*min-height: 44px/);
  assert.match(css, /\.finder-input \{[^}]*font-size: (1[6-9]|[2-9]\d)px/);
  assert.match(css, /\.finder-clear \{[^}]*min-height: 44px/);
});

test('the step line and the Previous and Next links on a guide in a path are at least 44 px tall', () => {
  assert.match(css, /\.guide-path a \{[^}]*min-height: 44px/);
  assert.match(css, /\.guide-path-nav a \{[^}]*min-height: 44px/);
});

test('cards, sections and controls the page script hides stay hidden (their display rules must not beat the hidden attribute)', () => {
  for (const sel of ['.guide-finder', '.guide-card', '.topic', '.topics', '.start-here', '.finder-clear', '.copy-btn']) {
    const re = new RegExp(sel.replace('.', '\\.') + '\\[hidden\\][^{]*\\{[^}]*display: none');
    assert.match(css, re, sel);
  }
});

test('the chips wrap on a phone instead of running off the side, and nothing in the controls has a fixed width', () => {
  assert.match(css, /\.finder-chips \{[^}]*flex-wrap: wrap/);
  assert.doesNotMatch(css, /\.(chip|finder-input|guide-finder|finder-chips)\s*\{[^}]*[^-]width: \d+px/);
});

// A table written in a guide sits in a box that scrolls on its own (scripts/guide-page.mjs wraps it), so a 320 px phone
// never scrolls the whole page sideways. The links in On this page are tap sized too.
test('guide tables scroll inside their own box, and On this page links are at least 44 px tall', () => {
  assert.match(css, /\.table-wrap \{ overflow-x: auto; \}/);
  assert.match(css, /\.guide-table \{ max-width: 100%;/);
  assert.match(readFileSync('scripts/guide-page.mjs', 'utf8'), /<div class="table-wrap guide-table"><table>\$1<\/table><\/div>/);
  assert.match(css, /\.guide-toc a \{[^}]*min-height: 44px/);
});

// Code to copy in a guide (Dec 9 2026, the structured data guide): a pre block scrolls inside its own box on a phone.
test('a code block in a guide scrolls inside its box instead of widening the page', () => {
  const css = readFileSync('styles.css', 'utf8');
  assert.match(css, /\.guide-body pre \{ max-width: 100%; overflow-x: auto;/);
});

test('a wide guide table scrolls in its own box on a phone, so the page never scrolls sideways', () => {
  assert.match(css, /@media \(max-width: 760px\) \{ \.table-wrap\.guide-table \{ overflow-x: auto;/);
});

test('a written-out web address in a link wraps on a narrow phone', () => {
  assert.match(css, /p a, li a, dd a \{ overflow-wrap: anywhere; \}/);
});
