#!/usr/bin/env node
/**
 * Mirror published LinkedIn posts to GitHub.
 *
 *  1. engineering-notes repo  -> one article per published post (notes/<date>-<slug>/README.md + image),
 *                                 one page per Quick Byte tip (quick-bytes/<NN>-<slug>/) + a gallery,
 *                                 and an index README listing both
 *  2. profile README repo     -> the "Latest posts on LinkedIn" block between the linkedin-posts markers
 *  3. this site's repo        -> commits index.html + assets/images/posts after the slider sync
 *
 * Then commits and pushes each repo that changed (git uses the GitHub CLI credential helper).
 *
 * Usage:  node tools/sync-github.mjs [--no-push | --dry] [--content G:\my brand\linkedin\content] [--profiles G:\my brand\github]
 * Run it after tools/sync-linkedin-posts.mjs (it reuses the resized post images from the site).
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync, readdirSync } from "node:fs";
import { join, dirname, basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const SITE = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const arg = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const PUSH = !args.includes("--no-push");
const DRY = args.includes("--dry"); // write files only: no commits, no pushes (for previews)
const CONTENT = resolve(arg("content", "G:\\my brand\\linkedin\\content"));
const PROFILE_ROOT = resolve(arg("profiles", "G:\\my brand\\github"));
const NOTES = join(PROFILE_ROOT, "engineering-notes");
const PROFILE = join(PROFILE_ROOT, "hesham-gamal");
const LINKEDIN_ACTIVITY = "https://www.linkedin.com/in/hesham-gamal-883905427/recent-activity/all/";

const PILLARS = { frontend: "Frontend", architecture: "Architecture", ai: "AI", backend: "Node.js", node: "Node.js",
  career: "Career", rtl: "Arabic / RTL", i18n: "Arabic / RTL", security: "Security", enterprise: "Enterprise" };
const fmt = (iso) => new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
const log = (m) => console.log(`[github] ${m}`);

// ---------- read published posts (newest first, one per folder)
const postDir = (folder) => [join(CONTENT, "..", "posts", folder), join(CONTENT, "..", "published", folder)].find((d) => existsSync(join(d, "post.txt"))) || join(CONTENT, "..", "posts", folder);
const logPath = join(CONTENT, "published.jsonl");
if (!existsSync(logPath)) { console.error(`Publish log not found: ${logPath}`); process.exit(1); }
const seen = new Set();
let posts = readFileSync(logPath, "utf8").split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l))
  .filter((e) => e.url && e.source)
  .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt))
  .flatMap((e) => {
    const folder = basename(e.source.replace(/\\/g, "/"));
    const dir = postDir(folder);
    if (seen.has(folder) || !existsSync(join(dir, "post.txt"))) return [];
    seen.add(folder);
    const meta = existsSync(join(dir, "meta.json")) ? JSON.parse(readFileSync(join(dir, "meta.json"), "utf8")) : {};
    const date = e.publishedAt.slice(0, 10);
    const slug = folder.replace(/^\d+-/, "");
    const isTip = meta.series === "quick-byte";
    const num = String(meta.num || "").padStart(2, "0");
    return [{
      folder, date, url: e.url, slug, isTip, num,
      dirName: isTip ? `${num}-${slug.replace(/^qb\d+-/, "")}` : `${date}-${slug}`,
      title: isTip ? (meta.title || (meta.topic || slug).replace(/^Quick Byte:\s*/i, "")) : (meta.topic || slug.replace(/-/g, " ")),
      tag: PILLARS[(meta.pillar || "").toLowerCase()] || "Engineering",
      // Since 2026-12-07 posts are links only (the image carries the content): the page is the image + the LinkedIn
      // link, no text; the tag comes from the original caption (post.full.txt). Older posts keep their text.
      tagText: readFileSync(join(dir, existsSync(join(dir, "post.full.txt")) ? "post.full.txt" : "post.txt"), "utf8"),
      // LinkedIn-style bullets (→ / •) become Markdown list items so they don't merge into one paragraph
      text: /^▶ YouTube:/.test(readFileSync(join(dir, "post.txt"), "utf8").trim()) ? "" : readFileSync(join(dir, "post.txt"), "utf8").replace(/\r\n/g, "\n").trim()
        .replace(/^[ \t]*[→•▪◦]\s*/gm, "- "),
      alt: existsSync(join(dir, "alt.txt")) ? readFileSync(join(dir, "alt.txt"), "utf8").trim() : (meta.topic || slug),
      sources: (meta.sources || []).map((s) => (String(s).match(/https?:\/\/\S+/) || [])[0]).filter(Boolean),
      image: join(SITE, "assets", "images", "posts", `${folder}.jpg`),
    }];
  });
