#!/usr/bin/env node
/**
 * Mirror published LinkedIn posts to GitHub.
 *
 *  1. engineering-notes repo  -> one article per published post (notes/<date>-<slug>/README.md + image)
 *                                 and an index README listing every article
 *  2. profile README repo     -> the "Latest posts on LinkedIn" block between the linkedin-posts markers
 *  3. this site's repo        -> commits index.html + assets/images/posts after the slider sync
 *
 * Then commits and pushes each repo that changed (git uses the GitHub CLI credential helper).
 *
 * Usage:  node tools/sync-github.mjs [--no-push] [--content G:\linkedin\content]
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
const CONTENT = resolve(arg("content", "G:\\linkedin\\content"));
const PROFILE_ROOT = resolve(arg("profiles", "G:\\github-profile"));
const NOTES = join(PROFILE_ROOT, "engineering-notes");
const PROFILE = join(PROFILE_ROOT, "hesham-gamal");
const LINKEDIN_ACTIVITY = "https://www.linkedin.com/in/hesham-gamal-883905427/recent-activity/all/";

const PILLARS = { frontend: "Frontend", architecture: "Architecture", ai: "AI", backend: "Node.js", node: "Node.js",
  career: "Career", rtl: "Arabic / RTL", i18n: "Arabic / RTL", security: "Security", enterprise: "Enterprise" };
const fmt = (iso) => new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
const log = (m) => console.log(`[github] ${m}`);

// ---------- read published posts (newest first, one per folder)
const logPath = join(CONTENT, "published.jsonl");
if (!existsSync(logPath)) { console.error(`Publish log not found: ${logPath}`); process.exit(1); }
const seen = new Set();
const posts = readFileSync(logPath, "utf8").split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l))
  .filter((e) => e.url && e.source)
  .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt))
  .flatMap((e) => {
    const folder = basename(e.source.replace(/\\/g, "/"));
    const dir = join(CONTENT, "posts", folder);
    if (seen.has(folder) || !existsSync(join(dir, "post.txt"))) return [];
    seen.add(folder);
    const meta = existsSync(join(dir, "meta.json")) ? JSON.parse(readFileSync(join(dir, "meta.json"), "utf8")) : {};
    const date = e.publishedAt.slice(0, 10);
    const slug = folder.replace(/^\d+-/, "");
    return [{
      folder, date, url: e.url, slug,
      dirName: `${date}-${slug}`,
      title: meta.topic || slug.replace(/-/g, " "),
      tag: PILLARS[(meta.pillar || "").toLowerCase()] || "Engineering",
      // LinkedIn-style bullets (→ / •) become Markdown list items so they don't merge into one paragraph
      text: readFileSync(join(dir, "post.txt"), "utf8").replace(/\r\n/g, "\n").trim()
        .replace(/^[ \t]*[→•▪◦]\s*/gm, "- "),
      alt: existsSync(join(dir, "alt.txt")) ? readFileSync(join(dir, "alt.txt"), "utf8").trim() : (meta.topic || slug),
      sources: (meta.sources || []).map((s) => (String(s).match(/https?:\/\/\S+/) || [])[0]).filter(Boolean),
      image: join(SITE, "assets", "images", "posts", `${folder}.jpg`),
    }];
  });
log(`${posts.length} published post(s)`);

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
const rows = posts.map((p) => `| ${fmt(p.date)} | [${p.title}](notes/${p.dirName}/README.md) | ${p.tag} | [LinkedIn](${p.url}) |`).join("\n");
const index = `# Engineering notes

Practical notes from building enterprise web platforms and AI-powered products with **Angular**, **React** and **Node.js** — written by [Hesham Gamal](https://hesham-gamal.com), Senior Software Engineer.

Each note was first published on [LinkedIn](${LINKEDIN_ACTIVITY}); this repository keeps the full text, the visuals and the sources in one searchable place. New notes are added automatically when a post goes live.

| Date | Note | Topic | |
|---|---|---|---|
${rows}

---

Follow along on [LinkedIn](${LINKEDIN_ACTIVITY}) · [hesham-gamal.com](https://hesham-gamal.com) · [GitHub](https://github.com/hesham-gamal)
`;
writeFileSync(join(NOTES, "README.md"), index, "utf8");
log(`engineering-notes: ${posts.length} note(s) written`);

// ---------- 2) profile README latest posts block
const profileReadme = join(PROFILE, "README.md");
if (existsSync(profileReadme)) {
  const START = "<!-- linkedin-posts:start -->", END = "<!-- linkedin-posts:end -->";
  let md = readFileSync(profileReadme, "utf8");
  const i = md.indexOf(START), j = md.indexOf(END);
  if (i >= 0 && j > i) {
    const list = posts.slice(0, 5).map((p) =>
      `- [${p.title}](https://github.com/hesham-gamal/engineering-notes/blob/main/notes/${p.dirName}/README.md) — ${fmt(p.date)} · [LinkedIn](${p.url})`).join("\n");
    md = md.slice(0, i) + `${START}\n${list}\n${END}` + md.slice(j + END.length);
    writeFileSync(profileReadme, md, "utf8");
    log("profile README: latest posts updated");
  }
}

// ---------- 3) commit + push whatever changed
function commitPush(repo, paths, message) {
  if (!existsSync(join(repo, ".git"))) { log(`skip ${basename(repo)}: not a git repo`); return; }
  const git = (...a) => execFileSync("git", ["-C", repo, ...a], { encoding: "utf8" }).trim();
  git("add", "--", ...paths);
  if (!git("status", "--porcelain", "--", ...paths)) { log(`${basename(repo)}: no changes`); return; }
  git("commit", "-q", "-m", message);
  if (PUSH) { git("push", "-q"); log(`${basename(repo)}: committed and pushed`); }
  else log(`${basename(repo)}: committed (not pushed, --no-push)`);
}
const latest = posts[0] ? `${posts[0].title}` : "LinkedIn posts";
let failed = false;
for (const [repo, paths, msg] of [
  [NOTES, ["README.md", "notes"], `Notes: sync published LinkedIn posts (latest: ${latest})`],
  [PROFILE, ["README.md"], `Profile: latest posts (${latest})`],
  [SITE, ["index.html", "assets/images/posts"], `Insights: sync LinkedIn posts (latest: ${latest})`],
]) {
  try { commitPush(repo, paths, msg); } catch (e) { failed = true; log(`${basename(repo)}: ${e.message.split("\n")[0]}`); }
}
process.exit(failed ? 2 : 0);
