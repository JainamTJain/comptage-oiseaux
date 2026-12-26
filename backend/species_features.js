// Computes, for every dot, the same species features the phone uses (src/engine.js features() and SP_DIMS),
// so a model trained in the cloud sees birds exactly as the phone does. Input: a manifest JSON
// [{rgba: path, w, h, r: bird radius in px, pts: [[x, y], ...]}]; output: JSON lists of feature vectors, in order.
const fs = require("fs"), vm = require("vm"), path = require("path");
vm.runInThisContext(fs.readFileSync(path.join(__dirname, "..", "src", "engine.js"), "utf8"));
const man = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const out = man.map(m => {
  const img = new Uint8ClampedArray(fs.readFileSync(m.rgba));
  return m.pts.map(([x, y, r]) => { const f = features(img, m.w, m.h, x, y, Math.max(2, Math.round(r || m.r))); return SP_DIMS.map(k => +f[k].toFixed(5)); });
});
fs.writeFileSync(process.argv[3], JSON.stringify(out));
