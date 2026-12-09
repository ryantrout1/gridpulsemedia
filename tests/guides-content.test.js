// What every guide carries after the content pass (Miloe plan: claude/gpm-compete-citevantage-plan.md, Phase 2, criterion 10):
// a type, 3 or 4 key takeaways, at least 3 questions and an updated date. Six guides compare things side by side, so each has a
// table. The rules that apply to every guide still hold: no dashes, never "no setup fee", and slugs and dates never change.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const DIR = 'content/guides';
const files = readdirSync(DIR).filter((f) => f.endsWith('.md'));
const guides = files.map((f) => {
  const raw = readFileSync(`${DIR}/${f}`, 'utf8').replace(/\r\n/g, '\n');
  const [, front, body] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(raw);
  const meta = {};
  for (const line of front.split('\n')) {
    const kv = /^([A-Za-z0-9]+):\s*(.*)$/.exec(line);
    if (kv) meta[kv[1]] = kv[2];
  }
  const json = (v) => (v && /^["[]/.test(v.trim()) ? JSON.parse(v) : v);
  return { slug: f.replace(/\.md$/, ''), raw, front, body, meta, type: meta.type, updated: json(meta.updated), date: json(meta.date), takeaways: json(meta.takeaways), faqs: json(meta.faqs) };
});

// Guides written for the date first published; a later content pass sets `updated`, never `date`.
const FIRST_DATES = { 'give-every-post-one-job': '2026-10-13', 'make-ai-sound-like-you': '2026-11-18', 'get-more-google-reviews': '2026-10-05' };
const TABLES = ['social-media-posting-frequency', 'what-marketing-really-costs', 'google-listing-vs-website', 'what-to-post-on-your-google-profile', 'photos-that-get-you-found-on-google', 'give-every-post-one-job'];

test('every guide has a known type, an updated date on or after its date, 3 or 4 takeaways and at least 3 questions', async () => {
  const { TYPES } = await import(pathToFileURL(resolve('scripts/guide-config.mjs')).href);
  const types = new Set(TYPES.map((t) => t.id));
  for (const g of guides) {
    assert.ok(types.has(g.type), `${g.slug}: type "${g.type}"`);
    assert.match(String(g.updated), /^\d{4}-\d{2}-\d{2}$/, `${g.slug}: updated`);
    assert.ok(String(g.updated) >= String(g.date), `${g.slug}: updated before date`);
    assert.ok(Array.isArray(g.takeaways) && g.takeaways.length >= 3 && g.takeaways.length <= 4, `${g.slug}: takeaways`);
    for (const t of g.takeaways) assert.ok(typeof t === 'string' && t.length >= 20 && t.length <= 200, `${g.slug}: takeaway "${t}"`);
    assert.ok(Array.isArray(g.faqs) && g.faqs.length >= 3, `${g.slug}: faqs`);
    for (const f of g.faqs) {
      assert.match(f.question, /\?$/, `${g.slug}: "${f.question}" is a question`);
      assert.ok(f.answer.length >= 20, `${g.slug}: answer to "${f.question}"`);
    }
    assert.equal(new Set(g.faqs.map((f) => f.question)).size, g.faqs.length, `${g.slug}: a question twice`);
  }
});

test('a question in the faqs is not also a section heading in the same guide', () => {
  for (const g of guides) {
    const headings = new Set([...g.body.matchAll(/^#{2,3} (.+)$/gm)].map((m) => m[1].trim().toLowerCase()));
    for (const f of g.faqs) assert.ok(!headings.has(f.question.toLowerCase()), `${g.slug}: "${f.question}" is already a heading`);
  }
});

test('the six comparison guides each have a table', () => {
  for (const slug of TABLES) {
    const g = guides.find((x) => x.slug === slug);
    assert.ok(g, slug);
    assert.match(g.body, /^\|.+\|\n\|(?:\s*:?-+:?\s*\|)+\n(?:\|.+\|\n)+/m, `${slug} has a markdown table`);
  }
});

test('the new lines keep the site rules: no dashes, never "no setup fee", and the first dates are unchanged', () => {
  for (const g of guides) {
    assert.doesNotMatch(g.raw, /[‐-―−]/, `${g.slug}: dash`);
    assert.doesNotMatch(g.raw.replace(/\\"/g, '"'), /no setup fee/i, `${g.slug}: no setup fee`);
    assert.doesNotMatch(g.front, /small business marketing service/i, g.slug);
  }
  for (const [slug, date] of Object.entries(FIRST_DATES)) assert.equal(guides.find((g) => g.slug === slug).date, date, slug);
});

// The property management track (Phase 3, criterion 11): one topic, one path of five guides, each with minutes, and every
// guide in it links the Google help page behind any Google rule it states.
const PM = ['property-management-firms-online-study', 'how-property-owners-choose-a-manager-online', 'show-up-when-owners-search-property-management', 'write-an-owner-page', 'get-reviews-from-owners-and-residents', 'one-google-listing-per-community'];
test('the property management topic and the Win more doors path hold the study and the five guides, in order, each with minutes', async () => {
  const { TOPICS, PATHS } = await import(pathToFileURL(resolve('scripts/guide-config.mjs')).href);
  assert.ok(TOPICS.some((t) => t.id === 'property-management' && t.label === 'For property management firms'));
  const path = PATHS.find((p) => p.id === 'win-more-doors');
  assert.deepEqual(path.steps, PM);
  for (const slug of PM) {
    const g = guides.find((x) => x.slug === slug);
    assert.ok(g, slug);
    assert.equal(g.meta.topic, 'property-management', slug);
    assert.match(g.meta.minutes, /^\d+$/, slug);
  }
});

test('a property management guide that states a Google rule links the Google page that says it, and names no firm', () => {
  for (const slug of PM) {
    const g = guides.find((x) => x.slug === slug);
    if (/Google (?:says|'s (?:eligibility rules|review policy|guidelines))/.test(g.body)) assert.match(g.body, /\]\(https:\/\/support\.google\.com\/(?:business|contributionpolicy)\/answer\/\d+\)/, slug);
    assert.doesNotMatch(g.raw, /Ironstone|Fifty One|51 Flats|Tulsa|Buckeye/i, slug);
  }
});

// The study (Phase 5b, criterion 12): a statistics guide whose numbers come from the engine's Studies screen, featured on
// /guides/ with the same share the screen shows for Google posts (37 of 49, rounded down to 75%). It names no firm.
test('the property management study is a statistics guide, featured with its Google post share', async () => {
  const { FEATURED } = await import(pathToFileURL(resolve('scripts/guide-config.mjs')).href);
  const g = guides.find((x) => x.slug === 'property-management-firms-online-study');
  assert.ok(g);
  assert.equal(g.meta.type, 'statistics');
  assert.equal(FEATURED.slug, g.slug);
  assert.equal(FEATURED.stat, '75%');
  assert.match(g.body, /\| No Google post in the last 30 days \| 37 of 49 \| 75% \|/);
  assert.equal(Math.floor((37 / 49) * 100), 75);
  assert.match(g.body, /We do not name any firm/);
});

// Ryan, Dec 9 2026: owners think "nobody's coming in", not "I need SEO". Every study says, for each gap in its table,
// what a customer sees, and opens with the owner's problem rather than the method.
test('every study guide says what a customer sees for each gap in its table', () => {
  const studies = guides.filter((g) => g.meta.type === 'statistics');
  assert.ok(studies.length >= 5);
  for (const g of studies) {
    const rows = (/## What most [^\n]+\n\n\|[^\n]+\n\|[^\n]+\n((?:\|[^\n]+\n)+)/.exec(g.body)?.[1] ?? '').trim().split('\n').filter(Boolean);
    const why = /## Why it matters[^\n]*\n\n((?:- [^\n]+\n?)+)/.exec(g.body)?.[1].trim().split('\n') ?? [];
    assert.ok(rows.length > 0, g.slug);
    assert.equal(why.length, rows.length, g.slug);
    const intro = g.body.split('\n## ')[0].split('\n').filter((l) => l && !l.startsWith('#'))[0];
    assert.match(intro, /\?/, `${g.slug} opens with the owner's problem`);
  }
});
