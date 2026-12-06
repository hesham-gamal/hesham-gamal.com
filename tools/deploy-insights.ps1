# Fallback only: tools/deploy.mjs (Node) is the main uploader now.
# Uploads the LinkedIn slider (index.html + assets/images/posts/*.jpg) to hesham-gamal.com over FTP.
# Called automatically after each LinkedIn publish (G:\my brand\linkedin\engine\scripts\run-scheduled.ps1),
# or run by hand:
#     powershell -ExecutionPolicy Bypass -File G:\my brand\hesham-gamal.com\tools\deploy-insights.ps1
#     ... -Test    check the connection and the live site, upload nothing
#     ... -Force   upload even if the live site does not look like the new design yet
# Credentials come from tools\ftp-setup.ps1 (encrypted per Windows user). Uses curl.exe built into Windows.
# ASCII only: Windows PowerShell 5.1 reads BOM-less files as ANSI.
#     ... -Files index.html,Hesham_Gamal.pdf   upload exactly these site files (paths relative to the site folder)
param([switch]$Test, [switch]$Force, [string]$ConfigPath, [string[]]$Files)

$ErrorActionPreference = 'Stop'
$site = Split-Path -Parent $PSScriptRoot
$cfgFile = if ($ConfigPath) { $ConfigPath } else { Join-Path $env:APPDATA 'hesham-gamal-deploy\ftp.xml' }
$curl = Join-Path $env:SystemRoot 'System32\curl.exe'

function Say([string]$msg) { Write-Output ("[deploy] " + $msg) }

if (-not (Test-Path $cfgFile)) { Say "skipped: FTP is not set up yet (run tools\ftp-setup.ps1)"; exit 0 }
if (-not (Test-Path $curl)) { Say "error: curl.exe not found at $curl"; exit 2 }
$cfg = Import-Clixml $cfgFile
# RemoteDir may be empty when the FTP account already opens inside the website folder
$base = "ftp://$($cfg.Host):$($cfg.Port)"
if ($cfg.RemoteDir) { $base += '/' + $cfg.RemoteDir.Trim('/') }

# ---- Safety: only upload once the new site (with the Insights slider) is live on the server.
$liveOk = $false
try {
  $page = Invoke-WebRequest -Uri ($cfg.SiteUrl + '/?deploy-check=' + [DateTime]::UtcNow.Ticks) -UseBasicParsing -TimeoutSec 30
  $liveOk = $page.Content -match 'linkedin-posts:start'
} catch { Say ("could not reach " + $cfg.SiteUrl + ": " + $_.Exception.Message) }
if ($liveOk) { Say "live site has the new design: OK" } else { Say "live site does not have the new design yet" }

# ---- curl reads the login from a temporary config file, so the password never appears on a command line.
$tmp = Join-Path $env:TEMP ("hg-ftp-" + [guid]::NewGuid().ToString('N') + '.cfg')
$user = $cfg.Credential.UserName
$pass = $cfg.Credential.GetNetworkCredential().Password
$q = { param($s) '"' + ($s -replace '\\', '\\' -replace '"', '\"') + '"' }
Set-Content -Path $tmp -Encoding ASCII -Value ('user = ' + (& $q ($user + ':' + $pass)))
$pass = $null

function Invoke-Curl([string[]]$curlArgs) {
  # Encrypted FTP (explicit TLS) is required. If the host's certificate does not match its name
  # (common on shared hosting) retry once, still encrypted, without certificate name checks.
  # curl writes errors to stderr; in PowerShell 5.1 that must not stop the script.
  $ErrorActionPreference = 'Continue'
  $common = @('-sS', '--ssl-reqd', '--connect-timeout', '30', '-K', $tmp)
  $out = & $curl @common @curlArgs 2>&1
  $code = $LASTEXITCODE
  if ($code -eq 60 -or $code -eq 35 -or $code -eq 51) {
    $out = & $curl @common '--insecure' @curlArgs 2>&1
    $code = $LASTEXITCODE
  }
  return @{ Code = $code; Out = ((@($out) | ForEach-Object { "$_" }) -join "`n").Trim() }
}

try {
  if ($Test) {
    $r = Invoke-Curl @('--list-only', ($base + '/'))
    if ($r.Code -ne 0) { Say ("FTP connection FAILED (curl exit " + $r.Code + "): " + $r.Out); exit 3 }
    $names = $r.Out -split "`r?`n"
    Say ("FTP connection OK. " + $names.Count + " entries in /" + $cfg.RemoteDir + ": " + (($names | Select-Object -First 25) -join ', '))
    if ($names -contains 'index.html') { Say "found index.html in that folder: the folder is right" }
    else { Say "WARNING: no index.html in /$($cfg.RemoteDir) - check the website folder name" }
    exit 0
  }

  if (-not $liveOk -and -not $Force) {
    Say "skipped upload: upload the full new site once first (then uploads run automatically)"
    exit 0
  }

  if ($Files) {
    $toUpload = @($Files | ForEach-Object { Get-Item (Join-Path $site ($_ -replace '/', '\')) })
  } else {
    $toUpload = @(Get-Item (Join-Path $site 'index.html'))
    foreach ($dir in @('assets\images\posts', 'assets\images\youtube')) {
      $full = Join-Path $site $dir
      if (Test-Path $full) { $toUpload += Get-ChildItem $full -Filter '*.jpg' }
    }
  }

  $failed = 0
  foreach ($f in $toUpload) {
    $rel = $f.FullName.Substring($site.Length + 1) -replace '\\', '/'
    $r = Invoke-Curl @('--ftp-create-dirs', '-T', $f.FullName, ($base + '/' + $rel))
    if ($r.Code -eq 0) { Say ("uploaded " + $rel) } else { $failed++; Say ("FAILED " + $rel + " (curl exit " + $r.Code + "): " + $r.Out) }
  }
  if ($failed -gt 0) { exit 4 }

  # ---- Verify: the live page now lists the newest post
  $newest = Select-String -Path (Join-Path $site 'index.html') -Pattern 'linkedin\.com/feed/update/[^"]+' | Select-Object -First 1
  if ($newest) {
    Start-Sleep -Seconds 3
    $check = Invoke-WebRequest -Uri ($cfg.SiteUrl + '/?deploy-verify=' + [DateTime]::UtcNow.Ticks) -UseBasicParsing -TimeoutSec 30
    if ($check.Content -match [regex]::Escape($newest.Matches[0].Value)) { Say "verified: newest post is live on the site" }
    else { Say "uploaded, but the live page does not show the newest post yet (server cache?)" }
  }
  exit 0
}
finally {
  Remove-Item $tmp -Force -ErrorAction SilentlyContinue
}
