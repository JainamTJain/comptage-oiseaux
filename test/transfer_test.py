"""Does dotting one photo teach the tool about the next one?
Runs inside the real app (dist/index.html) with headless Chromium.
For each pair (A -> B):
  brightness : the plain brightness counter on B
  taps3      : 3 taps on B, the in-app learner (5 random seeds)
  bankA      : every bird dotted on A (and A's leftover spots as 'not a bird'), no taps on B
  bankA+3    : the same, plus 3 taps on B
  half       : upper bound: left half of B fully dotted, scored on the right half
Each photo's features are standardised against its own spots, so the bank travels as 'relative' looks."""
import pathlib as _pl
APP_URL = (_pl.Path(__file__).resolve().parent.parent / 'dist' / 'index.html').as_uri()   # the built app in this repository
import asyncio, base64, json, io, sys
from PIL import Image
from playwright.async_api import async_playwright

JS = r"""async ([imgs, pair]) => {
  const load = async (b64) => { const im = new Image(); await new Promise(r => { im.onload = r; im.src = 'data:image/png;base64,' + b64; });
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0);
    return { W:c.width, H:c.height, d:x.getImageData(0, 0, c.width, c.height).data }; };
  const ctr = b => [(b[0]+b[2])/2, (b[1]+b[3])/2];
  const match = (pts, boxes) => { const cand = [];
    boxes.forEach((b, i) => { const w = b[2]-b[0], h = b[3]-b[1], [cx, cy] = ctr(b);
      pts.forEach((p, j) => { if (p[0] >= b[0]-.25*w && p[0] <= b[2]+.25*w && p[1] >= b[1]-.25*h && p[1] <= b[3]+.25*h) cand.push([(p[0]-cx)**2+(p[1]-cy)**2, i, j]); }); });
    cand.sort((a, b) => a[0]-b[0]); const ub = new Set(), up = new Set();
    for (const [_, i, j] of cand){ if (ub.has(i) || up.has(j)) continue; ub.add(i); up.add(j); }
    return { tp:ub.size, fp:pts.length-up.size, gt:boxes.length, n:pts.length }; };
  const prep = async (k) => { const I = await load(imgs[k].b64); const C = __app.candidates(I.d, I.W, I.H, { sens:72, birdArea:0 });
    const R = Math.round(Math.sqrt(C.typ / Math.PI) * 1.15); const F = C.pts.map(p => __app.features(I.d, I.W, I.H, p[0], p[1], R));
    const d = F[0].length, mu = new Array(d).fill(0), sd = new Array(d).fill(0), m = F.length;
    for (const x of F) for (let q = 0; q < d; q++) mu[q] += x[q] / m;
    for (const x of F) for (let q = 0; q < d; q++) sd[q] += (x[q] - mu[q]) ** 2 / m;
    for (let q = 0; q < d; q++) sd[q] = Math.sqrt(sd[q]) || 1;
    const z = x => x.map((v, q) => (v - mu[q]) / sd[q]);
    return { ...I, C, R, ZF:F.map(z), zAt:(x, y) => z(__app.features(I.d, I.W, I.H, x, y, R)), boxes:imgs[k].boxes }; };
  const dist = (a, b) => { let s = 0; for (let q = 0; q < a.length; q++) s += (a[q] - b[q]) ** 2; return s; };
  const nn = (x, S) => { let b = Infinity; for (const s of S){ const v = dist(x, s); if (v < b) b = v; } return b; };
  // a bank = looks of dotted birds (P) and of spots that were not birds (N), from the region a counter fully dotted
  const bankFrom = (A, inRegion) => { const P = [], N = []; const near = (p, r) => A.boxes.some(b => { const [cx, cy] = ctr(b); return (cx-p[0])**2 + (cy-p[1])**2 < r*r; });
    for (const b of A.boxes){ const [x, y] = ctr(b); if (inRegion([x, y])) P.push(A.zAt(x, y)); }
    const negIdx = A.C.pts.map((p, i) => i).filter(i => inRegion(A.C.pts[i]) && !near(A.C.pts[i], A.R * 1.5));
    const st = Math.max(1, Math.floor(negIdx.length / 600)); for (let k = 0; k < negIdx.length; k += st) N.push(A.ZF[negIdx[k]]);
    return { P, N }; };
  const classify = (B, bank, region) => B.C.pts.filter((p, i) => region(p) && nn(B.ZF[i], bank.P) < nn(B.ZF[i], bank.N));
  const A = await prep(pair[0]), B = await prep(pair[1]); const all = () => true;
  const out = { pair, birdsA:A.boxes.length, birdsB:B.boxes.length, spotsB:B.C.pts.length, spotReach: B.boxes.filter(b => { const [cx, cy] = ctr(b), r = Math.max(4, b[2]-b[0]); return B.C.pts.some(p => (p[0]-cx)**2 + (p[1]-cy)**2 < r*r); }).length / B.boxes.length };
  out.brightness = match(__app.detect(B.d, B.W, B.H, { sens:55, polarity:'auto', zone:null, birdArea:0 }).pts, B.boxes);
  const bankA = bankFrom(A, all); out.bankSize = [bankA.P.length, bankA.N.length];
  out.bankA = match(classify(B, bankA, all), B.boxes);
  const t3 = [], b3 = [];
  for (let s = 1; s <= 5; s++){ let seed = s * 7919; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const idx = B.boxes.map((b, i) => i); const pick = []; while (pick.length < 3) pick.push(idx.splice(Math.floor(rnd() * idx.length), 1)[0]);
    const labels = pick.map(i => ({ x:ctr(B.boxes[i])[0], y:ctr(B.boxes[i])[1], pos:true }));
    const L = __app.learnCount(B.d, B.W, B.H, labels, { cands:B.C, birdArea:0 }); t3.push(match(L.pts.concat(labels.map(l => [l.x, l.y])), B.boxes));
    const bk = { P:bankA.P.concat(labels.map(l => B.zAt(l.x, l.y))), N:bankA.N }; b3.push(match(classify(B, bk, all), B.boxes)); }
  const avg = a => ({ tp:a.reduce((s, x) => s + x.tp, 0) / a.length, fp:a.reduce((s, x) => s + x.fp, 0) / a.length, gt:a[0].gt, n:a.reduce((s, x) => s + x.n, 0) / a.length });
  out.taps3 = avg(t3); out.bankA3 = avg(b3);
  const left = p => p[0] < B.W / 2, right = p => p[0] >= B.W / 2;
  const bankHalf = bankFrom(B, left); const rightBoxes = B.boxes.filter(b => right(ctr(b)));
  out.half = match(classify(B, bankHalf, right), rightBoxes); out.halfBank = [bankHalf.P.length, bankHalf.N.length];
  out.halfBrightness = match(__app.detect(B.d, B.W, B.H, { sens:55, polarity:'auto', zone:null, birdArea:0 }).pts.filter(right), rightBoxes);
  return out; }"""

