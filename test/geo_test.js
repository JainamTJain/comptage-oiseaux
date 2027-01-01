// node test/geo_test.js : the sector and line-of-sight geometry (src/geo.js) on cases with known answers
const GEO = require("../src/geo.js");
const MAP = require("../src/assets/djoudj_map.json");
let fail = 0, n = 0;
const ok = (c, m) => { n++; if (!c){ fail++; console.log("FAIL", m); } else console.log("ok  ", m); };
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const m2lat = m => m / 111195, m2lon = m => m / (111195 * Math.cos(16.4 * Math.PI / 180));
const P = (dx, dy) => [-16.23 + m2lon(dx), 16.40 + m2lat(dy)];        // metres east and north of the park centre

// distances and bearings
ok(near(GEO.dist(P(0, 0), P(0, 1000)), 1000, 2), "1 km north measures 1000 m");
ok(near(GEO.dist(P(0, 0), P(600, 800)), 1000, 2), "600 m east, 800 m north measures 1000 m");
ok(near(GEO.bearing(P(0, 0), P(1000, 0)), 90, 0.1) && near(GEO.bearing(P(0, 0), P(0, -1000)), 180, 0.1), "bearings east 90°, south 180°");

// strips: sides and fixed posts
const east = { id:"A", path:[P(0, 0), P(2000, 0)], side:"left", reach:200 };
ok(GEO.inStrip(P(1000, 150), east) && !GEO.inStrip(P(1000, -150), east), "left strip of a path going east covers the north bank only");
ok(!GEO.inStrip(P(1000, 250), east), "beyond reach is outside");
ok(GEO.inStrip(P(1000, -150), { ...east, side:"both" }), "both sides covers the south bank too");
const post = { id:"M", path:[P(0, 0)], fan:[90, 180], reach:500 };
ok(GEO.inStrip(P(200, -200), post) && !GEO.inStrip(P(-200, 200), post) && !GEO.inStrip(P(600, -10), post), "a mirador facing east to south covers the south-east only, up to its reach");
const wrap = { id:"W", path:[P(0, 0)], fan:[300, 60], reach:500 };
ok(GEO.inStrip(P(0, -300), { ...post, fan:[0, 360] }) && GEO.inStrip(P(-300, 0), { ...post, fan:[0, 360] }), "a post set to all around (0 to 360) covers every direction");
ok(GEO.inStrip(P(0, 300), wrap) && GEO.inStrip(P(-100, 300), wrap) && !GEO.inStrip(P(0, -300), wrap), "a fan crossing north (300° to 60°) works");

// overlaps between lines
const L1 = { id:"L1", path:[P(0, 0), P(2000, 0)], side:"both", reach:200 };
const L2 = { id:"L2", path:[P(0, 300), P(2000, 300)], side:"both", reach:200 };
const ov = GEO.overlaps([L1, L2]);
ok(ov.length === 1 && near(ov[0].ha, 2000 * 100 / 10000, 2.5), `parallel lines 300 m apart, reach 200 m: overlap ${ov[0] && ov[0].ha.toFixed(1)} ha (expected 20 ha)`);
ok(GEO.overlaps([{ ...L1, reach:140 }, { ...L2, reach:140 }]).length === 0, "reach 140 m: no overlap");
ok(GEO.overlaps([{ ...L1, side:"right" }, { ...L2, side:"right" }]).length === 0, "facing away from each other (both right of travel east): no overlap");

// coverage of a sector's water
const area = [P(0, -500), P(2000, -500), P(2000, 500), P(0, 500), P(0, -500)];
const cov = GEO.coverage(area, [L1], null, 50);
ok(near(cov.share, 0.4, 0.04), `a 1 km wide sector, one line covering 400 m of it: ${(cov.share * 100).toFixed(0)} % covered (expected 40 %)`);
ok(cov.gaps.length > 0 && cov.gaps.every(g => Math.abs(GEO.xy(g)[1] - GEO.xy(P(0, 0))[1]) > 190), "every gap lies outside the line's strip");
ok(near(GEO.outside({ ...L1, path:[P(1000, 0), P(3000, 0)] }, area), 0.5, 0.06), "a line running half out of its sector: half its strip outside");

// the real park map
const gl = [-16.195, 16.40], gate = [-16.2744, 16.35899];
ok(GEO.isWater(gl, MAP), "Grand Lac is water");
ok(!GEO.isWater(gate, MAP), "the park entrance is not water");
ok(GEO.isWater([-16.2413, 16.4092], MAP), "a point on the Djoudj channel counts as water (channel width)");

// photos: where the camera looked
ok(near(GEO.hfov(26), 69.4, 0.5) && near(GEO.hfov(24), 73.7, 0.5), "field of view: 26 mm about 69°, 24 mm about 74°");
const [lon0, lat0] = P(1000, 0);
const north = { lat:lat0, lon:lon0, dir:0, f35:26 };
let c = GEO.checkPhoto(north, L1, [L1, L2]);
ok(c && c.distM < 1 && !c.off, "a photo taken on its own line: 0 m away, not off");
ok(c.into.length && c.into[0].id === "L2", `looking north from L1 sees into L2 (${c.into[0] && (c.into[0].share * 100).toFixed(0)} % of the wedge)`);
c = GEO.checkPhoto({ ...north, dir:180 }, L1, [L1, L2]);
ok(!c.into.length, "looking south from L1 sees nothing of L2");
const [lonF, latF] = P(1000, 450);
c = GEO.checkPhoto({ lat:latF, lon:lonF, dir:180 }, L1, [L1, L2]);
ok(c.off && near(c.distM, 450, 3), `a photo 450 m off its line is flagged (${c.distM.toFixed(0)} m)`);
ok(GEO.checkPhoto({ lon:lon0 }, L1, [L1]) === null, "no position: no check");
const noDir = GEO.checkPhoto({ lat:lat0, lon:lon0 }, L1, [L1, L2]);
ok(noDir.noDir && !noDir.off, "no compass: position still checked");

