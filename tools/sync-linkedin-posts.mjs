#!/usr/bin/env node
/**
 * Sync published LinkedIn posts into the portfolio's "Insights" slider.
 *
 * Reads the LinkedIn content engine's publish log (G:\linkedin\content\published.jsonl),
 * takes each post's topic, first paragraph, image and LinkedIn URL, and writes:
 *   - assets/images/posts/<folder>.jpg   (540x675, resized from the post image)
 *   - the slider cards in index.html     (between the linkedin-posts:start/end markers)
 *
 * Usage (from the site folder):
 *   node tools/sync-linkedin-posts.mjs
 *   node tools/sync-linkedin-posts.mjs --content "G:\linkedin\content" --max 12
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
const CONTENT = resolve(arg("content", "G:\\linkedin\\content"));
const MAX = Number(arg("max", "12"));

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

// newest first, one card per post folder
const seen = new Set();
const posts = [];
for (const e of entries.sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt))) {
  const folder = basename(e.source.replace(/\\/g, "/"));
  if (seen.has(folder)) continue;
  seen.add(folder);
  const dir = join(CONTENT, "posts", folder);
  if (!existsSync(join(dir, "post.txt"))) continue;
  const meta = existsSync(join(dir, "meta.json")) ? JSON.parse(readFileSync(join(dir, "meta.json"), "utf8")) : {};
  const text = readFileSync(join(dir, "post.txt"), "utf8");
  const alt = existsSync(join(dir, "alt.txt")) ? readFileSync(join(dir, "alt.txt"), "utf8").trim() : meta.topic || folder;
  const title = meta.topic || folder.replace(/^\d+-/, "").replace(/-/g, " ");
  const tag = PILLARS[(meta.pillar || "").toLowerCase()] || "Engineering";
  const png = join(dir, "image.png");
  const outDir = join(SITE, "assets", "images", "posts");
  const jpg = join(outDir, `${folder}.jpg`);
  mkdirSync(outDir, { recursive: true });
  const hasOwnImage = existsSync(png);
  if (hasOwnImage) resizeImage(png, jpg);
  else titleCover(jpg, tag, title); // published without an image -> generated title card
  posts.push({
    folder,
    url: e.url,
    date: e.publishedAt,
    title,
    tag,
    excerpt: excerpt(text),
    alt: hasOwnImage ? alt : `Title card: ${title}`,
    image: `assets/images/posts/${folder}.jpg`,
  });
  if (posts.length >= MAX) break;
}

// ---- build static card markup
const card = (p) => `            <li class="post-card">
              <a class="post-link" href="${esc(p.url)}" target="_blank" rel="noopener" aria-label="${esc(p.title)} — read on LinkedIn (opens in a new tab)">
                <span class="post-media">${p.image ? `<img src="${p.image}" alt="${esc(p.alt)}" width="540" height="675" loading="lazy" decoding="async" />` : ""}</span>
                <span class="post-body">
                  <span class="post-meta"><span class="post-tag">${esc(p.tag)}</span><time datetime="${p.date.slice(0, 10)}">${fmtDate(p.date)}</time></span>
                  <span class="post-title">${esc(p.title)}</span>
                  <span class="post-excerpt">${esc(p.excerpt)}</span>
                  <span class="post-cta">Read on LinkedIn <svg class="icon" aria-hidden="true"><use href="#i-arrow-up-right"/></svg></span>
                </span>
              </a>
            </li>`;

const indexPath = join(SITE, "index.html");
let html = readFileSync(indexPath, "utf8");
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
writeFileSync(indexPath, html, "utf8");

console.log(`Synced ${posts.length} LinkedIn post(s) into index.html:`);
for (const p of posts) console.log(`  ${p.date.slice(0, 10)}  ${p.title}`);
