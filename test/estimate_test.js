/* Statistics layer, JavaScript side.
   node test/estimate_test.js
   Checks exact cases, coverage of the intervals, phase correlation, and the shared fixtures. */
const fs = require("fs");
const path = require("path");
const EST = require("../src/estimate.js");

const FAIL = [];
function check(ok, text) {
  console.log((ok ? "  PASS  " : "  FAIL  ") + text);
  if (!ok) FAIL.push(text);
}
function near(a, b, eps) { return Math.abs(a - b) <= (eps == null ? 1e-9 : eps); }

function mulberry(seed) { return EST.mulberry32(seed); }
function gauss(rng) {
  let u = rng(), v = rng();
  if (u < 1e-12) u = 1e-12;
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// ----- matchDots -----
{
  const a = [[0, 0], [10, 0], [20, 0]];
  const b = [[0.1, 0], [10, 0.2], [50, 0]];
  const m = EST.matchDots(a, b, 2);
  check(JSON.stringify(m.pairs) === JSON.stringify([[0, 0], [1, 1]]), "matchDots exact pairs");
  check(JSON.stringify(m.unmatchedA) === "[2]" && JSON.stringify(m.unmatchedB) === "[2]", "matchDots exact unmatched");
}
{
  const rng = mulberry(11);
  const a = [], b = [];
  for (let i = 0; i < 30; i++) {
    a.push([i * 8, (i % 5) * 8]);
    b.push([i * 8 + gauss(rng) * 0.4, (i % 5) * 8 + gauss(rng) * 0.4]);
  }
  const m = EST.matchDots(a, b, 3);
  check(m.pairs.length === 30 && m.unmatchedA.length === 0, "matchDots jitter recovers every pair");
}
{
  // dense clump: every A is within r of every B; Hungarian must still pair one-to-one
  const a = [], b = [];
  for (let i = 0; i < 8; i++) { a.push([i * 0.4, 0]); b.push([i * 0.4 + 0.15, 0.1]); }
  const m = EST.matchDots(a, b, 5);
  check(m.pairs.length === 8, "matchDots dense clump pairs all 8");
  const usedB = new Set(m.pairs.map(p => p[1]));
  check(usedB.size === 8, "matchDots dense clump is one-to-one");
}
{
  // component larger than HUNGARIAN_MAX uses greedy; still one-to-one
  const a = [], b = [];
  for (let i = 0; i < 30; i++) { a.push([i * 0.3, 0]); b.push([i * 0.3 + 0.05, 0]); }
  const m = EST.matchDots(a, b, 20);
  check(m.pairs.length === 30, "matchDots large component greedy pairs all");
}

// ----- chapman worked example -----
{
  const c = EST.chapman(40, 38, 30);
  check(near(c.N, (41 * 39) / 31 - 1), "chapman N formula");
  check(c.low95 >= 40 + 38 - 30 - 1e-9, "chapman Chao low never below observed union");
  check(near(c.detect1, 30 / 38) && near(c.detect2, 30 / 40), "chapman detection rates");
}

// ----- unionCount sigma near 0 equals hard matching -----
{
  const u = EST.unionCount([[0, 0], [10, 0]], [[0, 0], [10, 0]], {}, null, 2, 1e-15);
  check(near(u.expected, u.hard) && u.hard === 2, "unionCount sigma near 0 equals hard count");
}

// ----- speciesMix exact when every dot is named -----
{
  const s = EST.speciesMix({ PELON: 10, PHORU: 5 }, 15);
  check(s.exact && s.species.PELON.mean === 10 && s.species.PELON.low90 === 10 && s.species.PELON.high90 === 10, "speciesMix exact zero width");
}

// ----- grid worked example -----
{
  const g = EST.gridEstimate([3, 5, 4, 6, 2, 5, 4, 3], 40);
  check(near(g.N, 160), "gridEstimate N = total * M/m");
  check(g.ce > 0 && g.low90 < g.N && g.high90 > g.N, "gridEstimate interval and ce");
}

// ----- combineLog -----
{
  const c = EST.combineLog([{ value: 200, sdLog: 0.1, lean: -0.05 }, { value: 210, sdLog: 0.05, lean: 0 }]);
  check(c.value > 200 && c.value < 220 && c.low90 < c.value && c.high90 > c.value, "combineLog returns a combined value and 90% range");
}

// ----- headings -----
{
  const hf = EST.hfovFromExif(24);
  check(near(hf, 2 * Math.atan(36 / 48)), "hfovFromExif formula");
  check(near(EST.overlapFromHeadings(10, 10, hf), 1), "same heading overlap 1");
  check(EST.overlapFromHeadings(0, 180, hf) === 0, "opposite headings overlap 0");
}

// ----- fuse -----
{
  const f = EST.fuseOverlap({ dx: 10, conf: 12 }, { overlap: 0.4 }, 100);
  check(f.flag === true, "fuseOverlap flags a disagreement over 15% of the width");
  const g = EST.fuseOverlap({ dx: 10, conf: 12 }, { overlap: 0.88 }, 100);
  check(g.flag === false, "fuseOverlap agrees within 15%");
}

// ----- phaseShift -----
function textured(w, h) {
  const g = new Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) g[y * w + x] = ((x * 17 + y * 31) % 23) + ((x * x + y * 3) % 7);
  return g;
}
function shiftImg(src, w, h, dx, dy) {
  const out = new Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const xx = (x - dx + w * 8) % w, yy = (y - dy + h * 8) % h;
    out[y * w + x] = src[yy * w + xx];
  }
  return out;
}
{
  const w = 48, h = 48;
  const A = textured(w, h);
  const B = shiftImg(A, w, h, 4, -3);
  const rng = mulberry(3);
  for (let i = 0; i < B.length; i++) B[i] += gauss(rng) * 0.4;
  const p = EST.phaseShift(A, B, w, h);
  check(Math.abs(p.dx - 4) <= 1 && Math.abs(p.dy + 3) <= 1, "phaseShift recovers a noisy shift within 1 px (dx=" + p.dx + ", dy=" + p.dy + ")");
  check(p.conf > 8, "phaseShift textured confidence is high (" + p.conf.toFixed(1) + ")");
  const flat = new Array(w * h).fill(120);
  const f = EST.phaseShift(flat, flat, w, h);
  check(f.conf < 3, "phaseShift low-texture confidence is low (" + f.conf + ")");
}

