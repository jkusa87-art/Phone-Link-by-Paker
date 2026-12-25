// Drugi monitor i sterowniki. Użycie:
//   PakerScreen status                -> "screen 0|1 pad 0|1" (czy sterowniki są zainstalowane)
//   PakerScreen setup screen|pad      -> pyta o zgodę administratora i instaluje sterownik; kod 10: użytkownik odmówił
//   PakerScreen install screen|pad    -> to samo, gdy program ma już prawa administratora
//   PakerScreen remove                -> odinstalowuje sterowniki, które sam zainstalował
//   PakerScreen run szer wys          -> włącza wirtualny monitor, wypisuje "ON x y szer wys"; wyłącza go po zamknięciu wejścia
// Kody: 0 dobrze, 3 brak monitora, 4 brak sterownika, 5 brak plików, 6 instalacja nieudana, 10 odmowa.
#include <windows.h>
#include <setupapi.h>
#include <newdev.h>
#include <shellapi.h>
#include <shlwapi.h>
#include <cstdio>
#include <cstdlib>
#include <cmath>
#include <string>
#include <vector>
#pragma comment(lib, "setupapi.lib")
#pragma comment(lib, "newdev.lib")
#pragma comment(lib, "shell32.lib")
#pragma comment(lib, "shlwapi.lib")
#pragma comment(lib, "user32.lib")
#pragma comment(lib, "advapi32.lib")
static const wchar_t* MARK = L"SOFTWARE\\PakerSoft\\PhoneLink";
static const wchar_t* VDD = L"SOFTWARE\\MikeTheTech\\VirtualDisplayDriver";
struct Drv { const wchar_t *name, *hw, *inf; };
static const Drv SCREEN = { L"screen", L"Root\\MttVDD", L"MttVDD.inf" }, PAD = { L"pad", L"Nefarius\\ViGEmBus\\Gen1", L"ViGEmBus.inf" };

static std::wstring self() { wchar_t p[MAX_PATH]; GetModuleFileNameW(nullptr, p, MAX_PATH); return p; }
static std::wstring folder(const Drv& d) { std::wstring s = self(); s.resize(s.find_last_of(L'\\')); s.resize(s.find_last_of(L'\\')); return s + L"\\drivers\\" + d.name; }

/* ---- urządzenia ---- */
template <class F> static int devices(const Drv& d, DWORD flags, F f) {
    HDEVINFO l = SetupDiGetClassDevsW(nullptr, nullptr, nullptr, DIGCF_ALLCLASSES | flags); if (l == INVALID_HANDLE_VALUE) return 0;
    SP_DEVINFO_DATA i = { sizeof i }; int n = 0;
    for (DWORD k = 0; SetupDiEnumDeviceInfo(l, k, &i); k++) {
        wchar_t b[2048] = {}; if (!SetupDiGetDeviceRegistryPropertyW(l, &i, SPDRP_HARDWAREID, nullptr, (BYTE*)b, sizeof b - 4, nullptr)) continue;
        for (wchar_t* p = b; *p; p += wcslen(p) + 1) if (!_wcsicmp(p, d.hw)) { n++; f(l, &i); break; }
    }
    SetupDiDestroyDeviceInfoList(l); return n;
}
static bool present(const Drv& d) { bool ok = false; devices(d, DIGCF_PRESENT, [&](HDEVINFO l, SP_DEVINFO_DATA* i) { wchar_t s[256]; if (SetupDiGetDeviceRegistryPropertyW(l, i, SPDRP_SERVICE, nullptr, (BYTE*)s, sizeof s, nullptr)) ok = true; }); return ok; }
static int install(const Drv& d) {
    if (present(d)) return 0; // własny albo zainstalowany wcześniej przez inny program
    std::wstring dir = folder(d), inf = dir + L"\\" + d.inf; if (!PathFileExistsW(inf.c_str())) return 5;
    HKEY k; if (&d == &SCREEN && !RegCreateKeyExW(HKEY_LOCAL_MACHINE, VDD, 0, nullptr, 0, KEY_WRITE | KEY_WOW64_64KEY, nullptr, &k, nullptr)) { RegSetValueExW(k, L"VDDPATH", 0, REG_SZ, (const BYTE*)dir.c_str(), (DWORD)(dir.size() + 1) * 2); RegCloseKey(k); }
    GUID g; wchar_t cls[64]; if (!SetupDiGetINFClassW(inf.c_str(), &g, cls, 64, nullptr)) return 6;
    HDEVINFO l = SetupDiCreateDeviceInfoList(&g, nullptr); SP_DEVINFO_DATA i = { sizeof i }; int r = 6;
    std::vector<wchar_t> hw(wcslen(d.hw) + 2, 0); wcscpy_s(hw.data(), hw.size(), d.hw);
    if (SetupDiCreateDeviceInfoW(l, cls, &g, nullptr, nullptr, DICD_GENERATE_ID, &i) && SetupDiSetDeviceRegistryPropertyW(l, &i, SPDRP_HARDWAREID, (BYTE*)hw.data(), (DWORD)hw.size() * 2) && SetupDiCallClassInstaller(DIF_REGISTERDEVICE, l, &i)) {
        BOOL boot = FALSE;
        if (UpdateDriverForPlugAndPlayDevicesW(nullptr, d.hw, inf.c_str(), INSTALLFLAG_FORCE, &boot)) r = 0;
        else { fprintf(stderr, "driver %08lx\n", GetLastError()); SetupDiCallClassInstaller(DIF_REMOVE, l, &i); }
    } else fprintf(stderr, "device %08lx\n", GetLastError());
    SetupDiDestroyDeviceInfoList(l);
    if (!r && !RegCreateKeyExW(HKEY_LOCAL_MACHINE, MARK, 0, nullptr, 0, KEY_WRITE | KEY_WOW64_64KEY, nullptr, &k, nullptr)) { DWORD v = 1; RegSetValueExW(k, d.name, 0, REG_DWORD, (BYTE*)&v, 4); RegCloseKey(k); }
    return r;
}
static void drop(const Drv& d) {
    DWORD v = 0, n = 4; if (RegGetValueW(HKEY_LOCAL_MACHINE, MARK, d.name, RRF_RT_REG_DWORD | RRF_SUBKEY_WOW6464KEY, nullptr, &v, &n) || !v) return; // nie nasz: zostaje
    std::vector<std::wstring> infs;
    devices(d, 0, [&](HDEVINFO l, SP_DEVINFO_DATA* i) {
        HKEY k = SetupDiOpenDevRegKey(l, i, DICS_FLAG_GLOBAL, 0, DIREG_DRV, KEY_READ); wchar_t f[MAX_PATH]; DWORD z = sizeof f;
        if (k != INVALID_HANDLE_VALUE) { if (!RegGetValueW(k, nullptr, L"InfPath", RRF_RT_REG_SZ, nullptr, f, &z)) infs.push_back(f); RegCloseKey(k); }
        BOOL boot; DiUninstallDevice(nullptr, l, i, 0, &boot);
    });
    for (auto& f : infs) if (!_wcsnicmp(f.c_str(), L"oem", 3)) SetupUninstallOEMInfW(f.c_str(), SUOI_FORCEDELETE, nullptr);
    if (&d == &SCREEN) SHDeleteKeyW(HKEY_LOCAL_MACHINE, VDD);
}

