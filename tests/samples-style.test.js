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

// Design stories plan (Ryan, Dec 10 2026, claude/design-stories-plan.md): the twelve directions must not read as one template.
const samples = readdirSync('samples');
const src = (d) => ['index.html', 'style.css'].map((f) => `samples/${d}/${f}`).filter((p) => existsSync(p)).map((p) => readFileSync(p, 'utf8')).join('\n');
const hex = (h) => { h = h.replace('#', ''); if (h.length === 3) h = [...h].map((c) => c + c).join(''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); };
const lum = (c) => { const [r, g, b] = c.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const hsl = ([r, g, b]) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn; if (!d) return [0, 0, l]; const s = d / (1 - Math.abs(2 * l - 1)); let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; if (h < 0) h += 360; return [h, s, l]; };

test('each sample loads its own fonts, never one another sample uses', () => {
  const seen = {};
  for (const d of samples) {
    const fams = new Set([...src(d).matchAll(/family=([A-Za-z+]+)/g)].map((m) => m[1].replace(/\+/g, ' ')));
    for (const f of fams) { assert.ok(!seen[f], `${f} is in both ${seen[f]} and ${d}`); seen[f] = d; }
  }
});

test('only one sample is a dark page with a red or orange accent', () => {
  const warmDark = samples.filter((d) => {
    const s = src(d);
    // Later rules win, so each color is its last definition in the file.
    const vars = {};
    for (const m of s.matchAll(/(--[a-z0-9-]+):\s*(#[0-9a-fA-F]{3,6})\b/g)) vars[m[1]] = m[2];
    const bg = (s.match(/body ?\{[^}]*?background(?:-color)?:\s*([^;}]+)/) || [])[1] || '';
    const v = bg.match(/var\((--[a-z-]+)\)/);
    const val = v ? vars[v[1]] : bg.trim();
    if (!val || !/^#/.test(val) || lum(hex(val)) > 0.05) return false;
    return Object.values(vars).filter((x) => x.length === 7).map((x) => hsl(hex(x))).some(([h, sat, l]) => (h < 35 || h > 345) && sat > 0.7 && l > 0.4 && l < 0.65);
  });
  assert.ok(warmDark.length <= 1, `dark and red or orange: ${warmDark.join(', ')}`);
});

test('the powersports samples carry nothing of the real business', () => {
  for (const d of samples.filter((x) => x.startsWith('ridgeback'))) assert.doesNotMatch(src(d), /Powersports? Enhancements|\bPSE\b|Buckeye|Arizona|\bAZ\b|Nash|RideNow/i, d);
});
