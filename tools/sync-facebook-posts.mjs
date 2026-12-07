#!/usr/bin/env node
/**
 * Sync published Facebook Page posts (Arabic, Notebook image posts) into the portfolio's Facebook section.
 *
 * Reads the engine's Facebook publish log (G:\my brand\linkedin\content\fb-published.jsonl), keeps the real
 * (non-test) image posts, takes each post's Arabic title (card.json), image and Facebook URL, and writes:
 *   - assets/images/facebook/<folder>.jpg   (540x675, resized from the post image)
 *   - the slider cards in index.html        (between the facebook-posts:start/end markers)
 *
 * Usage (from the site folder):
 *   node tools/sync-facebook-posts.mjs [--content "G:\my brand\linkedin\content"] [--facebook "G:\my brand\facebook"] [--max 200]
 * Windows only for image resizing (PowerShell + System.Drawing; no npm packages).
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const SITE = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const arg = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 && args[i + 1] ? args[i + 1] : fallback; };
const CONTENT = resolve(arg("content", "G:\\my brand\\linkedin\\content"));
const FACEBOOK = resolve(arg("facebook", "G:\\my brand\\facebook"));
const MAX = Number(arg("max", "200"));
const PAGE = "https://www.facebook.com/heshamgamaldev";

const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const fmtDate = (iso) => new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "Africa/Cairo" });

function resizeImage(src, dest) {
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

const logPath = join(CONTENT, "fb-published.jsonl");
const entries = existsSync(logPath)
  ? readFileSync(logPath, "utf8").split(/\r?\n/).filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean)
  : [];

const postDir = (folder) => [join(FACEBOOK, "posts", folder), join(FACEBOOK, "published", folder)].find((d) => existsSync(join(d, "image.png")));
const seen = new Set();
const posts = [];
for (const e of entries.filter((x) => !x.test && x.url && x.folder).sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt))) {
  if (seen.has(e.folder)) continue;
  seen.add(e.folder);
  const dir = postDir(e.folder);
  if (!dir) continue; // old videos / reels (no Notebook image): not shown on the site
  const card = existsSync(join(dir, "card.json")) ? JSON.parse(readFileSync(join(dir, "card.json"), "utf8")) : {};
  const outDir = join(SITE, "assets", "images", "facebook");
  mkdirSync(outDir, { recursive: true });
  resizeImage(join(dir, "image.png"), join(outDir, `${e.folder}.jpg`));
  posts.push({ folder: e.folder, url: e.url, date: e.publishedAt, title: card.title || e.folder, tag: (card.kicker || "").split("·")[0].trim(),
    image: `assets/images/facebook/${e.folder}.jpg` });
  if (posts.length >= MAX) break;
}

const cardHtml = (p) => `            <li class="post-card post-card-ar">
              <a class="post-link" href="${esc(p.url)}" target="_blank" rel="noopener" aria-label="${esc(p.title)} — view on Facebook (opens in a new tab)">
                <span class="post-media"><img src="${p.image}" alt="${esc(p.title)}" width="540" height="675" loading="lazy" decoding="async" /></span>
                <span class="post-body">
                  <span class="post-meta">${p.tag ? `<span class="post-tag">${esc(p.tag)}</span>` : ""}<time datetime="${p.date.slice(0, 10)}">${fmtDate(p.date)}</time></span>
                  <span class="post-title" lang="ar" dir="rtl">${esc(p.title)}</span>
                  <span class="post-cta">View on Facebook <svg class="icon" aria-hidden="true"><use href="#i-arrow-up-right"/></svg></span>
                </span>
              </a>
            </li>`;

const indexPath = join(SITE, arg("index", "index.html")); // --index index.next.html for a preview copy
let html = readFileSync(indexPath, "utf8");
const START = "<!-- facebook-posts:start -->", END = "<!-- facebook-posts:end -->";
const i = html.indexOf(START), j = html.indexOf(END);
if (i < 0 || j < i) { console.error("facebook-posts markers not found in index.html"); process.exit(1); }
html = html.slice(0, i) + `${START}\n${posts.map(cardHtml).join("\n")}${posts.length ? "\n" : ""}            ${END}` + html.slice(j + END.length);
writeFileSync(indexPath, html, "utf8");
console.log(`Synced ${posts.length} Facebook post(s) into index.html (${PAGE})`);
for (const p of posts) console.log(`  ${p.date.slice(0, 10)}  ${p.title}`);
