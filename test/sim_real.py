import pathlib as _pl
APP_URL = (_pl.Path(__file__).resolve().parent.parent / 'dist' / 'index.html').as_uri()   # the built app in this repository
import asyncio, base64, json, io, sys
from PIL import Image
from playwright.async_api import async_playwright
SIM = r"""async ([b64, boxes, rounds, seeds, birdArea, lo]) => {
  const im = new Image(); await new Promise(r => { im.onload = r; im.src = 'data:image/png;base64,' + b64; });
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0);
  const W = c.width, H = c.height, d = x.getImageData(0, 0, W, H).data;
  const match = pts => { const cand = [];
    boxes.forEach((b, i) => { const w = b[2]-b[0], h = b[3]-b[1], cx = (b[0]+b[2])/2, cy = (b[1]+b[3])/2;
      pts.forEach((p, j) => { if (p[0] >= b[0]-.25*w && p[0] <= b[2]+.25*w && p[1] >= b[1]-.25*h && p[1] <= b[3]+.25*h) cand.push([(p[0]-cx)**2+(p[1]-cy)**2, i, j]); }); });
    cand.sort((a, b) => a[0]-b[0]); const ub = new Set(), up = new Set();
    for (const [_, i, j] of cand){ if (ub.has(i) || up.has(j)) continue; ub.add(i); up.add(j); }
    return { tp:ub.size, fp:pts.length-up.size, fn:boxes.length-ub.size, missed:boxes.map((b, i) => i).filter(i => !ub.has(i)), wrong:pts.map((p, j) => j).filter(j => !up.has(j)) }; };
  const base = __app.detect(d, W, H, { sens:55, polarity:'auto', zone:null, birdArea:0 });
  const t0 = performance.now(); const C = __app.candidates(d, W, H, { sens:72, birdArea:birdArea || 0 }); const tc = performance.now() - t0;
  const out = { W, H, gt:boxes.length, classical:match(base.pts), candidates:C.pts.length, candRecall:match(C.pts).tp / boxes.length, tcand:tc, runs:[] };
  for (let s = 1; s <= seeds; s++){
    let seed = s * 7919; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const pick = (arr, k) => { const a = arr.slice(), o = []; while (a.length && o.length < k) o.push(a.splice(Math.floor(rnd() * a.length), 1)[0]); return o; };
    const ctr = i => [(boxes[i][0]+boxes[i][2])/2, (boxes[i][1]+boxes[i][3])/2];
    const labels = pick(boxes.map((b, i) => i), 3).map(i => ({ x:ctr(i)[0], y:ctr(i)[1], pos:true }));
    const hist = []; let taps = 3, tl = 0;
    for (let r = 0; r <= rounds; r++){
      const t1 = performance.now(); const L = __app.learnCount(d, W, H, labels, Object.assign({ cands:C, birdArea:birdArea || 0 }, lo || {})); tl = performance.now() - t1;
      // what the counter would see: learned dots plus the birds they added by hand
      const shown = L.pts.concat(labels.filter(l => l.pos).map(l => [l.x, l.y]));
      // dedupe hand-added birds that coincide with a learned dot
      const pts = []; for (const p of shown) if (!pts.some(q => (q[0]-p[0])**2 + (q[1]-p[1])**2 < 9)) pts.push(p);
      const m = match(pts); hist.push({ round:r, taps, pred:pts.length, tp:m.tp, fp:m.fp, fn:m.fn, ms:tl });
      if (r === rounds) break;
      for (const j of pick(m.wrong, 5)){ labels.push({ x:pts[j][0], y:pts[j][1], pos:false }); taps++; }
      for (const i of pick(m.missed, 5)){ labels.push({ x:ctr(i)[0], y:ctr(i)[1], pos:true }); taps++; }
    }
    out.runs.push(hist);
  }
  return out; }"""
async def run(items, rounds=4, seeds=5, lo=None):
    res = {}
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(); await pg.goto(APP_URL)
        for name, path, boxes, maxside, birdArea in items:
            im = Image.open(path).convert('RGB'); s = min(1, maxside / max(im.size))
            if s < 1: im = im.resize((round(im.width*s), round(im.height*s)), Image.LANCZOS)
            buf = io.BytesIO(); im.save(buf, 'PNG')
            bx = [[v*s for v in bb[:4]] for bb in boxes]
            res[name] = await pg.evaluate(SIM, [base64.b64encode(buf.getvalue()).decode(), bx, rounds, seeds, birdArea*s*s if birdArea else 0, lo])
        await b.close()
    return res
def report(res):
    for name, r in res.items():
        cl = r['classical']; P = cl['tp']/max(1, cl['tp']+cl['fp']); R = cl['tp']/r['gt']
        print(f"\n## {name}  ({r['W']}x{r['H']}, {r['gt']} birds)  spots found {r['candidates']} (cover {r['candRecall']:.0%} of birds) in {r['tcand']:.0f} ms")
        print(f"   brightness only          : dots {cl['tp']+cl['fp']:5}  precision {P:5.0%}  recall {R:5.0%}  false dots {cl['fp']}")
        R0 = len(r['runs'][0])
        for k in range(R0):
            rows = [run[k] for run in r['runs']]; avg = lambda f: sum(x[f] for x in rows) / len(rows)
            tp, fp, fn, pred = avg('tp'), avg('fp'), avg('fn'), avg('pred')
            print(f"   after {avg('taps'):4.0f} taps (round {k}): dots {pred:6.0f}  precision {tp/max(1,tp+fp):5.0%}  recall {tp/r['gt']:5.0%}  false dots {fp:6.0f}  count error {(pred-r['gt'])/r['gt']:+5.0%}  learn {avg('ms'):.0f} ms")
if __name__ == '__main__':
    G = json.load(open('real/gt.json'))
    keep = ['Rzepecki_Islands_south_2016_Chinstrap_penguins_76','SteepleJason_Hump_Nov2019_transparent_mosaic_group1_381','seabirds_rgb_775']
    import statistics as st
    items = [(k, f'real/{k}.png', G[k]['boxes'], 1600, (st.median([(b[2]-b[0])*(b[3]-b[1]) for b in G[k]['boxes']])*0.62 if '--box' in sys.argv else 0)) for k in keep]
    res = asyncio.run(run(items, rounds=5, seeds=5)); json.dump(res, open('sim_results.json', 'w')); report(res)
