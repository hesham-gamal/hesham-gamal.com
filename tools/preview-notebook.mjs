#!/usr/bin/env node
// Local-only preview of the Notebook look: serves this website folder on http://127.0.0.1:5541 and adds
// assets/css/notebook.css to index.html on the fly. index.html on disk is NOT changed, nothing is uploaded or pushed.
//   node tools/preview-notebook.mjs
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { join, extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { notebookHtml } from "./notebook-html.mjs";
import { withoutFacebook } from "./remove-facebook.mjs"; // preview of the site without the Facebook Page (2026-12-12)

const SITE = resolve(fileURLToPath(new URL("..", import.meta.url)));
const PORT = Number(process.env.PORT || 5541);
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".png": "image/png", ".svg": "image/svg+xml", ".webp": "image/webp", ".pdf": "application/pdf", ".json": "application/json", ".webmanifest": "application/manifest+json", ".ico": "image/x-icon", ".woff2": "font/woff2" };

createServer((req, res) => {
  let path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (path.endsWith("/")) path += "index.html";
  const file = resolve(join(SITE, path));
  if (!file.startsWith(SITE + sep) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); return res.end("not found"); }
  let body = readFileSync(file);
  if (file === join(SITE, "index.html")) {
    body = withoutFacebook(notebookHtml(body.toString("utf8")));
    if (!body.includes("notebook.css")) body = body.replace(/(<link[^>]+site\.css[^>]*>)/, `$1\n  <link rel="stylesheet" href="assets/css/notebook.css?v=${Date.now()}" />`);
  }
  res.writeHead(200, { "Content-Type": TYPES[extname(file).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-store" });
  res.end(body);
}).listen(PORT, "127.0.0.1", () => console.log(`Notebook preview: http://127.0.0.1:${PORT}`));
