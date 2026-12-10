import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';

// The sample designs must not carry the look that reads as AI-made (Ryan, Dec 9 2026):
// rounded corners on boxes, frosted glass, and soft gradient blobs. Dots and circles (50%) are fine.
const files = readdirSync('samples').flatMap((d) => ['index.html', 'style.css'].map((f) => `samples/${d}/${f}`)).filter((p) => existsSync(p));

test('no sample rounds a corner past 4px', () => {
  for (const f of files) {
    for (const m of readFileSync(f, 'utf8').matchAll(/border-radius:\s*([^;}!]+)/g)) {
      const v = m[1].trim();
      if (v === '50%') continue;
      const nums = v.split(/\s+/).map((x) => parseFloat(x));
      assert.ok(nums.every((n) => n <= 4), `${f}: border-radius ${v}`);
    }
  }
});

test('no sample uses frosted glass or gradient blobs', () => {
  for (const f of files) {
    const css = readFileSync(f, 'utf8');
    assert.doesNotMatch(css, /backdrop-filter/, `${f}: frosted glass`);
    assert.doesNotMatch(css, /radial-gradient|conic-gradient/, `${f}: gradient blob`);
  }
});

test('the site itself squares its corners; only the drawn phones keep theirs', () => {
  const css = readFileSync('styles.css', 'utf8');
  const devices = /^\s*\.(phone|phone-screen|hp-phone|hp-screen) \{/;
  css.split('\n').forEach((line, i) => {
    if (devices.test(line)) return;
    for (const m of line.matchAll(/border-radius:\s*([^;}!]+)/g)) assert.ok(/^0(px)?$/.test(m[1].trim()), `styles.css line ${i + 1}: border-radius ${m[1].trim()}`);
  });
  assert.doesNotMatch(css, /backdrop-filter/);
});
