import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The home page leads with the outcome (Ryan, Nov 29 2026, Miloe plan claude/gpm-home-outcomes-plan.md).
const home = readFileSync('index.html', 'utf8');
const css = readFileSync('styles.css', 'utf8');
const text = (html) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const at = (needle) => {
  const i = home.indexOf(needle);
  assert.ok(i >= 0, needle + ' is on the page');
  return i;
};
const section = (open) => {
  const start = at(open);
  return home.slice(start, home.indexOf('</section>', start));
};

test('the hero is one message: the outcome headline, the why line under it, no rotating slides', () => {
  const hero = section('<section class="hero"');
  assert.equal((hero.match(/class="hero-grid hero-slide is-active"/g) || []).length, 1);
  assert.doesNotMatch(home, /data-slide|hero-dot|aria-roledescription="carousel"|\[data-slide\]/);
  assert.match(hero, /<h1>More calls, more bookings, fuller slow days\.<\/h1>/);
  assert.match(hero, /<p class="lede">Good businesses shouldn't disappear because marketing is hard\. Tell us which one you want most, and we build your website, Google profile and posts around it\.<\/p>/);
  assert.deepEqual([...hero.matchAll(/<span class="goal[^"]*">([^<]*)<\/span>/g)].map((m) => m[1]), ['More calls', 'More bookings', 'Fuller slow days', 'More foot traffic']);
  assert.match(css, /\.js \.hero-slide\.is-active \.hero-copy > \*/, 'the entrance animation still has its hook');
  assert.doesNotMatch(css, /\.hero-dots?\b/, 'no rules left for the dots');
});

test('Sound familiar comes right after the hero, then How it works, pricing, questions and the close', () => {
  const order = ['<section class="hero"', '<section class="section familiar"', 'id="how"', 'id="pricing"', 'id="faq"', 'id="book"'].map(at);
  assert.deepEqual([...order].sort((a, b) => a - b), order);
});

test('How it works holds the sample day and the sample weekly note, check marks drawn', () => {
  const how = section('<section class="section" id="how"');
  const samples = /<div class="how-samples">([\s\S]*)<\/div>\s*<\/div>\s*$/.exec(how);
  assert.ok(samples, 'the samples sit inside How it works, after the steps');
  assert.ok(how.indexOf('class="how-samples"') > how.lastIndexOf('class="step"'));
  const s = samples[1];
  assert.match(s, /<h3>You're busy running the business\. We handle the marketing\.<\/h3>/);
  assert.match(s, /<h3>You'll always know what you paid for\.<\/h3>/);
  const lanes = [...s.matchAll(/<div class="lane"><span class="lane-you">([^<]*)<\/span><span class="lane-us"><svg[\s\S]*?<\/svg> ([^<]*)<\/span><\/div>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(lanes, [
    ['Open up and serve customers', "Today's post went out"],
    ['Lunch rush', 'A comment answered'],
    ['Close up and go home', 'Hours match everywhere'],
  ]);
  const rows = [...s.matchAll(/<li><span>([^<]*)<\/span><i><\/i><b>([^<]*)<\/b><\/li>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(rows, [['Posts published', '3'], ['Comments answered', '2'], ['Details matching everywhere', 'Yes']]);
  assert.match(text(s), /You approved it all ahead of time\. Then it just runs\./);
  assert.match(text(s), /Every 90 days we plan the next quarter together, and you approve it first\./);
  assert.match(css, /\.how-samples \.lane-us svg path \{ stroke-dashoffset: 0; \}/);
  assert.match(css, /@media \(max-width: 820px\) \{ \.how-samples \{ grid-template-columns: minmax\(0, 1fr\); \} \}/);
});

test('the home page has no long dashes and names no town or client', () => {
  assert.doesNotMatch(home, /[‒–—―]/);
  assert.doesNotMatch(home, /Buckeye|West Valley|small business/i);
});
