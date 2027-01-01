"""Statistics layer, Python side. Same checks as test/estimate_test.js, plus ramp.py combineLog.

    python3 backend/test_estimate.py
"""
import json, math, os, random, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import estimate as E  # noqa: E402

FAIL = []


def check(ok, text):
    print(("  PASS  " if ok else "  FAIL  ") + text, flush=True)
    if not ok:
        FAIL.append(text)


def near(a, b, eps=1e-9):
    return abs(a - b) <= eps


def gauss(rng):
    return rng.gauss(0, 1)


# ----- matchDots -----
a = [[0, 0], [10, 0], [20, 0]]
b = [[0.1, 0], [10, 0.2], [50, 0]]
m = E.matchDots(a, b, 2)
check(m["pairs"] == [[0, 0], [1, 1]], "matchDots exact pairs")
check(m["unmatchedA"] == [2] and m["unmatchedB"] == [2], "matchDots exact unmatched")

rng = random.Random(11)
a, b = [], []
for i in range(30):
    a.append([i * 8, (i % 5) * 8])
    b.append([i * 8 + gauss(rng) * 0.4, (i % 5) * 8 + gauss(rng) * 0.4])
m = E.matchDots(a, b, 3)
check(len(m["pairs"]) == 30 and not m["unmatchedA"], "matchDots jitter recovers every pair")

a, b = [], []
for i in range(8):
    a.append([i * 0.4, 0])
    b.append([i * 0.4 + 0.15, 0.1])
m = E.matchDots(a, b, 5)
check(len(m["pairs"]) == 8, "matchDots dense clump pairs all 8")
check(len({p[1] for p in m["pairs"]}) == 8, "matchDots dense clump is one-to-one")

a, b = [], []
for i in range(30):
    a.append([i * 0.3, 0])
    b.append([i * 0.3 + 0.05, 0])
m = E.matchDots(a, b, 20)
check(len(m["pairs"]) == 30, "matchDots large component greedy pairs all")

c = E.chapman(40, 38, 30)
check(near(c["N"], (41 * 39) / 31 - 1), "chapman N formula")
check(c["low95"] >= 40 + 38 - 30 - 1e-9, "chapman Chao low never below observed union")
check(near(c["detect1"], 30 / 38) and near(c["detect2"], 30 / 40), "chapman detection rates")

u = E.unionCount([[0, 0], [10, 0]], [[0, 0], [10, 0]], {}, None, 2, 1e-15)
check(near(u["expected"], u["hard"]) and u["hard"] == 2, "unionCount sigma near 0 equals hard count")

s = E.speciesMix({"PELON": 10, "PHORU": 5}, 15)
check(s["exact"] and s["species"]["PELON"]["low90"] == 10 and s["species"]["PELON"]["high90"] == 10, "speciesMix exact zero width")

g = E.gridEstimate([3, 5, 4, 6, 2, 5, 4, 3], 40)
check(near(g["N"], 160), "gridEstimate N = total * M/m")
check(g["ce"] > 0 and g["low90"] < g["N"] < g["high90"], "gridEstimate interval and ce")

cl = E.combineLog([{"value": 200, "sdLog": 0.1, "lean": -0.05}, {"value": 210, "sdLog": 0.05, "lean": 0}])
check(200 < cl["value"] < 220 and cl["low90"] < cl["value"] < cl["high90"], "combineLog returns a combined value and 90% range")

# Port check: same arithmetic as ramp.py reconcile combination, including the 1.645 factor and rounding.
ests = [{"value": 180.0, "sdLog": 0.07, "lean": -0.02}, {"value": 200.0, "sdLog": 0.04, "lean": 0.0}, {"value": 190.0, "sdLog": 0.11, "lean": 0.03}]
num = den = 0.0
for e in ests:
    w = 1 / e["sdLog"] ** 2
    num += w * (math.log(e["value"]) - e["lean"])
    den += w
mu, sd = num / den, math.sqrt(1 / den)
ramp_combined = round(math.exp(mu))
ramp_low = round(math.exp(mu - 1.645 * sd))
ramp_high = round(math.exp(mu + 1.645 * sd))
got = E.combineLog(ests)
check(round(got["value"]) == ramp_combined and round(got["low90"]) == ramp_low and round(got["high90"]) == ramp_high,
      "combineLog matches ramp.py reconcile rounding")

hf = E.hfovFromExif(24)
check(near(hf, 2 * math.atan(36 / 48)), "hfovFromExif formula")
check(near(E.overlapFromHeadings(10, 10, hf), 1), "same heading overlap 1")
check(E.overlapFromHeadings(0, 180, hf) == 0, "opposite headings overlap 0")

f = E.fuseOverlap({"dx": 10, "conf": 12}, {"overlap": 0.4}, 100)
check(f["flag"] is True, "fuseOverlap flags a disagreement over 15% of the width")
f = E.fuseOverlap({"dx": 10, "conf": 12}, {"overlap": 0.88}, 100)
check(f["flag"] is False, "fuseOverlap agrees within 15%")


