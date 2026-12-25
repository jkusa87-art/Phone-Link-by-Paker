// Mysz i klawiatura z telefonu. Czyta ze standardowego wejścia linie:
//   m dx dy | a x y (piksele pulpitu) | b przycisk(0 lewy, 1 prawy, 2 środkowy) wciśnięty | w pion poziom | k kod_VK wciśnięty | u znak_UTF16 | l (zablokuj) | r (puść wszystko)
#include <windows.h>
#include <cstdio>
#include <set>
#pragma comment(lib, "user32.lib")
static std::set<int> keys, btns;
static void key(WORD vk, bool down) {
    INPUT i = {}; i.type = INPUT_KEYBOARD; i.ki.wVk = vk; i.ki.wScan = (WORD)MapVirtualKeyW(vk, MAPVK_VK_TO_VSC); i.ki.dwFlags = down ? 0 : KEYEVENTF_KEYUP;
    if ((vk >= 0x21 && vk <= 0x2e) || vk == VK_LWIN || (vk >= 0xad && vk <= 0xb3)) i.ki.dwFlags |= KEYEVENTF_EXTENDEDKEY;
    SendInput(1, &i, sizeof i); if (down) keys.insert(vk); else keys.erase(vk);
}
static void mouse(DWORD f, LONG x, LONG y, DWORD d) { INPUT i = {}; i.type = INPUT_MOUSE; i.mi.dwFlags = f; i.mi.dx = x; i.mi.dy = y; i.mi.mouseData = d; SendInput(1, &i, sizeof i); }
static void button(int b, bool down) {
    static const DWORD D[] = { MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_MIDDLEDOWN }, U[] = { MOUSEEVENTF_LEFTUP, MOUSEEVENTF_RIGHTUP, MOUSEEVENTF_MIDDLEUP };
    if (b < 0 || b > 2) return; if (GetSystemMetrics(SM_SWAPBUTTON) && b < 2) b = 1 - b; mouse(down ? D[b] : U[b], 0, 0, 0); if (down) btns.insert(b); else btns.erase(b);
}
static void release() { while (!keys.empty()) key((WORD)*keys.begin(), false); static const DWORD U[] = { MOUSEEVENTF_LEFTUP, MOUSEEVENTF_RIGHTUP, MOUSEEVENTF_MIDDLEUP }; for (int b : btns) mouse(U[b], 0, 0, 0); btns.clear(); }
int main() {
    auto dpi = (BOOL(WINAPI*)(HANDLE))GetProcAddress(GetModuleHandleW(L"user32.dll"), "SetProcessDpiAwarenessContext"); if (!dpi || !dpi((HANDLE)-4)) SetProcessDPIAware(); // piksele zgodne z obrazem
    char l[128];
    while (fgets(l, sizeof l, stdin)) {
        int a = 0, b = 0; sscanf_s(l + 1, "%d %d", &a, &b);
        switch (l[0]) {
        case 'm': mouse(MOUSEEVENTF_MOVE, a, b, 0); break;
        case 'a': { int W = GetSystemMetrics(SM_CXVIRTUALSCREEN), H = GetSystemMetrics(SM_CYVIRTUALSCREEN); if (W > 1 && H > 1) mouse(MOUSEEVENTF_MOVE | MOUSEEVENTF_ABSOLUTE | MOUSEEVENTF_VIRTUALDESK, (LONG)(((a - GetSystemMetrics(SM_XVIRTUALSCREEN)) * 65536LL + 32768) / W), (LONG)(((b - GetSystemMetrics(SM_YVIRTUALSCREEN)) * 65536LL + 32768) / H), 0); break; }
        case 'b': button(a, b != 0); break;
        case 'w': if (a) mouse(MOUSEEVENTF_WHEEL, 0, 0, (DWORD)a); if (b) mouse(MOUSEEVENTF_HWHEEL, 0, 0, (DWORD)b); break;
        case 'k': if (a > 0 && a < 255) key((WORD)a, b != 0); break;
        case 'u': { INPUT i[2] = {}; for (int n = 0; n < 2; n++) { i[n].type = INPUT_KEYBOARD; i[n].ki.wScan = (WORD)a; i[n].ki.dwFlags = KEYEVENTF_UNICODE | (n ? KEYEVENTF_KEYUP : 0); } SendInput(2, i, sizeof(INPUT)); break; }
        case 'l': release(); LockWorkStation(); break;
        case 'r': release(); break;
        }
    }
    release(); return 0;
}
