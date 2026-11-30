"""Pasang logo NEVO (brand/nevo-logo-source.jpeg, hasil Gemini) ke ikon Android, splash, favicon & tanda di Pengaturan.
Pakai: python3 brand/render.py   (butuh Pillow). Kotak ubin di gambar sumber diatur lewat TILE bila gambar diganti."""
from PIL import Image, ImageDraw, ImageFilter
import os, glob

SRC = os.path.join(os.path.dirname(__file__), "nevo-logo-source.jpeg")
RES = "android/app/src/main/res"
TILE = (1012, 201, 1741, 933)   # ubin biru berisi kepala robot (piksel sumber)
RADIUS = 0.165                  # sudut ubin relatif terhadap sisi
im = Image.open(SRC).convert("RGB")
tile = im.crop(TILE)
T = tile.size[0]
TOP, BOT = tile.getpixel((T // 2, 18)), tile.getpixel((T // 2, T - 18))  # warna latar ubin (atas/bawah)
BG = "#%02X%02X%02X" % tuple((a + b) // 2 for a, b in zip(TOP, BOT))

def cutout():
    """Kepala robot tanpa latar ubin: isi banjir dari tepi ubin melewati piksel yang dekat warna latar (visor tertutup bingkai putih, aman)."""
    import numpy as np
    from collections import deque
    a = np.asarray(tile).astype(int); h, w, _ = a.shape
    ys = np.linspace(0, 1, h)[:, None, None]
    bg = (1 - ys) * np.array(TOP) + ys * np.array(BOT)
    page = np.array(tile.getpixel((2, 2)))           # latar halaman di luar sudut ubin
    near = (np.abs(a - bg).sum(2) < 60) | (np.abs(a - page).sum(2) < 45)
    seen = np.zeros((h, w), bool); q = deque()
    for x in range(w): q += [(0, x), (h - 1, x)]
    for y in range(h): q += [(y, 0), (y, w - 1)]
    while q:
        y, x = q.popleft()
        if 0 <= y < h and 0 <= x < w and not seen[y, x] and near[y, x]:
            seen[y, x] = True; q += [(y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)]
    keep = np.zeros((h, w), bool); q = deque([(h // 2, w // 2)])          # hanya komponen kepala (buang garis tepi ubin)
    while q:
        y, x = q.popleft()
        if 0 <= y < h and 0 <= x < w and not keep[y, x] and not seen[y, x]:
            keep[y, x] = True; q += [(y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)]
    alpha = Image.fromarray(np.where(keep, 255, 0).astype("uint8")).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.2))
    out = tile.convert("RGBA"); out.putalpha(alpha); return out.crop(alpha.getbbox())

HEAD = None

def gradient(w, h):
    g = Image.new("RGB", (1, 2)); g.putpixel((0, 0), TOP); g.putpixel((0, 1), BOT)
    return g.resize((w, h), Image.BILINEAR)

def rounded_mask(size, r, feather=0, inset=0):
    m = Image.new("L", size, 0); ImageDraw.Draw(m).rounded_rectangle((inset, inset, size[0] - 1 - inset, size[1] - 1 - inset), r, fill=255)
    return m.filter(ImageFilter.GaussianBlur(feather)) if feather else m

def art(n, fill):
    """Kanvas n×n: latar gradasi ubin + kepala robot (potongan) selebar `fill` bagian sisi, di tengah."""
    global HEAD
    HEAD = HEAD or cutout()
    c = gradient(n, n).convert("RGBA")
    hw = max(1, round(n * fill)); hh = round(hw * HEAD.size[1] / HEAD.size[0])
    t = HEAD.resize((hw, hh), Image.LANCZOS)
    c.alpha_composite(t, ((n - hw) // 2, (n - hh) // 2 + round(n * 0.01)))
    return c.convert("RGB")

def shape(img, kind):
    n = img.size[0]; m = Image.new("L", (n, n), 0); d = ImageDraw.Draw(m)
    (d.ellipse if kind == "round" else lambda b, fill: d.rounded_rectangle(b, n * 0.22, fill=fill))((0, 0, n - 1, n - 1), fill=255)
    out = Image.new("RGBA", (n, n), (0, 0, 0, 0)); out.paste(img, (0, 0), m); return out

for d in ["mdpi", "hdpi", "xhdpi", "xxhdpi", "xxxhdpi"]:
    base = f"{RES}/mipmap-{d}"
    fg = Image.open(f"{base}/ic_launcher_foreground.png").size[0]
    art(fg, 0.56).save(f"{base}/ic_launcher_foreground.png")        # adaptif: kepala dalam zona aman 66/108
    n = Image.open(f"{base}/ic_launcher.png").size[0]
    sq = tile.resize((n, n), Image.LANCZOS); out = Image.new("RGBA", (n, n), (0, 0, 0, 0)); out.paste(sq, (0, 0), rounded_mask((n, n), RADIUS * n))
    out.save(f"{base}/ic_launcher.png")                                 # ubin asli apa adanya
    shape(art(n, 0.82), "round").save(f"{base}/ic_launcher_round.png")

open(f"{RES}/values/ic_launcher_background.xml", "w").write(
    f'<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">{BG}</color>\n</resources>\n')

# splash: komposisi penuh (ubin + NEVO MEDICAL APPS) di atas latar navy, cover per ukuran
W, H = im.size
for f in glob.glob(f"{RES}/drawable*/splash.png"):
    w, h = Image.open(f).size
    k = max(w / W, h / H) * (1.0 if w >= h else 1.35)
    r = im.resize((round(W * k), round(H * k)), Image.LANCZOS)
    x, y = (r.size[0] - w) // 2, (r.size[1] - h) // 2
    r.crop((x, y, x + w, y + h)).save(f)

os.makedirs("public/brand", exist_ok=True)
for size, out in ((256, "public/brand/nevo-icon.png"), (64, "public/favicon.png")):
    t = tile.resize((size, size), Image.LANCZOS); o = Image.new("RGBA", (size, size), (0, 0, 0, 0)); o.paste(t, (0, 0), rounded_mask((size, size), RADIUS * size)); o.save(out)
print("logo terpasang; latar ikon adaptif", BG)

# kepala robot saja (tanpa ubin) untuk tanda di Pengaturan
head = cutout(); head.thumbnail((256, 256), Image.LANCZOS); head.save("public/brand/nevo-head.png")
print("kepala tanpa latar:", head.size)
