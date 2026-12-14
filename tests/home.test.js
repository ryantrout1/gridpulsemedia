import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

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
  assert.match(hero, /data-sc-act="pin"/, 'the hero is a pinned scroll act');
  assert.deepEqual([...hero.matchAll(/<img class="hb-shot" style="--k:\d" src="\/images\/work\/([a-z-]+)\.webp/g)].map((m) => m[1]), ['oakline-map', 'hartwell-cost', 'stride-clinic'], 'three directions, each its own color and look (Ryan, Dec 10 2026)');
  assert.doesNotMatch(home, /data-slide|hero-dot|aria-roledescription="carousel"|\[data-slide\]/);
  assert.match(hero, /<h1><span class="hero-swap" aria-hidden="true"><span style="--k:0">More tour requests<\/span><span style="--k:1">More calls<\/span><span style="--k:2">More bookings<\/span><\/span><span class="vh">More calls and bookings<\/span> from people already searching\.<\/h1>/, 'the first phrase follows the design on the right (Ryan, Dec 14 2026)');
  assert.deepEqual([...hero.matchAll(/<p class="hero-for"[^>]*>(.*?)<\/p>/g)].map((m) => [...m[1].matchAll(/>([^<]+)</g)].map((x) => x[1])), [['For property managers', 'For injury lawyers', 'For physical therapists']]);
  assert.match(hero, /<p class="lede">Good businesses shouldn't disappear because marketing is hard\. Tell us what you want more of, and we build your website, Google profile and posts around it\.<\/p>/);
  assert.deepEqual([...section('<section class="section tell-band"').matchAll(/<button type="button" class="goal[^"]*" aria-pressed="(?:true|false)" data-goal="\d">([^<]*)<\/button>/g)].map((m) => m[1]), ['More calls', 'More bookings', 'Fuller slow days', 'More foot traffic']);
  assert.match(css, /\.hero-copy > \* \{ animation: hb-rise/, 'the copy has its entrance');
  assert.doesNotMatch(css, /\.hero-dots?\b/, 'no rules left for the dots');
});

test('Sound familiar comes right after the hero, then How it works, pricing, questions and the close', () => {
  const order = ['<section class="hero"', '<section class="familiar"', 'id="how"', 'id="pricing"', 'id="faq"', 'id="book"'].map(at);
  assert.deepEqual([...order].sort((a, b) => a - b), order);
});

// How it works (Ryan, Nov 30 2026; Miloe plan claude/gpm-how-it-works-plan.md): five steps, each with a sample picture
// for one made-up business, so the plan and the website are shown, not just named.
const howSteps = () => {
  const how = section('<section class="section" id="how"');
  return [...how.matchAll(/<li class="how-step">([\s\S]*?)<\/li>\s*(?=<li class="how-step">|<\/ol>)/g)].map((m) => m[1]);
};

test('How it works has five steps, each with what the owner does and a sample picture', () => {
  const how = section('<section class="section" id="how"');
  assert.doesNotMatch(how, /how-note|made-up business/);
  const steps = howSteps();
  assert.deepEqual(steps.map((s) => text(/<h3>([\s\S]*?)<\/h3>/.exec(s)[1])), [
    'Your designs, ready for our first call',
    'Your 90-day plan',
    'It runs every week',
    'You see what it brought in',
    'Every 90 days, we plan again',
  ]);
  assert.deepEqual(steps.map((s) => text(/<p class="your-part">([\s\S]*?)<\/p>/.exec(s)[1])), [
    'Your part: fill in what you can on the Get started form, come to the call, then about an hour to give us access to your Google profile and social accounts. We show you exactly how.',
    'Your part: read the plan there and ask for changes. It shows up within a couple of days, and nothing is charged until you approve it and your website.',
    'Your part: tell us when something changes, like new hours or an event.',
    'Your part: look whenever you like, and read the weekly note.',
    'Your part: one hour, then approve the next plan.',
  ]);
  for (const s of steps) assert.match(s, /<div class="how-pic m-fold">/);
  const links = steps.map((s) => /<a class="how-more" href="(\/[a-z0-9-]+\/)">/.exec(s)?.[1] ?? null);
  assert.deepEqual(links, ['/local-business-website-design/', '/90-day-plan-faq/', '/instagram-facebook-posting-service/', null, null]);
  for (const l of links.filter(Boolean)) assert.ok(existsSync('.' + l + 'index.html'), l + ' is a page on the site');
  assert.doesNotMatch(how, /how-samples|Lunch rush|class="lane|class="receipt|Posts published/);
  assert.doesNotMatch(css, /\.how-samples|\.lanes \{|\.lane-us|\.receipt/);
});

// Ryan, Dec 11 2026: step 2's card mirrors the plan clients see in their portal (what you told us, the numbers,
// the big moves, what we need from you), for the same made-up salon as step 1.
test('step 2 shows the plan the way the portal does: what you told us, the numbers, the big moves, the asks', () => {
  const s = howSteps()[1];
  assert.match(s, /Sample plan, January to March/);
  assert.deepEqual([...s.matchAll(/<span class="plan-h">([^<]*)<\/span>/g)].map((m) => m[1]), ['What you told us', "The numbers we're aiming for", 'The big moves', 'What we need from you']);
  assert.match(s, /<p class="plan-told">"Fill Tuesday and Wednesday chairs, and get more reviews\."<\/p>/);
  const nums = [...s.matchAll(/<li><span>([^<]*)<\/span><b>([\d,]+)<i aria-hidden="true">&rarr;<\/i><span class="sr">to<\/span>([\d,]+)<\/b><\/li>/g)].map((m) => [m[1], m[2], m[3]]);
  assert.deepEqual(nums, [['Bookings a month', '96', '120'], ['New clients', '11', '18'], ['Google reviews', '38', '50'], ['Instagram followers', '1,280', '1,500']]);
  const rows = [...s.matchAll(/<li><span>([^<]*)<\/span><b>([^<]*)<\/b><\/li>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(rows, [
    ['Color of the month', 'A new one each month'],
    ['Tuesday blowout special', 'Every Tuesday'],
    ["Valentine's gift cards", 'February 1 to 14'],
    ["Confirm your Valentine's hours", 'By January 25'],
  ]);
  assert.match(s, /<a class="how-more" href="\/90-day-plan-faq\/">Questions about the plan<\/a>/);
  assert.doesNotMatch(s, /<button/, 'the Approve plan pill is a picture, not a control');
});

test('step 1 shows the website on a phone, matching the Google profile, with designs before the call', () => {
  const s = howSteps()[0];
  assert.match(text(s), /We come to our first call with a few design starting points/);
  assert.match(s, /<div class="phone"/);
  assert.match(text(s), /Willow Salon and Spa/);
  assert.match(text(s), /Book an appointment/);
  assert.match(text(s), /Matches your Google profile/);
  assert.match(text(s), /yours to keep/);
  assert.match(text(s), /2 articles a month/);
});

// The sample week matches what the engine posts (ledger_entry, last 4 weeks to Nov 30 2026: Instagram and Facebook 3 to 7
// a week, Google 1 to 2, LinkedIn only for a few) and its format rules (apps/engine/src/lib/formats/mix.ts: a Google
// listing never takes a reel).
test('step 3 is a sample week: four on Instagram, four on Facebook, two on Google, LinkedIn if you\'re on it', () => {
  const s = howSteps()[2];
  const table = /<table class="week">([\s\S]*?)<\/table>/.exec(s)[1];
  assert.match(table, /<caption>A sample week<\/caption>/);
  const rows = [...table.matchAll(/<tr( class="optional")?><th scope="row">([\s\S]*?)<\/th>([\s\S]*?)<\/tr>/g)].map((m) => {
    const cells = [...m[3].matchAll(/<td( class="count")?>([\s\S]*?)<\/td>/g)];
    const days = cells.filter((c) => !c[1]).map((c) => /class="fmt (reel|carousel|photo)"/.exec(c[2])?.[1] ?? null);
    const count = cells.find((c) => c[1]);
    return { name: text(m[2]), optional: !!m[1], days, count: count && text(count[2]) };
  });
  const tally = (r) => r.days.reduce((t, d) => (d ? { ...t, [d]: (t[d] ?? 0) + 1 } : t), {});
  assert.deepEqual(rows.map((r) => [r.name, r.optional, r.days.length, tally(r), r.count]), [
    ['Instagram', false, 7, { carousel: 1, reel: 2, photo: 1 }, '4'],
    ['Facebook', false, 7, { carousel: 1, photo: 2, reel: 1 }, '4'],
    ['Google', false, 7, { photo: 2 }, '2'],
    ['LinkedIn, if you\'re on it', true, 7, { photo: 1, carousel: 1 }, '2'],
  ]);
  for (const f of ['Reel', 'Carousel', 'Photo']) assert.match(table, new RegExp('<span class="sr">' + f + '</span>'));
  assert.match(text(s), /Same rhythm every week\. The topics change with your plan\./);
  assert.match(text(s), /Reels come from your own videos\. Without them, those spots become photos and carousels\./);
  assert.match(text(s), /Reel: a short video/);
  assert.match(text(s), /Carousel: a few slides they swipe/);
  assert.match(text(s), /Photo: one picture/);
});

// The labels are the engine's weekly note rows (apps/engine/src/lib/pulse/build.ts), so the sample cannot promise a
// number the real note does not give.
test('step 4 is a sample weekly note mixing social and Google numbers, against the week before', () => {
  const s = howSteps()[3];
  const rows = [...s.matchAll(/<li><span>([^<]*)<\/span><b>([^<]*)<\/b>(?:<em>([^<]*)<\/em>)?<\/li>/g)].map((m) => [m[1], m[2], m[3] ?? null]);
  assert.deepEqual(rows, [
    ['Instagram views', '2,140', 'up from 1,690'],
    ['Facebook likes, comments and shares', '86', 'up from 61'],
    ['Calls from your Google listing', '14', 'up from 9'],
    ['Bookings from your Google listing', '6', 'up from 4'],
    ['Instagram followers', '1,312', 'up from 1,288'],
    ['Posts that went out', '10', null],
  ]);
  assert.equal(4 + 4 + 2, Number(rows[5][1]), 'posts that went out is the sample week on Instagram, Facebook and Google');
});

test('step 5 shows the next quarter: what to keep, drop and try', () => {
  const s = howSteps()[4];
  const rows = [...s.matchAll(/<li class="(keep|drop|try)"><span>([^<]*)<\/span><b>([^<]*)<\/b><\/li>/g)].map((m) => [m[1], m[2], m[3]]);
  assert.deepEqual(rows, [
    ['keep', 'Keep', 'Tuesday blowout special'],
    ['drop', 'Drop', 'Monday tip carousels, few saves'],
    ['try', 'Try', 'Spring wedding hair'],
  ]);
});

test('What changes follows Sound familiar, then the channels row, then How it works', () => {
  const order = ['<section class="familiar"', 'id="outcomes"', '<section class="channels"', 'id="how"'].map(at);
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  assert.doesNotMatch(home, /id="included-title"|What's included/);
});

test('What changes: three outcomes, each a worry, the outcome and what changes, with its cards under it, then the plan band', () => {
  const sec = section('<section class="section outcomes" id="outcomes"');
  assert.match(sec, /<h2 id="outcomes-title">What changes<\/h2>\s*<p>Each of those has an answer, and one plan ties them together\.<\/p>/);
  const blocks = sec.split(/<div class="outcome"[^>]*>/).slice(1);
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
    const inCards = b.slice(b.indexOf('<div class="outcome-cards m-fold">'));
    assert.ok(b.indexOf('<div class="outcome-cards m-fold">') > b.indexOf('<div class="outcome-copy">'), title + ': cards come under the outcome');
    assert.deepEqual([...inCards.matchAll(/<div class="flip-face flip-front">\s*<h3>([^<]*)<\/h3>/g)].map((m) => m[1]), cards, title + ': its cards');
  });
  const fronts = [...home.matchAll(/<div class="flip-face flip-front">\s*<h3>([^<]*)<\/h3>/g)].map((m) => m[1]);
  assert.deepEqual(fronts.sort(), want.flatMap((w) => w[3]).sort(), 'each card once, all inside an outcome');
  const band = sec.slice(sec.lastIndexOf('<div class="included-grid m-fold">'));
  assert.ok(sec.lastIndexOf('<div class="included-grid m-fold">') > sec.lastIndexOf('<div class="outcome"'), 'the plan band comes after the three outcomes');
  assert.match(band, /^<div class="included-grid m-fold">\s*<article class="inc-card">\s*<h3>A marketing plan built around your goals<\/h3>/);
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

test('the whole page runs hero, Sound familiar, What changes, channels, early numbers, See where you stand, How it works, design, pricing, questions, close', () => {
  const order = ['<section class="hero"', '<section class="section tell-band"', '<section class="familiar"', 'id="outcomes"', '<section class="channels"', 'id="early"', 'id="see"', 'id="how"', 'id="design"', 'id="pricing"', 'id="faq"', 'id="book"'].map(at);
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  assert.equal((home.match(/<section /g) || []).length, 13);
});

test('See where you stand shows a labeled sample check in the check page\'s own tiles and map, and sends them to run theirs', () => {
  const sec = section('<section class="section see" id="see"');
  assert.match(sec, /<h2 id="see-title">See where you stand<\/h2>/);
  assert.match(sec, /<span class="eyebrow" id="see-sample-label">Sample results for a made-up salon and spa<\/span>/);
  assert.match(sec, /Made-up numbers, to show what the check gives you\./);
  assert.match(sec, /<a class="btn" href="\/check\/">Run your free check<\/a>/);
  const tiles = [...sec.matchAll(/<li class="cr-tile( is-bad| is-good)?"><span class="cr-num">([^<]*)<\/span><span class="cr-label">([^<]*)<\/span><\/li>/g)].map((m) => [m[2], m[3]]);
  assert.deepEqual(tiles, [
    ['#7', 'on Google Maps for &ldquo;hair salon&rdquo;'],
    ['4 of 25', 'spots around town where you are top 3'],
    ['1 of 4', 'AI answers name you'],
    ['3', 'new reviews in 90 days (the leader: 19)'],
  ]);
  // Each label is one the real check result prints (api/check.js tiles()), so the sample cannot drift from it.
  const api = readFileSync('api/check.js', 'utf8');
  for (const label of ["'on Google Maps for &ldquo;'", "'spots around town where you are top 3'", "'AI answers name you'", "'new reviews in 90 days'"]) {
    assert.ok(api.includes(label), 'api/check.js still prints ' + label);
  }
  const cells = [...sec.matchAll(/<span class="cr-cell (is-top|is-mid|is-low|is-none)">([^<]*)<\/span>/g)];
  assert.equal(cells.length, 25);
  for (const [, cls, rank] of cells) {
    const r = rank === 'None' ? null : Number(rank.replace('#', ''));
    assert.equal(cls, r === null ? 'is-none' : r <= 3 ? 'is-top' : r <= 10 ? 'is-mid' : 'is-low', rank);
  }
  assert.equal(cells.filter((c) => c[1] === 'is-top').length, 4, 'the grid shows the 4 top 3 spots the tile says');
  assert.equal(cells[12][2], '#7', 'the middle of town is the #7 the first tile says');
  assert.match(sec, /<div class="cr-grid" role="img" aria-label="Sample: top 3 in 4 of 25 spots around town">/);
  assert.match(css, /@media \(max-width: 900px\) \{ \.see-grid \{ grid-template-columns: minmax\(0, 1fr\); \} \}/);
});

// Where we keep you showing up (Ryan, Nov 30 2026; Miloe plan claude/gpm-channels-row-plan.md): each tile says what we
// do there, in words the pricing table already promises; AI answers replaces More coming.
test('each channel tile says what we do there, AI answers replaces More coming, and no note line follows', () => {
  const sec = section('<section class="channels"');
  const tiles = [...sec.matchAll(/<div class="channel">\s*<svg[\s\S]*?<\/svg>\s*<b>([^<]*)<\/b>\s*<span class="does">([^<]*)<\/span>\s*<\/div>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(tiles, [
    ['Your website', 'Kept current, 2 articles a month'],
    ['Google', 'Profile kept right, reviews answered, map rank tracked'],
    ['Instagram', 'Posts, graphics and short videos to your plan'],
    ['Facebook', 'Posts, graphics and short videos to your plan'],
    ['LinkedIn', 'Posts written to your plan'],
    ['Business directories', 'Same details on Apple Maps, Bing, Yelp and the rest'],
    ['AI answers', 'Checked for your name and the right details'],
  ]);
  assert.equal((sec.match(/<div class="channel[" ]/g) || []).length, 7, 'seven tiles, no others');
  assert.doesNotMatch(sec, /More coming|channel more|class="note"/);
  assert.doesNotMatch(css, /\.channel\.more|\.channels \.note/);
  assert.match(css, /\.channel \.does \{[^}]*color: var\(--muted\)/);
  assert.match(css, /@media \(max-width: 480px\) \{\s*\.channel \{ display: grid; grid-template-columns: 28px minmax\(0, 1fr\);[^}]*text-align: left;/, 'on small phones the icon sits beside the words');
});

test('See where you stand lines its text up with the top of the sample card', () => {
  assert.match(css, /\.see-grid \{[^}]*align-items: start;/);
  assert.doesNotMatch(css, /\.see-grid \{[^}]*align-items: center;/);
});

// What this costs elsewhere (Ryan, Nov 30 2026; Miloe plan claude/gpm-pricing-vendors-plan.md): real companies and the
// prices they publish, each read on the company's own page or its own Clutch listing on Nov 30 2026.
const ONE_TIME = [
  ['Website, built', 'In the $999 setup', [
    ["Jamie's Design", 'https://jamiesdesign.squarespace.com/website-design-and-hosting-services', '$2,500 to design, build and set up'],
    ['Oneupweb', 'https://www.oneupweb.com/pricing/', '$35,000 to $40,000 for a smaller site'],
  ]],
  ['Setup and contract', '3 months, then monthly', [
    ['BrightLocal', 'https://www.brightlocal.com/learn/local-seo/management/local-seo-services/', '$0 setup, 12-month campaign'],
    ['Cube Creative', 'https://cubecreative.design/pricing', '$0 setup, 1-year agreement that renews'],
    ['Oneupweb', 'https://www.oneupweb.com/pricing/', '$500 or $1,000 setup for ads, 12-month SEO agreements'],
  ]],
];
const EVERY_MONTH = [
  ['Website, kept current', 'Included', [
    ['WP Buffs', 'https://wpbuffs.com/pricing', '$89 to $359 a month'],
    ['Redefine Web', 'https://redefineweb.com/blog/best-small-business-website-design-packages-compare/', '$199 to $499 a month'],
  ]],
  ['Social posts, graphics and short videos, written to your plan', 'Included', [
    ['LYFE Marketing', 'https://clutch.co/profile/lyfe-marketing/smm-package', '$750 to $1,150 a month for 12 to 40 posts'],
    ['Moonshot Social', 'https://clutch.co/profile/moonshot-social-media-seo-london-ontario/smm-package', '$900 to $2,700 a month for 24 to 72 posts'],
    ['Lasting Media', 'https://clutch.co/profile/lasting-media/smm-package', '$3,000 to $7,500 a month'],
  ]],
  ['Local SEO: Google profile, listings, map rank and AI answers', 'Included', [
    ['Whitespark', 'https://whitespark.ca/localspark-local-seo-service', '$499 a month, $0 setup, no lock-in'],
    ['BrightLocal', 'https://www.brightlocal.com/learn/local-seo/management/local-seo-services/', '$499 to $1,299 a month'],
  ]],
  ['Reviews: asked for, answered and shown', 'Included', [
    ['Marqii', 'https://marqii.com/pricing', '$100 to $375 a month for replies, plus a platform fee'],
    ['Reviewshake', 'https://reviewshake.com/pricing', 'From $249 a month, done for you'],
    ['Birdeye', 'https://birdeye.com/pricing/', 'Price by quote only'],
  ]],
  ['Blog articles, 2 a month, tied to your plan', 'Included', [
    ['Verblio', 'https://verblio.com/pricing', 'About $320 for two 1,000-word posts, at $0.16 a word'],
    ['Content Cucumber', 'https://www.contentcucumber.com/pricing', '$590 a month'],
    ['Embarque', 'https://www.embarque.io/seo-services/premium-monthly-seo-services-packages', '$1,500 a month, for 3 months or more'],
  ]],
];
const dollars = (s) => Number(s.replace(/,/g, ''));

test('the cost table runs one time, then every month, then the cheapest of each added up, each row with real companies', () => {
  const box = home.slice(at('<div class="compare m-fold">'), at('<div class="diy-check"'));
  assert.match(box, /<h3>What this costs elsewhere<\/h3>\s*<p class="compare-lede">Real companies and the prices they publish\. Click a name to check it yourself\.<\/p>/);
  assert.match(box, /<details class="cost-more">\s*<summary>See the breakdown<\/summary>\s*<div class="table-wrap">/);
  assert.match(box, /<thead><tr><th scope="col">What you need<\/th><th scope="col">Lowest published price<\/th><th scope="col">With us<\/th><\/tr><\/thead>/);
  const body = /<tbody>([\s\S]*?)<\/tbody>/.exec(box)[1];
  const groups = [...body.matchAll(/<tr class="group"><th scope="rowgroup" colspan="3">([^<]*)<\/th><\/tr>/g)].map((m) => m[1]);
  assert.deepEqual(groups, ['One time', 'Every month']);
  const rows = [...body.matchAll(/<tr( class="total")?><th scope="row">([^<]*)<\/th><td class="who" data-label="Lowest price">([\s\S]*?)<\/td><td(?: class="us")? data-label="With us">([\s\S]*?)<\/td><\/tr>/g)];
  assert.equal(rows.length, 8);
  assert.ok(body.indexOf('Every month') > body.indexOf(ONE_TIME.at(-1)[0]) && body.indexOf('Every month') < body.indexOf(EVERY_MONTH[0][0]));
  const want = [...ONE_TIME, ...EVERY_MONTH];
  const lows = [];
  want.forEach(([need, withUs, vendors], i) => {
    const [, total, name, who, us] = rows[i];
    assert.equal(total, undefined, need);
    assert.equal(name, need);
    assert.equal(us.replace(/<span class="tick" aria-hidden="true">&#10003;<\/span><span class="sr">([^<]*)<\/span>/, '$1'), withUs, need);
    const items = [...who.matchAll(/<li( data-low="(\d+)")?><a href="([^"]+)" target="_blank" rel="noopener">([^<]+)<\/a> ([^<]+)<\/li>/g)];
    assert.match(who, /^<ul class="vendors"><li[^>]*>[\s\S]*?<\/li><\/ul>(<details class="v-more"><summary>\d+ more<\/summary><ul class="vendors">[\s\S]*<\/ul><\/details>)?$/, need);
    if (items.length > 1) assert.match(who, new RegExp(`<summary>${items.length - 1} more</summary>`), need);
    assert.deepEqual(items.map((m) => [m[4], m[3], m[5]]), vendors, need);
    const monthly = i >= ONE_TIME.length;
    for (const m of items) {
      const first = /\$([\d,]+)/.exec(m[5]);
      if (monthly && first) assert.equal(m[2], String(dollars(first[1])), `${need}: ${m[4]} carries its lowest price`);
      if (!monthly || !first) assert.equal(m[2], undefined, `${need}: ${m[4]} carries no price to add up`);
    }
    if (monthly) lows.push(Math.min(...items.filter((m) => m[2]).map((m) => Number(m[2]))));
  });
  const sum = lows.reduce((a, b) => a + b, 0);
  const [, total, name, who, us] = rows[7];
  assert.equal(total, ' class="total"');
  assert.equal(name, 'Cheapest of each, added up');
  assert.equal(who, `At least $${(Math.floor(sum / 50) * 50).toLocaleString('en-US')} a month from five companies, plus building the website`);
  assert.equal(us, '$999 a month, one plan');
  const lowSum = `$${(Math.floor(sum / 50) * 50).toLocaleString('en-US')}+ a month`;
  assert.ok(box.includes(`<span class="cost-k">Piece by piece</span><b>${lowSum}</b>`), 'the summary card shows the same total as the table');
  assert.ok(box.indexOf('class="cost-sum"') < box.indexOf('class="cost-more"'), 'the summary comes before the breakdown');
});

test('then one company that bundles it, then Grid Pulse Media, then where the prices come from', () => {
  const box = home.slice(at('<div class="compare m-fold">'), at('<div class="diy-check"'));
  assert.ok(box.indexOf('Or one company that bundles it') > box.indexOf('</table>'));
  const bundles = [...box.matchAll(/<article class="bundle"><h5><a href="([^"]+)" target="_blank" rel="noopener">([^<]+)<\/a><\/h5><p>(.+?)<\/p><\/article>/g)].map((m) => [m[2], m[1], m[3]]);
  assert.deepEqual(bundles, [
    ['Cube Creative', 'https://cubecreative.design/pricing', 'From $1,500 a month. Website included. 1-year agreement that renews.'],
    ['The Media Captain', 'https://www.themediacaptain.com/services/marketing', '<b>No website included.</b> $1,000 to $5,000+ a month. No long-term contract.'],
    ['Thryv', 'https://www.thryv.com/?p=94393', '<b>Software you run yourself.</b> From $244 a month plus an onboarding fee. 6 months to start.'],
  ]);
  assert.match(box, /<h4 class="compare-part">Or one company that bundles it<\/h4>\s*<div class="bundles">/);
  assert.match(box, /<div class="cost-side cost-us"><span class="cost-k">Grid Pulse Media<\/span><b>\$999 a month<\/b><span class="cost-plus">plus \$999 setup, website included<\/span><span>Website, posts, Google profile and reviews, done for you, from one plan built around your goals\. The website is yours to keep\. Three months, then month to month\.<\/span><\/div>/);
  assert.match(box, /<p class="compare-note">Prices from each company's own page or listing, checked November 2026\. Yours will vary\.<\/p>/);
  assert.doesNotMatch(home, /pricing guides|Sources: <a/);
  assert.match(css, /\.bundles \{ display: grid; grid-template-columns: repeat\(auto-fit, minmax\(min\(100%, 220px\), 1fr\)\);/);
  assert.match(css, /@media \(max-width: 640px\) \{[^@]*\.compare td\.who \{ display: block; text-align: left; \}/);
});

test('the home page has no long dashes and names no town or client', () => {
  assert.doesNotMatch(home, /[‒–—―]/);
  assert.doesNotMatch(home, /Buckeye|West Valley|small business/i);
});

// Early numbers (Ryan, Dec 9 2026): one measure, direction requests from each client's Google listing, the same
// for every client so nothing is picked to look good; real numbers read from the engine, no client names.
test('early numbers sit between the channels row and See where you stand, three clients, no names', () => {
  const order = ['<section class="channels"', 'id="early"', 'id="see"'].map(at);
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  const sec = section('<section class="section early" id="early"');
  assert.match(sec, /<h2 id="early-title">[^<]+<\/h2>/);
  const rows = [...sec.matchAll(/<li class="early-row">\s*<span class="early-who">([^<]*)<\/span>\s*<span class="early-num"><span>([\d,]+)<\/span> to <b[^>]*>([\d,]+)<\/b><\/span>\s*<span class="early-up">\+<span[^>]*>(\d+)<\/span>%<\/span>\s*<span class="early-when">([^<]*)<\/span>\s*<\/li>/g)]
    .map((m) => [m[1], m[2], m[3], m[4], m[5]]);
  assert.deepEqual(rows.map((r) => r.slice(0, 4)), [
    ['Restaurant', '215', '299', '39'],
    ['Beauty spa', '22', '28', '27'],
    ['Massage and wellness', '32', '43', '34'],
  ]);
  for (const [, from, to, up] of rows) {
    const a = Number(from.replace(/,/g, '')), b = Number(to.replace(/,/g, ''));
    assert.equal(Math.round(((b - a) / a) * 100), Number(up), 'the percent is worked out from the two numbers');
  }
  for (const r of rows) assert.match(r[4], /^[A-Z][a-z]{2} \d{1,2} to [A-Z][a-z]{2} \d{1,2}, then [A-Z][a-z]{2} \d{1,2} to [A-Z][a-z]{2} \d{1,2}, 2026$/);
  assert.match(text(sec), /checked December 9, 2026/i);
  assert.doesNotMatch(sec, /Casa|Leyva|Heaven Sent|Buckeye Premier|Precision|Cardinal Oak/i, 'no client names');
  assert.match(css, /\.early-rows \{[^}]*display: grid/);
});

// Ryan, Dec 9 2026: say why no clients are named, and offer an introduction instead.
test('early numbers say why there is no client list and offer an introduction', () => {
  const sec = section('<section class="section early" id="early"');
  assert.match(sec, /<div class="early-why">\s*<h3>Why there's no client list here<\/h3>/);
  assert.match(text(sec), /grow their business, not to advertise ours/);
  assert.match(text(sec), /introduce you to one of them/);
  assert.ok(!/[‒–—―]/.test(sec), 'no dashes');
});

// Design D (Ryan, Dec 9 2026, plan claude/gpm-home-design-d-plan.md): the site itself is the proof. The hero picture is
// a labeled sample for the made-up Willow Salon and Spa, the goal picker is real buttons, and no client is named.
test('design D hero shows labeled samples, real goal buttons, and no client names', () => {
  const hero = section('<section class="hero"');
  assert.match(hero, /<div class="hero-build" role="img" aria-label="Three website designs we proposed to real clients, with names changed, each with a sample post, Google profile and weekly note for that business">/);
  const tell = section('<section class="section tell-band"');
  assert.equal((tell.match(/<button type="button" class="goal/g) || []).length, 4);
  assert.match(home, /b\.setAttribute\('aria-pressed', on \? 'true' : 'false'\)/);
  assert.match(tell, /<p class="tell-foot r" style="--i:5" aria-live="polite">/);
  assert.doesNotMatch(hero + tell, /Heaven Sent|Casa de Leyva|Cardinal Oak|Precision Window|Full Bolt|Buckeye Premier|Ironstone|Touchstone|Spinal Cord/i);
  assert.match(css, /\.tell-band \.goal \{ min-height: 44px;/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*\.hero-copy > \*, \.hb-browser/);
});

// Fast launch (Ryan, Dec 9 2026): live in two weeks, custom not templated, no design counts or "pick from".
test('the site says live in two weeks, in the hero and How it works, without template words', () => {
  assert.match(section('<section class="hero"'), /<p class="hero-fine">Live in two weeks\./);
  const how = section('<section class="section" id="how"');
  assert.match(how, /it's live within two weeks/);
  assert.deepEqual([...how.matchAll(/<li><b>([^<]*)<\/b><span>([^<]*)<\/span><\/li>/g)].map((m) => m[1] + ': ' + m[2]), ['First: You tell us about you', 'Our call: Your first designs', "Day 14: You're live"]);
  assert.doesNotMatch(how, /pick from|5 or 6|designs to choose/i);
});

test('an outlined button on the dark closing band has light text and a light ring', () => {
  assert.match(css, /\.book \.btn-line \{ color: var\(--on-dark\); box-shadow: inset 0 0 0 2px rgba\(255, 255, 255, 0\.7\); \}/);
});

// How your website gets designed (Ryan, Dec 9 2026): three real proposals, three directions each, disguised, shown live and never linked.
test('the design section tells four proposal stories: what they told us, three directions with who each is for and why, where it stands', () => {
  const design = section('<section class="section design" id="design"');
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
  const order = ['id="how"', 'id="design"', 'id="pricing"'].map(at);
  assert.deepEqual([...order].sort((a, b) => a - b), order);
});

test('designs band: one row of the twelve, each once (plus one hidden copy for the loop), captioned by audience, linked to its story', () => {
  const at = home.indexOf('<section class="work"');
  const band = home.slice(at, home.indexOf('</section>', at));
  assert.equal((band.match(/<ul class="work-row/g) || []).length, 1);
  const cards = [...band.matchAll(/<li class="work-card"( aria-hidden="true")?>(.*?)<\/li>/g)];
  const shown = cards.filter((c) => !c[1]).map((c) => c[2]);
  const hidden = cards.filter((c) => c[1]).map((c) => c[2]);
  const slug = (c) => c.match(/\/images\/work\/([a-z-]+)\.webp/)[1];
  assert.equal(shown.length, 12);
  assert.equal(new Set(shown.map(slug)).size, 12, 'no design twice in the visible set');
  assert.deepEqual(hidden.map(slug), shown.map(slug), 'the loop copy repeats the same order');
  for (const c of shown) {
    assert.ok(existsSync(new URL(`../images/work/${slug(c)}.webp`, import.meta.url)), slug(c));
    assert.match(c, /<p class="work-name">[A-Z][a-z]+<span>for [^<]+<\/span><\/p>/, 'caption names the audience');
    assert.match(c, /<a class="work-story" href="#design" data-story="(pm|law|auto|pt)">See the story<\/a>/);
  }
  for (const c of hidden) assert.match(c, /tabindex="-1"/, 'hidden copy links are out of the tab order');
  for (let i = 1; i < shown.length; i++) assert.notEqual(slug(shown[i]).split('-')[0], slug(shown[i - 1]).split('-')[0], 'neighbors are different businesses');
  assert.ok(!/href="https?:/.test(band));
  assert.match(css, /\.work-card \{ width: 440px;/, '12 cards at 440px are wider than any common screen, so none repeats in view');
  assert.match(home, /el\.addEventListener\('pointerdown'/, 'mouse drag');
});

test('phone first: nothing pinned on phones, long parts fold, the check stays one tap away', () => {
  assert.match(home, /if \(phone\) \{\s*document\.querySelectorAll\('\[data-sc-act\]'\)/);
  assert.equal((home.match(/class="m-more"/g) || []).length, 4);
  assert.match(css, /\.js section:not\(\.m-open\) \.m-fold \{ display: none; \}/);
  assert.match(home, /<a class="m-bar" href="\/check\/">Free online check/);
  assert.ok(home.indexOf('ScrollCraft.mount') > home.indexOf("removeAttribute('data-sc-act')"), 'pins are stripped before the engine mounts');
});

// Ryan, Dec 10 2026: the post, Google profile and weekly note around the hero belong to the design behind them.
test('each hero design has its own post, Google profile and weekly note, named for that business', () => {
  const hero = section('<section class="hero"');
  const urls = [...hero.matchAll(/<span style="--k:(\d)">([a-z]+\.com)<\/span>/g)].map((m) => m[2]);
  assert.deepEqual(urls, ['oaklineresidential.com', 'hartwellinjurylaw.com', 'stridept.com']);
  for (const k of [0, 1, 2]) {
    assert.match(hero, new RegExp(`<div class="hp-v" style="--k:${k}">`), `post ${k}`);
    assert.equal((hero.match(new RegExp(`<div class="hb-v" style="--k:${k}">`, 'g')) || []).length, 2, `Google and note ${k}`);
  }
  assert.match(hero, /<strong>Oakline Residential<\/strong>/);
  assert.match(hero, /<strong>Hartwell Injury Law<\/strong>/);
  assert.match(hero, /<strong>Stride Physical Therapy<\/strong>/);
  assert.doesNotMatch(hero, /Willow|--k:3/);
  assert.match(css, /\.hp-v\[style\*="--k:2"\], \.hb-v\[style\*="--k:2"\] \{ opacity: clamp\(0, \(var\(--r2\) - 0\.5\) \* 12, 1\); \}/);
});

// Ryan, Dec 10 2026: the hero post looks like a real feed post, not a color card.
test('each hero post has a profile, a photo with its designed band, the action icons, likes and a caption', () => {
  const hero = section('<section class="hero"');
  const posts = hero.split('<div class="hp-v"').slice(1);
  assert.equal(posts.length, 3);
  for (const p of posts) {
    assert.match(p, /class="ig-status"/);
    assert.match(p, /class="hp-av ig-av"/);
    assert.match(p, /<div class="hp-post ig-pic"[^>]*><img src="https:\/\/images\.unsplash\.com\/photo-[^"]+" alt=""/);
    assert.match(p, /class="ig-band"><small>[A-Z ]+<\/small><strong>[^<]+<\/strong>/);
    assert.equal((p.match(/<svg viewBox="0 0 24 24"/g) || []).length, 4, 'like, comment, share, save');
    assert.match(p, /<b>\d+ likes<\/b><span class="ig-cap"><b>[a-z]+<\/b> [^<]+<em>#[a-z]+<\/em><\/span>/);
    assert.doesNotMatch(p, /Sample post/);
  }
});

test('How it works steps stack as you scroll: each pins a little lower than the one before, on wide screens only', () => {
  const rule = /@media \(min-width: 821px\) and \(min-height: 760px\) \{[\s\S]*?#how \.how-step \{ position: sticky; top: calc\(24px \+ var\(--stack, 0\) \* 28px\);/;
  assert.match(css, rule);
  for (const n of [2, 3, 4, 5]) assert.match(css, new RegExp(`#how \\.how-step:nth-child\\(${n}\\) \\{ --stack: ${n - 1}; \\}`));
});

// Ryan, Dec 11 2026: the channel row plays one renter's path once (AI answers, Google, Instagram, website), labeled a sample.
test('the channel row shows one renter\'s path to a tour, labeled a sample, each step tied to its tile', () => {
  const sec = section('<section class="channels"');
  assert.match(sec, /<p class="path-label">Sample: one renter's path to a tour<\/p>/);
  const steps = [...sec.matchAll(/<li data-tile="(\d)"><b>([^<]*)<\/b><span>([^<]*)<\/span><\/li>/g)];
  assert.deepEqual(steps.map((m) => m[2]), ['AI answers', 'Google', 'Instagram', 'Your website']);
  const tiles = [...sec.matchAll(/<div class="channel">\s*<svg[\s\S]*?<\/svg>\s*<b>([^<]*)<\/b>/g)].map((m) => m[1]);
  for (const m of steps) assert.equal(tiles[+m[1]], m[2], m[2] + ' step lights its own tile');
  assert.match(sec, /4\.8 stars from 138 reviews/, 'same Google numbers as the hero');
  assert.match(home, /prefers-reduced-motion: reduce\)'\)\.matches\) return;/, 'reduced motion shows the steps without playing');
});

// Ryan, Dec 11 2026: show that each direction comes in the owner's colors a few ways. Direction 1 switches its live
// preview between the color sets its own stylesheet defines (each checked for WCAG AA contrast).
test('direction 1 has color swatches, each tied to a color set the sample defines', () => {
  const home = readFileSync('index.html', 'utf8');
  const css = readFileSync('samples/oakline-front-desk/style.css', 'utf8');
  const sets = [...home.matchAll(/class="dp-swatch" data-theme="([a-z]+)"/g)].map((m) => m[1]);
  assert.deepEqual(sets.slice(0, 4), ['base', 'red', 'gold', 'blue']);
  const own = readFileSync('samples/oakline-front-desk/index.html', 'utf8');
  for (const t of ['red', 'gold', 'blue']) assert.match(own, new RegExp(`:root\\[data-theme="${t}"\\]`));
  assert.match(home, /Every direction comes in your colors, a few ways/);
});

// Ryan, Dec 11 2026: every direction gets swatches. Each set is declared in that sample's color-sets block.
test('all twelve directions have four color swatches, and every set exists in its sample', () => {
  const home = readFileSync('index.html', 'utf8');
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
