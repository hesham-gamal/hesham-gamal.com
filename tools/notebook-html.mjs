// Notebook look: one-time markup change for index.html (idempotent: does nothing if already applied).
// the YouTube grid becomes a full-width slider, exactly like the LinkedIn / Facebook sliders (same site.js code).
// The <!-- youtube:start/end --> markers stay inside the list, so tools/sync-youtube.mjs keeps working.
export function notebookHtml(html) {
  return html.replace(
    /(\n\s*)<ul class="yt-grid reveal" aria-label="Latest YouTube videos">([\s\S]*?<!-- youtube:end -->)\s*<\/ul>\s*<\/div>\s*<\/section>/,
    (_, nl, inner) => `${nl}</div>
      <div class="slider reveal" data-slider>
        <ul class="slider-track yt-track" data-slider-track tabindex="0" aria-label="Latest YouTube videos, scroll horizontally">${inner}
        </ul>
        <div class="container slider-controls">
          <div class="slider-progress" aria-hidden="true"><span data-slider-progress></span></div>
          <div class="slider-buttons">
            <button type="button" class="slider-btn" data-slider-prev aria-label="Previous videos"><svg class="icon" aria-hidden="true" style="transform:rotate(180deg)"><use href="#i-arrow"/></svg></button>
            <button type="button" class="slider-btn" data-slider-next aria-label="Next videos"><svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></button>
          </div>
        </div>
      </div>
    </section>`);
}


// node tools/notebook-html.mjs --apply   -> rewrites index.html once (YouTube slider + notebook.css link)
if (process.argv.includes("--apply")) {
  const { readFileSync, writeFileSync } = await import("node:fs");
  const f = new URL("../index.html", import.meta.url);
  let html = readFileSync(f, "utf8");
  const before = html;
  html = notebookHtml(html);
  if (!html.includes("notebook.css")) html = html.replace(/(<link[^>]+site\.css[^>]*>)/, `$1
  <link rel="stylesheet" href="assets/css/notebook.css?v=1" />`);
  if (html === before) console.log("index.html: already has the Notebook look");
  else { writeFileSync(f, html, "utf8"); console.log("index.html: Notebook look applied"); }
}
