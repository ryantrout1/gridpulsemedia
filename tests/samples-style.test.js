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
