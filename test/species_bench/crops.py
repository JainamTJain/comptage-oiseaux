"""Real bird crops from the BirdDetector figure images (boxes from their annotation shapefiles)."""
import glob, os, shapefile
from PIL import Image
import os
F = os.environ.get('BIRDDETECTOR_FIGURES', 'BirdDetector/Figures') + '/'
def load(dbf):
    r = shapefile.Reader(dbf[:-4]); fl = [f[0] for f in r.fields[1:]]
    return [dict(zip(fl, rec)) for rec in r.records()]
def sources():
    out = {}
    for dbf in sorted(glob.glob(F + '*.dbf')):
        if 'prediction' in dbf: continue
        base = os.path.basename(dbf)[:-4]; png = F + base.replace('_annotations', '') + '.png'
        if not os.path.exists(png): continue
        rows = load(dbf); im = Image.open(png).convert('RGB')
        bx = [(float(d['xmin']), float(d['ymin']), float(d['xmax']), float(d['ymax'])) for d in rows]
        bx = [b for b in bx if 0 <= b[0] < b[2] <= im.size[0] + 2 and 0 <= b[1] < b[3] <= im.size[1] + 2]
        out[base] = (im, bx)
    return out
if __name__ == '__main__':
    S = sources(); sheet = Image.new('RGB', (8 * 64, 64 * len(S)), 'white')
    for r, (k, (im, bx)) in enumerate(S.items()):
        ws = sorted((b[2] - b[0] + b[3] - b[1]) / 2 for b in bx)
        print(f'{k:70s} {im.size} birds={len(bx)} size_med={ws[len(ws)//2] if ws else 0:.1f}')
        for c, b in enumerate(bx[:8]):
            cx, cy, s = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2, max(b[2] - b[0], b[3] - b[1]) * 0.9
            sheet.paste(im.crop((int(cx - s), int(cy - s), int(cx + s), int(cy + s))).resize((64, 64)), (c * 64, r * 64))
    sheet.save('sheet.png')
