# Captures the Chrome Web Store screenshots (1280x800 PNG) into this folder, and the
# promo tiles into store/tiles, with headless Chrome (or Edge). The scenes run the
# real extension code on a sample article through test/preview.html and
# test/chrome-stub.js.
#
# Serve the project folder first, then run from the project folder:
#   python -m http.server 8000
#   .\store\screenshots\capture.ps1
#   .\store\screenshots\capture.ps1 -Only tiles   # just the promo tiles (any part of the path)
param([string]$BaseUrl = 'http://localhost:8000', [string]$Only = '')
$ErrorActionPreference = 'Stop'

$browser = @(
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $browser) { throw 'Chrome or Edge was not found.' }

try {
  Invoke-WebRequest "$BaseUrl/manifest.json" -UseBasicParsing | Out-Null
} catch {
  throw "Nothing is serving the project at $BaseUrl. Run 'python -m http.server 8000' in the project folder first."
}

$article = 'store/screenshots/article.html?stub&scene='
$library = '../store/screenshots/sample-library.json'
$inPreview = [uri]::EscapeDataString("../${article}marks") # article as the page beside the library
# Out is relative to this folder; Size defaults to the store's 1280x800 screenshots.
$shots = @(
  @{ Out = '1-highlight.png'; Url = "${article}toolbar" }
  @{ Out = '2-side-panel.png'; Url = "test/preview.html?ui=panel&side=right&seed=$library&page=$inPreview" }
  @{ Out = '3-bookmark.png'; Url = "test/preview.html?ui=popup&float&colors=c4b5fd,99f6e4&seed=$library&page=$inPreview" }
  @{ Out = '4-to-learn.png'; Url = "test/preview.html?ui=tab&page=none&seed=$library&view=learn" }
  @{ Out = '5-progress.png'; Url = "test/preview.html?ui=tab&page=none&seed=$library&view=timeline" }
  # The promo tiles (store/tiles/tiles.html).
  @{ Out = '..\tiles\small-tile.png'; Url = 'store/tiles/tiles.html?tile=small'; Size = '440,280' }
  @{ Out = '..\tiles\marquee.png'; Url = 'store/tiles/tiles.html?tile=marquee'; Size = '1400,560' }
) | Where-Object { -not $Only -or $_.Out -like "*$Only*" }

foreach ($shot in $shots) {
  $out = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot $shot.Out))
  $size = if ($shot.Size) { $shot.Size } else { '1280,800' }
  $profileDir = Join-Path ([IO.Path]::GetTempPath()) ('hl-screenshot-' + [guid]::NewGuid())
  $arguments = @(
    # Reduced motion: the capture happens right after a resize re-shows the toolbar,
    # before its fade-in animation could run.
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--force-prefers-reduced-motion',
    '--force-device-scale-factor=1', "--window-size=$size", '--virtual-time-budget=15000',
    "--user-data-dir=`"$profileDir`"", "--screenshot=`"$out`"", "`"$BaseUrl/$($shot.Url)`""
  )
  Start-Process -FilePath $browser -ArgumentList $arguments -Wait -NoNewWindow -RedirectStandardError (Join-Path $env:TEMP 'hl-screenshot.log')
  Remove-Item $profileDir -Recurse -Force -ErrorAction SilentlyContinue
  if (Test-Path $out) { "Saved $($shot.Out)" } else { Write-Warning "No screenshot for $($shot.Out)" }
}