PAIRS_ALL = [("Bird_G__Cloud_Land_60m_train", "Bird_J__Cloud_Land_60m_DJI_0671"),
         ("Bird_J__Cloud_Land_60m_DJI_0671", "Bird_G__Cloud_Land_60m_train"),
         ("Bird_D__G255_25OCT2016_0107", "Bird_D__G260_22Nov2016_0139"),
         ("Bird_D__G260_22Nov2016_0139", "Bird_D__G255_25OCT2016_0107")]

PAIRS = PAIRS_ALL[:2]
def row(name, m):
    P = m['tp'] / max(1, m['tp'] + m['fp']); R = m['tp'] / max(1, m['gt'])
    return f"   {name:11} dots {m['n']:6.0f}   correct {P:5.0%}   birds found {R:5.0%}   count error {(m['n'] - m['gt']) / max(1, m['gt']):+6.0%}"

async def main():
    if '--real' in sys.argv: return await real()
    G = json.load(open('gt.json')); imgs = {}
    for k in {k for p in PAIRS for k in p}:
        buf = io.BytesIO(); Image.open(f'clean/{k}.png').convert('RGB').save(buf, 'PNG')
        imgs[k] = { 'b64':base64.b64encode(buf.getvalue()).decode(), 'boxes':[b[:4] for b in G[k]['boxes']] }
    res = []
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(); await pg.goto(APP_URL)
        for pair in PAIRS:
            r = await pg.evaluate(JS, [imgs, list(pair)]); res.append(r)
            print(f"   spot finder reaches {r['spotReach']:.0%} of birds"); print(f"\n## learn on {pair[0][:24]} ({r['birdsA']} birds)  ->  count {pair[1][:24]} ({r['birdsB']} birds, {r['spotsB']} spots)")
            for k in ['brightness', 'taps3', 'bankA', 'bankA3']: print(row(k, r[k]))
            print(f"   -- best case, same photo: left half fully dotted ({r['halfBank'][0]} birds), right half scored")
            print(row('brightness', r['halfBrightness'])); print(row('half', r['half']))
        await b.close()
    json.dump(res, open('transfer_results.json', 'w'), indent=1)

async def real():
    G = json.load(open('real/gt.json')); imgs = {}
    keep = ['Rzepecki_Islands_south_2016_Chinstrap_penguins_76','SteepleJason_Hump_Nov2019_transparent_mosaic_group1_381','seabirds_rgb_775']
    for k in keep:
        im = Image.open(f'real/{k}.png').convert('RGB'); s = min(1, 1600 / max(im.size))
        if s < 1: im = im.resize((round(im.width*s), round(im.height*s)), Image.LANCZOS)
        buf = io.BytesIO(); im.save(buf, 'PNG'); imgs[k] = {'b64':base64.b64encode(buf.getvalue()).decode(), 'boxes':[[v*s for v in b[:4]] for b in G[k]['boxes']]}
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(); await pg.goto(APP_URL)
        out = []
        for k in keep:
            r = await pg.evaluate(JS, [imgs, [k, k]]); out.append(r)
            print(f"\n## {k[:30]} ({r['birdsB']} birds)   spot finder reaches {r['spotReach']:.0%} of birds")
            print(row('taps3', r['taps3']))
            print(f"   -- left half fully dotted ({r['halfBank'][0]} birds, {r['halfBank'][1]} non-bird spots), right half scored")
            print(row('brightness', r['halfBrightness'])); print(row('half', r['half']))
        await b.close()
    json.dump(out, open('transfer_real.json', 'w'), indent=1)

asyncio.run(main())
