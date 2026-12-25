# Buduje wirtualną kamerę (softcam, licencja MIT) w wersji 64- i 32-bitowej pod nazwą programu Paker oraz PakerCam.exe
$ErrorActionPreference = 'Stop'
$rev = '35349254167528884873e41c0b7e6b1939c74d26'
$root = Resolve-Path "$PSScriptRoot\..\.."; $src = "$env:RUNNER_TEMP\softcam"; $out = "$root\desktop\vendor\cam"
git clone -q https://github.com/tshino/softcam $src; git -C $src checkout -q $rev; if ($LASTEXITCODE) { throw 'softcam' }
# własny identyfikator i nazwa: nie kłóci się z innymi programami używającymi softcam
function Swap($f, $a, $b) { $t = [IO.File]::ReadAllText($f); if (-not $t.Contains($a)) { throw "brak '$a' w $f" }; [IO.File]::WriteAllText($f, $t.Replace($a, $b)) }
Swap "$src\src\softcam\softcam.cpp" '0xaef3b972, 0x5fa5, 0x4647, 0x95, 0x71, 0x35, 0x8e, 0xb4, 0x72, 0xbc, 0x9e' '0x6d1f0c52, 0x8b3e, 0x4f0a, 0xa7, 0x1c, 0x52, 0x9e, 0x3b, 0xd4, 0x07, 0x61'
Swap "$src\src\softcam\softcam.cpp" 'L"DirectShow Softcam"' 'L"Paker Phone Camera"'
Swap "$src\src\softcamcore\FrameBuffer.cpp" 'DirectShow Softcam/' 'Paker Phone Camera/'
$vs = & "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe" -latest -property installationPath
$ts = if (Test-Path "$vs\VC\Tools\MSVC") { $v = (Get-ChildItem "$vs\VC\Tools\MSVC" | Sort-Object Name | Select-Object -Last 1).Name; if ($v -ge '14.50') { 'v145' } elseif ($v -ge '14.30') { 'v143' } else { 'v142' } }
$ms = & "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe" -latest -requires Microsoft.Component.MSBuild -find 'MSBuild\**\Bin\MSBuild.exe' | Select-Object -First 1
$env:_CL_ = '/MT' # bez dodatkowych bibliotek Visual C++ u użytkownika
New-Item -ItemType Directory -Force "$out\x64", "$out\x86", "$root\desktop\vendor\keys" | Out-Null
foreach ($p in @(@('x64', 'x64'), @('Win32', 'x86'))) {
  & $ms "$src\softcam.sln" /m /v:m /t:softcam /p:Configuration=Release "/p:Platform=$($p[0])" "/p:PlatformToolset=$ts"
  if ($LASTEXITCODE) { throw 'msbuild' }
  $dll = Get-ChildItem $src -Recurse -Filter softcam.dll | Where-Object { $_.FullName -match "\\$($p[0])\\" } | Select-Object -First 1
  if (-not $dll) { Get-ChildItem $src -Recurse -Filter softcam.dll | ForEach-Object FullName; throw "brak softcam.dll $($p[1])" }
  Copy-Item $dll.FullName "$out\$($p[1])\softcam.dll"
}
Copy-Item "$src\LICENSE" "$out\softcam-LICENSE.txt"
git clone -q https://github.com/nefarius/ViGEmClient "$env:RUNNER_TEMP\vigemclient"; git -C "$env:RUNNER_TEMP\vigemclient" checkout -q b66d02d57e32cc8595369c53418b843e958649b4; if ($LASTEXITCODE) { throw 'ViGEmClient' }
$bat = "$env:RUNNER_TEMP\cam.cmd"
@("@call `"$vs\VC\Auxiliary\Build\vcvars64.bat`" >nul", "@cl /nologo /O2 /EHsc /MT /DUNICODE /D_UNICODE /DNOMINMAX /utf-8 `"$root\desktop\helper\PakerCam.cpp`" /Fo`"$env:RUNNER_TEMP\PakerCam.obj`" /Fe:`"$out\x64\PakerCam.exe`" || exit /b 1", "@cl /nologo /O2 /EHsc /MT /utf-8 `"$root\desktop\helper\PakerKeys.cpp`" /Fo`"$env:RUNNER_TEMP\PakerKeys.obj`" /Fe:`"$root\desktop\vendor\keys\PakerKeys.exe`" || exit /b 1", "@cl /nologo /O2 /EHsc /MT /DUNICODE /D_UNICODE /DNOMINMAX /utf-8 `"$root\desktop\helper\PakerScreen.cpp`" /Fo`"$env:RUNNER_TEMP\PakerScreen.obj`" /Fe:`"$root\desktop\vendor\keys\PakerScreen.exe`" || exit /b 1", "@cl /nologo /w /O2 /EHsc /MT /DUNICODE /D_UNICODE /DNOMINMAX /I`"$env:RUNNER_TEMP\vigemclient\include`" `"$root\desktop\helper\PakerPad.cpp`" `"$env:RUNNER_TEMP\vigemclient\src\ViGEmClient.cpp`" /Fo`"$env:RUNNER_TEMP\\`" /Fe:`"$root\desktop\vendor\keys\PakerPad.exe`"") | Set-Content $bat -Encoding ascii
cmd /c $bat
if ($LASTEXITCODE) { throw 'cl' }
Get-ChildItem $out -Recurse | Select-Object FullName, Length
