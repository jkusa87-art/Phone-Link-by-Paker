# Prawdziwy pad XInput na Windows 11: PakerPad.exe + oficjalny ViGEmBus
$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'
Invoke-WebRequest https://github.com/nefarius/ViGEmBus/releases/download/v1.22.0/ViGEmBus_1.22.0_x64_x86_arm64.exe -OutFile vigem.exe
if ((Get-FileHash vigem.exe).Hash -ne '89220A7865076B342892F98865F3499FB7C4CFD673159E89D352C360FD014C6A') { throw 'suma' }
Start-Process .\vigem.exe -ArgumentList '/qn' -Wait
$s = New-Object Diagnostics.ProcessStartInfo (Resolve-Path .\PakerPad.exe); $s.RedirectStandardInput = $true; $s.RedirectStandardOutput = $true; $s.UseShellExecute = $false; $p = [Diagnostics.Process]::Start($s)
Add-Type 'using System; using System.Runtime.InteropServices; public class X { [StructLayout(LayoutKind.Sequential)] public struct S { public uint n; public ushort b; public byte lt, rt; public short lx, ly, rx, ry; } [DllImport("xinput1_4.dll")] public static extern uint XInputGetState(uint i, out S s); }'
function Get-Pad { $q = New-Object X+S; $r = [X]::XInputGetState(0, [ref]$q); "$r $($q.b) $($q.lt) $($q.rt) $($q.lx) $($q.ly) $($q.rx) $($q.ry)" }
foreach ($t in @('4096 200 0 -32767 32767 0 0', '49153 0 255 0 0 12000 -12000', '0 0 0 0 0 0 0')) { $e = "0 $t"; for ($i = 0; $i -lt 40; $i++) { $p.StandardInput.WriteLine("g $t"); $p.StandardInput.Flush(); Start-Sleep -Milliseconds 250; $g = Get-Pad; if ($g -eq $e) { break } }; if ($g -ne $e) { throw "pad: $g zamiast $e" }; Write-Host "ok $g" }
$p.StandardInput.Close(); if (-not $p.WaitForExit(8000) -or $p.ExitCode) { throw "kod $($p.ExitCode)" }; Start-Sleep 2; if ((Get-Pad) -notmatch '^1167') { throw 'pad został' }; Write-Host 'pad w porządku'; exit 0
