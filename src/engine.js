/* engine.js: the parts of the bird counter that do the maths and the census sheet.
   Unchanged by the interface redesign, and covered by the tests in test/.
   1. detect():      the brightness counter (top-hat filter, threshold, blobs, one dot per bird)
   2. candidates(), features(), learnCount(): learning from the counter's taps, inside one photo
   3. makeDemo():    the example photo, drawn on the phone so the true count is known
   4. countRows(), buildXlsx(): rows in the exact order of the IWC Counts sheet, written into the official form */
/* =========================================================
   DETECTION ENGINE (runs fully on the phone, no network)
   1 luminance  2 local background (box blur, integral image)
   3 contrast vs background  4 robust threshold (median + k*MAD)
   5 connected components  6 typical bird size  7 split merged
   blobs into k birds with k-means on their pixels
   ========================================================= */
function detect(img, W, H, o){
  const N = W * H, g = new Float32Array(N);
  for (let i = 0, j = 0; i < N; i++, j += 4) g[i] = 0.299 * img[j] + 0.587 * img[j+1] + 0.114 * img[j+2];
  const z = o.zone ? clampRect(o.zone, W, H) : { x:0, y:0, w:W, h:H };
  const birdA = o.birdArea || 0;
  // structuring element a little larger than a bird: the top-hat keeps objects smaller than it
  // and removes sky, banks, reeds and horizon edges, which are all larger than a bird
  const r = Math.max(4, Math.round(birdA ? Math.sqrt(birdA) * 1.6 : Math.min(W, H) / 22));
  let pol = o.polarity, d;
  const tophat = light => { const op = light ? morph(morph(g, W, H, r, false), W, H, r, true) : morph(morph(g, W, H, r, true), W, H, r, false);
    const out = new Float32Array(N); for (let i = 0; i < N; i++) out[i] = light ? g[i] - op[i] : op[i] - g[i]; return out; };
  const sampleOf = a => { const s = [], st = Math.max(1, Math.floor(z.w * z.h / 80000)); for (let y = z.y; y < z.y + z.h; y += st) for (let x = z.x; x < z.x + z.w; x += st) s.push(a[y*W + x]); return s.sort((p, q) => p - q); };
  const qt = (s, p) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  let S;
  if (pol === "auto"){ const L = tophat(true), D = tophat(false), sl = sampleOf(L), sd = sampleOf(D);
    // choose the polarity whose bright tail stands out most from its own background noise
    const snr = s => { const m = qt(s, 0.5), dev = s.map(a => Math.abs(a - m)).sort((a, b) => a - b)[s.length >> 1] * 1.4826 + 0.5; return (qt(s, 0.999) - m) / dev; };
    if (snr(sl) >= snr(sd)){ pol = "light"; d = L; S = sl; } else { pol = "dark"; d = D; S = sd; } }
  else { d = tophat(pol === "light"); S = sampleOf(d); }
  // threshold: above the background noise (median + k MAD) AND a share of the strongest birds' contrast
  const med = qt(S, 0.5), mad = (S.map(a => Math.abs(a - med)).sort((a, b) => a - b)[S.length >> 1] || 1) * 1.4826;
  const sens = o.sens / 100, top = qt(S, 0.9995);
  // never let a very textured scene push the threshold above its own strongest spots
  const thr = Math.max(6, Math.min(Math.max(med + (6 - 4.5 * sens) * mad, (0.62 - 0.5 * sens) * top), qt(S, o.cand ? 0.97 : 0.995)));
  // connected components (8-neighbour) inside the zone
  const lab = new Int32Array(N); const comps = []; const stack = new Int32Array(N);
  for (let y = z.y; y < z.y + z.h; y++) for (let x = z.x; x < z.x + z.w; x++){
    const i0 = y*W + x; if (lab[i0] || d[i0] <= thr) continue;
    const id = comps.length + 1; let sp = 0; stack[sp++] = i0; lab[i0] = id;
    const px = []; let sx = 0, sy = 0, x0 = x, x1 = x, y0 = y, y1 = y;
    while (sp){
      const i = stack[--sp], cx = i % W, cy = (i / W) | 0; px.push(i); sx += cx; sy += cy;
      if (cx < x0) x0 = cx; if (cx > x1) x1 = cx; if (cy < y0) y0 = cy; if (cy > y1) y1 = cy;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++){
        const nx = cx + dx, ny = cy + dy;
        if (nx < z.x || ny < z.y || nx >= z.x + z.w || ny >= z.y + z.h) continue;
        const j = ny*W + nx; if (!lab[j] && d[j] > thr){ lab[j] = id; stack[sp++] = j; }
      }
    }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    comps.push({ px, a:px.length, cx:sx / px.length, cy:sy / px.length, bw, bh });
  }
  // drop thin streaks (ripples, wires, reed stems)
  let blobs = comps.filter(c => c.a >= 3 && !(Math.min(c.bw, c.bh) <= 2 && Math.max(c.bw, c.bh) >= 5) && Math.max(c.bw, c.bh) / Math.min(c.bw, c.bh) < 12);
  // typical single-bird area; in oblique photos it shrinks with distance, so it is estimated per height band
  const pct = (arr, p) => { const a = arr.slice().sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))] : 0; };
  let typ0 = birdA || pct(blobs.map(c => c.a), 0.5) || 20;
  // merge fragments of one bird (head and body, white body split by dark wing)
  blobs = mergeFragments(blobs, typ0, W);
  const NB = 6, bands = [];
  for (let b = 0; b < NB; b++){
    const ya = z.y + z.h * b / NB, yb = z.y + z.h * (b + 1) / NB, inb = blobs.filter(c => c.cy >= ya && c.cy < yb).map(c => c.a);
    bands.push({ y:(ya + yb) / 2, a:inb.length >= 8 ? pct(inb, 0.45) : 0 });
  }
  const glob = birdA || pct(blobs.map(c => c.a), 0.45) || 20;
  bands.forEach(b => { if (!b.a || birdA) b.a = glob; });
  const typAt = y => { if (y <= bands[0].y) return bands[0].a; for (let i = 1; i < NB; i++) if (y <= bands[i].y){ const f = (y - bands[i-1].y) / (bands[i].y - bands[i-1].y); return bands[i-1].a * (1 - f) + bands[i].a * f; } return bands[NB-1].a; };
  const minF = o.cand ? 0.04 : 0.3, splitF = o.cand ? 2.2 : 1.6;
  blobs = blobs.filter(c => c.a >= Math.max(3, typAt(c.cy) * minF));
  const pts = [];
  for (const c of blobs){
    const tp = typAt(c.cy), n = c.a > tp * splitF ? Math.round(c.a / tp) : 1;
    if (n <= 1){ pts.push([c.cx, c.cy]); continue; }
    for (const p of kmeans(c.px, W, Math.min(n, 400))) pts.push(p);
  }
  const typ = glob;
  return o.debug ? { pts, typ, pol, thr, r, d, blobs:blobs.map(c => [c.cx, c.cy, c.a]) } : { pts, typ, pol, thr, r };
}
/* grey-level erosion (isMax=false) or dilation (true) with a square window, van Herk / Gil-Werman, O(1) per pixel */
function morph(src, W, H, r, isMax){
  const k = 2 * r + 1, tmp = new Float32Array(W * H), out = new Float32Array(W * H);
  const pass = (inp, outp, len, count, stride, step) => {
    const n = len + 2 * r, buf = new Float32Array(n), g = new Float32Array(n), h = new Float32Array(n);
    const op = isMax ? Math.max : Math.min;
    for (let c = 0; c < count; c++){
      const base = c * stride;
      for (let i = 0; i < n; i++){ const ii = Math.min(len - 1, Math.max(0, i - r)); buf[i] = inp[base + ii * step]; }
      for (let i = 0; i < n; i++) g[i] = (i % k === 0) ? buf[i] : op(g[i - 1], buf[i]);
      for (let i = n - 1; i >= 0; i--) h[i] = (i === n - 1 || (i + 1) % k === 0) ? buf[i] : op(h[i + 1], buf[i]);
      for (let i = 0; i < len; i++) outp[base + i * step] = op(h[i], g[i + 2 * r]);
    }
  };
  pass(src, tmp, W, H, W, 1);      // rows
  pass(tmp, out, H, W, 1, W);      // columns
  return out;
}
/* =========================================================
   LEARNING FROM THE COUNTER'S TAPS (runs on the phone)
   candidates(): every bright or dark spot of about bird size (high recall)
   features():   colour and shape of the spot against its surroundings
   train():      small logistic regression: taps on birds = 1,
                 removed dots = 0, other spots = weak 0
   ========================================================= */