def textured(w, h):
    g = [0] * (w * h)
    for y in range(h):
        for x in range(w):
            g[y * w + x] = ((x * 17 + y * 31) % 23) + ((x * x + y * 3) % 7)
    return g


def shift_img(src, w, h, dx, dy):
    out = [0] * (w * h)
    for y in range(h):
        for x in range(w):
            xx = (x - dx) % w
            yy = (y - dy) % h
            out[y * w + x] = src[yy * w + xx]
    return out


w = h = 48
A = textured(w, h)
B = shift_img(A, w, h, 4, -3)
rng = random.Random(3)
B = [v + rng.gauss(0, 0.4) for v in B]
p = E.phaseShift(A, B, w, h)
check(abs(p["dx"] - 4) <= 1 and abs(p["dy"] + 3) <= 1, f"phaseShift recovers a noisy shift within 1 px (dx={p['dx']}, dy={p['dy']})")
check(p["conf"] > 8, f"phaseShift textured confidence is high ({p['conf']:.1f})")
flat = [120] * (w * h)
fp = E.phaseShift(flat, flat, w, h)
check(fp["conf"] < 3, f"phaseShift low-texture confidence is low ({fp['conf']})")


def coverage_chapman():
    rng = random.Random(21)
    hit = n = 0
    for _ in range(1200):
        N = 100 + int(rng.random() * 80)
        p1 = 0.55 + rng.random() * 0.2
        p2 = 0.55 + rng.random() * 0.2
        n1 = n2 = m = 0
        for _i in range(N):
            aa, bb = rng.random() < p1, rng.random() < p2
            n1 += aa
            n2 += bb
            m += aa and bb
        if m < 1:
            continue
        c = E.chapman(n1, n2, m)
        n += 1
        hit += c["low95"] <= N <= c["high95"]
    return hit / n, n


def coverage_grid():
    rng = random.Random(22)
    hit = 0
    reps, M, m = 1200, 100, 40
    for _ in range(reps):
        pop = [int(rng.random() * 12) for _i in range(M)]
        truth = sum(pop)
        sample = rng.sample(pop, m)
        g = E.gridEstimate(sample, M)
        hit += g["low90"] <= truth <= g["high90"]
    return hit / reps, reps


def coverage_combine():
    rng = random.Random(23)
    hit = 0
    reps = 1200
    specs = [(0.08, -0.04), (0.05, 0.0), (0.12, 0.03)]
    for _ in range(reps):
        truth = 80 + rng.random() * 250
        ests = [{"value": truth * math.exp(lean + rng.gauss(0, sd)), "sdLog": sd, "lean": lean} for sd, lean in specs]
        c = E.combineLog(ests)
        hit += c["low90"] <= truth <= c["high90"]
    return hit / reps, reps


def coverage_species():
    rng = random.Random(24)
    hit = tot = 0
    reps = 1000
    for _ in range(reps):
        N = 36 + int(rng.random() * 20)
        named = {"A": 0, "B": 0, "C": 0}
        truth = {"A": 0, "B": 0, "C": 0}
        for _i in range(N):
            u = rng.random()
            code = "A" if u < 0.5 else ("B" if u < 0.8 else "C")
            truth[code] += 1
            if rng.random() < 0.45:
                named[code] += 1
        s = E.speciesMix(named, N, 1)
        for code in "ABC":
            tot += 1
            hit += s["species"][code]["low90"] <= truth[code] <= s["species"][code]["high90"]
    return hit / tot, tot


def coverage_ratio():
    rng = random.Random(25)
    hit = 0
    reps = 1000
    Rtrue, boatCount = 1.25, 50
    truth = Rtrue * boatCount
    for _ in range(reps):
        pairs = []
        for _k in range(16):
            boat = 30 + int(rng.random() * 60)
            pairs.append({"boat": boat, "drone": boat * Rtrue + rng.gauss(0, 3)})
        r = E.ratioEstimate(pairs, boatCount, 1)
        hit += r["low90"] <= truth <= r["high90"]
    return hit / reps, reps


def coverage_union():
    rng = random.Random(26)
    hit = 0
    reps = 1000
    for _ in range(reps):
        N, sigma = 10, 2.0
        A, B = [], []
        for k in range(N):
            A.append([k * 25.0, 10.0])
            B.append([k * 25.0 + rng.gauss(0, sigma), 10.0 + rng.gauss(0, sigma)])
        if rng.random() < 0.5:
            A.append([300.0, 10.0])
        if rng.random() < 0.5:
            B.append([340.0, 10.0])
        u = E.unionCount(A, B, {}, None, 10, sigma)
        truth = len(A) + len(B)
        for p in u["probs"]:
            if rng.random() < p:
                truth -= 1
        hit += u["low90"] - 1e-9 <= truth <= u["high90"] + 1e-9
    return hit / reps, reps


print("coverage simulations...", flush=True)
COV = {}
for name, fn, target in [
    ("chapman95", coverage_chapman, 0.95),
    ("grid90", coverage_grid, 0.90),
    ("combine90", coverage_combine, 0.90),
    ("species90", coverage_species, 0.90),
    ("ratio90", coverage_ratio, 0.90),
    ("union90", coverage_union, 0.90),
]:
    rate, n = fn()
    COV[name] = {"rate": rate, "n": n}
    check(abs(rate - target) <= 0.03, f"{name} coverage {rate*100:.1f}% (target {target*100:.0f}%, n={n})")

