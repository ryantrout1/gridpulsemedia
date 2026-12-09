// The parts of one guide page beyond the body text (Miloe plan: claude/gpm-compete-citevantage-plan.md, Phase 1).
// Read by scripts/build-guides.mjs. Plain words only: no em or en dashes in anything here.
//
// Optional front matter a guide can carry (the engine writes none of them yet):
//   type: how-to | explainer | comparison | statistics   shown as a tag on the guide and its card
//   updated: 2026-12-09                                  a day after the guide's date; shown as "Updated"
//   takeaways: ["...", "...", "..."]                     3 or 4 short lines, shown in a box under the title
//   faqs: [{"question": "...", "answer": "..."}]         shown under Questions, with FAQPage data for search
// A value that is set but wrong stops the build and names the file, so nothing is dropped quietly.
// Every guide also gets: "By Ryan Trout", an "On this page" list when it has 3 or more sections, a Sources list of the
// other sites it links to, and the free check box at the end.
import { TYPES } from "./guide-config.mjs";

export const AUTHOR = "Ryan Trout";
const SITE_HOSTS = /^(?:www\.)?gridpulsemedia\.com$/i;
// Ids the page itself uses, so a section heading never takes one.
const RESERVED = new Set(["main", "takeaways", "toc", "questions", "sources", "check-heading", "related-heading", "path-nav-heading"]);

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const strip = (html) => html.replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();
const realDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
export const dateText = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });

const asList = (v) => (typeof v === "string" && v.trim().startsWith("[") ? JSON.parse(v) : v);

/** The optional front matter, checked. Throws with the file name when a value is set but wrong. */
export function extras(meta, file) {
  const fail = (why) => { throw new Error(`${file}: ${why}`); };
  const out = { type: null, updated: null, takeaways: [], faqs: [] };
  if (meta.type) {
    const t = TYPES.find((x) => x.id === meta.type);
    if (!t) fail(`type "${meta.type}" is not one of ${TYPES.map((x) => x.id).join(", ")}`);
    out.type = t;
  }
  if (meta.updated) {
    if (!realDay(meta.updated)) fail(`updated "${meta.updated}" is not a real day (YYYY-MM-DD)`);
    if (meta.updated < meta.date) fail(`updated ${meta.updated} is before the guide's date ${meta.date}`);
    out.updated = meta.updated;
  }
  if (meta.takeaways) {
    let list;
    try { list = asList(meta.takeaways); } catch { fail("takeaways is not a JSON list"); }
    if (!Array.isArray(list) || list.length < 3 || list.length > 4 || !list.every((x) => typeof x === "string" && x.trim())) fail("takeaways needs 3 or 4 lines of text");
    out.takeaways = list.map((x) => x.trim());
  }
  if (meta.faqs) {
    let list;
    try { list = asList(meta.faqs); } catch { fail("faqs is not a JSON list"); }
    if (!Array.isArray(list) || !list.length || !list.every((f) => f && typeof f.question === "string" && f.question.trim() && typeof f.answer === "string" && f.answer.trim())) fail("faqs needs a list of {question, answer}");
    out.faqs = list.map((f) => ({ question: f.question.trim(), answer: f.answer.trim() }));
  }
  return out;
}

