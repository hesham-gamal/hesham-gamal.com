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

// 4) Career timeline, compact: bullet points go behind "Show details"; the Patexs card lists its clients as chips
//    with a link to Case Studies (the same 6 projects are described there, so nothing is said twice).
const CLIENTS = ["Riyadh Economic Forum", "Social Development Bank", "HRSD (Masar)", "Riyad Bank", "ZATCA", "IMSIU"];
function compactTimeline(html) {
  const start = html.indexOf('<section class="section experience" id="experience"');
  if (start < 0) return html;
  const end = html.indexOf("</section>", start);
  let s = html.slice(start, end).replace('<ol class="timeline" data-timeline>', '<ol class="timeline timeline-nb" data-timeline>');
  // Patexs: client chips + link, and keep only the last (non-project) bullet for the details
  s = s.replace(/<ul class="role-points">\s*<li><strong>Riyadh Economic Forum \(AI\)<\/strong>[\s\S]*?(<li>Raise quality[\s\S]*?<\/li>)\s*<\/ul>/,
    (_, quality) => `<div class="role-clients">
                <span class="role-clients-k">Clients</span>
                <ul class="role-client-list">${CLIENTS.map((c) => `<li>${c}</li>`).join("")}</ul>
                <a class="role-cases" href="#case-studies">See the 6 case studies ↓</a>
              </div>
              <ul class="role-points">
                ${quality}
              </ul>`);
  // every bullet list goes behind "Show details" (once)
  s = s.replace(/(<ul class="role-points">[\s\S]*?<\/ul>)/g, (m, ul, off, str) =>
    /<summary>Show details<\/summary>\s*$/.test(str.slice(0, off)) ? m
      : `<details class="role-more"><summary>Show details</summary>\n              ${ul}\n              </details>`);
  return html.slice(0, start) + s + html.slice(end);
}

// 5) About repeated the hero, the Patexs job and the case studies. Remove it; "At a glance" becomes #about
//    (menu "01 About" + scroll cue still work) and gets the one new line as a "How I work" row.
function glanceAsAbout(html) {
  html = html.replace(/\s*<!-- =+ About =+ -->\s*<section class="section about" id="about"[\s\S]*?<\/section>/, "");
  html = html.replace('<section class="glance" aria-labelledby="glance-title">', '<section class="glance" id="about" aria-labelledby="glance-title">');
  if (!html.includes("<dt>How I work</dt>")) {
    html = html.replace(/(<div><dt>Languages<\/dt><dd>[\s\S]*?<\/dd><\/div>)/,
      `$1\n            <div class="glance-wide"><dt>How I work</dt><dd>Mentoring · code reviews · Agile/Scrum with backend, UX, QA, AI &amp; product teams · bilingual Arabic/English interfaces, accessibility &amp; performance</dd></div>`);
  }
  return html;
}

// 6) One "Social" link instead of YouTube / LinkedIn / Facebook (header + mobile menu). It points to the first of the
//    three sections and stays highlighted on all three (data-also, read by site.js). Numbers: Social 06, Contact 07.
function socialLink(html) {
  html = html.replace(
    /<li><a class="nav-link" href="#videos">YouTube<\/a><\/li>\s*<li><a class="nav-link" href="#linkedin">LinkedIn<\/a><\/li>\s*<li><a class="nav-link" href="#facebook">Facebook<\/a><\/li>/,
    '<li><a class="nav-link" href="#videos" data-also="linkedin facebook">Social</a></li>');
  html = html.replace(
    /<li><a href="#videos"><span>06<\/span>YouTube<\/a><\/li>\s*<li><a href="#linkedin"><span>07<\/span>LinkedIn<\/a><\/li>\s*<li><a href="#facebook"><span>08<\/span>Facebook<\/a><\/li>\s*<li><a href="#contact"><span>09<\/span>Contact<\/a><\/li>/,
    '<li><a href="#videos"><span>06</span>Social</a></li>\n          <li><a href="#contact"><span>07</span>Contact</a></li>');
  html = html.replace('<p class="eyebrow reveal"><span>06</span> YouTube</p>', '<p class="eyebrow reveal"><span>06</span> Social · YouTube</p>');
  html = html.replace('<p class="eyebrow reveal"><span>07</span> LinkedIn</p>', '<p class="eyebrow reveal"><span>06</span> Social · LinkedIn</p>');
  html = html.replace('<p class="eyebrow reveal"><span>08</span> Facebook</p>', '<p class="eyebrow reveal"><span>06</span> Social · Facebook</p>');
  html = html.replace('<p class="eyebrow"><span>09</span> Contact</p>', '<p class="eyebrow"><span>07</span> Contact</p>');
  html = html.replace("assets/js/site.js?v=10", "assets/js/site.js?v=11");
  return html;
}

