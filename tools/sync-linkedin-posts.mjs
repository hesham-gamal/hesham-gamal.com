#!/usr/bin/env node
/**
 * Sync published LinkedIn posts into the portfolio: articles go to the "Insights" slider,
 * Quick Byte tips (meta.series === "quick-byte") go to the "Quick Bytes" grid.
 *
 * Reads the LinkedIn content engine's publish log (G:\my brand\linkedin\content\published.jsonl),
 * takes each post's topic, first paragraph, image and LinkedIn URL, and writes:
 *   - assets/images/posts/<folder>.jpg   (540x675, resized from the post image)
 *   - the slider cards in index.html     (between the linkedin-posts:start/end markers)
 *
 * Usage (from the site folder):
 *   node tools/sync-linkedin-posts.mjs
 *   node tools/sync-linkedin-posts.mjs --content "G:\my brand\linkedin\content" --max 12
 *
 * The cards are written as static HTML so search engines can read them.
 * Windows only for image resizing (uses PowerShell + System.Drawing; no npm packages).
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { join, dirname, basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const SITE = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const CONTENT = resolve(arg("content", "G:\\my brand\\linkedin\\content"));
const MAX = Number(arg("max", "12"));
const TIPS_MAX = Number(arg("tips", "8"));

const PILLARS = {
  frontend: "Frontend",
  architecture: "Architecture",
  ai: "AI",
  backend: "Node.js",
  node: "Node.js",
  career: "Career",
  rtl: "Arabic / RTL",
  i18n: "Arabic / RTL",
  security: "Security",
  enterprise: "Enterprise",
};

const esc = (t) =>
  String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const excerpt = (text, max = 190) => {
  const first = text.trim().split(/\r?\n\s*\r?\n/)[0].replace(/\s+/g, " ").trim();
  if (first.length <= max) return first;
  const cut = first.slice(0, max);
  return cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;:.\-–—]+$/, "") + "…";
};

const fmtDate = (iso) =>
  new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });

function resizeImage(src, dest) {
  // Only regenerate when the source is newer than the existing copy
  if (existsSync(dest) && statSync(dest).mtimeMs >= statSync(src).mtimeMs) return;
  const ps = `
Add-Type -AssemblyName System.Drawing
$img = [System.Drawing.Image]::FromFile('${src.replace(/'/g, "''")}')
$bmp = New-Object System.Drawing.Bitmap 540, 675
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.InterpolationMode = 'HighQualityBicubic'; $g.PixelOffsetMode = 'HighQuality'; $g.SmoothingMode = 'HighQuality'
$g.Clear([System.Drawing.Color]::White)
$g.DrawImage($img, 0, 0, 540, 675)
$codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$p = New-Object System.Drawing.Imaging.EncoderParameters 1
$p.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality, [long]84)
$bmp.Save('${dest.replace(/'/g, "''")}', $codec, $p)
$g.Dispose(); $bmp.Dispose(); $img.Dispose()`;
  execFileSync("powershell", ["-NoProfile", "-NonInteractive", "-Command", ps], { stdio: "inherit" });
}

// Fallback cover for a post published without an image: a title card in the same
// dark style as the post images (gradient, pink->purple accent, kicker, title, name).
function titleCover(dest, kicker, title) {
  if (existsSync(dest)) return;
  const q = (s) => s.replace(/'/g, "''");
  const ps = `
Add-Type -AssemblyName System.Drawing
$bmp = New-Object System.Drawing.Bitmap 540, 675
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = 'AntiAlias'; $g.TextRenderingHint = 'AntiAliasGridFit'
$rect = New-Object System.Drawing.Rectangle 0, 0, 540, 675
$bg = New-Object System.Drawing.Drawing2D.LinearGradientBrush $rect, ([System.Drawing.ColorTranslator]::FromHtml('#0f1226')), ([System.Drawing.ColorTranslator]::FromHtml('#1a1036')), 45
$g.FillRectangle($bg, $rect)
$bar = New-Object System.Drawing.Rectangle 40, 48, 60, 4
$acc = New-Object System.Drawing.Drawing2D.LinearGradientBrush $bar, ([System.Drawing.ColorTranslator]::FromHtml('#ff2d6f')), ([System.Drawing.ColorTranslator]::FromHtml('#a855f7')), 0
$g.FillRectangle($acc, $bar)
$pink = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml('#ff5c8d'))
$white = [System.Drawing.Brushes]::White
$muted = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml('#b9bdd6'))
$g.DrawString('${q(kicker.toUpperCase())}', (New-Object System.Drawing.Font 'Segoe UI Semibold', 11), $pink, 38, 68)
$tf = New-Object System.Drawing.Font 'Segoe UI', 30, ([System.Drawing.FontStyle]::Bold)
$g.DrawString('${q(title)}', $tf, $white, (New-Object System.Drawing.RectangleF 36, 100, 470, 460))
$pen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(30, 255, 255, 255))
$g.DrawLine($pen, 40, 612, 500, 612)
$g.DrawString('Hesham Gamal', (New-Object System.Drawing.Font 'Segoe UI Semibold', 10.5), $white, 38, 628)
$sf = New-Object System.Drawing.StringFormat; $sf.Alignment = 'Far'
$g.DrawString('Angular · React · Node.js', (New-Object System.Drawing.Font 'Segoe UI', 10), $muted, (New-Object System.Drawing.RectangleF 240, 629, 262, 24), $sf)
$codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$p = New-Object System.Drawing.Imaging.EncoderParameters 1
$p.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality, [long]88)
$bmp.Save('${q(dest)}', $codec, $p)
$g.Dispose(); $bmp.Dispose()`;
  execFileSync("powershell", ["-NoProfile", "-NonInteractive", "-Command", ps], { stdio: "inherit" });
}

// ---- read the publish log
const logPath = join(CONTENT, "published.jsonl");
if (!existsSync(logPath)) {
  console.error(`Publish log not found: ${logPath}`);
  process.exit(1);
}
const entries = readFileSync(logPath, "utf8")
  .split(/\r?\n/)
  .filter(Boolean)
  .map((l) => JSON.parse(l))
  .filter((e) => e.url && e.source);

// Quick Byte tips get a more specific tag from their hashtags (Angular / React / Node.js / AI)
const HASHTAG_TAGS = [["#angular", "Angular"], ["#react", "React"], ["#nodejs", "Node.js"], ["#ai", "AI"]];
const tipTag = (text, fallback) => {
  const tags = (text.match(/#\w+/g) || []).map((t) => t.toLowerCase());
  for (const [h, label] of HASHTAG_TAGS) if (tags.includes(h)) return label;
  return fallback;
};

const postDir = (folder) => [join(CONTENT, "..", "posts", folder), join(CONTENT, "..", "published", folder)].find((d) => existsSync(join(d, "post.txt"))) || join(CONTENT, "..", "posts", folder);
// newest first, one card per post folder
const seen = new Set();
const posts = []; // long-form articles -> Insights slider
const tips = []; // Quick Byte series -> Quick Bytes grid
for (const e of entries.sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt))) {
  const folder = basename(e.source.replace(/\\/g, "/"));
  if (seen.has(folder)) continue;
  seen.add(folder);
  const dir = postDir(folder);
  if (!existsSync(join(dir, "post.txt"))) continue;
  const meta = existsSync(join(dir, "meta.json")) ? JSON.parse(readFileSync(join(dir, "meta.json"), "utf8")) : {};
  const text = readFileSync(join(dir, "post.txt"), "utf8");
  // Since 2026-12-07 posts are links only (the image carries the content): no excerpt on the site; the tag comes
  // from the original caption kept in post.full.txt.
  const linksOnly = /^▶ YouTube:/.test(text.trim());
  const fullText = existsSync(join(dir, "post.full.txt")) ? readFileSync(join(dir, "post.full.txt"), "utf8") : text;
  const alt = existsSync(join(dir, "alt.txt")) ? readFileSync(join(dir, "alt.txt"), "utf8").trim() : meta.topic || folder;
  // video posts: "Promote YouTube video 07 (07 - Name)" is an internal topic, visitors see "Video: Name"
  const title = (meta.topic || folder.replace(/^\d+-/, "").replace(/-/g, " ")).replace(/^Promote YouTube video \d+ \(\d+ - (.+)\)$/, "Video: $1");
  const tag = PILLARS[(meta.pillar || "").toLowerCase()] || "Engineering";
  const png = join(dir, "image.png");
  const outDir = join(SITE, "assets", "images", "posts");
  const jpg = join(outDir, `${folder}.jpg`);
  mkdirSync(outDir, { recursive: true });
  const hasOwnImage = existsSync(png);
  if (hasOwnImage) resizeImage(png, jpg);
  else titleCover(jpg, tag, title); // published without an image -> generated title card
  const item = {
    folder,
    url: e.url,
    date: e.publishedAt,
    title,
    tag,
    excerpt: linksOnly ? "" : excerpt(text),
    alt: hasOwnImage ? alt : `Title card: ${title}`,
    image: `assets/images/posts/${folder}.jpg`,
  };
  if (meta.series === "quick-byte") {
    tips.push({ ...item, num: meta.num, title: meta.title || title.replace(/^Quick Byte:\s*/i, ""), tag: tipTag(fullText, meta.pillar === "backend" ? "Backend" : tag) });
  } else {
    posts.push(item);
  }
}
// Since 2026-12-07 the site has ONE LinkedIn section with every post (articles + tips, newest first) when the
// quick-bytes markers are gone; older pages keep the separate Insights slider + Quick Bytes grid.
const indexPath = join(SITE, arg("index", "index.html")); // --index index.next.html for a preview copy
let html = readFileSync(indexPath, "utf8");
const QS = "<!-- quick-bytes:start -->";
const QE = "<!-- quick-bytes:end -->";
const ONE_SECTION = html.indexOf(QS) < 0;
if (ONE_SECTION) {
  const ALL_MAX = Number(arg("all", "200"));
  posts.push(...tips.map((t) => ({ ...t, title: t.num ? `Quick Byte #${String(t.num).padStart(2, "0")}: ${t.title}` : t.title })));
  posts.sort((a, b) => new Date(b.date) - new Date(a.date));
  posts.splice(ALL_MAX);
  tips.length = 0;
} else {
  posts.splice(MAX);
  tips.splice(TIPS_MAX);
}

