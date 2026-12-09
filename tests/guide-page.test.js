// A guide page beyond its body text (Miloe plan: claude/gpm-compete-citevantage-plan.md, Phase 1): "By Ryan Trout", the
// updated date, the type tag, key takeaways, On this page, Questions, Sources, tables that scroll inside their box, and the
// free check box at the end of every guide and path page. Each build runs in its own temp folder, like guides-index.test.js.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, symlinkSync, writeFileSync, readFileSync, readdirSync, rmSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = resolve('.');
const made = [];
after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }); });
function build(fixture) {
  const dir = mkdtempSync(join(tmpdir(), 'gpm-page-'));
  made.push(dir);
  if (!fixture) {
    symlinkSync(join(ROOT, 'scripts'), join(dir, 'scripts'), 'junction');
    symlinkSync(join(ROOT, 'content'), join(dir, 'content'), 'junction');
  } else {
    // A fixture never has the real featured guide, so it gets the real config with FEATURED off.
    mkdirSync(join(dir, 'scripts'));
    for (const f of ['build-guides.mjs', 'guide-page.mjs']) copyFileSync(join(ROOT, 'scripts', f), join(dir, 'scripts', f));
    writeFileSync(join(dir, 'scripts', 'guide-config.mjs'), `export * from ${JSON.stringify(pathToFileURL(join(ROOT, 'scripts', 'guide-config.mjs')).href)};\nexport const FEATURED = null;\n`);
    symlinkSync(join(ROOT, 'node_modules'), join(dir, 'node_modules'), 'junction');
    mkdirSync(join(dir, 'content', 'guides'), { recursive: true });
    for (const [name, text] of Object.entries(fixture)) writeFileSync(join(dir, 'content', 'guides', `${name}.md`), text);
  }
  const run = spawnSync('node', ['scripts/build-guides.mjs'], { cwd: dir, encoding: 'utf8' });
  return { status: run.status, log: `${run.stdout}\n${run.stderr}`, read: (p) => readFileSync(join(dir, p), 'utf8') };
}

const guide = (title, front = [], body = 'Body text.') => ['---', `title: ${JSON.stringify(title)}`, `description: ${JSON.stringify(`${title}, a short description.`)}`, 'date: "2026-10-05"', ...front, '---', '', `# ${title}`, '', body, ''].join('\n');
const SECTIONS = [
  '## Step 1. Get the link', '', 'See [Google help](https://support.google.com/business/answer/1) and [our other guide](/guides/other/).', '',
  '## Step 2. Ask & reply', '', 'Again [Google help](https://support.google.com/business/answer/1), then [the policy](https://support.google.com/contributionpolicy/answer/2?hl=en&ref=a).', '',
  '## Main', '', 'Our own [home](https://www.gridpulsemedia.com/) is not a source.', '',
  '| Kind | How often |', '|---|---|', '| Google | Weekly |', '',
].join('\n');

const FIXTURE = {
  full: guide('Full Guide', [
    'type: how-to', 'updated: "2026-12-09"',
    'takeaways: ["Ask every customer.", "Answer every review.", "Check it weekly."]',
    'faqs: [{"question": "How long does it take?", "answer": "About 30 minutes."}, {"question": "Do I need a computer?", "answer": "Only for the QR code."}]',
  ], SECTIONS),
  plain: guide('Plain Guide', [], '## Only one\n\nNo links here.'),
  same: guide('Same Day', ['updated: "2026-10-05"', 'type: statistics']),
};
const bad = (front) => build({ broken: guide('Broken', front) });

let fx, repo, cfg;
before(async () => {
  cfg = await import(pathToFileURL(join(ROOT, 'scripts', 'guide-config.mjs')).href);
  fx = build(FIXTURE);
  repo = build();
});
const ld = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));

test('every guide says By Ryan Trout under the title, with no picture, and its search data names Ryan Trout as the author', () => {
  for (const html of [fx.read('guides/full/index.html'), fx.read('guides/plain/index.html'), repo.read('guides/get-more-google-reviews/index.html')]) {
    assert.match(html, /<\/h1>\n<p class="guide-byline">By Ryan Trout<\/p>\n<p class="guide-date">/);
    assert.doesNotMatch(/<p class="guide-byline">[\s\S]*?<\/p>/.exec(html)[0], /<img/);
    const article = ld(html).find((o) => o['@type'] === 'Article');
    assert.deepEqual(article.author, { '@type': 'Person', name: 'Ryan Trout' });
    assert.deepEqual(article.publisher, { '@type': 'Organization', name: 'Grid Pulse Media' });
  }
});

