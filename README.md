# hesham-gamal.com

Source of my personal portfolio — **[hesham-gamal.com](https://hesham-gamal.com)**.

Hand-built with plain HTML, CSS and vanilla JavaScript: no framework, no build step, no runtime dependencies.

![Portfolio preview](assets/images/og-hesham-gamal.jpg)

## Highlights

- **Design system in plain CSS** — tokens on `:root`, a light theme by default and an opt-in dark theme (remembered per visitor, applied before first paint to avoid a flash).
- **Accessible by default** — semantic landmarks, skip link, keyboard-friendly navigation, native `<dialog>` case studies with focus return, visible focus styles and full `prefers-reduced-motion` support.
- **SEO & sharing** — Schema.org `Person`, `ProfilePage` and `ItemList` structured data, Open Graph / X cards, sitemap with images, canonical URL and clean redirects in `.htaccess`.
- **Performance** — optimized JPEG assets with explicit dimensions (no layout shift), lazy loading, a preloaded hero image, gzip and long-lived caching.
- **Analytics** — Google Analytics 4 that only loads on the live domain, with events for CV downloads, contact clicks, case-study opens and filters.
- **LinkedIn posts slider + Quick Bytes** — `tools/sync-linkedin-posts.mjs` reads my LinkedIn content engine's publish log and writes the latest articles into the Insights slider, and the daily Quick Byte tips into their own image grid, as static HTML (so search engines can read them); `tools/deploy-insights.ps1` uploads the result over encrypted FTP and verifies it is live. `tools/sync-github.mjs` mirrors both to [engineering-notes](https://github.com/hesham-gamal/engineering-notes). All of it runs automatically after each scheduled post.

## Structure

```
index.html                 the whole site (one page + case-study dialogs)
assets/css/site.css        design system, components, light & dark themes
assets/js/site.js          interactions: nav, reveal, filters, dialogs, slider, theme, analytics events
assets/images/             portrait, logo, client logos, project thumbnails, post images
tools/                     LinkedIn sync + deploy scripts (Node.js / PowerShell)
404.html, robots.txt, sitemap.xml, manifest.webmanifest, .htaccess
```

## Run locally

Any static file server works, for example:

```bash
python -m http.server 5510
```

Then open http://localhost:5510.

---

© Hesham Gamal · [LinkedIn](https://www.linkedin.com/in/hesham-gamal-883905427/) · [GitHub](https://github.com/hesham-gamal)