/* ---- wirtualny monitor ---- */
static bool find(wchar_t* name, bool* on) {
    DISPLAY_DEVICEW a = { sizeof a };
    for (DWORD i = 0; EnumDisplayDevicesW(nullptr, i, &a, 0); i++, a.cb = sizeof a) if (StrStrIW(a.DeviceID, L"MttVDD")) {
        DISPLAY_DEVICEW m = { sizeof m }; bool at = (a.StateFlags & DISPLAY_DEVICE_ATTACHED_TO_DESKTOP) != 0;
        if (!at && !EnumDisplayDevicesW(a.DeviceName, 0, &m, 0)) { DEVMODEW d = {}; d.dmSize = sizeof d; if (!EnumDisplaySettingsW(a.DeviceName, 0, &d)) continue; }
        wcscpy_s(name, 32, a.DeviceName); *on = at; return true;
    }
    return false;
}
static bool rect(const wchar_t* n, RECT* r) { DEVMODEW d = {}; d.dmSize = sizeof d; if (!EnumDisplaySettingsExW(n, ENUM_CURRENT_SETTINGS, &d, 0) || !d.dmPelsWidth) return false; r->left = d.dmPosition.x; r->top = d.dmPosition.y; r->right = (LONG)d.dmPelsWidth; r->bottom = (LONG)d.dmPelsHeight; return true; }
static LONG place(const wchar_t* n, DWORD w, DWORD h, DWORD hz, LONG x, LONG y) {
    DEVMODEW d = {}; d.dmSize = sizeof d; d.dmFields = DM_POSITION | DM_PELSWIDTH | DM_PELSHEIGHT | (hz ? DM_DISPLAYFREQUENCY : 0); d.dmPelsWidth = w; d.dmPelsHeight = h; d.dmDisplayFrequency = hz; d.dmPosition.x = x; d.dmPosition.y = y;
    LONG r = ChangeDisplaySettingsExW(n, &d, nullptr, CDS_UPDATEREGISTRY | CDS_NORESET, nullptr); LONG q = ChangeDisplaySettingsExW(nullptr, nullptr, nullptr, 0, nullptr); return r ? r : q;
}
static void off() { wchar_t n[32]; bool on; if (find(n, &on) && on) place(n, 0, 0, 0, 0, 0); }
static bool turnOn(LONG W, LONG H, wchar_t* n) {
    bool on; if (!find(n, &on)) return false;
    DEVMODEW d = {}; d.dmSize = sizeof d; double best = 1e9; DWORD w = 0, h = 0, hz = 0;
    for (DWORD i = 0; EnumDisplaySettingsW(n, i, &d); i++) { double a = fabs((double)d.dmPelsWidth / d.dmPelsHeight - (double)W / H) * 4000 + fabs((double)d.dmPelsHeight - H) + abs((int)d.dmDisplayFrequency - 60) * .1; if (d.dmBitsPerPel == 32 && a < best) { best = a; w = d.dmPelsWidth; h = d.dmPelsHeight; hz = d.dmDisplayFrequency; } }
    if (!w) { w = (DWORD)W; h = (DWORD)H; }
    LONG x = 0; DISPLAY_DEVICEW a = { sizeof a }; for (DWORD i = 0; EnumDisplayDevicesW(nullptr, i, &a, 0); i++, a.cb = sizeof a) { RECT r; if ((a.StateFlags & DISPLAY_DEVICE_ATTACHED_TO_DESKTOP) && wcscmp(a.DeviceName, n) && rect(a.DeviceName, &r) && r.left + r.right > x) x = r.left + r.right; }
    for (int t = 0; t < 3; t++) {
        LONG r = place(n, w, h, hz, x, 0); fprintf(stderr, "place %s %lux%lu@%lu x=%ld -> %ld\n", on ? "on" : "off", w, h, hz, x, r);
        for (int k = 0; k < 15; k++) { RECT q; if (find(n, &on) && on && rect(n, &q)) return true; Sleep(100); }
        LONG s = SetDisplayConfig(0, nullptr, 0, nullptr, SDC_APPLY | SDC_TOPOLOGY_EXTEND); fprintf(stderr, "extend -> %ld\n", s); Sleep(700);
    }
    return false;
}
static HANDLE gone; static DWORD WINAPI input(void*) { char b[64]; while (fgets(b, sizeof b, stdin)) {} SetEvent(gone); return 0; }

