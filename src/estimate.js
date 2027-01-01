/* estimate.js: dots to counts, with honest uncertainty.
   Pure functions, no DOM, no network. Inlined after engine.js. Same numbers as backend/estimate.py.
   1 matchDots  2 chapman  3 unionCount  4 speciesMix  5 gridEstimate
   6 combineLog  7 ratioEstimate  8 hfov / overlap  9 phaseShift  10 fuseOverlap */
var EST = (function () {
  "use strict";

  const Z90 = 1.6448536269514722;
  const Z95 = 1.959963984540054;
  const HUNGARIAN_MAX = 24;          // larger components: greedy by distance
  const SPECIES_SIMS = 4000;
  const RATIO_BOOT = 2000;

  function hypot(dx, dy) { return Math.sqrt(dx * dx + dy * dy); }

  /* ----- seeded RNG, same sequence in JS and Python (mulberry32) ----- */
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function randNorm(rng) {
    let u = rng(), v = rng();
    if (u < 1e-12) u = 1e-12;
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  function randGamma(rng, shape) {
    if (shape < 1) return randGamma(rng, shape + 1) * Math.pow(rng(), 1 / shape);
    const d = shape - 1 / 3, c = 1 / Math.sqrt(9 * d);
    for (;;) {
      const x = randNorm(rng), v = (1 + c * x) * (1 + c * x) * (1 + c * x);
      if (v <= 0) continue;
      const u = rng();
      if (u < 1 - 0.0331 * (x * x) * (x * x)) return d * v;
      if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
    }
  }

  function percentile(sorted, p) {
    if (!sorted.length) return null;
    const i = Math.min(sorted.length - 1, Math.max(0, Math.round(p * (sorted.length - 1))));
    return sorted[i];
  }
  // two-sided 90% Student t critical values, df 1..30; beyond that, close to 1.645
  const T90 = [0, 6.314, 2.920, 2.353, 2.132, 2.015, 1.943, 1.895, 1.860, 1.833, 1.812,
    1.796, 1.782, 1.771, 1.761, 1.753, 1.746, 1.740, 1.734, 1.729, 1.725,
    1.721, 1.717, 1.714, 1.711, 1.708, 1.706, 1.703, 1.701, 1.699, 1.697];
  function tCrit90(df) {
    if (df <= 1) return T90[1];
    if (df >= 30) return df >= 120 ? Z90 : T90[30] + (Z90 - T90[30]) * Math.min(1, (df - 30) / 90);
    const lo = Math.floor(df), hi = Math.ceil(df);
    if (lo === hi) return T90[lo];
    return T90[lo] + (T90[hi] - T90[lo]) * (df - lo);
  }

  /* ----- 1. matchDots ----- */
  function dist2(a, b) { const dx = a[0] - b[0], dy = a[1] - b[1]; return dx * dx + dy * dy; }

  function hungarian(cost) {
    const n = cost.length;
    const u = new Array(n + 1).fill(0), v = new Array(n + 1).fill(0);
    const p = new Array(n + 1).fill(0), way = new Array(n + 1).fill(0);
    for (let i = 1; i <= n; i++) {
      p[0] = i;
      let j0 = 0;
      const minv = new Array(n + 1).fill(Infinity);
      const used = new Array(n + 1).fill(false);
      do {
        used[j0] = true;
        const i0 = p[j0];
        let delta = Infinity, j1 = 0;
        for (let j = 1; j <= n; j++) if (!used[j]) {
          const cur = cost[i0 - 1][j - 1] - u[i0] - v[j];
          if (cur < minv[j]) { minv[j] = cur; way[j] = j0; }
          if (minv[j] < delta) { delta = minv[j]; j1 = j; }
        }
        for (let j = 0; j <= n; j++) {
          if (used[j]) { u[p[j]] += delta; v[j] -= delta; }
          else minv[j] -= delta;
        }
        j0 = j1;
      } while (p[j0] !== 0);
      do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
    }
    const ans = new Array(n).fill(-1);
    for (let j = 1; j <= n; j++) if (p[j]) ans[p[j] - 1] = j - 1;
    return ans;
  }

  function assignComponent(ia, ib, a, b, r2) {
    const na = ia.length, nb = ib.length;
    const pairs = [];
    if (!na || !nb) return pairs;
    if (Math.max(na, nb) > HUNGARIAN_MAX) {
      const cand = [];
      for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) {
        const d2 = dist2(a[ia[i]], b[ib[j]]);
        if (d2 <= r2) cand.push([Math.sqrt(d2), ia[i], ib[j]]);
      }
      cand.sort((p, q) => p[0] - q[0] || p[1] - q[1] || p[2] - q[2]);
      const ua = {}, ub = {};
      for (const c of cand) {
        if (ua[c[1]] || ub[c[2]]) continue;
        ua[c[1]] = 1; ub[c[2]] = 1; pairs.push([c[1], c[2]]);
      }
      return pairs;
    }
    const n = Math.max(na, nb);
    const UNMATCH = 1e9, FORBID = 1e12;
    const cost = [];
    for (let i = 0; i < n; i++) {
      cost[i] = [];
      for (let j = 0; j < n; j++) {
        if (i < na && j < nb) {
          const d2 = dist2(a[ia[i]], b[ib[j]]);
          cost[i][j] = d2 <= r2 ? Math.sqrt(d2) : FORBID;
        } else if (i < na && j >= nb) cost[i][j] = UNMATCH;
        else if (i >= na && j < nb) cost[i][j] = UNMATCH;
        else cost[i][j] = 0;
      }
    }
    const ans = hungarian(cost);
    for (let i = 0; i < na; i++) {
      const j = ans[i];
      if (j >= 0 && j < nb && cost[i][j] < UNMATCH) pairs.push([ia[i], ib[j]]);
    }
    return pairs;
  }

  function matchDots(a, b, r) {
    a = a || []; b = b || [];
    const nA = a.length, nB = b.length;
    const r2 = r * r;
    const cell = r > 0 ? r : 1e-9;
    const grid = new Map();
    const key = (x, y) => (Math.floor(x / cell) | 0) + "," + (Math.floor(y / cell) | 0);
    for (let j = 0; j < nB; j++) {
      const k = key(b[j][0], b[j][1]);
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(j);
    }
    const neigh = [];
    for (let i = 0; i < nA; i++) {
      const cx = Math.floor(a[i][0] / cell), cy = Math.floor(a[i][1] / cell);
      const list = [];
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        const bucket = grid.get((cx + dx) + "," + (cy + dy));
        if (!bucket) continue;
        for (const j of bucket) if (dist2(a[i], b[j]) <= r2) list.push(j);
      }
      list.sort((p, q) => p - q);
      neigh[i] = list;
    }
    // connected components of the bipartite graph
    const parent = new Array(nA + nB);
    for (let i = 0; i < parent.length; i++) parent[i] = i;
    const find = x => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
    const uni = (x, y) => { x = find(x); y = find(y); if (x !== y) parent[y] = x; };
    for (let i = 0; i < nA; i++) for (const j of neigh[i]) uni(i, nA + j);
    const comps = new Map();
    for (let i = 0; i < nA; i++) {
      const c = find(i);
      if (!comps.has(c)) comps.set(c, { a: [], b: [] });
      comps.get(c).a.push(i);
    }
    for (let j = 0; j < nB; j++) {
      const c = find(nA + j);
      if (!comps.has(c)) comps.set(c, { a: [], b: [] });
      comps.get(c).b.push(j);
    }
    const pairs = [];
    const keys = Array.from(comps.keys()).sort((x, y) => x - y);
    for (const c of keys) {
      const C = comps.get(c);
      C.a.sort((p, q) => p - q); C.b.sort((p, q) => p - q);
      const got = assignComponent(C.a, C.b, a, b, r2);
      for (const p of got) pairs.push(p);
    }
    pairs.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    const usedA = {}, usedB = {};
    for (const p of pairs) { usedA[p[0]] = 1; usedB[p[1]] = 1; }
    const unmatchedA = [], unmatchedB = [];
    for (let i = 0; i < nA; i++) if (!usedA[i]) unmatchedA.push(i);
    for (let j = 0; j < nB; j++) if (!usedB[j]) unmatchedB.push(j);
    return { pairs, unmatchedA, unmatchedB };
  }

  /* ----- 2. chapman ----- */
  function chapman(n1, n2, m) {
    n1 = +n1; n2 = +n2; m = +m;
    const N = (n1 + 1) * (n2 + 1) / (m + 1) - 1;
    const variance = (n1 + 1) * (n2 + 1) * (n1 - m) * (n2 - m) / ((m + 1) * (m + 1) * (m + 2));
    const nObs = n1 + n2 - m;
    const f0 = Math.max(0, N - nObs);
    let low95, high95;
    if (f0 <= 0 || variance <= 0) { low95 = nObs; high95 = Math.max(nObs, N); }
    else {
      const C = Math.exp(Z95 * Math.sqrt(Math.log(1 + variance / (f0 * f0))));
      low95 = nObs + f0 / C;
      high95 = nObs + f0 * C;
    }
    return {
      N, variance, low95, high95,
      detect1: n2 > 0 ? m / n2 : null,
      detect2: n1 > 0 ? m / n1 : null,
      nObs
    };
  }

  /* ----- 3. unionCount ----- */
  function applyTransform(pt, t) {
    t = t || {};
    const sc = t.scale == null ? 1 : t.scale;
    const rot = t.rotation || 0;
    const dx = t.dx || 0, dy = t.dy || 0;
    const c = Math.cos(rot), s = Math.sin(rot);
    const x = pt[0], y = pt[1];
    return [sc * (x * c - y * s) + dx, sc * (x * s + y * c) + dy, pt[2]];
  }
  function inPoly(x, y, poly) {
    if (!poly || poly.length < 3) return true;
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
      const hit = ((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / ((yj - yi) || 1e-18) + xi);
      if (hit) inside = !inside;
    }
    return inside;
  }
  function gaussP(d, sigma) {
    if (sigma <= 1e-12) return 1;
    return Math.exp(-(d * d) / (2 * sigma * sigma));
  }

  function unionCount(dotsA, dotsB, transform, overlapPolygon, r, sigma) {
    dotsA = dotsA || []; dotsB = dotsB || [];
    const A = dotsA.map(p => [p[0], p[1], p[2]]);
    const B = dotsB.map(p => applyTransform(p, transform));
    const Ain = [], Aidx = [], Bin = [], Bidx = [];
    for (let i = 0; i < A.length; i++) if (inPoly(A[i][0], A[i][1], overlapPolygon)) { Ain.push(A[i]); Aidx.push(i); }
    for (let j = 0; j < B.length; j++) if (inPoly(B[j][0], B[j][1], overlapPolygon)) { Bin.push(B[j]); Bidx.push(j); }
    const M = matchDots(Ain, Bin, r);
    const ps = [];
    for (const pr of M.pairs) {
      const d = hypot(Ain[pr[0]][0] - Bin[pr[1]][0], Ain[pr[0]][1] - Bin[pr[1]][1]);
      ps.push(gaussP(d, sigma));
    }
    let eM = 0, vM = 0;
    for (const p of ps) { eM += p; vM += p * (1 - p); }
    const nA = A.length, nB = B.length;
    const hard = nA + nB - M.pairs.length;
    const expected = nA + nB - eM;
    const sd = Math.sqrt(vM);
    const loBound = Math.max(nA, nB), hiBound = nA + nB;
    let low90 = expected - Z90 * sd, high90 = expected + Z90 * sd;
    if (low90 < loBound) low90 = loBound;
    if (high90 > hiBound) high90 = hiBound;
    return {
      expected, variance: vM, low90, high90, hard, matched: M.pairs.length,
      pairs: M.pairs.map(pr => [Aidx[pr[0]], Bidx[pr[1]]]),
      probs: ps
    };
  }

  /* ----- 4. speciesMix ----- */
  function speciesMix(namedCounts, total, seed) {
    namedCounts = namedCounts || {};
    const codes = Object.keys(namedCounts).sort();
    const k = codes.map(c => +namedCounts[c] || 0);
    const K = k.reduce((s, x) => s + x, 0);
    const N = +total;
    const unnamed = Math.max(0, N - K);
    const S = codes.length;
    const out = { species: {}, exact: unnamed === 0, unnamed, named: K, total: N };
    if (!S) return out;
    if (unnamed === 0) {
      for (let i = 0; i < S; i++) out.species[codes[i]] = { mean: k[i], low90: k[i], high90: k[i] };
      return out;
    }
    const alpha = k.map(x => x + 0.5);
    const alphaSum = alpha.reduce((s, x) => s + x, 0);
    for (let i = 0; i < S; i++) {
      const mean = k[i] + unnamed * (alpha[i] / alphaSum);
      out.species[codes[i]] = { mean, low90: null, high90: null };
    }
    const rng = mulberry32(seed == null ? 1 : seed);
    const draws = codes.map(() => []);
    for (let s = 0; s < SPECIES_SIMS; s++) {
      const g = alpha.map(a => randGamma(rng, a));
      const gs = g.reduce((t, x) => t + x, 0) || 1;
      const p = g.map(x => x / gs);
      // multinomial: sequential conditionals
      let left = unnamed, pLeft = 1;
      const add = [];
      for (let i = 0; i < S; i++) {
        if (i === S - 1) { add[i] = left; break; }
        const pi = pLeft > 0 ? p[i] / pLeft : 0;
        // binomial via inverse, sequential
        let x = 0;
        // use sequential Bernoulli sum for stability with small unnamed; for large, still fine at Djoudj sizes
        // Knuth / inverse: draw left * wait no, binomial
        x = binom(rng, left, Math.min(1, Math.max(0, pi)));
        add[i] = x; left -= x; pLeft -= p[i];
      }
      for (let i = 0; i < S; i++) draws[i].push(k[i] + add[i]);
    }
    for (let i = 0; i < S; i++) {
      draws[i].sort((a, b) => a - b);
      out.species[codes[i]].low90 = percentile(draws[i], 0.05);
      out.species[codes[i]].high90 = percentile(draws[i], 0.95);
    }
    return out;
  }
  function binom(rng, n, p) {
    if (n <= 0 || p <= 0) return 0;
    if (p >= 1) return n;
    let x = 0;
    for (let i = 0; i < n; i++) if (rng() < p) x++;
    return x;
  }

  /* ----- 5. gridEstimate ----- */
  function gridEstimate(countsInSquares, squaresTotal) {
    const y = (countsInSquares || []).map(Number);
    const m = y.length, M = +squaresTotal;
    if (!m || !(M > 0)) return { N: null, variance: null, low90: null, high90: null, ce: null, m, M };
    const sum = y.reduce((s, v) => s + v, 0);
    const N = sum * M / m;
    if (m === 1) return { N, variance: null, low90: null, high90: null, ce: null, m, M, sum };
    const mean = sum / m;
    let ss = 0;
    for (const v of y) ss += (v - mean) * (v - mean);
    const s2 = ss / (m - 1);
    const fpc = Math.max(0, 1 - m / M);
    const variance = M * M * fpc * s2 / m;
    const sd = Math.sqrt(variance);
    const low90 = Math.max(sum, N - Z90 * sd);
    const high90 = N + Z90 * sd;
    const ce = N > 0 ? sd / N : null;
    return { N, variance, low90, high90, ce, m, M, sum, s2 };
  }

  /* ----- 6. combineLog (port of ramp.py reconcile combination) ----- */
  function combineLog(estimates) {
    let num = 0, den = 0;
    const used = [];
    (estimates || []).forEach((e, i) => {
      const val = e && e.value;
      const sdLog = e && e.sdLog;
      const lean = (e && e.lean) || 0;
      if (!(val > 0) || !(sdLog > 0)) return;
      const w = 1 / (sdLog * sdLog);
      num += w * (Math.log(val) - lean);
      den += w;
      used.push(i);
    });
    if (!den) return { value: null, low90: null, high90: null, sdLog: null, mu: null, used };
    const mu = num / den, sd = Math.sqrt(1 / den);
    return {
      value: Math.exp(mu),
      low90: Math.exp(mu - 1.645 * sd),
      high90: Math.exp(mu + 1.645 * sd),
      sdLog: sd, mu, used
    };
  }

  /* ----- 7. ratioEstimate ----- */
  function ratioEstimate(pairs, boatCount, seed) {
    pairs = (pairs || []).filter(p => p && p.boat > 0 && p.drone >= 0);
    const n = pairs.length;
    const warn = n < 5;
    if (!n) return { R: null, value: null, low90: null, high90: null, warning: true, nPairs: 0 };
    let sb = 0, sd = 0;
    for (const p of pairs) { sb += p.boat; sd += p.drone; }
    const R = sd / sb;
    const value = R * boatCount;
    const rng = mulberry32(seed == null ? 1 : seed);
    const boots = [];
    for (let b = 0; b < RATIO_BOOT; b++) {
      let bb = 0, dd = 0;
      for (let i = 0; i < n; i++) {
        const p = pairs[Math.floor(rng() * n)];
        bb += p.boat; dd += p.drone;
      }
      boots.push(bb > 0 ? (dd / bb) * boatCount : value);
    }
    // percentile bootstrap under-covers a little; the bootstrap standard error
    // with a Student t critical value (n-1 degrees of freedom) stays near 90%
    let mean = 0;
    for (const v of boots) mean += v;
    mean /= boots.length;
    let ss = 0;
    for (const v of boots) ss += (v - mean) * (v - mean);
    const se = Math.sqrt(ss / Math.max(1, boots.length - 1));
    const crit = tCrit90(Math.max(1, n - 1));
    return {
      R, value,
      low90: value - crit * se,
      high90: value + crit * se,
      se, warning: warn, nPairs: n
    };
  }

  /* ----- 8. headings ----- */
  function hfovFromExif(focal35mm) {
    const f = +focal35mm;
    if (!(f > 0)) return null;
    return 2 * Math.atan(36 / (2 * f));
  }
  function wrapDeg(d) {
    d = ((d % 360) + 360) % 360;
    return d > 180 ? d - 360 : d;
  }
  function overlapFromHeadings(h1, h2, hfov) {
    // headings in degrees (EXIF), hfov in radians
    if (hfov == null || !(hfov > 0)) return 0;
    const hfovDeg = hfov * 180 / Math.PI;
    const diff = Math.abs(wrapDeg(h1 - h2));
    return Math.max(0, 1 - diff / hfovDeg);
  }

  /* ----- 9. phaseShift: radix-2 FFT ----- */
  function nextPow2(n) { let p = 1; while (p < n) p <<= 1; return p; }
  function fft1d(re, im, inv) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { const tr = re[i]; re[i] = re[j]; re[j] = tr; const ti = im[i]; im[i] = im[j]; im[j] = ti; }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const ang = (inv ? 2 : -2) * Math.PI / len;
      const wlenRe = Math.cos(ang), wlenIm = Math.sin(ang);
      for (let i = 0; i < n; i += len) {
        let wRe = 1, wIm = 0;
        for (let j = 0; j < (len >> 1); j++) {
          const i0 = i + j, i1 = i0 + (len >> 1);
          const vRe = re[i1] * wRe - im[i1] * wIm, vIm = re[i1] * wIm + im[i1] * wRe;
          const uRe = re[i0], uIm = im[i0];
          re[i0] = uRe + vRe; im[i0] = uIm + vIm;
          re[i1] = uRe - vRe; im[i1] = uIm - vIm;
          const nWRe = wRe * wlenRe - wIm * wlenIm;
          wIm = wRe * wlenIm + wIm * wlenRe; wRe = nWRe;
        }
      }
    }
    if (inv) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
  }
  function fft2d(re, im, W, H, inv) {
    const rowR = new Array(W), rowI = new Array(W);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) { rowR[x] = re[y * W + x]; rowI[x] = im[y * W + x]; }
      fft1d(rowR, rowI, inv);
      for (let x = 0; x < W; x++) { re[y * W + x] = rowR[x]; im[y * W + x] = rowI[x]; }
    }
    const colR = new Array(H), colI = new Array(H);
    for (let x = 0; x < W; x++) {
      for (let y = 0; y < H; y++) { colR[y] = re[y * W + x]; colI[y] = im[y * W + x]; }
      fft1d(colR, colI, inv);
      for (let y = 0; y < H; y++) { re[y * W + x] = colR[y]; im[y * W + x] = colI[y]; }
    }
  }
  function hann(i, n) { return n <= 1 ? 1 : 0.5 * (1 - Math.cos(2 * Math.PI * i / (n - 1))); }

  function phaseShift(grayA, grayB, w, h) {
    w = w | 0; h = h | 0;
    const W = nextPow2(w), H = nextPow2(h);
    const Ar = new Array(W * H).fill(0), Ai = new Array(W * H).fill(0);
    const Br = new Array(W * H).fill(0), Bi = new Array(W * H).fill(0);
    let meanA = 0, meanB = 0, n = w * h;
    for (let i = 0; i < n; i++) { meanA += grayA[i]; meanB += grayB[i]; }
    meanA /= n || 1; meanB /= n || 1;
    let eA = 0, eB = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const win = hann(x, w) * hann(y, h);
      const va = (grayA[y * w + x] - meanA) * win;
      const vb = (grayB[y * w + x] - meanB) * win;
      Ar[y * W + x] = va; Br[y * W + x] = vb;
      eA += va * va; eB += vb * vb;
    }
    if (eA < 1e-8 || eB < 1e-8) return { dx: 0, dy: 0, conf: 1 };
    fft2d(Ar, Ai, W, H, false);
    fft2d(Br, Bi, W, H, false);
    const Rr = new Array(W * H), Ri = new Array(W * H);
    for (let i = 0; i < W * H; i++) {
      const re = Ar[i] * Br[i] + Ai[i] * Bi[i];
      const im = Ai[i] * Br[i] - Ar[i] * Bi[i];
      const mag = Math.sqrt(re * re + im * im) || 1;
      Rr[i] = re / mag; Ri[i] = im / mag;
    }
    fft2d(Rr, Ri, W, H, true);
    let peak = -Infinity, px = 0, py = 0, sum = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const v = Rr[y * W + x];
      sum += v;
      if (v > peak) { peak = v; px = x; py = y; }
    }
    const mean = sum / (W * H);
    // peak of Fa * conj(Fb) sits at minus the shift of B relative to A
    let dx = px > W / 2 ? px - W : px;
    let dy = py > H / 2 ? py - H : py;
    dx = -dx; dy = -dy;
    if (dx === 0) dx = 0; if (dy === 0) dy = 0;
    const conf = peak / (Math.abs(mean) + 1e-12);
    return { dx, dy, conf };
  }

  /* ----- 10. fuseOverlap ----- */
  function fuseOverlap(imageEstimate, headingEstimate, width) {
    imageEstimate = imageEstimate || {};
    headingEstimate = headingEstimate || {};
    const dx = imageEstimate.dx || 0;
    const conf = imageEstimate.conf == null ? 0 : imageEstimate.conf;
    const W = width > 0 ? width : 1;
    const imageOverlap = Math.max(0, Math.min(1, 1 - Math.abs(dx) / W));
    const headingOverlap = headingEstimate.overlap == null ? imageOverlap : headingEstimate.overlap;
    const disagree = Math.abs(imageOverlap - headingOverlap) > 0.15;
    // trust the picture more when the phase-correlation peak is sharp
    const wImg = Math.max(0, Math.min(1, (conf - 2) / 8));
    const overlap = wImg * imageOverlap + (1 - wImg) * headingOverlap;
    return { overlap, imageOverlap, headingOverlap, flag: disagree, weightImage: wImg };
  }


  /* ----- split conformal prediction for counts (same as backend/estimate.py conformalFit / conformalInterval) -----
     score s = |log((y + 1) / (yhat + 1))| on calibration photos; q = the ceil((n + 1)(1 - alpha))-th smallest;
     interval for a new count: (yhat + 1) e^-q - 1 to (yhat + 1) e^q - 1, covering the truth with probability
     at least 1 - alpha when new photos are exchangeable with the calibration photos. Mondrian: one q per group. */
  function conformalFit(calPred, calTruth, alpha, groups, minGroup) {
    alpha = alpha == null ? 0.1 : alpha; minGroup = minGroup || 20;
    const qOf = sc => { const n = sc.length; if (!n) return null; const k = Math.ceil((n + 1) * (1 - alpha)); if (k > n) return Infinity; return sc.slice().sort((a, b) => a - b)[k - 1]; };
    const s = calPred.map((p, i) => Math.abs(Math.log((calTruth[i] + 1) / (p + 1))));
    const fit = { alpha, n: s.length, q: qOf(s), groups: {} };
    if (groups) {
      const by = {}; groups.forEach((g, i) => { (by[g] = by[g] || []).push(s[i]); });
      for (const g in by) fit.groups[g] = { n: by[g].length, q: by[g].length >= minGroup ? qOf(by[g]) : fit.q, pooled: by[g].length < minGroup };
    }
    return fit;
  }
  function conformalInterval(pred, fit, group) {
    let q = fit.q; if (group != null && fit.groups && fit.groups[group]) q = fit.groups[group].q;
    if (q == null || q === Infinity) return { low: 0, high: Infinity, q };
    return { low: Math.max(0, (pred + 1) * Math.exp(-q) - 1), high: (pred + 1) * Math.exp(q) - 1, q };
  }

  return {
    matchDots, chapman, unionCount, speciesMix, gridEstimate, combineLog,
    ratioEstimate, hfovFromExif, overlapFromHeadings, phaseShift, fuseOverlap, conformalFit, conformalInterval,
    mulberry32, Z90, Z95, HUNGARIAN_MAX
  };
})();
if (typeof module !== "undefined") module.exports = EST;
if (typeof globalThis !== "undefined") globalThis.EST = EST;
