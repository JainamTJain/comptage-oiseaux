"""Mixed-species test photos from real birds of four studies (BirdDetector figures).
Each bird is cut as a disc slightly larger than itself, rotated or flipped, lightly re-lit, scaled to a size per
species and pasted on a real ground texture with the birds painted out. Writes RGBA raw + truth json per photo."""
import json, os, random, sys
import numpy as np
from PIL import Image, ImageFilter, ImageDraw
from crops import sources
S = sources()
CLS = {  # species name: (source images, target radius in px)
  'dark':  (['Rzepecki Islands_south_2016_Chinstrap_penguins_76_annotations'], 8),
  'white': (['seabirds_rgb_775_annotations'], 9),
  'grey':  (['KIPPa2016a_000144_3'], 9),
  'pied':  (['SteepleJason_Hump_Nov2019_transparent_mosaic_group1---381_annotations', 'BDA_18A4_20181107_1_38'], 10),
}
def cut(im, b, R):
    cx, cy = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2; r0 = max(b[2] - b[0], b[3] - b[1]) / 2 * 0.9
    c = im.crop((int(cx - r0), int(cy - r0), int(cx + r0), int(cy + r0)))
    return c.resize((2 * int(R) + 1,) * 2, Image.LANCZOS)
POOL = {k: [(S[s][0], b) for s in srcs for b in S[s][1]] for k, (srcs, R) in CLS.items()}
def ground(name, W, H, rng):
    im, bx = S[name]; a = np.asarray(im).astype(float).copy()
    med = np.median(a.reshape(-1, 3), axis=0)
    for b in bx:  # paint birds out with the ground's median colour, then blur those patches
        x0, y0, x1, y1 = [int(v) for v in (b[0] - 4, b[1] - 4, b[2] + 4, b[3] + 4)]
        a[max(0, y0):y1, max(0, x0):x1] = med
    g = Image.fromarray(a.clip(0, 255).astype('uint8'))
    g = g.filter(ImageFilter.GaussianBlur(3))
    tiles = Image.new('RGB', (W, H)); tw, th = g.size
    for y in range(0, H, th):
        for x in range(0, W, tw):
            tiles.paste(g.transpose(Image.FLIP_LEFT_RIGHT) if ((x // tw) + (y // th)) % 2 else g, (x, y))
    noise = rng.normal(0, 6, (H, W, 1))
    return Image.fromarray((np.asarray(tiles).astype(float) + noise).clip(0, 255).astype('uint8'))
def make(seed, bg, lateral=False):
    rng = np.random.default_rng(seed); rnd = random.Random(seed)
    W, H = 900, 700; img = ground(bg, W, H, rng)
    counts = dict(zip(CLS, rnd.sample([60, 30, 20, 14], 4)))
    pts = []
    for cls, n in counts.items():
        R0 = CLS[cls][1]
        for _ in range(n):
            for _try in range(200):
                x, y = rnd.uniform(20, W - 20), rnd.uniform(20, H - 20)
                # side view: far birds (top of the photo) are smaller, and rows pack closer together
                R = R0 * (0.5 + 0.9 * y / H) if lateral else R0
                gap = 1.7 if lateral else 2.4
                if all((x - p[0]) ** 2 + (y - p[1]) ** 2 > (gap * max(R, p[3])) ** 2 for p in pts): break
            im, b = rnd.choice(POOL[cls]); c = cut(im, b, R)
            c = c.rotate(rnd.uniform(0, 360), resample=Image.BICUBIC) if rnd.random() < 0.8 else c.transpose(Image.FLIP_LEFT_RIGHT)
            c = Image.fromarray((np.asarray(c).astype(float) * rnd.uniform(0.92, 1.08)).clip(0, 255).astype('uint8'))
            m = Image.new('L', c.size, 0); s = c.size[0]; ImageDraw.Draw(m).ellipse((1, 1, s - 2, s - 2), fill=255)
            m = m.filter(ImageFilter.GaussianBlur(1.2))
            img.paste(c, (int(x - s / 2), int(y - s / 2)), m)
            pts.append((x, y, cls, R))
    if lateral: pts.sort(key=lambda p: p[1])
    return img, pts
if __name__ == '__main__':
    bgs = {'sand': 'seabirds_rgb_775_annotations', 'gravel': 'Rzepecki Islands_south_2016_Chinstrap_penguins_76_annotations'}
    meta = []
    for bgk, bg in bgs.items():
        for i in range(8):
          for lat in (False, True):
            img, pts = make(1000 * (bgk == 'sand') + i + 500 * lat, bg, lat)
            name = f'{bgk}_{"side" if lat else "top"}_{i}'; a = np.asarray(img.convert('RGBA'))
            open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out', '') + f'{name}.rgba', 'wb').write(a.tobytes())
            json.dump({'W': img.size[0], 'H': img.size[1], 'birdR': 9, 'side': lat, 'pts': [[round(p[0], 1), round(p[1], 1), p[2], round(p[3], 2)] for p in pts]}, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out', '') + f'{name}.json', 'w'))
            if i == 0: img.save(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out', '') + f'{name}.jpg', quality=90)
            meta.append(name)
    json.dump(meta, open('out/index.json', 'w')); print(len(meta), 'photos')