// ---- build static card markup
const card = (p) => `            <li class="post-card">
              <a class="post-link" href="${esc(p.url)}" target="_blank" rel="noopener" aria-label="${esc(p.title)} — read on LinkedIn (opens in a new tab)">
                <span class="post-media">${p.image ? `<img src="${p.image}" alt="${esc(p.alt)}" width="540" height="675" loading="lazy" decoding="async" />` : ""}</span>
                <span class="post-body">
                  <span class="post-meta"><span class="post-tag">${esc(p.tag)}</span><time datetime="${p.date.slice(0, 10)}">${fmtDate(p.date)}</time></span>
                  <span class="post-title">${esc(p.title)}</span>
${p.excerpt ? `                  <span class="post-excerpt">${esc(p.excerpt)}</span>
` : ""}                  <span class="post-cta">Read on LinkedIn <svg class="icon" aria-hidden="true"><use href="#i-arrow-up-right"/></svg></span>
                </span>
              </a>
            </li>`;

const START = "<!-- linkedin-posts:start -->";
const END = "<!-- linkedin-posts:end -->";
const i = html.indexOf(START);
const j = html.indexOf(END);
if (i < 0 || j < 0) {
  console.error("Markers not found in index.html");
  process.exit(1);
}
const block = `${START}\n${posts.map(card).join("\n")}\n            ${END}`;
html = html.slice(0, i) + block + html.slice(j + END.length);

