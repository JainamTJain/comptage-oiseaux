const fs = require('fs'), vm = require('vm');
vm.runInThisContext(fs.readFileSync(require('path').join(__dirname, '..', '..', 'src', 'engine.js'), 'utf8'));
const D = require('path').join(__dirname, 'out') + '/', names = JSON.parse(fs.readFileSync(D + 'index.json'));
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (a, k) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--){ const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b.slice(0, k); };
const T = [0.08, 0.12, 0.2, 0.3, 0.4], acc = {};
for (const nm of names){
  const m = JSON.parse(fs.readFileSync(D + nm + '.json')), img = new Uint8ClampedArray(fs.readFileSync(D + nm + '.rgba'));
  const truth = m.pts.map(p => p[2]), codes = [...new Set(truth)], avg = a => a.reduce((s, p) => s + p[3], 0) / a.length;
  const rN = avg(m.pts.filter(p => p[1] > m.H * 0.8)), rF = avg(m.pts.filter(p => p[1] < m.H * 0.2));
  const radiusAt = m.side ? (x, y) => rF + (rN - rF) * (y - m.H * 0.1) / (m.H * 0.8) : null;
  const bulk = codes.map(c => [c, truth.filter(t => t === c).length]).sort((a, b) => b[1] - a[1])[0][0];
  for (let rep = 0; rep < 4; rep++){
    const named = new Set(); for (const c of codes) if (c !== bulk) pick(truth.map((t, i) => t === c ? i : -1).filter(i => i >= 0), 5).forEach(i => named.add(i));
    const pts = m.pts.map((p, i) => [p[0], p[1], named.has(i) ? truth[i] : bulk]);
    const r = suggestSpecies(img, m.W, m.H, pts, { birdR:avg(m.pts), radiusAt, locked:pts.map((p, i) => named.has(i)), margin:0 });
    for (const t of T){ const key = (m.side ? 'side' : 'top ') + ' ' + t; const a = acc[key] = acc[key] || { s:0, w:0, needed:0 };
      const ss = r.sugg.filter(s => s.margin >= t); a.s += ss.length; a.w += ss.filter(s => s.c !== truth[s.i]).length;
      a.needed += pts.filter((p, i) => !named.has(i) && p[2] !== truth[i]).length;
      a.fixed = (a.fixed || 0) + ss.filter(s => s.c === truth[s.i]).length; }
  }
}
console.log('view margin | suggestions wrong | mislabelled dots fixed');
for (const [k, a] of Object.entries(acc)) console.log(k.padEnd(10), (100 * a.w / a.s).toFixed(1).padStart(6) + '%', (100 * a.fixed / a.needed).toFixed(1).padStart(7) + '%');
