#!/usr/bin/env node
/**
 * Uploads the site's auto-updated files to hesham-gamal.com over encrypted FTP (Node port of deploy-insights.ps1).
 * Called after each LinkedIn publish (G:\my brand\linkedin\engine\scripts\run-scheduled.mjs), or by hand:
 *   node tools/deploy.mjs                      index.html + site.css + notebook.css + assets/images/{posts,youtube}/*.jpg
 *   node tools/deploy.mjs --files a,b          exactly these site files (paths relative to the site folder)
 *   node tools/deploy.mjs --test               check the FTP connection and the live site, upload nothing
 *   node tools/deploy.mjs --force              upload even if the live site does not look like the new design yet
 * The FTP login is the one saved by tools\ftp-setup.ps1 (%APPDATA%\hesham-gamal-deploy\ftp.xml, protected
 * for this Windows user with DPAPI). It is decrypted in memory and handed to curl.exe through a temporary
 * config file, so the password never appears on a command line.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";

const SITE = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const flag = (n) => args.includes(`--${n}`);
const opt = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const say = (m) => console.log(`[deploy] ${m}`);

const cfgFile = opt("config") || join(process.env.APPDATA || "", "hesham-gamal-deploy", "ftp.xml");
const CURL = join(process.env.SystemRoot || "C:\\Windows", "System32", "curl.exe");
if (!existsSync(cfgFile)) { say("skipped: FTP is not set up yet (run tools\\ftp-setup.ps1)"); process.exit(0); }
if (!existsSync(CURL)) { say(`error: curl.exe not found at ${CURL}`); process.exit(2); }

// Read the DPAPI-protected settings (only the current Windows user can decrypt them).
const ps = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command",
  "$c = Import-Clixml -LiteralPath $env:HG_FTP_CFG; " +
  "[pscustomobject]@{ host = $c.Host; port = $c.Port; dir = $c.RemoteDir; site = $c.SiteUrl; " +
  "user = $c.Credential.UserName; pass = $c.Credential.GetNetworkCredential().Password } | ConvertTo-Json -Compress"],
  { encoding: "utf8", windowsHide: true, env: { ...process.env, HG_FTP_CFG: cfgFile } });
let cfg;
try { cfg = JSON.parse(ps.stdout.trim()); } catch { say(`error: could not read the FTP settings: ${(ps.stderr || "").trim()}`); process.exit(2); }

let base = `ftp://${cfg.host}:${cfg.port}`;
if (cfg.dir) base += "/" + String(cfg.dir).replace(/^\/+|\/+$/g, "");
const siteUrl = String(cfg.site).replace(/\/+$/, "");

async function getPage(tag) {
  const r = await fetch(`${siteUrl}/?${tag}=${Date.now()}`, { signal: AbortSignal.timeout(30000) });
  return r.text();
}

// Safety: only upload once the new design (with the Insights slider) is live on the server.
let liveOk = false;
try { liveOk = (await getPage("deploy-check")).includes("linkedin-posts:start"); }
catch (e) { say(`could not reach ${siteUrl}: ${e.message}`); }
say(liveOk ? "live site has the new design: OK" : "live site does not have the new design yet");

const tmp = join(tmpdir(), `hg-ftp-${randomUUID().replace(/-/g, "")}.cfg`);
const q = (s) => '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
writeFileSync(tmp, `user = ${q(`${cfg.user}:${cfg.pass}`)}\n`, { encoding: "ascii", mode: 0o600 });
cfg.pass = null;

function curl(curlArgs) {
  // Encrypted FTP (explicit TLS) is required. If the host's certificate does not match its name
  // (common on shared hosting) retry once, still encrypted, without certificate name checks.
  const common = ["-sS", "--ssl-reqd", "--connect-timeout", "30", "-K", tmp];
  let r = spawnSync(CURL, [...common, ...curlArgs], { encoding: "utf8", windowsHide: true, maxBuffer: 16 * 1024 * 1024 });
  if ([35, 51, 60].includes(r.status)) r = spawnSync(CURL, [...common, "--insecure", ...curlArgs], { encoding: "utf8", windowsHide: true, maxBuffer: 16 * 1024 * 1024 });
  return { code: r.status ?? 1, out: `${r.stdout || ""}${r.stderr || ""}`.trim() };
}

let exitCode = 0;
try {
  if (flag("test")) {
    const r = curl(["--list-only", base + "/"]);
    if (r.code !== 0) { say(`FTP connection FAILED (curl exit ${r.code}): ${r.out}`); exitCode = 3; }
    else {
      const names = r.out.split(/\r?\n/);
      say(`FTP connection OK. ${names.length} entries in /${cfg.dir || ""}: ${names.slice(0, 25).join(", ")}`);
      say(names.includes("index.html") ? "found index.html in that folder: the folder is right"
        : `WARNING: no index.html in /${cfg.dir || ""} - check the website folder name`);
    }
  } else if (!liveOk && !flag("force")) {
    say("skipped upload: upload the full new site once first (then uploads run automatically)");
  } else {
    let files;
    const list = opt("files");
    if (list) files = list.split(",").map((f) => f.trim().replace(/\\/g, "/")).filter(Boolean);
    else {
      // the page and its stylesheet always travel together (a new section needs both)
      files = ["assets/css/site.css", "assets/css/notebook.css", "index.html"].filter((f) => existsSync(join(SITE, f)));
      for (const dir of ["assets/images/posts", "assets/images/youtube", "assets/images/facebook"]) {
        const full = join(SITE, dir);
        if (existsSync(full)) files.push(...readdirSync(full).filter((n) => /\.jpg$/i.test(n)).map((n) => `${dir}/${n}`));
      }
    }
    let failed = 0;
    for (const rel of files) {
      const full = join(SITE, rel);
      if (!existsSync(full)) { failed++; say(`FAILED ${rel} (file not found)`); continue; }
      const r = curl(["--ftp-create-dirs", "-T", full, `${base}/${rel}`]);
      if (r.code === 0) say(`uploaded ${rel}`); else { failed++; say(`FAILED ${rel} (curl exit ${r.code}): ${r.out}`); }
    }
    if (failed) exitCode = 4;
    else {
      // Verify: the live page now lists the newest post
      const newest = (readFileSync(join(SITE, "index.html"), "utf8").match(/linkedin\.com\/feed\/update\/[^"]+/) || [])[0];
      if (newest) {
        await new Promise((r) => setTimeout(r, 3000));
        try {
          say((await getPage("deploy-verify")).includes(newest) ? "verified: newest post is live on the site"
            : "uploaded, but the live page does not show the newest post yet (server cache?)");
        } catch (e) { say(`uploaded, but could not re-check the live page: ${e.message}`); }
      }
    }
  }
} finally {
  try { unlinkSync(tmp); } catch {}
}
process.exit(exitCode);
