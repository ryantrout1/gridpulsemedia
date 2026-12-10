// Client posts strip (Miloe plan claude/social-proof-plan.md, Phase 4). The Miloe engine writes content/work.json
// with real client posts Ryan approved, names, places and links already taken out, and their pictures under
// images/client-posts with neutral names. This step puts the strip into index.html between the posts markers at
// build time. No file, an empty list, an unknown version or a bad entry: the block stays empty and the page shows
// no strip.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const START = "<!-- posts:start -->";
export const END = "<!-- posts:end -->";
const IMAGE = /^\/images\/client-posts\/[a-f0-9]{12,32}\.jpg$/;

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const plain = (s, max) => typeof s === "string" && s.trim().length > 0 && s.length <= max && !/[—–]/.test(s);

/** The posts worth showing from the file's text, or none. */
export function readItems(text, root = ".") {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return [];
  }
  if (!data || data.version !== 1 || !Array.isArray(data.items)) return [];
  const items = data.items.filter(
    (i) => i && IMAGE.test(i.image) && existsSync(`${root}${i.image}`) && plain(i.label, 40) && plain(i.channel, 20) && plain(i.kind, 20) && plain(i.month, 20) && typeof i.caption === "string" && i.caption.length <= 260,
  );
  // A bad entry means the file is not to be trusted: show nothing rather than part of it.
  return items.length === data.items.length ? items : [];
}

/** The strip's HTML for these posts, or nothing. */
export function stripHtml(items) {
  if (!items.length) return "";
  const cards = items
    .map(
      (i) =>
        `<li class="post-card"><img src="${esc(i.image)}" alt="${esc(`${i.kind} we posted on ${i.channel} for a client: ${i.label.toLowerCase()}`)}" width="1080" height="1350" loading="lazy" decoding="async"><p class="post-meta"><b>${esc(i.label)}</b><span>${esc(i.channel)} · ${esc(i.kind)} · ${esc(i.month)}</span></p>${i.caption ? `<p class="post-cap">${esc(i.caption)}</p>` : ""}</li>`,
    )
    .join("");
  return `<section class="section posts" id="posts" aria-labelledby="posts-title">
  <div class="wrap">
    <div class="section-head">
      <h2 id="posts-title">Posts we've made for clients lately</h2>
      <p>Real posts we wrote, designed and published on our clients' own channels. Names, places and links are taken out, so you see the work and not who it was for.</p>
    </div>
    <ul class="posts-row" tabindex="0" aria-label="Client posts. Swipe or scroll to look through them.">${cards}</ul>
    <p class="posts-note">Words in brackets, like [business], are where a name or a link was. Ask, and we'll introduce you to one of these clients.</p>
  </div>
</section>`;
}

/** The page with the strip put between the markers, replacing whatever was there. */
export function withStrip(page, html) {
  const a = page.indexOf(START);
  const b = page.indexOf(END);
  if (a < 0 || b < a) throw new Error("index.html has no posts markers.");
  return `${page.slice(0, a + START.length)}${html ? `\n${html}\n` : ""}${page.slice(b)}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const text = existsSync("content/work.json") ? readFileSync("content/work.json", "utf8") : "";
  const items = readItems(text);
  writeFileSync("index.html", withStrip(readFileSync("index.html", "utf8"), stripHtml(items)));
  console.log(`client posts strip: ${items.length} posts`);
}
