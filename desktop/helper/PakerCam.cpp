// Kamera telefonu jako kamera w Windows. Ze standardowego wejścia czyta klatki:
//   4 bajty długości (big endian) | 1 bajt: bity 0-1 obrót w prawo co 90 stopni, bit 2 odbicie lustrzane | JPEG
// i podaje je wirtualnej kamerze (softcam.dll) w stałym rozmiarze 1280x720.
#include <windows.h>
#include <objidl.h>
#include <algorithm>
using std::min; using std::max;
#include <gdiplus.h>
#include <shlwapi.h>
#include <fcntl.h>
#include <io.h>
#include <cstdio>
#include <vector>
#pragma comment(lib, "gdiplus.lib")
#pragma comment(lib, "shlwapi.lib")
#pragma comment(lib, "ole32.lib")
typedef void* (__cdecl* Create)(int, int, float); typedef void(__cdecl* Send)(void*, const void*); typedef void(__cdecl* Del)(void*);
static bool take(void* p, size_t n) { return fread(p, 1, n, stdin) == n; }

int wmain() {
    const int W = 1280, H = 720;
    _setmode(_fileno(stdin), _O_BINARY);
    wchar_t dir[MAX_PATH]; GetModuleFileNameW(nullptr, dir, MAX_PATH); PathRemoveFileSpecW(dir); PathAppendW(dir, L"softcam.dll");
    HMODULE m = LoadLibraryW(dir); if (!m) return 2;
    Create create = (Create)GetProcAddress(m, "scCreateCamera"); Send send = (Send)GetProcAddress(m, "scSendFrame"); Del del = (Del)GetProcAddress(m, "scDeleteCamera");
    if (!create || !send || !del) return 2;
    void* cam = create(W, H, 0.0f); if (!cam) return 3; // 3: kamera już działa w innym programie
    CoInitializeEx(nullptr, COINIT_MULTITHREADED);
    ULONG_PTR tok; Gdiplus::GdiplusStartupInput in; Gdiplus::GdiplusStartup(&tok, &in, nullptr);
    printf("READY\n"); fflush(stdout);
    {
        std::vector<BYTE> bits((size_t)W * H * 3), jpg;
        Gdiplus::Bitmap out(W, H, W * 3, PixelFormat24bppRGB, bits.data());
        Gdiplus::Graphics g(&out);
        g.SetInterpolationMode(Gdiplus::InterpolationModeBilinear); g.SetPixelOffsetMode(Gdiplus::PixelOffsetModeHalf); g.SetCompositingMode(Gdiplus::CompositingModeSourceCopy);
        for (;;) {
            BYTE h[5]; if (!take(h, 5)) break;
            size_t n = ((size_t)h[0] << 24 | (size_t)h[1] << 16 | (size_t)h[2] << 8 | h[3]); if (n < 2 || n > (32u << 20)) break;
            jpg.resize(n - 1); if (!take(jpg.data(), n - 1)) break;
            IStream* s = SHCreateMemStream(jpg.data(), (UINT)jpg.size()); if (!s) continue;
            Gdiplus::Bitmap* b = Gdiplus::Bitmap::FromStream(s);
            if (b && b->GetLastStatus() == Gdiplus::Ok && b->GetWidth() && b->GetHeight()) {
                int turn = h[4] & 3; float iw = (float)b->GetWidth(), ih = (float)b->GetHeight();
                float vw = turn & 1 ? ih : iw, vh = turn & 1 ? iw : ih, k = min(W / vw, H / vh);
                g.ResetTransform();
                if (vw * k < W - 1 || vh * k < H - 1) g.Clear(Gdiplus::Color(255, 0, 0, 0));
                g.TranslateTransform(W / 2.0f, H / 2.0f); if (h[4] & 4) g.ScaleTransform(-1, 1); g.RotateTransform(90.0f * turn);
                g.DrawImage(b, Gdiplus::RectF(-iw * k / 2, -ih * k / 2, iw * k, ih * k), 0, 0, iw, ih, Gdiplus::UnitPixel);
                g.Flush(Gdiplus::FlushIntentionSync); send(cam, bits.data());
            }
            delete b; s->Release();
        }
    }
    del(cam); Gdiplus::GdiplusShutdown(tok); return 0;
}
