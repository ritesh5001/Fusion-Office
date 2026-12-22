# Packs build/win (FusionOffice.exe + site) into an MSIX package for the
# Microsoft Store. Runs on Windows with the Windows 10/11 SDK (makeappx, makepri):
# the GitHub Actions workflow .github/workflows/windows-app.yml calls it.
#
# The Store signs the package itself, so the .msix this makes is unsigned.
# For a Store build, pass the three identity values exactly as Partner Center
# shows them under the app → Product identity.
param(
  [Parameter(Mandatory)] [string] $Version,          # 1.0.0 → package version 1.0.0.0
  [Parameter(Mandatory)] [string] $IdentityName,     # Package/Identity/Name
  [Parameter(Mandatory)] [string] $Publisher,        # Package/Identity/Publisher, "CN=..."
  [Parameter(Mandatory)] [string] $PublisherDisplayName,
  [Parameter(Mandatory)] [string] $Out,              # path of the .msix to write
  [string] $AppDir = "build/win"
)
$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")

$sdk = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\10.*\x64\makeappx.exe" |
  Sort-Object FullName | Select-Object -Last 1
if (-not $sdk) { throw "makeappx.exe not found: install the Windows 10/11 SDK" }
$bin = $sdk.DirectoryName

$layout = "build/msix/layout"
$pri = "build/msix/pri"
Remove-Item -Recurse -Force build/msix -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force $layout, $pri | Out-Null

# App files, tile images and the manifest with this build's identity.
Copy-Item -Recurse "$AppDir/*" $layout
Copy-Item -Recurse windows/msix/Assets "$layout/Assets"
$v = if ($Version -match '^\d+\.\d+\.\d+$') { "$Version.0" } else { $Version }
$esc = { param($s) [System.Security.SecurityElement]::Escape($s) }
(Get-Content -Raw windows/msix/AppxManifest.xml).
  Replace("{{IDENTITY_NAME}}", (& $esc $IdentityName)).
  Replace("{{PUBLISHER}}", (& $esc $Publisher)).
  Replace("{{PUBLISHER_DISPLAY_NAME}}", (& $esc $PublisherDisplayName)).
  Replace("{{VERSION}}", $v) |
  Set-Content -Encoding utf8 "$layout/AppxManifest.xml"

# resources.pri maps Assets\X.png to the scale-100/200 and taskbar variants.
# Index only the images and manifest, not the 2,000 site files.
Copy-Item -Recurse windows/msix/Assets "$pri/Assets"
Copy-Item "$layout/AppxManifest.xml" $pri
& "$bin\makepri.exe" createconfig /cf "$pri/priconfig.xml" /dq en-US /pv 10.0.0 /o | Out-Null
if ($LASTEXITCODE) { throw "makepri createconfig failed" }
& "$bin\makepri.exe" new /pr $pri /cf "$pri/priconfig.xml" /mn "$pri/AppxManifest.xml" /of "$layout/resources.pri" /o
if ($LASTEXITCODE) { throw "makepri new failed" }

New-Item -ItemType Directory -Force (Split-Path $Out) | Out-Null
& "$bin\makeappx.exe" pack /d $layout /p $Out /o
if ($LASTEXITCODE) { throw "makeappx pack failed" }
Write-Host "Built $Out ($([math]::Round((Get-Item $Out).Length / 1MB, 1)) MB), version $v, identity $IdentityName"