int wmain(int c, wchar_t** v) {
    auto dpi = (BOOL(WINAPI*)(HANDLE))GetProcAddress(GetModuleHandleW(L"user32.dll"), "SetProcessDpiAwarenessContext"); if (!dpi || !dpi((HANDLE)-4)) SetProcessDPIAware();
    std::wstring m = c > 1 ? v[1] : L"", a = c > 2 ? v[2] : L""; const Drv* d = a == L"screen" ? &SCREEN : a == L"pad" ? &PAD : nullptr;
    if (m == L"status") { printf("screen %d pad %d\n", present(SCREEN), present(PAD)); return 0; }
    if (m == L"setup" && d) {
        std::wstring exe = self(), arg = L"install " + a; SHELLEXECUTEINFOW s = { sizeof s }; s.fMask = SEE_MASK_NOCLOSEPROCESS; s.lpVerb = L"runas"; s.lpFile = exe.c_str(); s.lpParameters = arg.c_str(); s.nShow = SW_HIDE;
        if (!ShellExecuteExW(&s)) return GetLastError() == ERROR_CANCELLED ? 10 : 6; if (!s.hProcess) return 6; WaitForSingleObject(s.hProcess, INFINITE); DWORD r = 6; GetExitCodeProcess(s.hProcess, &r); return (int)r;
    }
    if (m == L"install" && d) {
        bool was = present(*d); int r = install(*d); if (r || d == &PAD || was) return r;
        wchar_t n[32]; bool on = false; for (int i = 0; i < 80 && !find(n, &on); i++) Sleep(100); // nowy monitor ma się pokazać dopiero na życzenie
        for (int i = 0; i < 20 && !on; i++) { Sleep(100); find(n, &on); } off(); return 0;
    }
    if (m == L"remove") { drop(SCREEN); drop(PAD); RegDeleteKeyExW(HKEY_LOCAL_MACHINE, MARK, KEY_WOW64_64KEY, 0); return 0; }
    if (m == L"off") { off(); return 0; }
    if (m == L"run" && c > 3) {
        if (!present(SCREEN)) return 4; wchar_t n[32]; LONG W = _wtoi(v[2]), H = _wtoi(v[3]); if (W < 320 || H < 240) return 1;
        if (!turnOn(W, H, n)) return 3;
        gone = CreateEventW(nullptr, TRUE, FALSE, nullptr); CreateThread(nullptr, 0, input, nullptr, 0, nullptr); RECT was = {};
        do { RECT r; bool on; if (find(n, &on) && on && rect(n, &r) && !EqualRect(&r, &was)) { was = r; printf("ON %ld %ld %ld %ld\n", r.left, r.top, r.right, r.bottom); fflush(stdout); } } while (WaitForSingleObject(gone, 700) == WAIT_TIMEOUT);
        off(); return 0;
    }
    return 1;
}
