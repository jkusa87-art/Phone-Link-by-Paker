# Gotowe składniki: rclone (MIT) i WinFsp (GPLv3 z wyjątkiem FLOSS) z ich oficjalnych wydań, adb (Apache 2.0) z Android SDK. Sumy SHA-256 są przypięte.
$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'
$v = Join-Path (Resolve-Path "$PSScriptRoot\..") 'vendor'; New-Item -ItemType Directory -Force "$v\rclone", "$v\adb" | Out-Null
$t = "$env:RUNNER_TEMP\parts"; New-Item -ItemType Directory -Force $t | Out-Null
function Get-Part($url, $file, $sum) {
  Invoke-WebRequest $url -OutFile "$t\$file"; $h = (Get-FileHash "$t\$file" -Algorithm SHA256).Hash.ToLower(); Write-Host "$file $h"
  if ($sum -and $h -ne $sum) { throw "zła suma: $file" }; if (-not $sum) { Write-Host "::warning::$file bez przypiętej sumy" }
}
$rc = '1.76.1'
Get-Part "https://github.com/rclone/rclone/releases/download/v$rc/rclone-v$rc-windows-amd64.zip" 'rclone.zip' 'dd427474e0cdb8bf1461c742340c893f153ec7bede92e5c1c80659248ec1dfa8'
Get-Part "https://github.com/rclone/rclone/releases/download/v$rc/SHA256SUMS" 'SUMS' 'b696a9be533b6e60112674b04b6e913c82dcd92842bc46e7e215c0cf7b1cb791'
if (-not (Select-String -Path "$t\SUMS" -SimpleMatch (Get-FileHash "$t\rclone.zip").Hash.ToLower())) { throw 'rclone: suma inna niż w wydaniu' }
Get-Part 'https://github.com/winfsp/winfsp/releases/download/v2.2/winfsp-2.2.26323.msi' 'winfsp.msi' '36ce01f9eedbbe6842b7fb4bedc79d7d4f71983e8aceb6877b46a07b331c7e19'
$s = Get-AuthenticodeSignature "$t\winfsp.msi"; if ($s.Status -ne 'Valid') { throw 'WinFsp: podpis' }; Write-Host $s.SignerCertificate.Subject
Expand-Archive "$t\rclone.zip" $t -Force; Copy-Item "$t\rclone-v$rc-windows-amd64\rclone.exe" "$v\rclone\paker-rclone.exe"; Copy-Item "$t\winfsp.msi" "$v\winfsp.msi"
$a = "$env:ANDROID_HOME\platform-tools"; Copy-Item "$a\adb.exe" "$v\adb\paker-adb.exe"; Copy-Item "$a\AdbWinApi.dll", "$a\AdbWinUsbApi.dll", "$a\NOTICE.txt" "$v\adb"; Get-Content "$a\source.properties"
$s = Get-AuthenticodeSignature "$v\adb\paker-adb.exe"; Write-Host "adb: $($s.Status) $($s.SignerCertificate.Subject)"