// ---- Quick Bytes grid (hidden, with its nav links, until the first tip is published)
const tipCard = (t) => {
  const num = t.num ? `#${String(t.num).padStart(2, "0")}` : "";
  return `            <li class="qb-card">
              <a class="qb-link" href="${esc(t.url)}" target="_blank" rel="noopener" aria-label="Quick Byte ${num}: ${esc(t.title)} — view on LinkedIn (opens in a new tab)">
                <span class="qb-media"><img src="${t.image}" alt="${esc(t.alt)}" width="540" height="675" loading="lazy" decoding="async" /></span>
                <span class="qb-body">
                  <span class="qb-meta"><span class="qb-num">${num}</span><span class="qb-tag">${esc(t.tag)}</span><time datetime="${t.date.slice(0, 10)}">${fmtDate(t.date)}</time></span>
                  <span class="qb-title">${esc(t.title)}</span>
                </span>
              </a>
            </li>`;
};
const qi = html.indexOf(QS);
const qj = html.indexOf(QE);
if (qi >= 0 && qj > qi) {
  html = html.slice(0, qi) + `${QS}\n${tips.map(tipCard).join("\n")}\n            ${QE}` + html.slice(qj + QE.length);
  const hide = tips.length ? "" : " hidden";
  html = html
    .replace(/<section class="section quick-bytes" id="quick-bytes" aria-labelledby="qb-title"( hidden)?>/, `<section class="section quick-bytes" id="quick-bytes" aria-labelledby="qb-title"${hide}>`)
    .replace(/<li data-qb-nav( hidden)?>/g, `<li data-qb-nav${hide}>`);
} else if (!ONE_SECTION) {
  console.warn("Quick Bytes markers not found in index.html; skipping the tips grid");
}
writeFileSync(indexPath, html, "utf8");

console.log(`Synced ${posts.length} LinkedIn post(s) into index.html:`);
for (const p of posts) console.log(`  ${p.date.slice(0, 10)}  ${p.title}`);
console.log(`Quick Bytes: ${tips.length} tip(s)${tips.length ? "" : " (section hidden until the first one is published)"}`);
for (const t of tips) console.log(`  ${t.date.slice(0, 10)}  #${t.num} ${t.title}`);