/** The body as built: section headings get ids, tables get a box that scrolls on a phone, and links to other sites are collected. */
export function shapeBody(html) {
  const used = new Set(RESERVED);
  const headings = [];
  let out = html.replace(/<h2>([\s\S]*?)<\/h2>/g, (_, inner) => {
    const text = strip(inner);
    const base = text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "section";
    let id = base;
    for (let n = 2; used.has(id); n += 1) id = `${base}-${n}`;
    used.add(id);
    headings.push({ id, text });
    return `<h2 id="${id}">${inner}</h2>`;
  });
  out = out.replace(/<table>([\s\S]*?)<\/table>/g, '<div class="table-wrap guide-table"><table>$1</table></div>');
  // A cell that is only a number, a share, a price or "N of M" stays on one line in a narrow column (styles.css td.num).
  out = out.replace(/<td>(\$?[\d,.]+%?(?: of [\d,]+)?)<\/td>/g, '<td class="num">$1</td>');
  const sources = [];
  for (const m of out.matchAll(/<a href="(https?:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
    let host = "";
    try { host = new URL(m[1].replace(/&amp;/g, "&")).hostname; } catch { continue; }
    if (SITE_HOSTS.test(host) || sources.some((s) => s.href === m[1])) continue;
    sources.push({ href: m[1], text: strip(m[2]) || host });
  }
  return { html: out, headings, sources };
}

/** "By Ryan Trout", then the date line ("Updated" beside it when the guide was updated later). */
export function byline(meta, x) {
  const updated = x.updated && x.updated > meta.date ? ` <span class="guide-updated">Updated <time datetime="${x.updated}">${dateText(x.updated)}</time></span>` : "";
  return `<p class="guide-byline">By ${AUTHOR}</p>\n<p class="guide-date"><time datetime="${meta.date}">${dateText(meta.date)}</time>${updated}</p>\n`;
}

export const typeTag = (x) => (x.type ? `<p class="guide-type">${esc(x.type.label)}</p>\n` : "");
export const cardTag = (x) => (x.type ? `<p class="guide-type">${esc(x.type.label)}</p>` : "");

/** The featured guide block on /guides/, or "" when FEATURED is null. A bad FEATURED stops the build. */
export function featuredBlock(f, guides) {
  if (!f) return "";
  const g = guides.find((x) => x.slug === f.slug);
  if (!g) throw new Error(`FEATURED in scripts/guide-config.mjs names ${f.slug}, which has no guide in content/guides`);
  for (const k of ["stat", "label"]) {
    if (typeof f[k] !== "string" || !f[k].trim()) throw new Error(`FEATURED in scripts/guide-config.mjs needs a ${k}`);
  }
  return `<section class="featured-guide" aria-labelledby="featured-heading">
<p class="featured-stat"><b>${esc(f.stat)}</b> <span>${esc(f.label)}</span></p>
<h2 id="featured-heading"><a href="/guides/${g.slug}/">${esc(g.heading)}</a></h2>
<p>${esc(g.meta.description)}</p>${cardTag(g.x)}
</section>
`;
}

export function takeawaysBox(x) {
  if (!x.takeaways.length) return "";
  return `<aside class="guide-takeaways" aria-labelledby="takeaways"><h2 id="takeaways">Key takeaways</h2><ul>${x.takeaways.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></aside>\n`;
}

/** "On this page": every section heading in order, plus Questions and Sources when the page has them. Only with 3 or more sections. */
export function toc(body, x) {
  if (body.headings.length < 3) return "";
  const items = [...body.headings, ...(x.faqs.length ? [{ id: "questions", text: "Questions" }] : []), ...(body.sources.length ? [{ id: "sources", text: "Sources" }] : [])];
  return `<nav class="guide-toc" aria-labelledby="toc"><h2 id="toc">On this page</h2><ol>${items.map((h) => `<li><a href="#${h.id}">${esc(h.text)}</a></li>`).join("")}</ol></nav>\n`;
}

export function questions(x) {
  if (!x.faqs.length) return "";
  return `<section class="guide-faqs" aria-labelledby="questions"><h2 id="questions">Questions</h2>${x.faqs.map((f) => `<h3>${esc(f.question)}</h3><p>${esc(f.answer)}</p>`).join("")}</section>\n`;
}

export function sourcesList(body) {
  if (!body.sources.length) return "";
  return `<section class="guide-sources" aria-labelledby="sources"><h2 id="sources">Sources</h2><ol>${body.sources.map((s) => `<li><a href="${esc(s.href.replace(/&amp;/g, "&"))}">${esc(s.text)}</a></li>`).join("")}</ol></section>\n`;
}

// The free check box at the end of every guide and path page, above "Want this handled for you?".
export const CHECK_BOX = `<aside class="guide-check" aria-labelledby="check-heading"><h2 id="check-heading">See how your business shows up</h2><p>The free check shows where you come up on Google Maps across town, what AI answers say about you, and your reviews next to three nearby businesses. It takes about two minutes.</p><a class="btn" href="/check/">Run the free check</a></aside>\n`;

/** Search data for the page: Article with the author, and FAQPage when the guide has questions. */
export function pageData(site, path, g, x) {
  const article = {
    "@context": "https://schema.org", "@type": "Article", headline: g.heading, description: g.meta.description,
    datePublished: g.meta.date, dateModified: x.updated || g.meta.date, ...(g.meta.image ? { image: site + g.meta.image } : {}),
    author: { "@type": "Person", name: AUTHOR }, publisher: { "@type": "Organization", name: "Grid Pulse Media" },
    mainEntityOfPage: site + path,
  };
  const tag = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, "\\u003c")}</script>\n`;
  const faq = x.faqs.length ? tag({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: x.faqs.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })) }) : "";
  return tag(article) + faq;
}
