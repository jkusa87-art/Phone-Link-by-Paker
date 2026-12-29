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

# drugi monitor: podpisany sterownik Virtual Display Driver (MIT), same pliki sterownika
Get-Part 'https://github.com/VirtualDrivers/Virtual-Display-Driver/releases/download/26.12.3/VirtualDisplayDriver-x64.Driver.Only.zip' 'vdd.zip' '9238068c6288e05445381e7bfb111d71e1a554d44f5f9293d5156d181c83c066'
$d = "$v\drivers"; New-Item -ItemType Directory -Force "$d\screen", "$d\pad" | Out-Null
Expand-Archive "$t\vdd.zip" "$t\vdd" -Force; Copy-Item "$t\vdd\MttVDD.*" "$d\screen"; Copy-Item "$PSScriptRoot\vdd_settings.xml" "$d\screen"
# pad: ViGEmBus (BSD-3) podpisany przez Microsoft. Instalator nie daje się rozpakować, więc instalujemy go tu i wyjmujemy sam sterownik
Get-Part 'https://github.com/nefarius/ViGEmBus/releases/download/v1.22.0/ViGEmBus_1.22.0_x64_x86_arm64.exe' 'vigem.exe' '89220a7865076b342892f98865f3499fb7c4cfd673159e89d352c360fd014c6a'
Start-Process "$t\vigem.exe" -ArgumentList '/qn' -Wait
$n = (Get-WindowsDriver -Online | Where-Object OriginalFileName -match 'vigembus\.inf').Driver; if (-not $n) { throw 'ViGEmBus' }; pnputil /export-driver $n "$d\pad" | Out-Host
Get-ItemProperty HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*, HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\* | Where-Object { $_.DisplayName -match 'ViGEm' -and $_.PSChildName -match '^{' } | ForEach-Object { Start-Process msiexec -ArgumentList "/x $($_.PSChildName) /qn /norestart" -Wait }
foreach ($f in "$d\screen\MttVDD.cat", "$d\screen\MttVDD.dll", "$d\pad\ViGEmBus.cat", "$d\pad\ViGEmBus.sys") { $s = Get-AuthenticodeSignature $f; Write-Host "$f $($s.Status) $($s.SignerCertificate.Subject)"; if ($s.Status -ne 'Valid') { throw "podpis: $f" } }
if ((Get-AuthenticodeSignature "$d\pad\ViGEmBus.sys").SignerCertificate.Subject -notmatch 'Microsoft Windows Hardware Compatibility') { throw 'ViGEmBus: wydawca' }
Copy-Item "$PSScriptRoot\licencje\*" $d

# ekran telefonu na komputerze: scrcpy (Apache 2.0) z oficjalnego wydania, bez zmian; nazwa pliku jest nasza, żeby nie ruszać scrcpy użytkownika. adb mamy już wyżej
$sv = '5.2'; Get-Part "https://github.com/Genymobile/scrcpy/releases/download/v$sv/scrcpy-win64-v$sv.zip" 'scrcpy.zip' 'f5f70ed1f7fa09577f1b6d79743623bfd52f325c5e4d3c37eec6771d8234e0fa'
Expand-Archive "$t\scrcpy.zip" $t -Force; $s = "$t\scrcpy-win64-v$sv"; $m = "$v\mirror"; New-Item -ItemType Directory -Force "$m\licencje" | Out-Null
Copy-Item "$s\scrcpy.exe" "$m\paker-scrcpy.exe"; Copy-Item "$s\scrcpy-server", "$s\disconnected.png", "$s\SDL3.dll", "$s\libusb-1.0.dll", "$s\avcodec-*.dll", "$s\avformat-*.dll", "$s\avutil-*.dll", "$s\swresample-*.dll" $m
Copy-Item "$PSScriptRoot\..\icon.png" "$m\scrcpy.png"; Copy-Item "$PSScriptRoot\licencje-mirror\*" "$m\licencje"
if (-not ((& "$m\paker-scrcpy.exe" --version) -match "scrcpy $sv")) { throw 'scrcpy' }
