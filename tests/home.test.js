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

test('What changes follows Sound familiar, then the channels row, then How it works', () => {
  const order = ['<section class="section familiar"', 'id="outcomes"', '<section class="channels"', 'id="how"'].map(at);
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  assert.doesNotMatch(home, /id="included-title"|What's included/);
});

test('What changes: three outcomes, each a worry, the outcome and what changes, with its cards under it, then the plan band', () => {
  const sec = section('<section class="section outcomes" id="outcomes"');
  assert.match(sec, /<h2 id="outcomes-title">What changes<\/h2>\s*<p>Each of those has an answer, and one plan ties them together\.<\/p>/);
  const blocks = sec.split('<div class="outcome">').slice(1);
  assert.equal(blocks.length, 3);
  const want = [
    ["Quiet weeks you can't explain", 'People find you', 'When someone nearby searches for what you do, on Google, on the map or in an AI answer, you show up with the right hours, address and phone.', ['Show up in nearby searches']],
    ['No time to post', 'They remember you', 'Posts go out on schedule and every review gets an answer, so people who found you keep seeing you. You approve it all ahead of time.', ['You never have to think up a post', 'Every review answered']],
    ['Paid before and never knew', 'They call or book, and you see it', 'Your website is built to turn a look into a call or a booking, and each week you see what moved against your goal.', ['A website that looks like you']],
  ];
  blocks.forEach((b, i) => {
    const [eyebrow, title, line, cards] = want[i];
    const copy = /<div class="outcome-copy">\s*<span class="eyebrow">([^<]*)<\/span>\s*<h3>([^<]*)<\/h3>\s*<p>([^<]*)<\/p>\s*<\/div>/.exec(b);
    assert.ok(copy, title + ': worry, outcome and line');
    assert.deepEqual(copy.slice(1), [eyebrow, title, line]);
    const inCards = b.slice(b.indexOf('<div class="outcome-cards">'));
    assert.ok(b.indexOf('<div class="outcome-cards">') > b.indexOf('<div class="outcome-copy">'), title + ': cards come under the outcome');
    assert.deepEqual([...inCards.matchAll(/<div class="flip-face flip-front">\s*<h3>([^<]*)<\/h3>/g)].map((m) => m[1]), cards, title + ': its cards');
  });
  const fronts = [...home.matchAll(/<div class="flip-face flip-front">\s*<h3>([^<]*)<\/h3>/g)].map((m) => m[1]);
  assert.deepEqual(fronts.sort(), want.flatMap((w) => w[3]).sort(), 'each card once, all inside an outcome');
  const band = sec.slice(sec.lastIndexOf('<div class="included-grid">'));
  assert.ok(sec.lastIndexOf('<div class="included-grid">') > sec.lastIndexOf('<div class="outcome">'), 'the plan band comes after the three outcomes');
  assert.match(band, /^<div class="included-grid">\s*<article class="inc-card">\s*<h3>A marketing plan built around your goals<\/h3>/);
  assert.doesNotMatch(band, /has-flip/);
});

test('moved cards still rise in, still peek on touch, and the outcome rows stack on phones', () => {
  assert.match(home, /document\.querySelectorAll\('\.included-grid > \.inc-card, \.outcome-cards > \.inc-card'\)/);
  assert.match(css, /\.js \.included-grid > \.inc-card:not\(\.is-in\), \.js \.outcome-cards > \.inc-card:not\(\.is-in\) \{ opacity: 0; \}/);
  assert.match(css, /\.js \.included-grid > \.inc-card\.is-in, \.js \.outcome-cards > \.inc-card\.is-in \{ animation: inc-rise/);
  assert.match(css, /\.js \.included-grid > \.inc-card\.is-in, \.js \.outcome-cards > \.inc-card\.is-in, \.js \.has-flip\.is-peek \.flip-inner \{ animation: none; \}/);
  assert.match(css, /@media \(max-width: 820px\) \{ \.outcome \{ grid-template-columns: minmax\(0, 1fr\); gap: 20px; \} \}/);
  assert.match(css, /\.outcome-cards \{ display: grid; grid-template-columns: repeat\(auto-fit, minmax\(min\(100%, 260px\), 1fr\)\);/);
});

test('the home page has no long dashes and names no town or client', () => {
  assert.doesNotMatch(home, /[‒–—―]/);
  assert.doesNotMatch(home, /Buckeye|West Valley|small business/i);
});