// two photos of the same ground?
const [la, lo] = [P(1000, 0), P(1000, 600)];
const faceEach = GEO.wedgeOverlap({ lon:la[0], lat:la[1], dir:0 }, { lon:lo[0], lat:lo[1], dir:180 });
const backToBack = GEO.wedgeOverlap({ lon:la[0], lat:la[1], dir:180 }, { lon:lo[0], lat:lo[1], dir:0 });
ok(faceEach > 0.1, `two guards 600 m apart facing each other share ground (${(faceEach * 100).toFixed(0)} %)`);
ok(backToBack === 0, "back to back: no shared ground, not a double count");
ok(GEO.wedgeOverlap({ lon:la[0], lat:la[1], dir:0 }, { lon:-16.0, lat:16.6, dir:0 }) === 0, "far apart: 0");

// drawing helpers return closed rings
const ring = GEO.stripRing(L1), fanRing = GEO.stripRing(post);
ok(ring.length === 2 * L1.path.length + 1 && ring[0] === ring[ring.length - 1], "strip outline is a closed ring");
ok(fanRing[0] === post.path[0] && fanRing.length > 8, "fan outline starts at the post");

// zones drawn by the captain (side "area")
{
  const G2 = require("../src/geo.js");
  const z = { id:"Z1", side:"area", path:[[-16.30, 16.38], [-16.28, 16.38], [-16.28, 16.40], [-16.30, 16.40]] };
  const inside = G2.inStrip([-16.29, 16.39], z), outside = G2.inStrip([-16.27, 16.39], z);
  console.log((inside && !outside ? "PASS" : "FAIL") + " a zone covers its inside only");
  const z2 = { id:"Z2", side:"area", path:[[-16.29, 16.38], [-16.27, 16.38], [-16.27, 16.40], [-16.29, 16.40]] };
  const ov = G2.overlaps([z, z2]);
  console.log((ov.length === 1 && ov[0].share > 0.4 && ov[0].share < 0.6 ? "PASS" : "FAIL") + " two half-overlapping zones overlap by about half " + JSON.stringify(ov.map(o => o.share.toFixed(2))));
  const ring = G2.stripRing(z);
  console.log((ring.length === 5 ? "PASS" : "FAIL") + " a zone draws as its own outline");
  if (!(inside && !outside && ov.length === 1 && ring.length === 5)) process.exitCode = 1;
}
// automatic split of a sector's water between k people
{
  const G3 = require("../src/geo.js"), MAP = require("../src/assets/djoudj_map.json");
  const area = [[-16.33, 16.37], [-16.26, 16.37], [-16.26, 16.41], [-16.33, 16.41]];
  const t0 = Date.now(), r = G3.partition(area, 4, MAP), ms = Date.now() - t0;
  const okZones = r && r.zones.length === 4;
  const loads = r.zones.map(z => z.waterHa), spread = (Math.max(...loads) - Math.min(...loads)) / (r.waterHa / 4);
  console.log((okZones && spread < 0.12 ? "PASS" : "FAIL") + ` split into 4 zones of nearly equal water (${loads.map(x => x.toFixed(0)).join(", ")} ha, spread ${(spread * 100).toFixed(1)} %, ${ms} ms)`);
  const zl = r.zones.map((z, i) => ({ id:"Z" + i, side:"area", path:z.ring }));
  const ov = G3.overlaps(zl, 50), maxShare = ov.length ? Math.max(...ov.map(o => o.share)) : 0;
  console.log((maxShare < 0.03 ? "PASS" : "FAIL") + ` the zones do not overlap (largest shared part ${(maxShare * 100).toFixed(1)} %)`);
  const cov = G3.coverage(area, zl, MAP);
  console.log((cov.share > 0.97 ? "PASS" : "FAIL") + ` together they cover the sector's water (${(cov.share * 100).toFixed(1)} %)`);
  const again = G3.partition(area, 4, MAP);
  console.log((JSON.stringify(again.zones.map(z => z.ring)) === JSON.stringify(r.zones.map(z => z.ring)) ? "PASS" : "FAIL") + " the same input gives the same zones");
  const w = G3.partition(area, 2, MAP, { weight:p => p[0] < -16.30 ? 3 : 1 });
  console.log((w.zones.length === 2 && Math.abs(w.zones[0].load - w.zones[1].load) / w.target < 0.12 ? "PASS" : "FAIL") + ` with expected birds as weights, loads balance (${w.zones.map(z => z.load).join(" / ")})`);
  if (!(okZones && spread < 0.12 && maxShare < 0.03 && cov.share > 0.97)) process.exitCode = 1;
}
console.log(`\n${n - fail} of ${n} checks passed`);
process.exit(fail || process.exitCode ? 1 : 0);
