#!/usr/bin/env node
/**
 * Sync the latest long-form YouTube videos into the portfolio's "YouTube" section.
 *
 * Reads the channel's public RSS feed (no API key), skips Shorts, takes the newest videos and writes:
 *   - assets/images/youtube/<videoId>.jpg   (640x360, from the video's YouTube thumbnail)
 *   - the video cards in index.html          (between the youtube:start/end markers)
 *
 * Usage (from the site folder):  node tools/sync-youtube.mjs [--max 6]
 * If the feed can't be reached, the page is left unchanged (exit 0) so publishing never breaks.
 * Windows only for image resizing (PowerShell + System.Drawing; no npm packages).
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, unlinkSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";

const SITE = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CHANNEL_ID = "UCivdYw62wnmHdbqXihi6FeA"; // youtube.com/@hesham-gamal
const args = process.argv.slice(2);
const MAX = Number(args[args.indexOf("--max") + 1]) || 6;
const UA = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) portfolio-sync" };

const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const unxml = (t) => t.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");

async function isShort(id) {
  // /shorts/<id> answers 200 for a Short and redirects to /watch for a normal video
  try {
    const r = await fetch(`https://www.youtube.com/shorts/${id}`, { method: "HEAD", redirect: "manual", headers: UA });
    return r.status === 200;
  } catch { return false; }
}

async function thumbnail(id) {
  const dest = join(SITE, "assets", "images", "youtube", `${id}.jpg`);
  if (existsSync(dest)) return true;
  mkdirSync(dirname(dest), { recursive: true });
  for (const size of ["maxresdefault", "sddefault", "hqdefault"]) {
    const r = await fetch(`https://i.ytimg.com/vi/${id}/${size}.jpg`, { headers: UA }).catch(() => null);
    if (!r || !r.ok) continue;
    const tmp = join(tmpdir(), `yt-${id}.jpg`);
    writeFileSync(tmp, Buffer.from(await r.arrayBuffer()));
    const q = (s) => s.replace(/'/g, "''");
    execFileSync("powershell", ["-NoProfile", "-NonInteractive", "-Command", `
Add-Type -AssemblyName System.Drawing
$img = [System.Drawing.Image]::FromFile('${q(tmp)}')
$bmp = New-Object System.Drawing.Bitmap 640, 360
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.InterpolationMode = 'HighQualityBicubic'; $g.PixelOffsetMode = 'HighQuality'
$h = [int]($img.Width * 9 / 16); $y = [int](($img.Height - $h) / 2)
$g.DrawImage($img, (New-Object System.Drawing.Rectangle 0, 0, 640, 360), (New-Object System.Drawing.Rectangle 0, $y, $img.Width, $h), 'Pixel')
$codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$p = New-Object System.Drawing.Imaging.EncoderParameters 1
$p.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality, [long]84)
$bmp.Save('${q(dest)}', $codec, $p)
$g.Dispose(); $bmp.Dispose(); $img.Dispose()`], { stdio: "inherit" });
    unlinkSync(tmp);
    return true;
  }
  return false;
}

let xml;
try {
  const r = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${CHANNEL_ID}`, { headers: UA });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  xml = await r.text();
} catch (e) {
  console.log(`YouTube feed unavailable (${e.message}); section left unchanged.`);
  process.exit(0);
}

const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => ({
  id: (e.match(/<yt:videoId>([^<]+)/) || [])[1],
  title: unxml((e.match(/<title>([^<]+)/) || [])[1] || ""),
  published: (e.match(/<published>([^<]+)/) || [])[1] || "",
})).filter((v) => v.id);

const videos = [];
for (const v of entries) {
  if (videos.length >= MAX) break;
  // Shorts and the channel trailer ("Welcome — ...") are not Deep Dives
  if (/quick byte|^welcome\b|trailer/i.test(v.title) || (await isShort(v.id))) continue;
  const m = v.title.match(/^#\s*(\d+)\s*[-–—:]\s*(.+)$/);
  const num = m ? m[1].padStart(2, "0") : "";
  const title = m ? m[2] : v.title;
  const hasThumb = await thumbnail(v.id);
  videos.push({ ...v, num, title, thumb: hasThumb ? `assets/images/youtube/${v.id}.jpg` : `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg` });
}

const card = (v) => `            <li class="yt-card">
              <a class="yt-link" href="https://www.youtube.com/watch?v=${v.id}" target="_blank" rel="noopener" aria-label="${esc(v.title)} — watch on YouTube (opens in a new tab)">
                <span class="yt-media"><img src="${v.thumb}" alt="" width="640" height="360" loading="lazy" decoding="async" /><span class="yt-play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z"/></svg></span></span>
                <span class="yt-body">${v.num ? `<span class="yt-num">Deep Dive #${v.num}</span>` : ""}<span class="yt-title">${esc(v.title)}</span></span>
              </a>
            </li>`;

const indexPath = join(SITE, "index.html");
let html = readFileSync(indexPath, "utf8");
const S = "<!-- youtube:start -->", E = "<!-- youtube:end -->";
const i = html.indexOf(S), j = html.indexOf(E);
if (i < 0 || j < i) { console.error("youtube markers not found in index.html"); process.exit(1); }
if (!videos.length) { console.log("No long videos in the feed yet; section left unchanged."); process.exit(0); }
const nl = html.includes("\r\n") ? "\r\n" : "\n"; // keep the file's own line endings
html = html.slice(0, i) + `${S}\n${videos.map(card).join("\n")}\n            ${E}`.replace(/\n/g, nl) + html.slice(j + E.length);
writeFileSync(indexPath, html, "utf8");
console.log(`Synced ${videos.length} YouTube video(s) into index.html:`);
for (const v of videos) console.log(`  ${v.published.slice(0, 10)}  ${v.num ? "#" + v.num + " " : ""}${v.title}`);