const all = posts;
const HASHTAG_TAGS = [["#angular", "Angular"], ["#react", "React"], ["#nodejs", "Node.js"], ["#ai", "AI"]];
for (const p of all) {
  const tags = (p.tagText.match(/#\w+/g) || []).map((t) => t.toLowerCase());
  p.tipTag = (HASHTAG_TAGS.find(([h]) => tags.includes(h)) || [null, p.tag === "Node.js" ? "Backend" : p.tag])[1];
}
const tips = all.filter((p) => p.isTip); // Quick Byte series -> quick-bytes/ gallery
posts = all.filter((p) => !p.isTip); // long-form articles -> notes/
log(`${posts.length} article(s), ${tips.length} quick byte(s)`);

// ---------- 1) engineering-notes articles + index
mkdirSync(join(NOTES, "notes"), { recursive: true });
for (const p of posts) {
  const dir = join(NOTES, "notes", p.dirName);
  mkdirSync(dir, { recursive: true });
  const hasImg = existsSync(p.image);
  if (hasImg) copyFileSync(p.image, join(dir, "cover.jpg"));
  const sources = p.sources.length ? `\n\n---\n\n**Sources**\n\n${p.sources.map((s) => `- <${s.replace(/[)>.,]+$/, "")}>`).join("\n")}` : "";
  const md = `# ${p.title}

\`${p.tag}\` · ${fmt(p.date)} · [Originally posted on LinkedIn](${p.url})

${hasImg ? `<img src="cover.jpg" alt="${p.alt.replace(/"/g, "&quot;")}" width="420">\n\n` : ""}${p.text}${sources}

---

[← All notes](../../README.md) · [Discuss on LinkedIn](${p.url}) · [hesham-gamal.com](https://hesham-gamal.com)
`;
  writeFileSync(join(dir, "README.md"), md, "utf8");
}
// ---------- 1b) Quick Bytes: one page per tip + a gallery index
const GH = "https://github.com/hesham-gamal/engineering-notes/blob/main";
if (tips.length) {
  mkdirSync(join(NOTES, "quick-bytes"), { recursive: true });
  for (const t of tips) {
    const dir = join(NOTES, "quick-bytes", t.dirName);
    mkdirSync(dir, { recursive: true });
    const hasImg = existsSync(t.image);
    if (hasImg) copyFileSync(t.image, join(dir, "image.jpg"));
    const sources = t.sources.length ? `\n\n---\n\n**Sources**\n\n${t.sources.map((s) => `- <${s.replace(/[)>.,]+$/, "")}>`).join("\n")}` : "";
    const md = `# Quick Byte #${t.num} — ${t.title}

\`${t.tipTag}\` · ${fmt(t.date)} · [Originally posted on LinkedIn](${t.url})

${hasImg ? `<img src="image.jpg" alt="${t.alt.replace(/"/g, "&quot;")}" width="540">\n\n` : ""}${t.text}${sources}

---

[← All Quick Bytes](../README.md) · [Discuss on LinkedIn](${t.url}) · [hesham-gamal.com](https://hesham-gamal.com/#quick-bytes)
`;
    writeFileSync(join(dir, "README.md"), md, "utf8");
  }
  // gallery: 3 tips per row, newest first
  const cell = (t) => `<a href="${t.dirName}/README.md"><img src="${t.dirName}/image.jpg" alt="Quick Byte #${t.num}: ${t.title.replace(/"/g, "&quot;")}" width="260"></a><br><sub><b>#${t.num}</b> · <a href="${t.dirName}/README.md">${t.title}</a></sub>`;
  const rowsQ = [];
  for (let k = 0; k < tips.length; k += 3) {
    const chunk = tips.slice(k, k + 3);
    rowsQ.push(`<tr>\n${chunk.map((t) => `<td align="center" valign="top" width="33%">${cell(t)}</td>`).join("\n")}\n</tr>`);
  }
  const gallery = `# Quick Bytes

One idea, one picture — short visual tips and comparisons on **Angular**, **React**, **Node.js**, **AI** and **architecture**, by [Hesham Gamal](https://hesham-gamal.com).

A new one is posted on [LinkedIn](${LINKEDIN_ACTIVITY}) every morning and added here automatically — and in Arabic on my [Facebook Page](https://www.facebook.com/heshamgamaldev).

<table>
${rowsQ.join("\n")}
</table>

---

[← Engineering notes](../README.md) · [Follow on LinkedIn](${LINKEDIN_ACTIVITY}) · [hesham-gamal.com](https://hesham-gamal.com/#quick-bytes)
`;
  writeFileSync(join(NOTES, "quick-bytes", "README.md"), gallery, "utf8");
  log(`engineering-notes: ${tips.length} quick byte(s) written`);
}