test('an updated guide shows Updated beside its date and dateModified; otherwise dateModified is the date', () => {
  const full = fx.read('guides/full/index.html');
  assert.match(full, /<p class="guide-date"><time datetime="2026-10-05">October 5, 2026<\/time> <span class="guide-updated">Updated <time datetime="2026-12-09">December 9, 2026<\/time><\/span><\/p>/);
  assert.equal(ld(full).find((o) => o['@type'] === 'Article').dateModified, '2026-12-09');
  for (const slug of ['plain', 'same']) {
    const html = fx.read(`guides/${slug}/index.html`);
    assert.doesNotMatch(html, /guide-updated/);
    assert.equal(ld(html).find((o) => o['@type'] === 'Article').dateModified, '2026-10-05');
  }
  for (const [front, why] of [[['updated: "2026-10-01"'], /before the guide's date/], [['updated: "2026-02-30"'], /not a real day/]]) {
    const b = bad(front);
    assert.notEqual(b.status, 0);
    assert.match(b.log, /content\/guides\/broken\.md/);
    assert.match(b.log, why);
  }
});

test('the type shows as a tag on the guide and its card; no type shows none; an unknown type stops the build', () => {
  assert.match(fx.read('guides/full/index.html'), /<p class="guide-type">How-to<\/p>/);
  assert.match(fx.read('guides/same/index.html'), /<p class="guide-type">Statistics<\/p>/);
  assert.doesNotMatch(fx.read('guides/plain/index.html'), /guide-type/);
  const index = fx.read('guides/index.html');
  assert.match(index, /<a href="\/guides\/full\/"><h3>Full Guide<\/h3><\/a><p>[^<]*<\/p><p class="guide-type">How-to<\/p>/);
  assert.doesNotMatch(/<li class="guide-card"[^>]*><a href="\/guides\/plain\/">[\s\S]*?<\/li>/.exec(index)[0], /guide-type/);
  assert.deepEqual(cfg.TYPES.map((t) => t.id), ['how-to', 'explainer', 'comparison', 'statistics']);
  const b = bad(['type: listicle']);
  assert.notEqual(b.status, 0);
  assert.match(b.log, /broken\.md: type "listicle" is not one of how-to, explainer, comparison, statistics/);
});

test('takeaways show in a box under the title block, and 3 or 4 lines are required when the line is set', () => {
  const html = fx.read('guides/full/index.html');
  assert.match(html, /<aside class="guide-takeaways" aria-labelledby="takeaways"><h2 id="takeaways">Key takeaways<\/h2><ul><li>Ask every customer\.<\/li><li>Answer every review\.<\/li><li>Check it weekly\.<\/li><\/ul><\/aside>/);
  assert.ok(html.indexOf('guide-takeaways') < html.indexOf('class="guide-body"'));
  assert.doesNotMatch(fx.read('guides/plain/index.html'), /guide-takeaways/);
  for (const front of [['takeaways: ["One.", "Two."]'], ['takeaways: ["1", "2", "3", "4", "5"]'], ['takeaways: [1, 2, 3]'], ['takeaways: [not json']]) {
    const b = bad(front);
    assert.notEqual(b.status, 0, front[0]);
    assert.match(b.log, /broken\.md: takeaways/, front[0]);
  }
});

test('a guide with 3 or more sections gets On this page after the takeaways, linking each section by its own id, in order', () => {
  const html = fx.read('guides/full/index.html');
  const nav = /<nav class="guide-toc" aria-labelledby="toc"><h2 id="toc">On this page<\/h2><ol>([\s\S]*?)<\/ol><\/nav>/.exec(html);
  assert.ok(nav, 'the list is there');
  const links = [...nav[1].matchAll(/<a href="#([^"]+)">([^<]*)<\/a>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(links, [['step-1-get-the-link', 'Step 1. Get the link'], ['step-2-ask-reply', 'Step 2. Ask &amp; reply'], ['main-2', 'Main'], ['questions', 'Questions'], ['sources', 'Sources']]);
  for (const [id] of links) assert.equal([...html.matchAll(new RegExp(`id="${id}"`, 'g'))].length, 1, `${id} is on the page once`);
  assert.ok(html.indexOf('guide-takeaways') < html.indexOf('guide-toc'));
  assert.ok(html.indexOf('guide-toc') < html.indexOf('class="guide-body"'));
  assert.doesNotMatch(fx.read('guides/plain/index.html'), /guide-toc/);
});

test('Sources lists each other site the guide links to once, in order; our own site and relative links are left out', () => {
  const html = fx.read('guides/full/index.html');
  const list = /<section class="guide-sources" aria-labelledby="sources"><h2 id="sources">Sources<\/h2><ol>([\s\S]*?)<\/ol><\/section>/.exec(html);
  assert.ok(list);
  const hrefs = [...list[1].matchAll(/<a href="([^"]+)">([^<]*)<\/a>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(hrefs, [['https://support.google.com/business/answer/1', 'Google help'], ['https://support.google.com/contributionpolicy/answer/2?hl=en&amp;ref=a', 'the policy']]);
  assert.ok(html.indexOf('class="guide-body"') < html.indexOf('guide-sources'));
  assert.doesNotMatch(fx.read('guides/plain/index.html'), /guide-sources/);
  assert.match(repo.read('guides/get-more-google-reviews/index.html'), /<li><a href="https:\/\/support\.google\.com\/business\/answer\/16816815">Create a Google link or QR code to request reviews<\/a><\/li>/);
});

test('Questions show the faqs and the page carries FAQPage data; broken faqs stop the build', () => {
  const html = fx.read('guides/full/index.html');
  assert.match(html, /<section class="guide-faqs" aria-labelledby="questions"><h2 id="questions">Questions<\/h2><h3>How long does it take\?<\/h3><p>About 30 minutes\.<\/p><h3>Do I need a computer\?<\/h3><p>Only for the QR code\.<\/p><\/section>/);
  const faq = ld(html).find((o) => o['@type'] === 'FAQPage');
  assert.deepEqual(faq.mainEntity.map((q) => [q.name, q.acceptedAnswer.text]), [['How long does it take?', 'About 30 minutes.'], ['Do I need a computer?', 'Only for the QR code.']]);
  assert.ok(html.indexOf('guide-faqs') < html.indexOf('guide-sources'));
  assert.ok(!ld(fx.read('guides/plain/index.html')).some((o) => o['@type'] === 'FAQPage'));
  for (const front of [['faqs: [{"question": "No answer?"}]'], ['faqs: []'], ['faqs: [oops']]) {
    const b = bad(front);
    assert.notEqual(b.status, 0, front[0]);
    assert.match(b.log, /broken\.md: faqs/, front[0]);
  }
});

test('a table in a guide sits in a box that scrolls on its own, so the page never scrolls sideways', () => {
  assert.match(fx.read('guides/full/index.html'), /<div class="table-wrap guide-table"><table>[\s\S]*?<\/table><\/div>/);
  assert.doesNotMatch(fx.read('guides/full/index.html'), /<table>(?![\s\S]*?<\/table><\/div>)/);
});

test('every guide and path page ends with the free check box, above Want this handled for you?', () => {
  const box = '<aside class="guide-check" aria-labelledby="check-heading"><h2 id="check-heading">See how your business shows up</h2>';
  const slugs = readdirSync('content/guides').filter((f) => f.endsWith('.md')).map((f) => f.replace(/\.md$/, ''));
  const pages = [...slugs.map((s) => [repo, `guides/${s}/index.html`]), ...cfg.PATHS.map((p) => [repo, `guides/paths/${p.id}/index.html`]), [fx, 'guides/full/index.html']];
  for (const [site, p] of pages) {
    const html = site.read(p);
    assert.ok(html.includes(box), `${p} has the box`);
    assert.match(html, /<a class="btn" href="\/check\/">Run the free check<\/a><\/aside>\n<aside class="guide-cta">/, p);
  }
  assert.doesNotMatch(repo.read('guides/index.html'), /guide-check/);
});

test('nothing new on a guide page has a dash, and the build log stays quiet about the new lines on the real guides', () => {
  const page = readFileSync('scripts/guide-page.mjs', 'utf8');
  assert.doesNotMatch(page, /[‐-―−]/);
  assert.equal(repo.status, 0);
  assert.doesNotMatch(repo.log, /takeaways|faqs|updated|type "/);
});

// A number cell ("33 of 43", "76%", "$1,750") stays on one line and its column shrinks to fit, so the words column gets
// the width (Ryan, Dec 9 2026: the study table wrapped "33 of" over "43").
test('number cells in a guide table get class num, words cells do not, and num cells never wrap', async () => {
  const { shapeBody } = await import(pathToFileURL(resolve('scripts/guide-page.mjs')).href);
  const { html } = shapeBody('<table>\n<tbody><tr>\n<td>No Google post in the last 30 days</td>\n<td>37 of 49</td>\n<td>75%</td>\n<td>$1,750</td>\n<td>2 a week</td>\n</tr>\n</tbody></table>');
  assert.match(html, /<td>No Google post in the last 30 days<\/td>/);
  assert.match(html, /<td class="num">37 of 49<\/td>/);
  assert.match(html, /<td class="num">75%<\/td>/);
  assert.match(html, /<td class="num">\$1,750<\/td>/);
  assert.match(html, /<td>2 a week<\/td>/);
  const css = readFileSync('styles.css', 'utf8');
  assert.match(css, /\.guide-body td\.num \{[^}]*white-space: nowrap;[^}]*width: 1%;/);
});
