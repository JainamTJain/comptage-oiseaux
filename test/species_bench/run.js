// Runs suggestSpecies from src/engine.js on the mixed photos, in the two ways a counter would work.
const fs = require('fs'), vm = require('vm');
vm.runInThisContext(fs.readFileSync(require('path').join(__dirname, '..', '..', 'src', 'engine.js'), 'utf8'));
const D = require('path').join(__dirname, 'out') + '/', names = JSON.parse(fs.readFileSync(D + 'index.json'));
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (a, k) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--){ const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b.slice(0, k); };
const rows = [];
for (const nm of names){
  const m = JSON.parse(fs.readFileSync(D + nm + '.json')), img = new Uint8ClampedArray(fs.readFileSync(D + nm + '.rgba'));
  const truth = m.pts.map(p => p[2]), codes = [...new Set(truth)];
  // the counter's two size boxes: one near (bottom), one far (top); radius follows height in between
  const near = m.pts.filter(p => p[1] > m.H * 0.8), far = m.pts.filter(p => p[1] < m.H * 0.2);
  const avg = a => a.reduce((s, p) => s + p[3], 0) / a.length;
  const rN = avg(near), rF = avg(far), yN = m.H * 0.9, yF = m.H * 0.1;
  const radiusAt = (x, y) => rF + (rN - rF) * (y - yF) / (yN - yF);
  const fixedR = avg(m.pts);
  for (const k of [3, 5, 10]) for (let rep = 0; rep < 4; rep++) for (const scale of m.side ? ['one size', 'size by height'] : ['one size']){
    // way 1, "bulk": everything dotted as the most common species, then k birds of each other species re-named
    const bulk = codes.map(c => [c, truth.filter(t => t === c).length]).sort((a, b) => b[1] - a[1])[0][0];
    const named = new Set(); for (const c of codes) if (c !== bulk) pick(truth.map((t, i) => t === c ? i : -1).filter(i => i >= 0), k).forEach(i => named.add(i));
    const pts = m.pts.map((p, i) => [p[0], p[1], named.has(i) ? truth[i] : bulk]);
    const o = { birdR:fixedR, radiusAt:scale === 'size by height' ? radiusAt : null, locked:pts.map((p, i) => named.has(i)) };
    const r = suggestSpecies(img, m.W, m.H, pts, o);
    const fin = pts.map(p => p[2]); for (const s of r.sugg) fin[s.i] = s.c;
    const free = pts.map((p, i) => i).filter(i => !named.has(i));
    const before = free.filter(i => pts[i][2] === truth[i]).length / free.length;
    const after = free.filter(i => fin[i] === truth[i]).length / free.length;
    const wrongSugg = r.sugg.filter(s => s.c !== truth[s.i]).length;
    rows.push({ nm, side:m.side, k, scale, way:'bulk', before, after, nSugg:r.sugg.length, wrongSugg });
    // way 2, "name a few of each": every species gets k named birds, the rest are sorted by the tool
    const named2 = new Set(); for (const c of codes) pick(truth.map((t, i) => t === c ? i : -1).filter(i => i >= 0), k).forEach(i => named2.add(i));
    const pts2 = m.pts.map((p, i) => [p[0], p[1], named2.has(i) ? truth[i] : bulk]);
    const r2 = suggestSpecies(img, m.W, m.H, pts2, { ...o, taught:pts2.map((p, i) => named2.has(i)), locked:pts2.map((p, i) => named2.has(i)) });
    const fin2 = pts2.map(p => p[2]); for (const s of r2.all) if (!named2.has(s.i)) fin2[s.i] = s.c;
    const free2 = pts2.map((p, i) => i).filter(i => !named2.has(i));
    rows.push({ nm, side:m.side, k, scale, way:'name a few', before:null, after:free2.filter(i => fin2[i] === truth[i]).length / free2.length, nSugg:null, wrongSugg:null });
  }
}
const groups = {};
for (const r of rows){ const key = `${r.side ? 'side' : 'top '} | ${r.scale.padEnd(14)} | ${r.way.padEnd(10)} | k=${String(r.k).padStart(2)}`; (groups[key] = groups[key] || []).push(r); }
const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
console.log('view | radius         | way        | named | correct before | correct after | suggestions wrong');
for (const [key, g] of Object.entries(groups).sort()){
  const b = g[0].before == null ? '      ' : (100 * mean(g.map(r => r.before))).toFixed(1).padStart(5) + '%';
  const ws = g[0].wrongSugg == null ? '' : (100 * g.reduce((s, r) => s + r.wrongSugg, 0) / Math.max(1, g.reduce((s, r) => s + r.nSugg, 0))).toFixed(1) + '%';
  console.log(`${key} | ${b} | ${(100 * mean(g.map(r => r.after))).toFixed(1).padStart(5)}% | ${ws}`);
}
fs.writeFileSync(require('path').join(__dirname, 'out', 'results.json'), JSON.stringify(rows));
