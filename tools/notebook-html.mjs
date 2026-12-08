// Notebook look: one-time markup changes for index.html. Every step is idempotent (does nothing if already applied),
// so the preview server can run them on the live index.html too.
//   node tools/notebook-html.mjs --apply   -> rewrites index.html once

const controls = (what) => `
        <div class="container slider-controls">
          <div class="slider-progress" aria-hidden="true"><span data-slider-progress></span></div>
          <div class="slider-buttons">
            <button type="button" class="slider-btn" data-slider-prev aria-label="Previous ${what}"><svg class="icon" aria-hidden="true" style="transform:rotate(180deg)"><use href="#i-arrow"/></svg></button>
            <button type="button" class="slider-btn" data-slider-next aria-label="Next ${what}"><svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></button>
          </div>
        </div>`;

// 1) YouTube grid -> full-width slider, like LinkedIn / Facebook (same site.js code).
//    The <!-- youtube:start/end --> markers stay inside the list, so tools/sync-youtube.mjs keeps working.
function youtubeSlider(html) {
  return html.replace(
    /(\n\s*)<ul class="yt-grid reveal" aria-label="Latest YouTube videos">([\s\S]*?<!-- youtube:end -->)\s*<\/ul>\s*<\/div>\s*<\/section>/,
    (_, nl, inner) => `${nl}</div>
      <div class="slider reveal" data-slider>
        <ul class="slider-track yt-track" data-slider-track tabindex="0" aria-label="Latest YouTube videos, scroll horizontally">${inner}
        </ul>${controls("videos")}
      </div>
    </section>`);
}

// 2) Work: no filters, a slider, and without the 6 case studies (they have their own section above).
function workSlider(html) {
  const start = html.indexOf('<section class="section work" id="work"');
  if (start < 0 || !html.includes("data-work-grid", start)) return html;
  const end = html.indexOf("</section>", start) + "</section>".length;
  let s = html.slice(start, end);
  s = s.replace(/\s*<div class="filters reveal"[\s\S]*?<\/div>\s*<p class="sr-only" aria-live="polite" data-filter-status><\/p>/, "");
  s = s.replace(/\s*<!-- Enterprise \/ gov \/ banking: open case studies -->/, "");
  s = s.replace(/\s*<li class="work-item"[^>]*>\s*<button[^>]*data-case-open[\s\S]*?<\/li>/g, "");
  const count = (s.match(/<li class="work-item"/g) || []).length;
  s = s.replace(/<div class="work-summary reveal">[\s\S]*?<\/div>/,
    `<div class="work-summary reveal">\n            <span><strong>${count}</strong> websites &amp; products</span>\n          </div>`);
  s = s.replace(/<div class="work-stage">\s*<ul class="work-grid" data-work-grid>/,
    `<div class="slider reveal" data-slider>\n        <ul class="slider-track work-track" data-slider-track tabindex="0" aria-label="Selected work, scroll horizontally">`);
  s = s.replace(/<\/ul>\s*<\/div>\s*<\/section>$/, `</ul>${controls("projects")}\n      </div>\n    </section>`);
  return html.slice(0, start) + s + html.slice(end);
}

// 3) Footer: only the bottom line (© + Download CV). The contact block above already has every link.
function slimFooter(html) {
  return html.replace(/\s*<div class="footer-top">[\s\S]*?<\/ul>\s*<\/div>(?=\s*<div class="footer-bottom">)/, "");
}

export function notebookHtml(html) {
  return slimFooter(workSlider(youtubeSlider(html)));
}

if (process.argv.includes("--apply")) {
  const { readFileSync, writeFileSync } = await import("node:fs");
  const f = new URL("../index.html", import.meta.url);
  let html = readFileSync(f, "utf8");
  const before = html;
  html = notebookHtml(html);
  if (!html.includes("notebook.css")) html = html.replace(/(<link[^>]+site\.css[^>]*>)/, `$1\n  <link rel="stylesheet" href="assets/css/notebook.css?v=1" />`);
  if (html === before) console.log("index.html: already up to date");
  else { writeFileSync(f, html, "utf8"); console.log("index.html: Notebook changes applied"); }
}
