/* =========================================================
   GEO: sectors, lines of sight and where each photo looked. Pure functions, no screen, no network.
   Inlined after estimate.js; also runs under node for test/geo_test.js.

   Words used here
   - A sector is an area (a ring of [lon, lat] points) given to one captain and his team.
   - A line of sight ("ligne de visée") is what one eco guard covers: a path he moves along, by boat or on foot,
     seeing up to `reach` metres to one side or both; or a fixed post (a path of one point, such as a mirador)
     seeing a fan of bearings `fan: [from, to]` (degrees clockwise from north) up to `reach` metres.
     The ground a line covers is its "strip".
   - A photo's "wedge" is the ground its camera could see: from the photo's position, along its compass
     direction, as wide as its lens (horizontal field of view from the 35 mm focal length), up to a reach.

   Everything is measured on a flat local grid in metres around the park's centre (equirectangular projection):
   at Djoudj's size (about 30 km) the error is under 0.1 %, far below GPS error on a phone (5 to 15 m).
   Areas are computed on a raster of square cells (25 m by default): simple, robust with any shape, and fast
   enough on a phone for a sector of a few km². A cell counts as inside a shape when its centre is.
   ========================================================= */
const GEO = (() => {
  const R = 6371008.8, RAD = Math.PI / 180;
  const O = { lon:-16.23, lat:16.40 };                       // Djoudj's centre; the grid's origin
  const KX = Math.cos(O.lat * RAD) * R * RAD, KY = R * RAD;   // metres per degree of longitude, of latitude
  const xy = p => [(p[0] - O.lon) * KX, (p[1] - O.lat) * KY];
  const ll = q => [O.lon + q[0] / KX, O.lat + q[1] / KY];
  const dist = (a, b) => Math.hypot((a[0] - b[0]) * KX, (a[1] - b[1]) * KY);       // two [lon, lat] points, metres
  const norm = d => ((d % 360) + 360) % 360;
  const bearing = (a, b) => { const p = xy(a), q = xy(b); return norm(Math.atan2(q[0] - p[0], q[1] - p[1]) / RAD); };
  const angDiff = (a, b) => { const d = norm(a - b); return d > 180 ? d - 360 : d; };   // signed, −180..180

  /* nearest point of a path to p (all in metres): distance, how far along, and which side (+1 left, −1 right
     of the direction of travel). Past either end the distance is to the end point. */
  function nearXY(p, path){
    let best = { d:Infinity, along:0, side:0 }, run = 0;
    if (path.length === 1) return { d:Math.hypot(p[0] - path[0][0], p[1] - path[0][1]), along:0, side:0 };
    for (let i = 0; i < path.length - 1; i++){
      const a = path[i], b = path[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, L = Math.sqrt(L2);
      let t = L2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2 : 0;
      t = Math.max(0, Math.min(1, t));
      const qx = a[0] + t * dx, qy = a[1] + t * dy, d = Math.hypot(p[0] - qx, p[1] - qy);
      // side: which side of the nearest segment's direction of travel (cross product sign)
      if (d < best.d - 1e-9) best = { d, along:run + t * L, side:Math.sign(dx * (p[1] - a[1]) - dy * (p[0] - a[0])) };
      run += L;
    }
    return best;
  }
  function near(p, line){ const r = nearXY(xy(p), line.path.map(xy)); return r; }
  const pathLength = path => { let s = 0; for (let i = 1; i < path.length; i++) s += dist(path[i - 1], path[i]); return s; };

  /* is [lon, lat] inside the ground a line covers? */
  function inStrip(p, line){
    if (line.side === "area") return line.path.length >= 3 && inRing(p, line.path);      // a zone drawn by the captain
    const reach = line.reach || 200;
    if (line.path.length === 1 || line.fan){
      const o = line.path[0], d = dist(o, p);
      if (d > reach) return false;
      if (!line.fan) return true;
      const b = bearing(o, p), [f, t] = line.fan;
      if (Math.abs(t - f) >= 360) return true;                  // all around
      return norm(b - f) <= norm(t - f);                        // clockwise from `from` to `to`
    }
    const n = nearXY(xy(p), line.path.map(xy));
    if (n.d > reach) return false;
    if (!line.side || line.side === "both") return true;
    return line.side === "left" ? n.side > 0 : n.side < 0;
  }

  function inRing(p, ring){                                        // ray casting, [lon, lat]
    let c = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++){
      const a = ring[i], b = ring[j];
      if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  }
  const bboxOf = pts => pts.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [Infinity, Infinity, -Infinity, -Infinity]);
  const grow = (b, m) => [b[0] - m / KX, b[1] - m / KY, b[2] + m / KX, b[3] + m / KY];
  function lineBox(line){ return grow(bboxOf(line.path), line.side === "area" ? 5 : (line.reach || 200) + 5); }

  /* the cells (25 m by default) whose centre a shape covers, as a Set of "i,j" keys on one park-wide grid */
  function cells(box, test, c = 25){
    const out = new Set(), [x0, y0] = xy([box[0], box[1]]), [x1, y1] = xy([box[2], box[3]]);
    for (let i = Math.floor(x0 / c); i <= Math.floor(x1 / c); i++) for (let j = Math.floor(y0 / c); j <= Math.floor(y1 / c); j++){
      const p = ll([(i + 0.5) * c, (j + 0.5) * c]);
      if (test(p)) out.add(i + "," + j);
    }
    return out;
  }
  const stripCells = (line, c) => cells(lineBox(line), p => inStrip(p, line), c);
  const ha = (n, c = 25) => n * c * c / 10000;
  const inter = (a, b) => { let n = 0; const [s, l] = a.size < b.size ? [a, b] : [b, a]; for (const k of s) if (l.has(k)) n++; return n; };

  /* planning check for a set of lines (usually one sector's): pairs whose strips overlap, in hectares and as a share
     of the smaller strip. Two eco guards covering the same water count the same birds twice. */
  function overlaps(lines, c = 25){
    const S = lines.map(l => stripCells(l, c)), out = [];
    for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++){
      const n = inter(S[i], S[j]); if (!n) continue;
      out.push({ a:lines[i].id, b:lines[j].id, ha:ha(n, c), share:n / Math.min(S[i].size, S[j].size) });
    }
    return out.sort((x, y) => y.ha - x.ha);
  }

  /* water inside a sector that no line covers. `water` is the park map (src/assets/djoudj_map.json): lakes and
     wetlands are rings, channels are lines given a width. Cells of 50 m keep it fast. */
  function isWater(p, map, chan = 40){
    for (const f of map.f){
      if (f.k === "park") continue;
      if (!f._b) f._b = grow(bboxOf(f.l.flat()), chan);
      if (p[0] < f._b[0] || p[0] > f._b[2] || p[1] < f._b[1] || p[1] > f._b[3]) continue;
      if (f.k === "water" || f.k === "wetland"){ for (const r of f.l) if (r.length > 3 && inRing(p, r)) return true; }
      else for (const l of f.l) if (nearXY(xy(p), l.map(xy)).d <= chan) return true;
    }
    return false;
  }
  function coverage(area, lines, map, c = 50){
    if (!area || area.length < 3) return null;
    const water = cells(bboxOf(area), p => inRing(p, area) && (!map || isWater(p, map)), c);
    const seen = new Set(); for (const l of lines) for (const k of stripCells(l, c)) if (water.has(k)) seen.add(k);
    const gaps = [...water].filter(k => !seen.has(k)).map(k => { const [i, j] = k.split(",").map(Number); return ll([(i + 0.5) * c, (j + 0.5) * c]); });
    return { waterHa:ha(water.size, c), coveredHa:ha(seen.size, c), share:water.size ? seen.size / water.size : 0, gaps, cell:c };
  }


  /* ---------- automatic split of a sector's water between k people (balanced k-means, power diagram) ----------
     Each water cell (50 m) goes to exactly one person, so zones never overlap. Plain k-means gives Voronoi cells of
     very unequal size; here each centre j carries a weight w_j and a cell goes to the centre minimising
     |x - c_j|^2 - w_j (a power diagram). Weights are raised for centres that are short of their target load and
     lowered for those above it, until the loads are within a few percent. Loads are areas by default, or expected
     birds when a weight per cell is given (e.g. last month's counts). Power cells are convex, so the convex hulls
     of the groups do not overlap either. Deterministic: same input, same zones. */
  function partition(area, k, map, opt = {}){
    const c = opt.cell || 50;
    if (!area || area.length < 3 || !(k >= 1)) return null;
    const keys = [...cells(bboxOf(area), p => inRing(p, area) && (!map || isWater(p, map)), c)];
    if (keys.length < k) return { zones:[], cells:keys.length, note:"not enough water" };
    const P = keys.map(s => { const [i, j] = s.split(",").map(Number); return [(i + 0.5) * c, (j + 0.5) * c]; });
    const wt = P.map((p, i) => opt.weight ? Math.max(0, opt.weight(ll(p), keys[i])) : 1), total = wt.reduce((a, b) => a + b, 0) || 1;
    // k-means++ seeding with a fixed pseudo-random sequence, or the given starting points (embarkation points, posts)
    let seed = 12345; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const C = opt.starts && opt.starts.length === k ? opt.starts.map(xy) : [P[Math.floor(rnd() * P.length)]];
    while (C.length < k){
      const d = P.map(p => Math.min(...C.map(q => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2)));
      let r = rnd() * d.reduce((a, b) => a + b, 0), i = 0; while (i < d.length - 1 && (r -= d[i]) > 0) i++;
      C.push(P[i].slice());
    }
    const W = new Array(k).fill(0), A = new Int32Array(P.length), target = total / k;
    let load = new Array(k).fill(0), spread = 0;
    for (let it = 0; it < 150; it++){
      load = new Array(k).fill(0);
      for (let i = 0; i < P.length; i++){
        let b = 0, bd = Infinity;
        for (let j = 0; j < k; j++){ const d = (P[i][0] - C[j][0]) ** 2 + (P[i][1] - C[j][1]) ** 2 - W[j]; if (d < bd){ bd = d; b = j; } }
        A[i] = b; load[b] += wt[i];
      }
      spread = (Math.max(...load) - Math.min(...load)) / target;
      let md = 0; for (let i = 0; i < P.length; i++) md += (P[i][0] - C[A[i]][0]) ** 2 + (P[i][1] - C[A[i]][1]) ** 2; md /= P.length;
      // centres move to their group's weighted mean; weights move against the load gap (step in m², shrinking)
      for (let j = 0; j < k; j++){
        let sx = 0, sy = 0, sw = 0; for (let i = 0; i < P.length; i++) if (A[i] === j){ sx += P[i][0] * wt[i]; sy += P[i][1] * wt[i]; sw += wt[i]; }
        if (sw > 0 && !opt.fixStarts && it < 60){ C[j][0] = sx / sw; C[j][1] = sy / sw; }
        W[j] += (target - load[j]) / target * md * 0.5 * (1 - it / 160);
      }
      if (spread < 0.03 && it > 20) break;
    }
    /* outline of the owned cells, not their convex hull: neighbouring hulls can overlap even when the cells do not.
       A zone can own several separate patches of water; they are joined by zero-width bridges so one ring still covers them. */
    function cellRings(owned){
      const set = new Set(owned), edges = [];
      for (const key of owned){
        const [i, j] = key.split(",").map(Number);
        if (!set.has(i + "," + (j - 1))) edges.push([[i, j], [i + 1, j]]);
        if (!set.has((i + 1) + "," + j)) edges.push([[i + 1, j], [i + 1, j + 1]]);
        if (!set.has(i + "," + (j + 1))) edges.push([[i + 1, j + 1], [i, j + 1]]);
        if (!set.has((i - 1) + "," + j)) edges.push([[i, j + 1], [i, j]]);
      }
      const from = new Map();
      for (const e of edges){ const k0 = e[0][0] + "," + e[0][1]; if (!from.has(k0)) from.set(k0, []); from.get(k0).push(e); }
      const id = e => e[0][0] + "," + e[0][1] + ">" + e[1][0] + "," + e[1][1];
      const used = new Set(), rings = [];
      for (const e0 of edges){
        if (used.has(id(e0))) continue;
        const ring = [e0[0]]; let e = e0, guard = 0;
        while (guard++ < edges.length + 2){
          used.add(id(e)); ring.push(e[1]);
          if (e[1][0] === e0[0][0] && e[1][1] === e0[0][1]) break;
          const opts = (from.get(e[1][0] + "," + e[1][1]) || []).filter(x => !used.has(id(x)));
          if (!opts.length) break;
          const dx = e[1][0] - e[0][0], dy = e[1][1] - e[0][1];
          opts.sort((a, b) => {
            const turn = q => { const ex = q[1][0] - q[0][0], ey = q[1][1] - q[0][1]; return Math.atan2(dx * ey - dy * ex, dx * ex + dy * ey); };
            return turn(b) - turn(a);
          });
          e = opts[0];
        }
        if (ring.length >= 4) rings.push(ring);
      }
      rings.sort((a, b) => b.length - a.length);
      return rings;
    }
    function joinRings(rings){
      if (!rings.length) return [];
      let out = rings[0].slice(0, -1);
      for (let r = 1; r < rings.length; r++){
        const add = rings[r].slice(0, -1);
        let bi = 0, bj = 0, bd = Infinity;
        for (let i = 0; i < out.length; i++) for (let j = 0; j < add.length; j++){
          const d = (out[i][0] - add[j][0]) ** 2 + (out[i][1] - add[j][1]) ** 2;
          if (d < bd){ bd = d; bi = i; bj = j; }
        }
        const bridge = add.slice(bj).concat(add.slice(0, bj + 1));
        out = out.slice(0, bi + 1).concat(bridge, [out[bi]], out.slice(bi + 1));
      }
      return out;
    }
    function simplifyRing(pts){
      const simp = [];
      for (let i = 0; i < pts.length; i++){
        const a = pts[(i + pts.length - 1) % pts.length], b = pts[i], d = pts[(i + 1) % pts.length];
        if ((b[0] - a[0]) * (d[1] - b[1]) !== (b[1] - a[1]) * (d[0] - b[0])) simp.push(b);
      }
      return simp.length >= 3 ? simp : pts;
    }
    const zones = [];
    for (let j = 0; j < k; j++){
      const mineIdx = []; for (let i = 0; i < P.length; i++) if (A[i] === j) mineIdx.push(i);
      if (!mineIdx.length) continue;
      const owned = mineIdx.map(i => keys[i]);
      const grid = joinRings(cellRings(owned));
      const ring = simplifyRing(grid.map(([i, jj]) => [i * c, jj * c])).map(ll);
      zones.push({ ring, waterHa:ha(mineIdx.length, c), load:load[j], centre:ll(C[j]) });
    }
    return { zones, cells:P.length, waterHa:ha(P.length, c), spread, target };
  }

  /* lines leaving their sector: share of the strip outside the sector's area */
  function outside(line, area, c = 25){
    if (!area || area.length < 3) return 0;
    const s = stripCells(line, c); if (!s.size) return 0;
    let n = 0; for (const k of s){ const [i, j] = k.split(",").map(Number); if (!inRing(ll([(i + 0.5) * c, (j + 0.5) * c]), area)) n++; }
    return n / s.size;
  }

  /* ---------- photos ---------- */
  const hfov = f35 => 2 * Math.atan(36 / (2 * (f35 > 0 ? f35 : 26))) / RAD;    // a phone's main camera is about 26 mm
  function wedge(ph, reach = 400){
    if (!ph || ph.lat == null || ph.lon == null) return null;
    return { o:[ph.lon, ph.lat], dir:ph.dir == null ? null : norm(ph.dir), half:hfov(ph.f35) / 2, reach };
  }
  function inWedge(p, w){
    const d = dist(w.o, p); if (d > w.reach) return false;
    if (w.dir == null) return d <= Math.min(w.reach, 150);          // no compass: only the ground close around
    return d < 1 || Math.abs(angDiff(bearing(w.o, p), w.dir)) <= w.half;
  }
  const wedgeBox = w => grow([w.o[0], w.o[1], w.o[0], w.o[1]], w.reach + 5);
  const wedgeCells = (w, c) => cells(wedgeBox(w), p => inWedge(p, w), c);
  function wedgeRing(w, n = 12){                                     // for drawing: the fan as a ring of [lon, lat]
    if (w.dir == null){ const out = []; for (let i = 0; i < 24; i++){ const a = i * 15 * RAD, r = Math.min(w.reach, 150); const o = xy(w.o); out.push(ll([o[0] + r * Math.sin(a), o[1] + r * Math.cos(a)])); } return out; }
    const o = xy(w.o), out = [w.o];
    for (let i = 0; i <= n; i++){ const a = (w.dir - w.half + 2 * w.half * i / n) * RAD; out.push(ll([o[0] + w.reach * Math.sin(a), o[1] + w.reach * Math.cos(a)])); }
    out.push(w.o); return out;
  }

  /* one photo against the lines: how far the photographer stood from his own line, how much of what the camera saw
     lies in his own strip, and which other lines it looked into (shares of the wedge). tol: metres allowed off the line
     (a boat drifts; GPS errs). Needs the photo's position; the direction is optional. */
  function checkPhoto(ph, own, lines, opt = {}){
    const w = wedge(ph, opt.reach || 400); if (!w) return null;
    const tol = opt.tol || 150, c = opt.cell || 25, W = wedgeCells(w, c), out = { distM:null, off:false, inOwn:null, into:[], noDir:w.dir == null };
    if (own){
      out.distM = own.path.length === 1 ? dist(own.path[0], w.o) : near(w.o, own).d;
      out.off = out.distM > tol;
      if (W.size){ const s = stripCells(own, c); out.inOwn = inter(W, s) / W.size; }
    }
    if (W.size) for (const l of lines){
      if (own && l.id === own.id) continue;
      const n = inter(W, stripCells(l, c)); if (n / W.size >= 0.15) out.into.push({ id:l.id, share:n / W.size });
    }
    out.into.sort((a, b) => b.share - a.share);
    return out;
  }
  /* two photos: share of the smaller wedge that the other one also saw (0 = different ground, not a double count) */
  function wedgeOverlap(a, b, opt = {}){
    const wa = wedge(a, opt.reach || 400), wb = wedge(b, opt.reach || 400); if (!wa || !wb) return null;
    if (dist(wa.o, wb.o) > wa.reach + wb.reach) return 0;
    const c = opt.cell || 25, A = wedgeCells(wa, c), B = wedgeCells(wb, c);
    return A.size && B.size ? inter(A, B) / Math.min(A.size, B.size) : 0;
  }

  /* the strip as a ring to draw: an outline of the covered ground, traced around its cells' edge is costly, so it is
     drawn as offset lines: each vertex pushed out by `reach` along the path's normal (left, right or both). */
  function stripRing(line){
    if (line.side === "area") return line.path.length >= 3 ? [...line.path, line.path[0]] : line.path.slice();
    if (line.path.length === 1 || line.fan){
      const o = xy(line.path[0]), r = line.reach || 200, out = [];
      const [f, t] = line.fan || [0, 360], span = norm(t - f) || 360, n = Math.max(8, Math.round(span / 10));
      if (span < 360) out.push(line.path[0]);
      for (let i = 0; i <= n; i++){ const a = (f + span * i / n) * RAD; out.push(ll([o[0] + r * Math.sin(a), o[1] + r * Math.cos(a)])); }
      if (span < 360) out.push(line.path[0]);
      return out;
    }
    const P = line.path.map(xy), r = line.reach || 200, nrm = [];
    for (let i = 0; i < P.length; i++){
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
      nrm.push([-dy / L, dx / L]);                                     // points to the left of travel
    }
    const off = s => P.map((p, i) => ll([p[0] + s * r * nrm[i][0], p[1] + s * r * nrm[i][1]]));
    const L = line.side === "right" ? line.path : off(1), Rr = line.side === "left" ? line.path : off(-1);
    return [...L, ...Rr.slice().reverse(), L[0]];
  }

  const orient = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  function segCross(a, b, c, d){
    const o1 = orient(a, b, c), o2 = orient(a, b, d), o3 = orient(c, d, a), o4 = orient(c, d, b);
    return o1 * o2 < 0 && o3 * o4 < 0;
  }
  /* a closed ring whose edges cross themselves (a bow-tie). Shared vertices of neighbouring edges are ignored. */
  function selfCross(ring){
    if (!ring || ring.length < 4) return false;
    const r = (ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]) ? ring.slice(0, -1) : ring.slice();
    const n = r.length; if (n < 4) return false;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++){
      if ((j + 1) % n === i || (i + 1) % n === j) continue;
      if (i === 0 && j === n - 1) continue;
      if (segCross(r[i], r[(i + 1) % n], r[j], r[(j + 1) % n])) return true;
    }
    return false;
  }
  function hull(pts){
    pts = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (pts.length < 3) return pts;
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const p of pts){ while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (let i = pts.length - 1; i >= 0; i--){ const p = pts[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    return lo.slice(0, -1).concat(up.slice(0, -1));
  }
  function parkRing(map){ const f = map && map.f && map.f.find(x => x.k === "park"); return f && f.l && f.l[0] || null; }
  function inPark(p, map){ const r = parkRing(map); return !!(r && r.length >= 3 && inRing(p, r)); }

  return { O, xy, ll, dist, bearing, angDiff, near, pathLength, inStrip, inRing, bboxOf, cells, stripCells, overlaps, isWater, coverage, partition, outside,
    hfov, wedge, inWedge, wedgeRing, checkPhoto, wedgeOverlap, stripRing, ha, selfCross, hull, inPark, parkRing };
})();
if (typeof module !== "undefined") module.exports = GEO;
