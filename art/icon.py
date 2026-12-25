#!/usr/bin/env python3
"""Ikona i animacja (5 klatek): telefon z wtyczką USB, obiektywem i falami dźwięku. Rysuje SVG, zapisuje art/ikona-N.webp i wszystkie pliki pochodne."""
import io, subprocess
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
R = Path(__file__).resolve().parents[1]
def svg(waves, plug, lens):
    w = ''.join(f'<path d="M{388+i*38} {196-i*26}a{70+i*38} {70+i*38} 0 0 1 0 {104+i*52}M{124-i*38} {196-i*26}a{70+i*38} {70+i*38} 0 0 0 0 {104+i*52}" fill="none" stroke="#f08a24" stroke-width="22" stroke-linecap="round" opacity="{1 if i < waves else .16}"/>' for i in range(2))
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs>
<linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#cfd9e8"/></linearGradient>
<linearGradient id="s" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5db4ff"/><stop offset="1" stop-color="#1c6fd1"/></linearGradient>
<linearGradient id="m" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#9fb0c6"/><stop offset=".5" stop-color="#f3f6fb"/><stop offset="1" stop-color="#8fa1b9"/></linearGradient></defs>
{w}<g transform="translate(0 {plug})"><rect x="206" y="388" width="100" height="92" rx="8" fill="url(#m)" stroke="#5d6f89" stroke-width="8"/><rect x="226" y="424" width="20" height="24" rx="3" fill="#33425a"/><rect x="266" y="424" width="20" height="24" rx="3" fill="#33425a"/></g>
<rect x="156" y="28" width="200" height="372" rx="36" fill="url(#a)" stroke="#33425a" stroke-width="12"/><rect x="178" y="60" width="156" height="300" rx="16" fill="url(#s)"/>
<circle cx="256" cy="172" r="56" fill="#fff"/><circle cx="256" cy="172" r="42" fill="#14213a"/><circle cx="256" cy="172" r="{lens}" fill="#3b9eff"/><circle cx="242" cy="157" r="9" fill="#fff"/>
<rect x="238" y="250" width="36" height="58" rx="18" fill="#fff"/><path d="M222 284a34 34 0 0 0 68 0M256 318v20" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round"/><rect x="230" y="376" width="52" height="7" rx="3.5" fill="#33425a"/></svg>'''
F = []
for i, a in enumerate([(2, 0, 24), (0, -34, 18), (1, -18, 22), (2, -6, 27), (2, 0, 24)], 1):
    png = subprocess.run(['rsvg-convert', '-w', '1024', '-h', '1024'], input=svg(*a).encode(), stdout=subprocess.PIPE, check=True).stdout
    im = Image.open(io.BytesIO(png)).convert('RGBA').resize((512, 512), Image.LANCZOS); im.save(R / f'art/ikona-{i}.webp', lossless=True); F.append(im)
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
