// Automatic count on the two example photos (node). Run: node test/auto_count_test.js  (needs jpeg-js: npm i jpeg-js in /tmp or globally)
const fs = require("fs"), path = require("path");
let jpeg; try { jpeg = require("jpeg-js"); } catch (e) { jpeg = require("/home/claude/nn/node_modules/jpeg-js"); }
const E = require("../src/engine.js"), EST = require("../src/estimate.js");
const A = path.join(__dirname, "../src/assets/");
let fails = 0; const check = (m, c, d) => { console.log((c ? "PASS " : "FAIL ") + m + (d ? " " + d : "")); if (!c) fails++; };
for (const [f, k, codes] of [["tutorial", 5, false], ["tutorial2", 9, true]]){
  const T = JSON.parse(fs.readFileSync(A + f + ".json")), img = jpeg.decode(fs.readFileSync(A + f + ".jpg"), { useTArray:true });
  const truth = T.pos.map(p => [p[0], p[1], codes ? p[2] : "PELON"]);
  const seeds = truth.filter((p, i) => i % Math.max(1, Math.floor(truth.length / k)) === 0).slice(0, k);
  const t0 = Date.now();
  const r = E.autoBirds(img.data, img.width, img.height, { R:T.birdR, seeds, known:seeds });
  const ms = Date.now() - t0;
  let hit = 0; const used = new Set();
  for (const q of r.pts){ let bj = -1, bd = T.birdR * 1.2; truth.forEach((t, j) => { if (used.has(j)) return; const d = Math.hypot(t[0] - q[0], t[1] - q[1]); if (d < bd){ bd = d; bj = j; } }); if (bj >= 0){ used.add(bj); hit++; } }
  const err = (r.pts.length - truth.length) / truth.length;
  check(`${f}: count within 25% of truth`, Math.abs(err) <= 0.25, `found ${r.pts.length} (hit ${hit}) of ${truth.length}, ${ms} ms, ${r.candidates} candidates`);
  check(`${f}: most detections are real birds`, hit / Math.max(1, r.pts.length) >= 0.7, `precision ${(hit / Math.max(1, r.pts.length)).toFixed(2)}`);
  // person dotted 85% of birds, then reviews the counter's extra finds: real birds are confirmed, the rest rejected
  const person = truth.filter((p, i) => i % 7 !== 3);
  const pre = E.autoCompare(person, r.pts, seeds, T.birdR, EST.chapman);
  check(`${f}: no estimate before the review`, pre.est === null);
  const confirmed = pre.onlyAuto.filter(q => truth.some(t => Math.hypot(t[0] - q[0], t[1] - q[1]) < T.birdR * 1.2));
  const person2 = person.concat(confirmed.map(q => [q[0], q[1], "X"]));
  const cmp = E.autoCompare(person, r.pts, seeds, T.birdR, EST.chapman, { confirmed });
  check(`${f}: combined estimate closer to truth than the person alone`, Math.abs(cmp.est - truth.length) <= Math.abs(person.length - truth.length), `person ${person.length}, after review ${person2.length}, estimate ${cmp.est} [${cmp.lo}, ${cmp.hi}], truth ${truth.length}`);
  check(`${f}: truth inside the 95% interval`, cmp.lo <= truth.length && truth.length <= cmp.hi);
}
// side view: bird size by height (near and far boxes), on a synthetic strip of bright blobs that shrink with height
{
  const W = 600, H = 300, img = new Uint8ClampedArray(W * H * 4); for (let i = 0; i < W * H; i++){ img[i * 4] = 90; img[i * 4 + 1] = 80; img[i * 4 + 2] = 60; img[i * 4 + 3] = 255; }
  const truth = [];
  for (let row = 0; row < 4; row++){ const y = 60 + row * 60, r = 4 + row * 3; for (let x = 40; x < W - 30; x += 60){ truth.push([x, y]); for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dy * dy <= r * r){ const j = ((y + dy) * W + x + dx) * 4; img[j] = img[j + 1] = img[j + 2] = 240; } } }
  const Rat = y => 4 + (y - 60) / 60 * 3, seeds = [truth[0], truth[10], truth[20], truth[30]].map(p => [p[0], p[1], "X"]);
  const one = E.autoBirds(img, W, H, { R:Rat(150), seeds, known:seeds }), band = E.autoBirdsBanded(img, W, H, { R:Rat(150), seeds, known:seeds, Rat, yNear:240, yFar:60 });
  const hits = P => P.filter(q => truth.some(t => Math.hypot(t[0] - q[0], t[1] - q[1]) < 5)).length;
  if (process.env.DBG) console.log("missed", JSON.stringify(truth.filter(t => !band.pts.some(q => Math.hypot(t[0] - q[0], t[1] - q[1]) < 5))), JSON.stringify(band.pts.map(p=>[Math.round(p[0]),Math.round(p[1])]).filter(p=>p[1]>50&&p[1]<70)));
  check("side view: bands of bird size find 80 % of birds of every size", hits(band.pts) >= truth.length * 0.8, `one size ${hits(one.pts)}, bands ${hits(band.pts)} of ${truth.length}, bands ${band.bands}`);
}
const small = E.autoBirds(new Uint8ClampedArray(64 * 64 * 4), 64, 64, { R:5, seeds:[[10, 10, "X"]] });
check("asks for at least 2 example birds", small.ready === false && small.need === 1);
process.exit(fails ? 1 : 0);