// 7) Trust strip ("Delivered digital services for ...") removed: the same clients are in the timeline and Case Studies.
function noTrustStrip(html) {
  return html.replace(/\s*<!-- =+ Trust strip =+ -->\s*<section class="trust"[\s\S]*?<\/section>/, "");
}

// 8) Full-width layout (no boxed 1200px container): a body class that notebook.css reads.
function fullWidth(html) {
  return html.replace("<body>", '<body class="nb-full">');
}

// 9) "Work with me": 4 services (no prices: ask for a quote) before Contact. Email + WhatsApp only.
//    Every line is built from what the site already says (Angular/React/Node, the AI archive assistant, RTL, mentoring).
const SVC = [
  ["i-code", "Freelance projects", "Angular or React front ends for web apps and portals — a new build, or taking over an existing codebase.", ["Angular", "React", "TypeScript", "Node.js"], "Freelance project"],
  ["i-tools", "Consulting & code review", "A senior review of your front end: architecture, performance, accessibility and Arabic/English (RTL) interfaces.", ["Architecture", "Performance", "Accessibility", "RTL"], "Consulting / code review"],
  ["i-ai", "AI features", "Add an AI assistant to your product: chat, document search and answers with sources — like the archive assistant I built for the Riyadh Economic Forum.", ["AI chat", "RAG", "React", "Node.js"], "AI feature"],
  ["i-layers", "Mentoring", "1:1 sessions for frontend developers: code reviews, Angular & React, and the next step in your career — in Arabic or English.", ["Code review", "Angular", "React", "Career"], "Mentoring"],
];
function servicesSection(html) {
  if (html.includes('id="services"')) return html;
  const mail = (s) => `mailto:hesham.gamal23192@gmail.com?subject=${encodeURIComponent(s)}`;
  const cards = SVC.map(([icon, h, p, tags, subj], i) => `
          <li class="svc-card reveal" style="--i:${i}">
            <span class="svc-icon"><svg class="icon" aria-hidden="true"><use href="#${icon}"/></svg></span>
            <h3>${h}</h3>
            <p>${p}</p>
            <ul class="tech-list">${tags.map((t) => `<li>${t}</li>`).join("")}</ul>
            <a class="svc-cta" href="${mail(subj)}">Ask for a quote <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></a>
          </li>`).join("");
  const section = `
    <!-- ============ Work with me ============ -->
    <section class="section services" id="services" aria-labelledby="services-title">
      <div class="container">
        <div class="section-head section-head-row">
          <div>
            <p class="eyebrow reveal"><span>07</span> Work with me</p>
            <h2 class="section-title reveal" id="services-title">Need a hand with your <span class="text-gradient">product?</span></h2>
          </div>
          <p class="section-sub reveal">Besides full-time roles, I take on a small number of freelance, consulting and mentoring requests. No fixed prices — tell me about your project and I’ll reply with a quote.</p>
        </div>
        <ul class="svc-grid">${cards}
        </ul>
        <div class="svc-actions reveal">
          <a class="btn btn-primary" href="${mail("Work with me")}"><svg class="icon" aria-hidden="true"><use href="#i-mail"/></svg> Email me</a>
          <a class="btn btn-ghost" href="https://wa.me/201090353855" target="_blank" rel="noopener"><svg class="icon" aria-hidden="true"><use href="#i-whatsapp"/></svg> WhatsApp</a>
        </div>
      </div>
    </section>
`;
  html = html.replace(/(\n\s*<!-- =+ Contact =+ -->)/, `${section}$1`);
  html = html.replace('<p class="eyebrow"><span>07</span> Contact</p>', '<p class="eyebrow"><span>08</span> Contact</p>');
  html = html.replace('<li><a class="nav-link" href="#contact">Contact</a></li>', '<li><a class="nav-link" href="#services">Services</a></li>\n          <li><a class="nav-link" href="#contact">Contact</a></li>');
  html = html.replace('<li><a href="#contact"><span>07</span>Contact</a></li>', '<li><a href="#services"><span>07</span>Services</a></li>\n          <li><a href="#contact"><span>08</span>Contact</a></li>');
  return html;
}

export function notebookHtml(html) {
  return servicesSection(fullWidth(noTrustStrip(socialLink(glanceAsAbout(compactTimeline(slimFooter(workSlider(youtubeSlider(html)))))))));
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