// ----- coverage, 1000+ cases -----
function coverageChapman() {
  const rng = mulberry(21);
  let hit = 0, n = 0;
  for (let t = 0; t < 1200; t++) {
    const N = 100 + Math.floor(rng() * 80);
    const p1 = 0.55 + rng() * 0.2, p2 = 0.55 + rng() * 0.2;
    let n1 = 0, n2 = 0, m = 0;
    for (let i = 0; i < N; i++) {
      const a = rng() < p1, b = rng() < p2;
      n1 += a; n2 += b; m += a && b;
    }
    if (m < 1) continue;
    const c = EST.chapman(n1, n2, m);
    n++;
    if (c.low95 <= N && N <= c.high95) hit++;
  }
  return { rate: hit / n, n };
}
function coverageGrid() {
  const rng = mulberry(22);
  let hit = 0;
  const reps = 1200, M = 100, m = 40;
  for (let t = 0; t < reps; t++) {
    const pop = [];
    for (let i = 0; i < M; i++) pop.push(Math.floor(rng() * 12));
    const truth = pop.reduce((s, v) => s + v, 0);
    // SRS without replacement
    const idx = pop.map((_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = idx[i]; idx[i] = idx[j]; idx[j] = tmp;
    }
    const sample = idx.slice(0, m).map(i => pop[i]);
    const g = EST.gridEstimate(sample, M);
    if (g.low90 <= truth && truth <= g.high90) hit++;
  }
  return { rate: hit / reps, n: reps };
}
function coverageCombine() {
  const rng = mulberry(23);
  let hit = 0;
  const reps = 1200;
  for (let t = 0; t < reps; t++) {
    const truth = 80 + rng() * 250;
    const specs = [[0.08, -0.04], [0.05, 0], [0.12, 0.03]];
    const ests = specs.map(([sd, lean]) => ({ value: truth * Math.exp(lean + gauss(rng) * sd), sdLog: sd, lean }));
    const c = EST.combineLog(ests);
    if (c.low90 <= truth && truth <= c.high90) hit++;
  }
  return { rate: hit / reps, n: reps };
}
function coverageSpecies() {
  const rng = mulberry(24);
  let hit = 0, tot = 0;
  const reps = 1000;
  for (let t = 0; t < reps; t++) {
    const N = 36 + Math.floor(rng() * 20);
    const named = { A: 0, B: 0, C: 0 };
    const truth = { A: 0, B: 0, C: 0 };
    for (let i = 0; i < N; i++) {
      const u = rng();
      const code = u < 0.5 ? "A" : u < 0.8 ? "B" : "C";
      truth[code]++;
      if (rng() < 0.45) named[code]++;
    }
    const s = EST.speciesMix(named, N, 1);
    for (const code of ["A", "B", "C"]) {
      tot++;
      if (s.species[code].low90 <= truth[code] && truth[code] <= s.species[code].high90) hit++;
    }
  }
  return { rate: hit / tot, n: tot };
}
function coverageRatio() {
  const rng = mulberry(25);
  let hit = 0;
  const reps = 1000;
  const Rtrue = 1.25, boatCount = 50, truth = Rtrue * boatCount;
  for (let t = 0; t < reps; t++) {
    const pairs = [];
    for (let k = 0; k < 16; k++) {
      const boat = 30 + Math.floor(rng() * 60);
      pairs.push({ boat, drone: boat * Rtrue + gauss(rng) * 3 });
    }
    const r = EST.ratioEstimate(pairs, boatCount, 1);
    if (r.low90 <= truth && truth <= r.high90) hit++;
  }
  return { rate: hit / reps, n: reps };
}
function coverageUnion() {
  const rng = mulberry(26);
  let hit = 0;
  const reps = 1000;
  for (let t = 0; t < reps; t++) {
    const N = 10, sigma = 2;
    const A = [], B = [];
    for (let k = 0; k < N; k++) {
      A.push([k * 25, 10]);
      B.push([k * 25 + gauss(rng) * sigma, 10 + gauss(rng) * sigma]);
    }
    if (rng() < 0.5) A.push([300, 10]);
    if (rng() < 0.5) B.push([340, 10]);
    const u = EST.unionCount(A, B, {}, null, 10, sigma);
    let truth = A.length + B.length;
    for (const p of u.probs) if (rng() < p) truth--;
    if (u.low90 - 1e-9 <= truth && truth <= u.high90 + 1e-9) hit++;
  }
  return { rate: hit / reps, n: reps };
}

const cov = {
  chapman95: coverageChapman(),
  grid90: coverageGrid(),
  combine90: coverageCombine(),
  species90: coverageSpecies(),
  ratio90: coverageRatio(),
  union90: coverageUnion()
};
function band(name, rate, target) {
  const ok = Math.abs(rate - target) <= 0.03;
  check(ok, name + " coverage " + (rate * 100).toFixed(1) + "% (target " + (target * 100) + "%, n=" + cov[name].n + ")");
}
band("chapman95", cov.chapman95.rate, 0.95);
band("grid90", cov.grid90.rate, 0.90);
band("combine90", cov.combine90.rate, 0.90);
band("species90", cov.species90.rate, 0.90);
band("ratio90", cov.ratio90.rate, 0.90);
band("union90", cov.union90.rate, 0.90);

// ----- shared fixtures -----
const fixPath = path.join(__dirname, "fixtures", "estimate.json");
if (fs.existsSync(fixPath)) {
  const F = JSON.parse(fs.readFileSync(fixPath, "utf8"));
  const m = EST.matchDots(F.matchDots.a, F.matchDots.b, F.matchDots.r);
  check(JSON.stringify(m.pairs) === JSON.stringify(F.matchDots.pairs), "fixture matchDots pairs");
  const c = EST.chapman(F.chapman.n1, F.chapman.n2, F.chapman.m);
  check(near(c.N, F.chapman.N, 1e-9) && near(c.low95, F.chapman.low95, 1e-8), "fixture chapman");
  const g = EST.gridEstimate(F.grid.counts, F.grid.M);
  check(near(g.N, F.grid.N) && near(g.variance, F.grid.variance, 1e-8), "fixture grid");
  const cl = EST.combineLog(F.combine.estimates);
  check(near(cl.value, F.combine.value, 1e-8), "fixture combineLog");
  const r = EST.ratioEstimate(F.ratio.pairs, F.ratio.boatCount, F.ratio.seed);
  check(near(r.value, F.ratio.value, 1e-9) && near(r.low90, F.ratio.low90, 1e-6), "fixture ratio");
  const s = EST.speciesMix(F.species.named, F.species.total, F.species.seed);
  check(near(s.species.A.mean, F.species.meanA, 1e-9) && s.species.A.low90 === F.species.lowA, "fixture speciesMix");
  const u = EST.unionCount(F.union.A, F.union.B, F.union.transform, F.union.poly, F.union.r, F.union.sigma);
  check(near(u.expected, F.union.expected, 1e-8), "fixture unionCount");
  const p = EST.phaseShift(F.phase.A, F.phase.B, F.phase.w, F.phase.h);
  check(p.dx === F.phase.dx && p.dy === F.phase.dy, "fixture phaseShift");
  check(near(EST.hfovFromExif(F.hfov.f35), F.hfov.hfov, 1e-12), "fixture hfov");
} else {
  check(false, "shared fixtures missing: test/fixtures/estimate.json");
}

// conformal prediction: same number as backend/estimate.py on a fixed case, and coverage on simulated errors
{
  const f = EST.conformalFit([10, 20, 30, 40], [12, 18, 33, 39], 0.2);
  check(Math.abs(f.q - 0.16705408466316624) < 1e-12, "conformal q matches Python");
  let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(6.2832 * rnd());
  let hit = 0, tot = 0;
  for (let r = 0; r < 200; r++){
    const draw = n => Array.from({ length:n }, () => { const y = 20 + Math.floor(rnd() * 2000); return [Math.max(0, Math.round(y * Math.exp(-0.08 + 0.2 * gauss()))), y]; });
    const cal = draw(120), fit = EST.conformalFit(cal.map(x => x[0]), cal.map(x => x[1]), 0.1);
    for (const [p, y] of draw(60)){ const iv = EST.conformalInterval(p, fit); if (iv.low <= y && y <= iv.high) hit++; tot++; }
  }
  cov.conformal90 = { rate: hit / tot, n: tot };
  check(hit / tot >= 0.88 && hit / tot <= 0.93, "conformal 90 % covers about 90 % (" + (hit / tot).toFixed(3) + ")");
}

if (FAIL.length) {
  console.log(FAIL.length + " failed");
  process.exit(1);
}
console.log("all estimate.js checks passed");
console.log(JSON.stringify(cov));
