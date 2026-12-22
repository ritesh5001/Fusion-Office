# Helpers for testing the Windows app on a CI machine (dot-source this file).
$ErrorActionPreference = "Stop"
$script:Base = "http://127.0.0.1:47821"

# Waits until the app's built-in server answers.
function Wait-App([int] $Seconds = 60) {
  for ($i = 0; $i -lt $Seconds; $i++) {
    try {
      $r = Invoke-WebRequest "$Base/__fo/ping" -UseBasicParsing -TimeoutSec 2
      if ($r.Content -eq "fusionoffice") { "App answered after $i s"; return }
    } catch {}
    Start-Sleep 1
  }
  throw "The app's server never answered on $Base"
}

# Checks a few pages the window loads, the way WebView2 asks for them.
function Test-Pages {
  foreach ($path in "/", "/tools", "/tools/merge-pdf", "/viewer") {
    $r = Invoke-WebRequest "$Base$path" -UseBasicParsing -Headers @{ "Accept-Encoding" = "gzip" }
    if ($r.StatusCode -ne 200 -or $r.Content -notmatch "Fusion Office") { throw "$path answered $($r.StatusCode)" }
    "$path OK ($($r.RawContentLength) bytes)"
  }
  $api = try { Invoke-WebRequest "$Base/api/config" -UseBasicParsing } catch { $_.Exception.Response }
  "/api/config answered $([int]$api.StatusCode)"
}

# Screenshot of this CI machine's screen, to see the window really drew.
function Save-Screen([string] $Path) {
  Add-Type -AssemblyName System.Windows.Forms, System.Drawing
  New-Item -ItemType Directory -Force (Split-Path $Path) | Out-Null
  $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  $bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height
  [System.Drawing.Graphics]::FromImage($bmp).CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)
  $bmp.Save($Path)
  "Saved $Path"
}

# Signs a package with a throwaway certificate, trusts it on this machine only,
# and installs it, to prove Windows accepts the manifest.
function Install-TestPackage([string] $Msix, [string] $Subject) {
  $cert = New-SelfSignedCertificate -Type Custom -Subject $Subject -KeyUsage DigitalSignature `
    -CertStoreLocation Cert:\CurrentUser\My -NotAfter (Get-Date).AddDays(2) `
    -TextExtension @("2.5.29.37={text}1.3.6.1.5.5.7.3.3", "2.5.29.19={text}")
  $pw = ConvertTo-SecureString -String "ci-only" -Force -AsPlainText
  Export-PfxCertificate -Cert $cert -FilePath "$env:RUNNER_TEMP\ci.pfx" -Password $pw | Out-Null
  Export-Certificate -Cert $cert -FilePath "$env:RUNNER_TEMP\ci.cer" | Out-Null
  Import-Certificate -FilePath "$env:RUNNER_TEMP\ci.cer" -CertStoreLocation Cert:\LocalMachine\TrustedPeople | Out-Null
  $signtool = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\10.*\x64\signtool.exe" | Sort-Object FullName | Select-Object -Last 1
  & $signtool.FullName sign /fd SHA256 /f "$env:RUNNER_TEMP\ci.pfx" /p "ci-only" $Msix
  if ($LASTEXITCODE) { throw "signtool failed" }
  Add-AppxPackage -Path $Msix
}