# fixtures + JS agreement
fix_path = os.path.join(ROOT, "test", "fixtures", "estimate.json")
check(os.path.exists(fix_path), "shared fixtures exist")
if os.path.exists(fix_path):
    F = json.load(open(fix_path))
    m = E.matchDots(F["matchDots"]["a"], F["matchDots"]["b"], F["matchDots"]["r"])
    check(m["pairs"] == F["matchDots"]["pairs"], "fixture matchDots pairs")
    c = E.chapman(F["chapman"]["n1"], F["chapman"]["n2"], F["chapman"]["m"])
    check(near(c["N"], F["chapman"]["N"]) and near(c["low95"], F["chapman"]["low95"], 1e-8), "fixture chapman")
    g = E.gridEstimate(F["grid"]["counts"], F["grid"]["M"])
    check(near(g["N"], F["grid"]["N"]) and near(g["variance"], F["grid"]["variance"], 1e-8), "fixture grid")
    cl = E.combineLog(F["combine"]["estimates"])
    check(near(cl["value"], F["combine"]["value"], 1e-8), "fixture combineLog")
    r = E.ratioEstimate(F["ratio"]["pairs"], F["ratio"]["boatCount"], F["ratio"]["seed"])
    check(near(r["value"], F["ratio"]["value"]) and near(r["low90"], F["ratio"]["low90"], 1e-6), "fixture ratio")
    s = E.speciesMix(F["species"]["named"], F["species"]["total"], F["species"]["seed"])
    check(near(s["species"]["A"]["mean"], F["species"]["meanA"]) and s["species"]["A"]["low90"] == F["species"]["lowA"], "fixture speciesMix")
    u = E.unionCount(F["union"]["A"], F["union"]["B"], F["union"]["transform"], F["union"]["poly"], F["union"]["r"], F["union"]["sigma"])
    check(near(u["expected"], F["union"]["expected"], 1e-8), "fixture unionCount")
    p = E.phaseShift(F["phase"]["A"], F["phase"]["B"], F["phase"]["w"], F["phase"]["h"])
    check(p["dx"] == F["phase"]["dx"] and p["dy"] == F["phase"]["dy"], "fixture phaseShift")
    check(near(E.hfovFromExif(F["hfov"]["f35"]), F["hfov"]["hfov"], 1e-12), "fixture hfov")


# ---- conformal prediction: marginal and per-group coverage on simulated detector errors ----
def _conformal_sim():
    import random, math
    rnd = random.Random(2027)
    def draw(n):
        rows = []
        for _ in range(n):
            g = rnd.choice(["sparse", "dense"]); y = rnd.randint(20, 400) if g == "sparse" else rnd.randint(400, 5000)
            sd = 0.08 if g == "sparse" else 0.25                      # dense flocks: the model is more often wrong
            bias = -0.05 if g == "sparse" else -0.12
            p = max(0, round(y * math.exp(rnd.gauss(bias, sd))))
            rows.append((p, y, g))
        return rows
    hit = hitg = {"sparse": [0, 0], "dense": [0, 0]}
    pooled_hit = 0; total = 0; widths = []
    for rep in range(200):
        cal, new = draw(120), draw(60)
        f = E.conformalFit([r[0] for r in cal], [r[1] for r in cal], 0.1, [r[2] for r in cal])
        for p, y, g in new:
            iv = E.conformalInterval(p, f, g); ok = iv["low"] <= y <= iv["high"]
            hitg[g][0] += ok; hitg[g][1] += 1; total += 1
            ivp = E.conformalInterval(p, f); pooled_hit += ivp["low"] <= y <= ivp["high"]
            widths.append((iv["high"] - iv["low"]) / max(1, p))
    return hitg, pooled_hit / total, sorted(widths)[len(widths) // 2]
_hg, _pool, _w = _conformal_sim()
_cs, _cd = _hg["sparse"][0] / _hg["sparse"][1], _hg["dense"][0] / _hg["dense"][1]
check(0.88 <= _pool <= 0.93, "conformal 90 %: pooled interval covers about 90 % of new photos " + f"{_pool:.3f}")
check(_cs >= 0.88 and _cd >= 0.88, "conformal 90 %: Mondrian covers about 90 % in each density band " + f"sparse {_cs:.3f}, dense {_cd:.3f}")
COV["conformal90_pooled"] = round(_pool, 4); COV["conformal90_sparse"] = round(_cs, 4); COV["conformal90_dense"] = round(_cd, 4)
_f = E.conformalFit([10, 20, 30, 40], [12, 18, 33, 39], 0.2)
check(abs(_f["q"] - 0.16705408466316624) < 1e-12, "conformal matches the JavaScript on a fixed case " + str(_f["q"]))
print("COVERAGE", json.dumps(COV))
if FAIL:
    print(len(FAIL), "failed")
    sys.exit(1)
print("all estimate.py checks passed")
