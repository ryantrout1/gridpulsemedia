import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

// The 90-day plan is built after the owner starts (pays), not on the setup call. The engine drafts new pages,
// so this catches a draft that puts the plan back on the call.
const dirs = ['content/pages', 'content/guides'];
const ON_THE_CALL = [
  /(?:setup call|first call|on the call)[^.]{0,120}\b(?:map(?:s|ped)? out|build|builds|built)\b[^.]{0,60}90-day/i,
  /\b(?:map(?:s|ped)? out|build|builds|built)\b[^.]{0,80}90-day[^.]{0,60}(?:on|at|during) (?:the|your) (?:first )?(?:setup )?call/i,
  /\b(?:map(?:s|ped)? out|build)\b[^.]{0,60}(?:next )?90 days[^.]{0,40}(?:on|at|during) (?:the|your) (?:first )?(?:setup )?call/i,
  /setup call,? where we (?:build|map out)[^.]{0,60}90-day/i,
  /(?:at|after) (?:the|your) setup call,? we (?:build|map out)/i,
];

test('no page or guide says the 90-day plan is built on the setup call', () => {
  const hits = [];
  for (const dir of dirs) {
    for (const name of readdirSync(dir).filter((n) => n.endsWith('.md'))) {
      const text = readFileSync(`${dir}/${name}`, 'utf8').replace(/\\"/g, '"');
      for (const re of ON_THE_CALL) {
        const m = re.exec(text);
        if (m) hits.push(`${dir}/${name}: ${m[0].slice(0, 100)}`);
      }
    }
  }
  assert.deepEqual(hits, []);
});

// The 90-day plan is one plan across every channel, with each piece working with the others. The FAQ leads with that.
test('the 90-day plan FAQ leads with what the plan is and how the channels work together', () => {
  const raw = readFileSync('content/pages/90-day-plan-faq.md', 'utf8');
  const [, front, body] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(raw);
  const faqs = JSON.parse(JSON.parse(/^faqs: (.*)$/m.exec(front)[1]));
  assert.equal(faqs[0].question, 'What is the 90-day marketing plan?');
  assert.equal(faqs[1].question, 'How do my website, Instagram and Facebook work together?');
  for (const q of faqs.slice(0, 2)) assert.ok(body.includes(`### ${q.question}`) && body.includes(q.answer), `${q.question} is in the body`);
  assert.match(faqs[0].answer, /one plan for your whole online presence, not a list of posts/);
  assert.match(body, /one plan for your whole online presence, with your website, Google profile, Instagram and Facebook each supporting the others/);
  assert.doesNotMatch(body.split('## Frequently')[0], /everywhere/);
  assert.match(faqs[0].answer, /on brand, on theme and on message/);
  assert.match(faqs[1].answer, /same topic/);
  assert.match(faqs[1].answer, /do not look the same/);
  assert.match(faqs[1].answer, /back to your (?:website|site)/);
  assert.doesNotMatch(raw, /[–—]/);
});

test('the home page does not say the 90-day plan is built on the setup call, and says what the plan is', () => {
  const home = readFileSync('index.html', 'utf8');
  const step = /<h3>(A call, then your[\s\S]*?)<\/h3>\s*<p>([^<]*)<\/p>/.exec(home);
  assert.ok(step, 'step 1 is there');
  assert.equal(step[1].replace(/<[^>]*>/g, ''), 'A call, then your 90-day plan');
  assert.doesNotMatch(step[2], /then map out the next 90 days/);
  assert.match(step[2], /Once you start, we write the plan: the goal for the quarter, the campaigns, and every post/);
  assert.match(home, /<p class="your-part"><b>Your part:<\/b> one call, then read the plan and ask for changes\./);
  assert.doesNotMatch(step[2], /everywhere/i);
  for (const re of ON_THE_CALL) assert.doesNotMatch(home, re);
});

test('the plan leads the included list and the pricing section says it is built around goals', () => {
  const home = readFileSync('index.html', 'utf8');
  const cards = [...home.matchAll(/<article class="inc-card">\s*<h3>([^<]*)<\/h3>/g)].map((m) => m[1]);
  assert.equal(cards[0], 'A marketing plan built around your goals');
  assert.match(home, /A marketing plan built around your goals for your online presence, checked every week and refreshed every quarter\./);
  assert.match(home, /<th scope="row">Social posts, graphics and short videos, written to your plan<\/th>/);
  assert.match(home, /<th scope="row">Blog articles, 2 a month, tied to your plan<\/th>/);
  assert.match(home, /<p>Everything above, done for you, from one plan built around your goals\./);
  assert.match(home, /<td data-label="With us">\$999 a month, one plan<\/td>/);
  assert.doesNotMatch(home, /[–—]/);
});

test('the plan band says it is one plan across the website, Google profile and social accounts', () => {
  const home = readFileSync('index.html', 'utf8');
  const band = /<article class="inc-card">\s*<h3>(A marketing plan built around your goals)<\/h3>([\s\S]*?)<\/article>/.exec(home);
  assert.ok(band, 'the plan band is there');
  const text = band[2].replace(/<[^>]*>/g, ' ');
  assert.match(text, /one plan for your whole online presence/i);
  assert.match(text, /built around what you want to accomplish/);
  assert.match(text, /Checked every week, refreshed every quarter/);
  assert.match(text, /Each week we look at your numbers against your goals/);
  assert.match(text, /a plan without a goal is just a posting calendar/i);
  assert.doesNotMatch(band[1] + text, /everywhere/i);
});

// The home page leads with the outcome as its headline, and the why line opens the lede (Ryan, Nov 29 2026). No dashes in it.
test('home page headline is the outcome, the why line follows, and neither has dashes', () => {
  const html = readFileSync('index.html', 'utf8');
  const m = /<h1>([^<]+)<\/h1>/.exec(html);
  assert.ok(m, 'h1 missing');
  assert.equal(m[1], 'More calls, more bookings, fuller slow days.');
  assert.ok(!/[‒–—―]/.test(m[1]));
  const lede = /<\/h1>\s*<p class="lede">([^<]+)<\/p>/.exec(html);
  assert.ok(lede, 'the lede follows the headline');
  assert.match(lede[1], /^Good businesses shouldn't disappear because marketing is hard\./);
  assert.ok(!/[‒–—―]/.test(lede[1]));
  assert.ok(html.indexOf('<h1>') > html.indexOf('class="hero"'));
  assert.ok(html.indexOf('<h1>') < html.indexOf('class="section familiar"'));
});

// "Check our numbers yourself": a prompt visitors copy into an AI tool to check the cost table.
// It stays neutral (no city, no "small business", no price of ours) and lists what the table lists.
test('the home page has a copyable, neutral prompt that lists every service in the cost table', () => {
  const home = readFileSync('index.html', 'utf8');
  const box = /<div class="diy-check"[\s\S]*?<h3 id="diy-title">Check our numbers yourself<\/h3>[\s\S]*?<pre class="diy-prompt" id="diy-prompt">([\s\S]*?)<\/pre>[\s\S]*?<button type="button" class="btn btn-sm copy-btn" data-copy="diy-prompt" hidden>Copy the question<\/button>/.exec(home);
  assert.ok(box, 'the box, prompt and copy button are there');
  const prompt = box[1];
  for (const item of ['A custom website, built and set up', 'Keeping the website current', 'Social media posts, graphics and short videos written to a marketing plan',
    'Local SEO, including managing our Google Business Profile and directory listings', 'Asking for, answering and showing customer reviews',
    'Two blog articles a month tied to the plan', 'A marketing plan for our whole online presence']) {
    assert.ok(prompt.includes(item), item);
  }
  assert.match(prompt, /^I run an established business/);
  assert.match(prompt, /Start with a short summary/);
  assert.match(prompt, /in the US/);
  assert.match(prompt, /name real US companies that publish their prices/);
  assert.match(prompt, /setup fees and contract lengths/);
  assert.doesNotMatch(prompt, /small business|Buckeye|Arizona|Phoenix|West Valley|Grid Pulse|\$/i);
  assert.doesNotMatch(prompt, /[<>&]|[‒–—―]/);
  assert.ok(home.indexOf('class="diy-check"') > home.indexOf('class="compare"'), 'it sits under the cost table');
  assert.ok(home.indexOf('class="diy-check"') < home.indexOf('id="faq"'), 'and before the questions');
});

// One price everywhere (Ryan, Nov 29 2026): $999 a month plus a one-time $999 setup fee, three months to start,
// then month to month. Every page, guide, the terms, the setup form and the /faq/ hub say it the same way, so a
// page left on an old price fails here. $99 hosting only (after the first three months) is a separate option.
test('every page states the one price: $999 a month plus a one-time $999 setup fee, and never "no setup fee"', () => {
  const files = [
    ...['content/pages', 'content/guides', 'content/legal'].flatMap((dir) => readdirSync(dir).filter((n) => n.endsWith('.md')).map((n) => `${dir}/${n}`)),
    'index.html', 'start/index.html', 'check/index.html', 'scripts/build-guides.mjs', 'api/check.js',
  ];
  const wrong = [];
  for (const file of files) {
    const text = readFileSync(file, 'utf8').replace(/\\"/g, '"');
    if (/no setup fee/i.test(text)) wrong.push(`${file}: says no setup fee`);
    for (const m of text.matchAll(/\b(?:it is|price is|Grid Pulse Media is|reference, it is) \$(\d{1,3}(?:,\d{3})*)(?: per month| a month)/gi)) {
      if (m[1] !== '999') wrong.push(`${file}: ${m[0]}`);
    }
    for (const m of text.matchAll(/setup fee of \$(\d{1,3}(?:,\d{3})*)|\$(\d{1,3}(?:,\d{3})*) setup fee/gi)) {
      if ((m[1] ?? m[2]) !== '999') wrong.push(`${file}: ${m[0]}`);
    }
  }
  assert.deepEqual(wrong, []);
  const home = readFileSync('index.html', 'utf8');
  assert.match(home, /<div class="price"><b>\$999<\/b><span>per month<\/span><\/div>/);
  assert.match(home, /A one-time \$999 setup fee covers your custom website and the setup call\./);
  assert.match(readFileSync('content/legal/terms.md', 'utf8'), /The price is \$999 per month plus a one-time \$999 setup fee/);
});
