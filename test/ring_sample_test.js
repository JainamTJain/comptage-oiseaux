// Stratified sampling of the tool's rings: coverage of the 95 % interval by Monte Carlo (node test/ring_sample_test.js)
const E = require("../src/engine.js"), EST = require("../src/estimate.js");
let fails = 0; const check = (m, c, d) => { console.log((c ? "PASS " : "FAIL ") + m + (d ? " " + d : "")); if (!c) fails++; };
let s = 99; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
const runs = 600; let cover = 0, coverFull = 0, errS = 0, width = 0;
for (let r = 0; r < runs; r++){
  // a flock of N birds on a line; the person sees each bird with prob 0.8, the tool with prob 0.7; the tool adds false finds
  const N = 300 + Math.floor(rnd() * 400), birds = [], person = [], auto = [];
  for (let i = 0; i < N; i++){ const b = [i * 10, 0]; birds.push(b); if (rnd() < 0.8) person.push([b[0], 0, "X"]); if (rnd() < 0.7){ const q = rnd() < 0.5 ? 0.5 : rnd() < 0.6 ? 0.75 : 0.95; auto.push([b[0], 0, "X", q]); } }
  const nFalse = Math.floor(N * 0.15); for (let i = 0; i < nFalse; i++){ const q = rnd() < 0.15 ? 0.5 : rnd() < 0.4 ? 0.75 : 0.95; auto.push([N * 10 + 100 + i * 10, 0, "X", q]); }
  const isReal = p => p[0] < N * 10;
  const base = E.autoCompare(person, auto, [], 3, EST.chapman);
  const picked = E.sampleRings(base.onlyAuto, 30, 1 + r), real = picked.filter(i => isReal(base.onlyAuto[i]));
  const est = E.autoCompare(person, auto, [], 3, EST.chapman, { sample:{ picked, real } });
  if (est.lo <= N && N <= est.hi) cover++;
  errS += Math.abs(est.est - N) / N; width += (est.hi - est.lo) / N;
  const all = base.onlyAuto.filter(isReal), full = E.autoCompare(person, auto, [], 3, EST.chapman, { confirmed:all });
  if (full.lo <= N && N <= full.hi) coverFull++;
}
check("sampled review: the 95 % interval covers the truth about 95 % of the time", cover / runs >= 0.92, `${(100 * cover / runs).toFixed(1)} % of ${runs} flocks`);
check("full review: the interval covers the truth about 95 % of the time", coverFull / runs >= 0.92, `${(100 * coverFull / runs).toFixed(1)} %`);
check("sampled review stays close to the truth", errS / runs < 0.08, `mean error ${(100 * errS / runs).toFixed(1)} %, mean width ${(100 * width / runs).toFixed(1)} % of the flock`);
const rings = Array.from({ length:200 }, (_, i) => [i, 0, "X", i % 3 === 0 ? 0.5 : i % 3 === 1 ? 0.75 : 0.95]);
const p1 = E.sampleRings(rings, 30, 5), p2 = E.sampleRings(rings, 30, 5);
check("the sample is reproducible and about the asked size", JSON.stringify(p1) === JSON.stringify(p2) && p1.length >= 27 && p1.length <= 33, `${p1.length} rings`);
process.exit(fails ? 1 : 0);