function candidates(img, W, H, o){
  const a = detect(img, W, H, Object.assign({}, o, { polarity:"light", sens:Math.max(72, o.sens || 0), cand:true }));
  const b = detect(img, W, H, Object.assign({}, o, { polarity:"dark",  sens:Math.max(72, o.sens || 0), cand:true }));
  const typ = o.birdArea || Math.max(9, Math.min(a.typ, b.typ) || a.typ || 20), md = Math.sqrt(typ) * 0.45, out = [];
  const grid = new Map(), cell = Math.max(2, md), key = (x, y) => Math.floor(x / cell) + "," + Math.floor(y / cell);
  for (const p of a.pts.concat(b.pts)){
    const gx = Math.floor(p[0] / cell), gy = Math.floor(p[1] / cell); let dup = false;
    for (let dx = -1; dx <= 1 && !dup; dx++) for (let dy = -1; dy <= 1 && !dup; dy++) for (const q of grid.get((gx + dx) + "," + (gy + dy)) || []) if ((q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 < md * md){ dup = true; break; }
    if (dup) continue; const k = key(p[0], p[1]); (grid.get(k) || grid.set(k, []).get(k)).push(p); out.push(p);
  }
  return { pts:out, typ };
}
function features(img, W, H, x, y, R){
  R = Math.max(2, R); const f = []; const x0 = Math.round(x), y0 = Math.round(y);
  let ir = 0, ig = 0, ib = 0, il = 0, il2 = 0, n1 = 0, rr = 0, rg = 0, rb = 0, rl = 0, rl2 = 0, n2 = 0, mn = 255, mx = 0;
  const R2 = R * 2, step = Math.max(1, Math.floor(R / 6));
  for (let dy = -R2; dy <= R2; dy += step) for (let dx = -R2; dx <= R2; dx += step){
    const xx = x0 + dx, yy = y0 + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
    const j = (yy * W + xx) * 4, r = img[j], g = img[j+1], b = img[j+2], l = 0.299 * r + 0.587 * g + 0.114 * b, d2 = dx * dx + dy * dy;
    if (d2 <= R * R){ ir += r; ig += g; ib += b; il += l; il2 += l * l; n1++; if (l < mn) mn = l; if (l > mx) mx = l; }
    else if (d2 <= R2 * R2){ rr += r; rg += g; rb += b; rl += l; rl2 += l * l; n2++; }
  }
  n1 = n1 || 1; n2 = n2 || 1;
  const iL = il / n1, rL = rl / n2;
  f.push(ir / n1 / 255, ig / n1 / 255, ib / n1 / 255, rr / n2 / 255, rg / n2 / 255, rb / n2 / 255);
  f.push((ir / n1 - rr / n2) / 128, (ig / n1 - rg / n2) / 128, (ib / n1 - rb / n2) / 128);
  f.push(Math.sqrt(Math.max(0, il2 / n1 - iL * iL)) / 64, Math.sqrt(Math.max(0, rl2 / n2 - rL * rL)) / 64, (mx - mn) / 255);
  // 5 x 5 brightness layout of the spot, relative to its surroundings (shape)
  const G = 5, span = R * 1.3;
  for (let gy = 0; gy < G; gy++) for (let gx = 0; gx < G; gx++){
    let s = 0, n = 0; const cx0 = x0 - span + (2 * span) * gx / G, cy0 = y0 - span + (2 * span) * gy / G, cs = 2 * span / G;
    for (let yy = Math.round(cy0); yy < cy0 + cs; yy += Math.max(1, Math.floor(cs / 3))) for (let xx = Math.round(cx0); xx < cx0 + cs; xx += Math.max(1, Math.floor(cs / 3))){
      if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = (yy * W + xx) * 4; s += 0.299 * img[j] + 0.587 * img[j+1] + 0.114 * img[j+2]; n++; }
    f.push(n ? (s / n - rL) / 64 : 0);
  }
  // gradients and colour at three scales (edges of a body and wings versus pebble texture)
  for (const sc of [0.6, 1, 1.6]){
    const rr = Math.max(2, Math.round(R * sc)); let gm = 0, gx2 = 0, gy2 = 0, gxy = 0, sat = 0, cr = 0, cg = 0, n = 0; const st = Math.max(1, Math.floor(rr / 5));
    for (let dy = -rr; dy <= rr; dy += st) for (let dx = -rr; dx <= rr; dx += st){
      const xx = x0 + dx, yy = y0 + dy; if (xx < 1 || yy < 1 || xx >= W - 1 || yy >= H - 1 || dx * dx + dy * dy > rr * rr) continue;
      const L = i => 0.299 * img[i] + 0.587 * img[i+1] + 0.114 * img[i+2], j = (yy * W + xx) * 4;
      const gx = L(j + 4) - L(j - 4), gy = L(j + W * 4) - L(j - W * 4); gm += Math.hypot(gx, gy); gx2 += gx * gx; gy2 += gy * gy; gxy += gx * gy;
      const r = img[j], g = img[j+1], b = img[j+2], M = Math.max(r, g, b), m = Math.min(r, g, b), S = r + g + b + 1;
      sat += M ? (M - m) / M : 0; cr += r / S; cg += g / S; n++;
    }
    n = n || 1; const tr = gx2 + gy2 + 1e-6, coh = Math.sqrt((gx2 - gy2) ** 2 + 4 * gxy * gxy) / tr;
    f.push(gm / n / 64, coh, sat / n, cr / n, cg / n);
  }
  return f;
}
/* species suggestion inside one photo: count first, name second.
   The counter dots the birds, then names a few birds of each species; this proposes a species for every other dot.
   It never adds, moves or removes a dot, so it cannot change the count. Rule (tested in test/species_suggest_test.py):
   features of the bird itself (colour, brightness, shape inside one bird radius, and its contrast with the ring
   around it), scaled across the photo; one robust centre per species (the median of its named dots); each dot goes to
   the nearest centre if it is clearly nearer than to the next one (the margin). Two refinement rounds add the confident
   answers to the centres. Dots named by a person always keep their species. */
const SP_DIMS = (() => { const k = []; for (let i = 0; i < 52; i++) if (![3, 4, 5, 10].includes(i)) k.push(i); return k; })();
function suggestSpecies(img, W, H, pts, o = {}){
  const R = Math.max(2, Math.round(o.birdR || 6)), n = pts.length;
  const out = { ready:false, sugg:[], need:{} };
  if (n < 2) return out;
  const taught = o.taught || pts.map(p => p[3] !== "s");           // p[3] === "s": species set by an accepted suggestion
  const codes = [...new Set(pts.map(p => p[2]))];
  const minT = o.minTaught ?? 3;
  for (const c of codes){ const k = pts.filter((p, i) => taught[i] && p[2] === c).length; if (k < minT) out.need[c] = minT - k; }
  if (codes.length < 2 || Object.keys(out.need).length) return out;
  const dims = o.dims || SP_DIMS;
  // side views from a boat: birds shrink with distance, so the radius may follow the dot's height in the photo
  const F = pts.map(p => { const r = o.radiusAt ? Math.max(2, Math.round(o.radiusAt(p[0], p[1]))) : R; const f = features(img, W, H, p[0], p[1], r); return dims.map(k => f[k]); });
  const d = dims.length, mu = new Array(d).fill(0), sd = new Array(d).fill(0);
  for (const x of F) for (let k = 0; k < d; k++) mu[k] += x[k] / n;
  for (const x of F) for (let k = 0; k < d; k++) sd[k] += (x[k] - mu[k]) ** 2 / n;
  for (let k = 0; k < d; k++) sd[k] = Math.sqrt(sd[k]) || 1;
  const Z = F.map(x => x.map((v, k) => (v - mu[k]) / sd[k]));
  const med = a => { const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const centres = members => { const C = {}; for (const c of codes){ const rows = members.filter(m => m.c === c).map(m => Z[m.i]); C[c] = rows.length ? Array.from({ length:d }, (_, k) => med(rows.map(r => r[k]))) : null; } return C; };
  // per-dimension weight: how well the dimension separates the species' named dots (between-centre spread / within spread)
  const weights = (C, members) => { const w = new Array(d).fill(1);
    for (let k = 0; k < d; k++){ const cs = codes.map(c => C[c] && C[c][k]).filter(v => v != null); const mc = cs.reduce((a, v) => a + v, 0) / cs.length;
      const between = cs.reduce((a, v) => a + (v - mc) ** 2, 0) / cs.length;
      const within = med(members.map(m => Math.abs(Z[m.i][k] - C[m.c][k]))) ** 2 + 0.05;
      w[k] = Math.min(4, Math.sqrt(between / within)); }
    return w; };
  const dist = (x, c, w) => { let s = 0; for (let k = 0; k < d; k++) s += w[k] * Math.abs(x[k] - c[k]); return s; };
  let members = pts.map((p, i) => ({ i, c:p[2] })).filter(m => taught[m.i]);
  let C = centres(members), w = weights(C, members), res = [];
  const marginMin = o.margin ?? 0.12;
  for (let round = 0; round < 3; round++){
    res = Z.map((x, i) => { const ds = codes.map(c => ({ c, v:dist(x, C[c], w) })).sort((a, b) => a.v - b.v);
      return { i, c:ds[0].c, margin:ds.length > 1 ? (ds[1].v - ds[0].v) / (ds[1].v || 1) : 1 }; });
    if (round === 2) break;
    // refine: a named dot whose own species centre is far nearer to another species is not trusted for the centre
    const keep = members.filter(m => { const r = res[m.i]; return r.c === m.c || r.margin < 0.35; });
    const add = res.filter(r => !taught[r.i] && r.margin >= 0.35).map(r => ({ i:r.i, c:r.c }));
    members = keep.concat(add); C = centres(members.length ? members : pts.map((p, i) => ({ i, c:p[2] })).filter(m => taught[m.i]));
    if (codes.some(c => !C[c])) C = centres(pts.map((p, i) => ({ i, c:p[2] })).filter(m => taught[m.i]));
    w = weights(C, members);
  }
  out.ready = true;
  out.all = res;
  out.sugg = res.filter(r => r.c !== pts[r.i][2] && r.margin >= marginMin && !(o.locked && o.locked[r.i]));
  return out;
}
/* extra trees (random forest with random splits): learns non-linear rules from few taps */
function trainForest(X, y, w, nTrees){
  const d = X[0].length, trees = []; let seed = 12345; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const build = (idx, depth) => {
    let ws = 0, wp = 0; for (const i of idx){ ws += w[i]; wp += w[i] * y[i]; }
    const p = ws ? wp / ws : 0;
    if (depth >= 8 || idx.length < 4 || p < 0.01 || p > 0.99) return { p };
    let best = null;
    for (let t = 0; t < Math.ceil(Math.sqrt(d)) + 2; t++){
      const k = Math.floor(rnd() * d); let lo = Infinity, hi = -Infinity; for (const i of idx){ const v = X[i][k]; if (v < lo) lo = v; if (v > hi) hi = v; }
      if (hi <= lo) continue; const th = lo + rnd() * (hi - lo);
      let lw = 0, lp = 0, rw = 0, rp = 0; for (const i of idx){ if (X[i][k] < th){ lw += w[i]; lp += w[i] * y[i]; } else { rw += w[i]; rp += w[i] * y[i]; } }
      if (!lw || !rw) continue; const gi = lw * (1 - (lp / lw) ** 2 - (1 - lp / lw) ** 2) + rw * (1 - (rp / rw) ** 2 - (1 - rp / rw) ** 2);
      if (!best || gi < best.g) best = { g:gi, k, th };
    }
    if (!best) return { p };
    const L = [], Rr = []; for (const i of idx) (X[i][best.k] < best.th ? L : Rr).push(i);
    return { k:best.k, th:best.th, l:build(L, depth + 1), r:build(Rr, depth + 1) };
  };
  for (let t = 0; t < (nTrees || 60); t++){ const idx = []; for (let i = 0; i < X.length; i++) if (rnd() < 0.8 || y[i]) idx.push(i); trees.push(build(idx, 0)); }
  return x => { let s = 0; for (const tr of trees){ let n = tr; while (n.k !== undefined) n = x[n.k] < n.th ? n.l : n.r; s += n.p; } return s / trees.length; };
}
function trainLR(X, y, w, iters){
  const d = X[0].length, m = X.length, mu = new Array(d).fill(0), sd = new Array(d).fill(0);
  for (const x of X) for (let k = 0; k < d; k++) mu[k] += x[k] / m;
  for (const x of X) for (let k = 0; k < d; k++) sd[k] += (x[k] - mu[k]) ** 2 / m;
  for (let k = 0; k < d; k++) sd[k] = Math.sqrt(sd[k]) || 1;
  const Z = X.map(x => x.map((v, k) => (v - mu[k]) / sd[k]));
  const W8 = new Array(d).fill(0); let b = 0; const lr = 0.3, l2 = 0.02, ws = w.reduce((a, c) => a + c, 0);
  for (let it = 0; it < (iters || 250); it++){
    const g = new Array(d).fill(0); let gb = 0;
    for (let i = 0; i < m; i++){ let z = b; for (let k = 0; k < d; k++) z += W8[k] * Z[i][k]; const p = 1 / (1 + Math.exp(-z)), e = (p - y[i]) * w[i]; gb += e; for (let k = 0; k < d; k++) g[k] += e * Z[i][k]; }
    for (let k = 0; k < d; k++) W8[k] -= lr * (g[k] / ws + l2 * W8[k]); b -= lr * gb / ws;
  }
  return x => { let z = b; for (let k = 0; k < d; k++) z += W8[k] * (x[k] - mu[k]) / sd[k]; return 1 / (1 + Math.exp(-z)); };
}
/* labels: [{x, y, pos:true|false}] for one species. Returns the dots to show. */
function learnCount(img, W, H, labels, o){
  const C = o.cands || candidates(img, W, H, o);
  const pos = labels.filter(l => l.pos), neg = labels.filter(l => !l.pos);
  if (!pos.length) return { pts:C.pts, typ:C.typ, cands:C, learned:false };
  // bird radius: from the user's box if given, else from the candidate spot size
  const R = Math.round(o.birdArea ? Math.sqrt(o.birdArea / Math.PI) : Math.sqrt(C.typ / Math.PI) * 1.15);
  const F = C.pts.map(p => features(img, W, H, p[0], p[1], R));
  const near = (p, L, r) => L.some(l => (l.x - p[0]) ** 2 + (l.y - p[1]) ** 2 < r * r);
  const X = [], y = [], w = [];
  const nPos = pos.length, nNeg = neg.length;
  for (const l of pos){ X.push(features(img, W, H, l.x, l.y, R)); y.push(1); w.push(1); }
  for (const l of neg){ X.push(features(img, W, H, l.x, l.y, R)); y.push(0); w.push(1); }
  // unlabeled spots act as weak negatives: in a real scene most spots are pebbles, ripples, leaves
  const unl = C.pts.map((p, i) => i).filter(i => !near(C.pts[i], labels, R * 1.5));
  const stride = Math.max(1, Math.floor(unl.length / 500)), nu = Math.ceil(unl.length / stride);
  const uw = (o.unlw ?? 3) * Math.max(nPos, 3) / Math.max(1, nu);
  for (let k = 0; k < unl.length; k += stride){ X.push(F[unl[k]]); y.push(0); w.push(uw); }
  if ((o.model || "knn") === "knn"){
    // few-shot rule: a spot is a bird if it looks more like the tapped birds than like the removed dots
    const d = F[0] ? F[0].length : 0, mu = new Array(d).fill(0), sd = new Array(d).fill(0), m = F.length || 1;
    for (const x of F) for (let k = 0; k < d; k++) mu[k] += x[k] / m;
    for (const x of F) for (let k = 0; k < d; k++) sd[k] += (x[k] - mu[k]) ** 2 / m;
    for (let k = 0; k < d; k++) sd[k] = Math.sqrt(sd[k]) || 1;
    const z = x => x.map((v, k) => (v - mu[k]) / sd[k]);
    const jit = l => { const out = []; const j = Math.max(1, Math.round(R / 3)); for (const [dx, dy] of [[0,0],[j,0],[-j,0],[0,j],[0,-j]]) out.push(z(features(img, W, H, l.x + dx, l.y + dy, R))); return out; };
    const P = pos.flatMap(jit), N = neg.flatMap(jit);
    const dist = (a, b) => { let s2 = 0; for (let k = 0; k < a.length; k++) s2 += (a[k] - b[k]) ** 2; return Math.sqrt(s2); };
    const nn = (x, S) => { let b = Infinity; for (const q of S){ const v = dist(x, q); if (v < b) b = v; } return b; };
    // typical spread of the tapped birds: distance from each tap to the nearest other tap
    const pc = pos.map(l => z(features(img, W, H, l.x, l.y, R)));
    const spread = pc.length > 1 ? pc.map((x, i) => nn(x, pc.filter((_, j) => j !== i))).sort((a, b) => a - b) : [Math.sqrt(d) * 0.6];
    const tau = (spread[Math.floor((spread.length - 1) * 0.75)] || Math.sqrt(d) * 0.6) * (o.tauk ?? 1.4);
    const ZF = F.map(z);
    const keep = ZF.map(x => { const dp = nn(x, P); if (dp > tau * (N.length ? 1.8 : 1)) return false; return !N.length || dp < nn(x, N) * (o.gamma ?? 1); });
    const pts = C.pts.filter((p, i) => keep[i] && !near(p, neg, R * 0.9));
    return { pts, typ:C.typ, cands:C, learned:true };
  }
  const wNeg = y.reduce((a, v, i) => a + (v ? 0 : w[i]), 0); for (let i = 0; i < nPos; i++) w[i] = Math.max(1, wNeg / nPos * (o.posw ?? 0.5));
  const f = o.model === "lr" ? trainLR(X, y, w, 300) : trainForest(X, y, w, 60);
  // threshold fitted to the counter's own taps: above most removed dots, below most confirmed birds
  const sp = pos.map(l => f(features(img, W, H, l.x, l.y, R))).sort((a, b) => a - b);
  const sn = neg.map(l => f(features(img, W, H, l.x, l.y, R))).sort((a, b) => a - b);
  let thr = o.threshold ?? 0.5;
  if (o.threshold == null && sn.length >= 2){
    const hiNeg = sn[Math.floor((sn.length - 1) * 0.8)], loPos = sp[Math.floor((sp.length - 1) * 0.2)];
    thr = loPos > hiNeg ? (hiNeg + loPos) / 2 : Math.min(0.9, Math.max(0.3, (hiNeg + loPos) / 2));
  }
  const pts = C.pts.filter((p, i) => f(F[i]) >= thr && !near(p, neg, R * 0.9));
  return { pts, typ:C.typ, cands:C, learned:true, score:(x, y2) => f(features(img, W, H, x, y2, R)) };
}
function mergeFragments(blobs, typ, W){
  const cell = Math.max(4, Math.sqrt(typ) * 1.2), grid = new Map(), key = (x, y) => (Math.floor(x / cell) * 73856093) ^ (Math.floor(y / cell) * 19349663);
  blobs.forEach((b, i) => { b.i = i; b.alive = true; const k = key(b.cx, b.cy); (grid.get(k) || grid.set(k, []).get(k)).push(b); });
  const order = blobs.slice().sort((a, b) => a.a - b.a);
  for (const a of order){
    if (!a.alive || a.a > typ * 0.8) continue;
    let best = null, bd = (Math.sqrt(typ) * 0.85) ** 2;
    const gx = Math.floor(a.cx / cell), gy = Math.floor(a.cy / cell);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++){
      for (const b of grid.get(((gx + dx) * 73856093) ^ ((gy + dy) * 19349663)) || []){
        if (b === a || !b.alive || a.a + b.a > typ * 1.45) continue;
        const dd = (a.cx - b.cx) ** 2 + (a.cy - b.cy) ** 2; if (dd < bd){ bd = dd; best = b; }
      }
    }
    if (best){ const A = a.a + best.a; best.cx = (best.cx * best.a + a.cx * a.a) / A; best.cy = (best.cy * best.a + a.cy * a.a) / A; best.px = best.px.concat(a.px); best.a = A; a.alive = false; }
  }
  return blobs.filter(b => b.alive);
}
function kmeans(px, W, k){
  const m = px.length, stride = Math.max(1, Math.floor(m / 3000)), P = [];
  for (let i = 0; i < m; i += stride) P.push([px[i] % W, (px[i] / W) | 0]);
  const C = [P[(P.length * 0.5) | 0].slice()]; const dmin = new Float64Array(P.length).fill(Infinity);
  while (C.length < k){                       // farthest-point seeding
    const c = C[C.length - 1]; let bi = 0, bd = -1;
    for (let i = 0; i < P.length; i++){ const dd = (P[i][0] - c[0]) ** 2 + (P[i][1] - c[1]) ** 2; if (dd < dmin[i]) dmin[i] = dd; if (dmin[i] > bd){ bd = dmin[i]; bi = i; } }
    C.push(P[bi].slice());
  }
  for (let it = 0; it < 6; it++){
    const S = C.map(() => [0, 0, 0]);
    for (const p of P){ let bi = 0, bd = Infinity; for (let j = 0; j < k; j++){ const dd = (p[0] - C[j][0]) ** 2 + (p[1] - C[j][1]) ** 2; if (dd < bd){ bd = dd; bi = j; } } S[bi][0] += p[0]; S[bi][1] += p[1]; S[bi][2]++; }
    for (let j = 0; j < k; j++) if (S[j][2]) C[j] = [S[j][0] / S[j][2], S[j][1] / S[j][2]];
  }
  return C;
}
function clampRect(r, W, H){
  const x = Math.max(0, Math.floor(Math.min(r.x, r.x + r.w))), y = Math.max(0, Math.floor(Math.min(r.y, r.y + r.h)));
  const x2 = Math.min(W, Math.ceil(Math.max(r.x, r.x + r.w))), y2 = Math.min(H, Math.ceil(Math.max(r.y, r.y + r.h)));
  return { x, y, w:Math.max(1, x2 - x), h:Math.max(1, y2 - y) };
}

/* demo photo: drawn on the phone, so the true count is known */
function makeDemo(o = {}){   // o.small: one flock of about 25 birds, for the guided example
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const W = 1500, H = 1000, c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d");
  const sky = x.createLinearGradient(0, 0, 0, 260); sky.addColorStop(0, "#c9d6d8"); sky.addColorStop(1, "#e6e2d2"); x.fillStyle = sky; x.fillRect(0, 0, W, 260);
  x.fillStyle = "#5f6b45"; x.beginPath(); x.moveTo(0, 250); for (let i = 0; i <= W; i += 30) x.lineTo(i, 236 + rnd() * 14); x.lineTo(W, 262); x.lineTo(0, 262); x.fill();
  const wat = x.createLinearGradient(0, 260, 0, H); wat.addColorStop(0, "#6f8a8e"); wat.addColorStop(1, "#2c4a52"); x.fillStyle = wat; x.fillRect(0, 260, W, H - 260);
  for (let i = 0; i < 900; i++){ const yy = 262 + rnd() ** 1.6 * (H - 262); x.strokeStyle = `rgba(255,255,255,${0.04 + rnd() * 0.06})`; x.lineWidth = 1 + yy / 500; x.beginPath(); const xx = rnd() * W, l = 10 + yy / 12 * rnd(); x.moveTo(xx, yy); x.lineTo(xx + l, yy); x.stroke(); }
  let n = 0; const pos = []; const clusters = o.small ? [[760, 600, 170, 48]] : [[480, 420, 260, 70], [980, 520, 300, 110], [700, 700, 380, 120], [1180, 360, 180, 40]];
  for (const [cx, cy, sx, sy] of clusters){
    const m = Math.round(sx * sy / 260);
    for (let i = 0; i < m; i++){
      const px = cx + (rnd() + rnd() + rnd() - 1.5) * sx, py = cy + (rnd() + rnd() + rnd() - 1.5) * sy; if (py < 275) continue;
      const s = 0.35 + (py - 260) / 740 * 1.1;
      x.fillStyle = "rgba(20,30,30,.25)"; x.beginPath(); x.ellipse(px + 2 * s, py + 7 * s, 11 * s, 3 * s, 0, 0, 6.28); x.fill();
      x.fillStyle = `rgb(${240 + rnd() * 15},${236 + rnd() * 15},${228 + rnd() * 15})`; x.beginPath(); x.ellipse(px, py, 11 * s, 6 * s, (rnd() - 0.5) * 0.5, 0, 6.28); x.fill();
      x.beginPath(); x.ellipse(px + 7 * s, py - 6 * s, 3.2 * s, 3 * s, 0, 0, 6.28); x.fill();
      x.fillStyle = "#e9a23b"; x.fillRect(px + 9 * s, py - 6.5 * s, 7 * s, 1.8 * s); n++; pos.push([px + 2 * s, py - 2 * s, s]);
    }
  }
  return { url:c.toDataURL("image/jpeg", 0.9), n, pos };
}
/* =========================================================
   EXPORT: rows in the exact order of the IWC Counts sheet
   ========================================================= */
const HEAD = ["SITECODE**","SITENAME**","DAY*","MONTH*","YEAR*","SPECIESCODE**","SPECIESNAME**","COUNT*","COUNTTYPE","COVERAGE","QUALITY","METHOD","WATER","ICE","TIDAL","WEATHER","DISTURBED","PARTICIPANTS"];
/* several views of one group (the same birds photographed from two points, to see those hidden behind others or in
   trees): records of the later views carry v.grp = the first photo's id. For each group and species only the view with
   the largest count is kept, so the views are never added together. Works on the phone's records (photoId) and the
   server's (photo_id). */
function mergeViews(recs){
  const grpOf = r => (r.v && r.v.grp) || (r.visit && r.visit.grp) || null, pid = r => r.photoId || r.photo_id || r.id;
  const roots = new Set(recs.map(grpOf).filter(Boolean));
  if (!roots.size) return recs;
  const out = [], groups = new Map();
  for (const r of recs){
    const g = grpOf(r) || (roots.has(pid(r)) ? pid(r) : null);
    if (!g){ out.push(r); continue; }
    const k = g + "|" + r.sp, views = groups.get(k) || groups.set(k, new Map()).get(k);
    (views.get(pid(r)) || views.set(pid(r), []).get(pid(r))).push(r);
  }
  for (const views of groups.values()){
    let best = null, top = -1;
    for (const rs of views.values()){ const n = rs.reduce((a, r) => a + r.count, 0); if (n > top){ top = n; best = rs; } }
    out.push(...best);
  }
  return out;
}
function countRows(recs = RECORDS){
  // one row per site + date + species (IWC expects a single total per species per visit)
  const g = new Map();
  recs = mergeViews(recs);
  for (const r of recs){
    const k = `${r.v.site}|${r.v.code}|${r.v.date}|${r.sp}`;
    const e = g.get(k) || { r, count:0, q:0 };
    e.count += r.count; e.q = Math.min(e.q, r.quality); e.r = r; g.set(k, e);
  }
  return [...g.values()].map(({ r, count, q }) => {
    const [y, m, d] = r.v.date.split("-").map(Number); const s = BYCODE[r.sp] || { sci:"" };
    return [r.v.code || "", r.v.site, d, m, y, r.sp, s.sci, count, r.v.countType, r.v.coverage, q, r.v.method, r.v.water, r.v.ice, r.v.tidal, r.v.weather, r.v.disturbed, r.v.part];
  }).sort((a, b) => (a[1] + a[4] + a[3] + a[2]).localeCompare(b[1] + b[4] + b[3] + b[2]) || b[7] - a[7]);
}
function siteRows(recs = RECORDS){
  const m = new Map();
  for (const r of recs) if (r.v.isNew && !m.has(r.v.site)) m.set(r.v.site, ["NEW", r.v.site, r.v.parent, "", r.v.region, r.v.lat ?? "", r.v.lon ?? ""]);
  return [...m.values()];
}
const NUMCOLS = new Set([2, 3, 4, 7, 10]);
function cellXml(ref, v, num){
  if (v === "" || v === null || v === undefined) return "";
  if (num && v !== "" && !isNaN(v)) return `<c r="${ref}"><v>${v}</v></c>`;
  return `<c r="${ref}" t="inlineStr"><is><t>${esc(v)}</t></is></c>`;
}
const colL = i => String.fromCharCode(65 + i);
function rowsXml(rows, start, numSet){ return rows.map((r, i) => `<row r="${start + i}">` + r.map((v, j) => cellXml(colL(j) + (start + i), v, numSet.has(j))).join("") + `</row>`).join(""); }
async function buildXlsx(recs = RECORDS){
  const zip = await JSZip.loadAsync(TEMPLATE_B64, { base64:true });
  const rows = countRows(recs), sites = siteRows(recs);
  let s3 = await zip.file("xl/worksheets/sheet3.xml").async("string");      // Counts
  s3 = s3.replace("</row></sheetData>", "</row>" + rowsXml(rows, 2, NUMCOLS) + "</sheetData>").replace(/<dimension ref="[^"]*"\/>/, `<dimension ref="A1:R${rows.length + 1}"/>`).replace("<sheetView ", '<sheetView tabSelected="1" ');
  zip.file("xl/worksheets/sheet3.xml", s3);
  if (sites.length){
    let s4 = await zip.file("xl/worksheets/sheet4.xml").async("string");    // Sites
    s4 = s4.replace("</row></sheetData>", "</row>" + rowsXml(sites, 2, new Set([5, 6])) + "</sheetData>").replace(/<dimension ref="[^"]*"\/>/, `<dimension ref="A1:G${sites.length + 1}"/>`);
    zip.file("xl/worksheets/sheet4.xml", s4);
  }
  let s5 = await zip.file("xl/worksheets/sheet5.xml").async("string"); zip.file("xl/worksheets/sheet5.xml", s5.replace(' tabSelected="1"', ""));
  let wb = await zip.file("xl/workbook.xml").async("string"); zip.file("xl/workbook.xml", wb.replace(/activeTab="\d+"/, 'activeTab="2"'));
  return zip.generateAsync({ type:"blob", mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", compression:"DEFLATE" });
}

/* =========================================================
   PHOTO CONTEXT: where, which way, when, and in what light.
   Read offline from the photo file itself (EXIF and, for drones, XMP).
   readExif(arrayBuffer) -> { taken, offset, lat, lon, dir, alt, make, model, drone, pitch, relAlt }
   sunPosition(date, lat, lon) -> { el, az } in degrees (az from north, clockwise)
   photoContext(exif, fallback) -> what the app keeps with the photo, with a light verdict
   ========================================================= */
function readExif(buf){
  const out = {};
  try {
    const v = new DataView(buf); if (v.byteLength < 4 || v.getUint16(0) !== 0xFFD8) return out;
    const n = Math.min(v.byteLength, 512 * 1024);
    let o = 2;
    const tiff = b => {
      const le = v.getUint16(b) === 0x4949, u16 = p => v.getUint16(p, le), u32 = p => v.getUint32(p, le), rat = p => u32(p) / (u32(p + 4) || 1);
      const ifd = (p, f) => { const c = u16(p); for (let i = 0; i < c; i++){ const e = p + 2 + i * 12; if (e + 12 > n) break; f(u16(e), u16(e + 2), u32(e + 4), e + 8); } };
      const str = (cnt, vo) => { const p = cnt > 4 ? b + u32(vo) : vo; let s = ""; for (let i = 0; i < cnt && p + i < n; i++){ const ch = v.getUint8(p + i); if (!ch) break; s += String.fromCharCode(ch); } return s.trim(); };
      let exifP = 0, gpsP = 0;
      ifd(b + u32(b + 4), (tag, type, cnt, vo) => {
        if (tag === 0x010F) out.make = str(cnt, vo); else if (tag === 0x0110) out.model = str(cnt, vo);
        else if (tag === 0x8769) exifP = u32(vo); else if (tag === 0x8825) gpsP = u32(vo); else if (tag === 0x0132 && !out.taken) out.taken = str(cnt, vo);
      });
      if (exifP) ifd(b + exifP, (tag, type, cnt, vo) => {
        if (tag === 0x9003) out.taken = str(cnt, vo); else if (tag === 0x9011) out.offset = str(cnt, vo);
        else if (tag === 0xA405) out.f35 = u16(vo);                                   // focal length, 35 mm equivalent
        else if (tag === 0x920A) out.focal = Math.round(rat(b + u32(vo)) * 100) / 100;  // real focal length, mm
        else if (tag === 0xA404){ const z = rat(b + u32(vo)); if (z > 0) out.dzoom = Math.round(z * 100) / 100; }   // digital zoom
        else if (tag === 0x829A){ const e = rat(b + u32(vo)); if (e > 0) out.exposure = e; }                        // shutter time, s
        else if (tag === 0xA002) out.pxW = type === 3 ? u16(vo) : u32(vo); else if (tag === 0xA003) out.pxH = type === 3 ? u16(vo) : u32(vo);
      });
      if (gpsP){
        const g = {};
        ifd(b + gpsP, (tag, type, cnt, vo) => {
          const p = b + u32(vo);
          if (tag === 1 || tag === 3 || tag === 16) g[tag] = String.fromCharCode(v.getUint8(vo));
          else if (tag === 2 || tag === 4) g[tag] = rat(p) + rat(p + 8) / 60 + rat(p + 16) / 3600;
          else if (tag === 5) g.altRef = v.getUint8(vo); else if (tag === 6) g.alt = rat(p); else if (tag === 17) g.dir = rat(p);
        });
        if (isFinite(g[2]) && isFinite(g[4]) && (g[2] || g[4])){ out.lat = +(g[2] * (g[1] === "S" ? -1 : 1)).toFixed(6); out.lon = +(g[4] * (g[3] === "W" ? -1 : 1)).toFixed(6); }
        if (isFinite(g.dir)) out.dir = Math.round(g.dir * 10) / 10 % 360;
        if (isFinite(g.alt)) out.alt = Math.round((g.altRef === 1 ? -1 : 1) * g.alt);
      }
    };
    while (o + 4 < n){
      const m = v.getUint16(o), len = v.getUint16(o + 2);
      if ((m & 0xFF00) !== 0xFF00) break;
      if (m === 0xFFE1){
        const s = o + 4;
        if (v.getUint32(s) === 0x45786966) tiff(s + 6);
        else {
          const txt = new TextDecoder().decode(new Uint8Array(buf, s, Math.max(0, Math.min(len - 2, n - s))));
          const num = k => { const mm = txt.match(new RegExp(k + '\\s*=?\\s*"?\\s*([-+]?[0-9.]+)')) || txt.match(new RegExp("<" + k + ">\\s*([-+]?[0-9.]+)")); return mm ? +mm[1] : null; };
          const ra = num("drone-dji:RelativeAltitude"), gp = num("drone-dji:GimbalPitchDegree");
          if (ra != null) out.relAlt = ra; if (gp != null) out.pitch = gp;
          if (/drone-dji|drone-parrot|drone-autel/i.test(txt)) out.drone = true;
        }
      }
      if (m === 0xFFDA) break;
      o += 2 + len;
    }
  } catch(e){}
  if (/^(DJI|Parrot|Autel|Skydio)/i.test(out.make || "")) out.drone = true;
  return out;
}
function sunPosition(date, lat, lon){
  const rad = Math.PI / 180, d = date.getTime() / 86400000 - 10957.5;      // days from J2000
  const g = (357.529 + 0.98560028 * d) * rad, q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * rad, e = (23.439 - 0.00000036 * d) * rad;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = ((18.697374558 + 24.06570982441908 * d) % 24 + 24) % 24;
  const H = (gmst * 15 + lon) * rad - ra, phi = lat * rad;
  const el = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi)) / rad + 180;
  return { el:el / rad, az:(az % 360 + 360) % 360 };
}
/* "2027:01:15 15:32:10" with its offset ("+00:00") if the camera wrote one; otherwise the phone's own time zone */
function exifDate(taken, offset){
  const m = /^(\d{4})[:-](\d\d)[:-](\d\d)[ T](\d\d):(\d\d):?(\d\d)?/.exec(taken || ""); if (!m) return null;
  const [y, mo, dd, h, mi, s] = m.slice(1).map(x => +(x || 0));
  const off = /^([+-])(\d\d):?(\d\d)$/.exec(offset || "");
  if (off) return new Date(Date.UTC(y, mo - 1, dd, h, mi, s) - (off[1] === "-" ? -1 : 1) * (+off[2] * 60 + +off[3]) * 60000);
  return new Date(y, mo - 1, dd, h, mi, s);
}
const LIGHT = { HIGH:35, BACK:60 };   // sun higher than 35 degrees: hard light; camera within 60 degrees of the sun: against the light
function photoContext(x, fallback){
  x = x || {}; fallback = fallback || {};
  const c = {};
  for (const k of ["lat", "lon", "dir", "alt", "make", "model", "pitch", "relAlt", "f35", "focal", "dzoom", "exposure"]) if (x[k] != null && x[k] !== "") c[k] = x[k];
  // a drone's height and lens give the size of one pixel on the ground (36 mm is the width of a 35 mm frame)
  const longPx = fallback.imgW || Math.max(x.pxW || 0, x.pxH || 0);
  if (x.relAlt > 2 && x.f35 > 0 && longPx) c.gsd = Math.round(x.relAlt * 36 / (x.f35 * longPx) * 1000) / 10;   // cm per pixel on the ground
  const when = exifDate(x.taken, x.offset);
  if (when && !isNaN(when)) c.taken = when.toISOString();
  // a drone looking down sees birds from above, all the same size; a drone or phone looking across sees them shrink with distance
  c.view = x.drone && (x.pitch == null || x.pitch <= -50) ? "aerial" : "side";
  if (x.drone) c.drone = true;
  const lat = c.lat != null ? c.lat : fallback.lat, lon = c.lon != null ? c.lon : fallback.lon;
  if (when && !isNaN(when) && lat != null && lon != null){
    const s = sunPosition(when, lat, lon);
    c.sunEl = Math.round(s.el); c.sunAz = Math.round(s.az); c.sunFrom = c.lat != null ? "photo" : "place";
    const off = c.dir != null ? Math.abs(((c.dir - s.az) % 360 + 540) % 360 - 180) : null;
    if (c.view === "aerial"){
      // seen from above, the sun's height decides the shadows: long shadows get counted as birds and join neighbours
      // in a dense colony; a counting study with decoys found accuracy highest around midday (Jones et al. 2023)
      c.light = s.el < 0 ? "dark" : s.el < 30 ? "longshadow" : "good";      // same 30° as the guide's drone hours
    } else c.light = s.el < 0 ? "dark" : off != null && off < LIGHT.BACK && s.el < 60 ? "back" : s.el > LIGHT.HIGH ? "hard" : s.el < 6 ? "low" : "good";
  }
  return c;
}

/* =========================================================
   AUTOMATIC COUNT (autoBirds): learns what a bird looks like from a few birds the person dotted,
   then finds the others. Runs on the phone, offline, no download.
   1 candidates: blobs at the bird's size, light and dark (difference of Gaussians on a reduced copy)
   2 each candidate is described by rings of colour around its centre (turning the bird changes nothing)
   3 kept when it looks more like a dotted bird than like the background (ratio of distances)
   4 species: the species of the nearest dotted example
   Tested on the two example photos: 33 found for 36 pelicans, 57 for 54 birds of 3 species.
   A generic neural detector (COCO-SSD) found 1 of 36 and 0 of 54 on the same photos: drone views of
   dense flocks are not what such networks were trained on. See docs/auto-count.md.
   ========================================================= */
function autoBirds(img, W, H, o){
  const R = Math.max(3, o.R || 8), seeds = (o.seeds || []).filter(s => s[0] >= 0 && s[1] >= 0 && s[0] < W && s[1] < H);
  if (seeds.length < 2) return { pts:[], ready:false, need:2 - seeds.length };
  const known = o.known || seeds, q = o.q || 1.0;
  // 1. reduced grey copy where a bird is about 7 px across its radius
  const f = Math.min(1, 7 / R), w = Math.max(8, Math.round(W * f)), h = Math.max(8, Math.round(H * f)), n = w * h;
  const g = new Float32Array(n);
  for (let y = 0; y < h; y++){ const sy = Math.min(H - 1, Math.floor(y / f)); for (let x = 0; x < w; x++){ const sx = Math.min(W - 1, Math.floor(x / f)), j = (sy * W + sx) * 4; g[y * w + x] = 0.299 * img[j] + 0.587 * img[j + 1] + 0.114 * img[j + 2]; } }
  const boxBlur = (a, r) => { r = Math.max(1, Math.round(r)); const t = new Float32Array(n), o2 = new Float32Array(n);
    for (let y = 0; y < h; y++){ let acc = 0; const row = y * w; for (let x = -r; x <= r; x++) acc += a[row + Math.min(w - 1, Math.max(0, x))];
      for (let x = 0; x < w; x++){ t[row + x] = acc / (2 * r + 1); acc += a[row + Math.min(w - 1, x + r + 1)] - a[row + Math.max(0, x - r)]; } }
    for (let x = 0; x < w; x++){ let acc = 0; for (let y = -r; y <= r; y++) acc += t[Math.min(h - 1, Math.max(0, y)) * w + x];
      for (let y = 0; y < h; y++){ o2[y * w + x] = acc / (2 * r + 1); acc += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; } }
    return o2; };
  const gauss = (a, s) => { const r = Math.max(1, Math.round(s * 0.9)); return boxBlur(boxBlur(boxBlur(a, r), r), r); };
  const Rs = R * f, s1 = Rs / 1.5, A = gauss(g, s1), B = gauss(g, s1 * 1.6), D = new Float32Array(n);
  for (let i = 0; i < n; i++) D[i] = A[i] - B[i];
  // 2. local maxima of each polarity above its own 90th percentile
  const win = Math.max(1, Math.round(Rs * 0.65)), cand = [];
  for (const sg of [1, -1]){
    const samp = []; for (let i = 0; i < n; i += Math.max(1, n >> 14)) samp.push(sg * D[i]); samp.sort((a, b) => a - b);
    const thr = samp[Math.floor(samp.length * 0.9)];
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++){
      const v = sg * D[y * w + x]; if (v <= thr) continue;
      let top = true;
      for (let dy = -win; dy <= win && top; dy++){ const yy = y + dy; if (yy < 0 || yy >= h) continue; for (let dx = -win; dx <= win; dx++){ const xx = x + dx; if (xx < 0 || xx >= w || (!dx && !dy)) continue; if (sg * D[yy * w + xx] > v){ top = false; break; } } }
      if (top) cand.push([(x + 0.5) / f, (y + 0.5) / f]);
    }
  }
  const cell = R * 0.6, grid = new Map(), C = [];
  for (const c of cand){ const kx = Math.floor(c[0] / cell), ky = Math.floor(c[1] / cell); let dup = false;
    for (let a = -1; a <= 1 && !dup; a++) for (let b = -1; b <= 1; b++){ const L = grid.get((kx + a) + "," + (ky + b)); if (L && L.some(p => (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 < cell * cell)){ dup = true; break; } }
    if (!dup){ const k = kx + "," + ky; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(c); C.push(c); } }
  // 3. ring features on the full image
  const step = Math.max(1, Math.ceil(R / 10)), bands = [0, 0.35, 0.7, 1.0, 1.6], rr = Math.ceil(R * 1.6);
  const feat = (cx, cy) => { const S = new Float64Array(24), Q = new Float64Array(24), N = [0, 0, 0, 0];
    for (let dy = -rr; dy <= rr; dy += step){ const y = Math.round(cy + dy); if (y < 0 || y >= H) continue;
      for (let dx = -rr; dx <= rr; dx += step){ const x = Math.round(cx + dx); if (x < 0 || x >= W) continue;
        const d = Math.sqrt(dx * dx + dy * dy) / R; let b = -1; for (let k = 0; k < 4; k++) if (d >= bands[k] && d < bands[k + 1]){ b = k; break; } if (b < 0) continue;
        const j = (y * W + x) * 4; N[b]++; for (let c = 0; c < 3; c++){ const v = img[j + c] / 255; S[b * 6 + c] += v; Q[b * 6 + c] += v * v; } } }
    const out = new Float64Array(24); for (let b = 0; b < 4; b++) for (let c = 0; c < 3; c++){ const m = N[b] ? S[b * 6 + c] / N[b] : 0; out[b * 6 + c] = m; out[b * 6 + 3 + c] = N[b] ? Math.sqrt(Math.max(0, Q[b * 6 + c] / N[b] - m * m)) : 0; }
    return out; };
  let seedR = 7; const rng = () => { seedR = (seedR * 16807) % 2147483647; return seedR / 2147483647; };
  const P = seeds.map(s => ({ f:feat(s[0], s[1]), c:s[2] }));
  const Nf = []; let tries = 0;
  while (Nf.length < 200 && tries++ < 6000){ const x = rng() * W, y = rng() * H; if (known.every(s => (s[0] - x) ** 2 + (s[1] - y) ** 2 > 2.25 * R * R)) Nf.push(feat(x, y)); }
  const all = P.map(p => p.f).concat(Nf), sd = new Float64Array(24);
  for (let k = 0; k < 24; k++){ let m = 0; for (const v of all) m += v[k]; m /= all.length; let s2 = 0; for (const v of all) s2 += (v[k] - m) ** 2; sd[k] = Math.sqrt(s2 / all.length) + 1e-3; }
  const dist = (a, b) => { let s = 0; for (let k = 0; k < 24; k++){ const z = (a[k] - b[k]) / sd[k]; s += z * z; } return Math.sqrt(s); };
  const pts = [];
  for (const c of C){ const fc = feat(c[0], c[1]); let dp = Infinity, sp = null;
    for (const p of P){ const d = dist(fc, p.f); if (d < dp){ dp = d; sp = p.c; } }
    const dn = Nf.map(v => dist(fc, v)).sort((a, b) => a - b).slice(0, 3); const mn = dn.length ? dn.reduce((a, b) => a + b, 0) / dn.length : Infinity;
    if (dp / (mn + 1e-6) < q) pts.push([c[0], c[1], sp, +(dp / (mn + 1e-6)).toFixed(3)]); }
  return { pts, ready:true, candidates:C.length, R };
}
/* side views: birds shrink with distance, so one bird size does not fit the whole photo. With a near and a far
   size box, the photo is cut into horizontal bands where the size changes by at most a quarter, and each band is
   searched with its own size. On a Djoudj boat photo of about 14 pelicans: 8 found with one size, 11 with bands, all real. */
function autoBirdsBanded(img, W, H, o){
  const Rat = o.Rat; if (!Rat) return autoBirds(img, W, H, o);
  const y0 = Math.max(0, Math.min(H, o.yNear != null ? o.yNear : H)), y1 = Math.max(0, Math.min(H, o.yFar != null ? o.yFar : 0));
  const lo = Math.min(y0, y1), hi = Math.max(y0, y1), rA = Rat(lo), rB = Rat(hi);
  const nb = Math.max(1, Math.min(6, Math.ceil(Math.log(Math.max(rA, rB) / Math.max(1, Math.min(rA, rB))) / Math.log(1.25))));
  if (nb <= 1) return autoBirds(img, W, H, Object.assign({}, o, { R:Rat((lo + hi) / 2) }));
  const cuts = [0]; for (let i = 1; i < nb; i++) cuts.push(lo + (hi - lo) * i / nb); cuts.push(H);
  let pts = [], cands = 0, ready = true;
  for (let i = 0; i < nb; i++){
    const a = cuts[i], b = cuts[i + 1], mid = Math.max(lo, Math.min(hi, (a + b) / 2));
    const r = autoBirds(img, W, H, Object.assign({}, o, { R:Rat(mid) }));
    if (!r.ready){ ready = false; break; }
    cands += r.candidates; pts = pts.concat(r.pts.filter(p => p[1] >= a && p[1] < b));
  }
  return ready ? { pts, ready:true, candidates:cands, bands:nb } : autoBirds(img, W, H, o);
}
/* the person and the counter as two observers of the same photo.
   The example birds given to the counter are found by both by construction, so they are set aside.
   The counter also finds things that are not birds, so the estimate waits for the person's review of
   the birds only the counter found: with those false finds removed, Chapman's estimate (person = first
   observer, counter = second) gives the birds both missed. Species are not separated: the counter's
   species guess is not reliable enough, the person's sorting stays the reference. */
function autoCompare(person, auto, seeds, R, chap, o = {}){
  R = R * 1.2; const R2 = R * R, near = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 < R2;
  const k = seeds.length;
  const A1 = person.filter(p => !seeds.some(s => near(s, p))), A2 = auto.filter(p => !seeds.some(s => near(s, p)));
  const used = new Set(); let m = 0;
  for (const a of A1){ let bj = -1, bd = R2; A2.forEach((b, j) => { if (used.has(j)) return; const d = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2; if (d < bd){ bd = d; bj = j; } }); if (bj >= 0){ used.add(bj); m++; } }
  const onlyAuto = A2.filter((b, j) => !used.has(j));
  // a sample of the rings was checked (many rings): the real birds among all rings are estimated by stratum
  if (o.sample && o.sample.picked && o.sample.picked.length){
    const S = ringEstimate(onlyAuto, o.sample.picked, o.sample.real || []);
    const e = A1.length ? chapmanPlug(A1.length, m, S.total, S.var) : null;
    return { self:A1.length + k, auto:A2.length + k, both:m + k, onlyAuto, confirmed:(o.sample.real || []).length, reviewed:true, sampled:S,
      est:e ? Math.round(e.N + k) : null, lo:e ? Math.floor(e.lo + k) : null, hi:e ? Math.ceil(e.hi + k) : null, seeds:k };
  }
  const reviewed = Array.isArray(o.confirmed), conf = reviewed ? o.confirmed.length : 0;
  const e = reviewed && chap && A1.length ? chap(A1.length, m + conf, m) : null;
  return { self:A1.length + k, auto:A2.length + k, both:m + k, onlyAuto, confirmed:conf, reviewed,
    est:e ? Math.round(e.N + k) : null, lo:e ? Math.floor(e.low95 + k) : null, hi:e ? Math.ceil(e.high95 + k) : null, seeds:k };
}
/* When the tool finds many birds the person missed, checking every ring takes too long. Instead a random sample is
   checked, stratified by the tool's confidence (its distance ratio, stored as the point's 4th value): rings the tool
   is sure of are mostly birds, doubtful ones less so, so each stratum gets its own share of real birds.
   Sample sizes follow Neyman allocation with a guess of p(1 - p) per stratum, at least 3 per stratum.
   Returns indices into `rings`. Deterministic for a given seed. */
function sampleRings(rings, n, seed = 7){
  const cuts = [0.6, 0.85], strat = [[], [], []];
  rings.forEach((r, i) => { const q = r[3] == null ? 0.7 : r[3]; strat[q < cuts[0] ? 0 : q < cuts[1] ? 1 : 2].push(i); });
  const guess = [0.9, 0.7, 0.45], w = strat.map((S, h) => S.length * Math.sqrt(guess[h] * (1 - guess[h]))), W = w.reduce((a, b) => a + b, 0) || 1;
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const out = [];
  strat.forEach((S, h) => {
    const nh = Math.min(S.length, Math.max(S.length ? Math.min(3, S.length) : 0, Math.round(n * w[h] / W)));
    const pool = S.slice(); for (let i = pool.length - 1; i > 0; i--){ const j = Math.floor(rnd() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    out.push(...pool.slice(0, nh));
  });
  return out.sort((a, b) => a - b);
}
/* stratified estimate of the real birds among all rings, from the checked sample:
   total = sum_h N_h * p_h, variance = sum_h N_h^2 (1 - n_h/N_h) p_h (1 - p_h) / (n_h - 1)  (finite population correction);
   p_h is shrunk slightly towards 1/2 (Laplace) so a stratum where all 3 checked rings were birds is not certain. */
function ringEstimate(rings, picked, real){
  const cuts = [0.6, 0.85], H = [[], [], []], isReal = new Set(real);
  rings.forEach((r, i) => { const q = r[3] == null ? 0.7 : r[3]; H[q < cuts[0] ? 0 : q < cuts[1] ? 1 : 2].push(i); });
  let total = 0, v = 0; const strata = [];
  H.forEach(S => {
    const N = S.length; if (!N) return;
    const chk = S.filter(i => picked.includes(i)), n = chk.length, y = chk.filter(i => isReal.has(i)).length;
    const p = n ? (y + 0.5) / (n + 1) : 0.5, f = n / N;
    total += N * p; v += n > 1 ? N * N * (1 - f) * p * (1 - p) / (n - 1) : N * N * 0.25;
    strata.push({ N, n, real:y, p:+p.toFixed(3) });
  });
  return { total, var:v, sd:Math.sqrt(v), strata };
}
/* Chapman with a second observer whose count is itself estimated (n2 = both + estimated real rings):
   the variance adds the sampling variance through the delta method, dN/dn2 = (n1 + 1) / (m + 1). */
function chapmanPlug(n1, m, extra, extraVar){
  const n2 = m + extra, N = (n1 + 1) * (n2 + 1) / (m + 1) - 1;
  const vC = (n1 + 1) * (n2 + 1) * Math.max(0, n1 - m) * Math.max(0, n2 - m) / ((m + 1) * (m + 1) * (m + 2));
  const v = vC + ((n1 + 1) / (m + 1)) ** 2 * extraVar, nObs = n1 + extra, f0 = Math.max(0, N - nObs);
  // two independent parts: the birds nobody saw (log-normal, as in Chapman) and the sampling of the rings (normal);
  // their half-widths are combined in quadrature on each side
  const hs = 1.96 * ((n1 + 1) / (m + 1)) * Math.sqrt(extraVar);
  if (f0 <= 0 || vC <= 0) return { N, lo:Math.max(n1, N - hs), hi:N + hs, var:v };
  const C = Math.exp(1.96 * Math.sqrt(Math.log(1 + vC / (f0 * f0)))), dLo = f0 - f0 / C, dHi = f0 * C - f0;
  return { N, lo:Math.max(n1, N - Math.hypot(dLo, hs)), hi:N + Math.hypot(dHi, hs), var:v };
}
if (typeof module !== "undefined") Object.assign(module.exports || (module.exports = {}), { readExif, sunPosition, exifDate, photoContext, mergeViews, autoBirds, autoBirdsBanded, autoCompare, sampleRings, ringEstimate, chapmanPlug });
