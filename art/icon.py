#!/usr/bin/env python3
"""Pliki ikony i animacji z pięciu gotowych klatek właściciela (art/ikona-N.webp), bez retuszu."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
R = Path(__file__).resolve().parents[1]
F = [Image.open(R / f'art/ikona-{i}.webp').convert('RGBA') for i in range(1, 6)]
at = lambda i, n: F[i].resize((n, n), Image.LANCZOS)
def out(im, p, **k): p = R / p; p.parent.mkdir(parents=True, exist_ok=True); im.save(p, **k)
out(at(0, 128), 'shared/icon.png'); out(F[0], 'desktop/icon.png'); out(F[0], 'art/phone-link.png')
S = (16, 20, 24, 32, 40, 48, 64, 128, 256); big = [at(0, n) for n in S]
for p in ('desktop/build/icon.ico', 'desktop/installer/icon.ico'): out(big[-1], p, sizes=[(n, n) for n in S], append_images=big[:-1])
sm = [at(i, 384) for i in range(5)]
for p in ('shared/anim.webp', 'art/phone-link-anim.webp'): out(sm[0], p, save_all=True, append_images=sm[1:], duration=[320, 220, 280, 280, 900], loop=0, quality=84, method=6)
def panel(icon):
    o = Image.new('RGB', (328, 628)); d = ImageDraw.Draw(o); t, b = (62, 75, 93), (16, 21, 30)
    for y in range(628): d.line([(0, y), (328, y)], fill=tuple(round(t[i] + (b[i] - t[i]) * y / 628) for i in range(3)))
    i = icon.resize((272, 272), Image.LANCZOS); o.paste(i, (28, 60), i)
    f = lambda n, x='': ImageFont.truetype(f'/usr/share/fonts/truetype/dejavu/DejaVuSans{x}.ttf', n)
    d.text((164, 384), 'USB · Webcam · Mic', font=f(28, '-Bold'), fill='white', anchor='mm'); d.text((164, 430), 'by Paker', font=f(25), fill=(255, 138, 74), anchor='mm'); d.rectangle((124, 474, 204, 476), fill=(242, 101, 34)); d.text((164, 516), 'your phone', font=f(20), fill='white', anchor='mm'); d.text((164, 544), 'does it all', font=f(20), fill='white', anchor='mm'); return o
for k, i in enumerate((0, 1, 2, 4), 1): out(panel(F[i]), f'desktop/installer/welcome-{k}.bmp')
out(panel(F[0]), 'desktop/installer/welcome.bmp'); h = Image.new('RGB', (300, 114), 'white'); i = at(0, 104); h.paste(i, (186, 5), i); out(h, 'desktop/installer/header.bmp')
# Android: ikona adaptacyjna (tło + pierwszy plan w bezpiecznym polu) i zwykła
fg = Image.new('RGBA', (432, 432)); q = at(0, 262); fg.paste(q, (85, 85), q); out(fg, 'android/app/src/main/res/drawable-nodpi/ic_fg.png')
bg = Image.new('RGBA', (192, 192)); d = ImageDraw.Draw(bg); d.rounded_rectangle((4, 4, 187, 187), 42, fill='#eaf1fb'); q = at(0, 150); bg.paste(q, (21, 21), q); out(bg, 'android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png')
prev = Image.new('RGB', (5 * 260, 260), '#dfe6f0')
for n in range(5): q = at(n, 256); prev.paste(q, (n * 260, 2), q)
prev.save('/tmp/icon.png')
