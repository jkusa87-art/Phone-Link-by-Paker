// Pad do gier z telefonu jako pad Xbox 360 (ViGEmBus). Wejście: "g przyciski lt rt lx ly rx ry" albo "r" (puść wszystko).
// Kody: 4 brak sterownika, 6 nie udało się podłączyć pada.
#include <windows.h>
#include <cstdio>
#include <ViGEm/Client.h>
#pragma comment(lib, "setupapi.lib")
int main() {
    PVIGEM_CLIENT c = vigem_alloc(); if (!c) return 6; if (!VIGEM_SUCCESS(vigem_connect(c))) return 4;
    PVIGEM_TARGET t = vigem_target_x360_alloc(); VIGEM_ERROR e = vigem_target_add(c, t); if (!VIGEM_SUCCESS(e)) { fprintf(stderr, "x360 %08x\n", (unsigned)e); return 6; }
    XUSB_REPORT r; XUSB_REPORT_INIT(&r); vigem_target_x360_update(c, t, r); printf("READY\n"); fflush(stdout);
    char l[160];
    while (fgets(l, sizeof l, stdin)) {
        int b = 0, lt = 0, rt = 0, lx = 0, ly = 0, rx = 0, ry = 0; if (l[0] == 'g' && sscanf_s(l + 1, "%d %d %d %d %d %d %d", &b, &lt, &rt, &lx, &ly, &rx, &ry) != 7) continue;
        r.wButtons = (USHORT)b; r.bLeftTrigger = (BYTE)lt; r.bRightTrigger = (BYTE)rt; r.sThumbLX = (SHORT)lx; r.sThumbLY = (SHORT)ly; r.sThumbRX = (SHORT)rx; r.sThumbRY = (SHORT)ry; vigem_target_x360_update(c, t, r);
    }
    vigem_target_remove(c, t); vigem_target_free(t); vigem_disconnect(c); vigem_free(c); return 0;
}
