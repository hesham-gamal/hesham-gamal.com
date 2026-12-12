// Removes the Facebook Page from the homepage (Hesham, 2026-12-12: the Page is deleted; LinkedIn + YouTube only).
//   import { withoutFacebook } from "./remove-facebook.mjs"   -> used by tools/preview-notebook.mjs (preview only)
//   node tools/remove-facebook.mjs --apply                    -> writes index.html (only after Hesham approved the preview)
// Removes: the #facebook section, the Facebook link in the contact list, the Page in "sameAs", the unused icon,
// and "facebook" from the Social menu link. Safe to run twice.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export function withoutFacebook(html) {
  let h = html;
  // the whole Facebook section (comment line + <section ... id="facebook"> ... </section>)
  h = h.replace(/\r?\n[ \t]*<!-- =+ Facebook Page[^\n]*-->\r?\n[ \t]*<section class="section insights facebook" id="facebook"[\s\S]*?<\/section>(\r?\n)/, "$1");
  // contact / footer link
  h = h.replace(/\r?\n[ \t]*<li><a data-brand="facebook"[^\n]*<\/li>/g, "");
  // structured data: drop the Page from sameAs (and the comma before it)
  h = h.replace(/,\s*\r?\n\s*"https:\/\/www\.facebook\.com\/heshamgamaldev"/, "");
  // the now-unused icon
  h = h.replace(/\r?\n[ \t]*<symbol id="i-facebook"[^\n]*<\/symbol>/, "");
  // menu: "Social" stands for YouTube + LinkedIn only
  h = h.replace(/data-also="linkedin facebook"/g, 'data-also="linkedin"');
  return h;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1] && process.argv.includes("--apply")) {
  const f = new URL("../index.html", import.meta.url);
  const before = readFileSync(f, "utf8"), after = withoutFacebook(before);
  if (after === before) { console.log("index.html: no Facebook left, nothing changed"); process.exit(0); }
  writeFileSync(f, after, "utf8");
  console.log(`index.html: Facebook removed (${before.length - after.length} characters)`);
}