// ---------- engineering-notes index (articles + latest Quick Bytes)
const rows = posts.map((p) => `| ${fmt(p.date)} | [${p.title}](notes/${p.dirName}/README.md) | ${p.tag} | [LinkedIn](${p.url}) |`).join("\n");
const latestTips = tips.slice(0, 4);
const tipsBlock = latestTips.length ? `
## Quick Bytes

Short visual tips, one a day. [See all ${tips.length} →](quick-bytes/README.md)

<table>
<tr>
${latestTips.map((t) => `<td align="center" valign="top" width="25%"><a href="quick-bytes/${t.dirName}/README.md"><img src="quick-bytes/${t.dirName}/image.jpg" alt="Quick Byte #${t.num}: ${t.title.replace(/"/g, "&quot;")}" width="190"></a><br><sub><b>#${t.num}</b> ${t.title}</sub></td>`).join("\n")}
</tr>
</table>
` : "";
const index = `# Engineering notes

Practical notes from building enterprise web platforms and AI-powered products with **Angular**, **React** and **Node.js** — written by [Hesham Gamal](https://hesham-gamal.com), Senior Software Engineer.

Each note was first published on [LinkedIn](${LINKEDIN_ACTIVITY}); this repository keeps the full text, the visuals and the sources in one searchable place. New notes are added automatically when a post goes live.
${tipsBlock}
## Articles

| Date | Note | Topic | |
|---|---|---|---|
${rows}

---

Follow along on [LinkedIn](${LINKEDIN_ACTIVITY}) · [hesham-gamal.com](https://hesham-gamal.com) · [GitHub](https://github.com/hesham-gamal)
`;
writeFileSync(join(NOTES, "README.md"), index, "utf8");
log(`engineering-notes: ${posts.length} note(s) written`);

// ---------- 2) profile README: latest articles + latest Quick Bytes
const profileReadme = join(PROFILE, "README.md");
if (existsSync(profileReadme)) {
  let md = readFileSync(profileReadme, "utf8");
  const replaceBlock = (START, END, body) => {
    const i = md.indexOf(START), j = md.indexOf(END);
    if (i < 0 || j < i) return false;
    md = md.slice(0, i) + `${START}\n${body}\n${END}` + md.slice(j + END.length);
    return true;
  };
  replaceBlock("<!-- linkedin-posts:start -->", "<!-- linkedin-posts:end -->", posts.slice(0, 5).map((p) =>
    `- [${p.title}](${GH}/notes/${p.dirName}/README.md) — ${fmt(p.date)} · [LinkedIn](${p.url})`).join("\n"));
  const qbBody = tips.length
    ? `<table>\n<tr>\n${tips.slice(0, 4).map((t) => `<td align="center" valign="top" width="25%"><a href="${GH}/quick-bytes/${t.dirName}/README.md"><img src="https://raw.githubusercontent.com/hesham-gamal/engineering-notes/main/quick-bytes/${t.dirName}/image.jpg" alt="Quick Byte #${t.num}: ${t.title.replace(/"/g, "&quot;")}" width="170"></a><br><sub><b>#${t.num}</b> ${t.title}</sub></td>`).join("\n")}\n</tr>\n</table>\n\n[All Quick Bytes →](https://github.com/hesham-gamal/engineering-notes/tree/main/quick-bytes)`
    : "_A new visual tip every morning — starting soon._";
  replaceBlock("<!-- quick-bytes:start -->", "<!-- quick-bytes:end -->", qbBody);
  writeFileSync(profileReadme, md, "utf8");
  log("profile README: latest posts and quick bytes updated");
}

// ---------- 3) commit + push whatever changed
function commitPush(repo, paths, message) {
  if (!existsSync(join(repo, ".git"))) { log(`skip ${basename(repo)}: not a git repo`); return; }
  const git = (...a) => execFileSync("git", ["-C", repo, ...a], { encoding: "utf8" }).trim();
  paths = paths.filter((p) => existsSync(join(repo, p)));
  git("add", "--", ...paths);
  if (!git("status", "--porcelain", "--", ...paths)) { log(`${basename(repo)}: no changes`); return; }
  git("commit", "-q", "-m", message);
  if (PUSH) { git("push", "-q"); log(`${basename(repo)}: committed and pushed`); }
  else log(`${basename(repo)}: committed (not pushed, --no-push)`);
}
const newest = all[0];
const latest = newest ? (newest.isTip ? `Quick Byte #${newest.num}: ${newest.title}` : newest.title) : "LinkedIn posts";
let failed = false;
if (DRY) { log("dry run: nothing committed"); process.exit(0); }
for (const [repo, paths, msg] of [
  [NOTES, ["README.md", "notes", "quick-bytes"], `Notes: sync published LinkedIn posts (latest: ${latest})`],
  [PROFILE, ["README.md"], `Profile: latest posts (${latest})`],
  [SITE, ["index.html", "assets/images/posts", "assets/images/youtube", "assets/images/facebook"], `Insights: sync LinkedIn posts (latest: ${latest})`],
]) {
  try { commitPush(repo, paths.filter((p) => existsSync(join(repo, p))), msg); } catch (e) { failed = true; log(`${basename(repo)}: ${e.message.split("\n")[0]}`); }
}
process.exit(failed ? 2 : 0);
