"""Checks for optimize.py on made-up data where the right answer is known.

    python3 backend/test_optimize.py        (from any folder; about 30 to 60 s on 2 cores)

1. Grid error curve: Poisson flocks (a = b = c = 1), clumped flocks with 4 birds per clump (a ~ 5),
   clumps that grow with the flock (b ~ 0.5); dotting speed planted at 1.3 s per dot + 45 s.
   Allocation: the Lagrange solution matches a general-purpose solver; the band MILP matches brute force.
2. Double-dot list: an unseen labeller and an unseen site get picked; grid photos never; the MILP's choice is
   as good as brute force on a small case.
3. Score cut-off: planted score distributions give a known count-unbiased cut-off per density band;
   per-band cut-offs win on held-out site-days only when the bands really differ; test photos are ignored.
"""
import json, math, os, shutil, sys, tempfile, time
from itertools import combinations, product
import numpy as np, pandas as pd
from scipy.optimize import brentq, minimize
from scipy.stats import beta

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import optimize as O  # noqa: E402
import ramp  # noqa: E402

FAIL = []
SEED = int(os.environ.get("OPT_TEST_SEED", "0"))      # try other seeds: OPT_TEST_SEED=1 python3 backend/test_optimize.py
def check(ok, text):
    print(("  PASS  " if ok else "  FAIL  ") + text, flush=True)
    if not ok: FAIL.append(text)


def write(d, photos, points, regions, agreement=None):
    os.makedirs(d, exist_ok=True)
    cols = ramp.COLS["photos.csv"] + ["split"]
    pd.DataFrame(photos).reindex(columns=cols).to_csv(f"{d}/photos.csv", index=False)
    pd.DataFrame(points, columns=ramp.COLS["points.csv"]).to_csv(f"{d}/points.csv", index=False)
    pd.DataFrame(regions, columns=ramp.COLS["regions.csv"]).to_csv(f"{d}/regions.csv", index=False)
    if agreement is not None: pd.DataFrame(agreement).to_csv(f"{d}/agreement.csv", index=False)


def photo_row(i, site="S1", date="2027-01-15", who="A", complete="image", seconds=60.0, bird_px=16.0, split="train", key=None, eye=None):
    return dict(image=f"im{i}", photo_key=key or f"k{i}", site=site, date=date, labeller=who, mode="label", complete=complete,
                eye=eye, seconds=seconds, scale=1.0, width=4000, height=3000, bird_px=bird_px, source="synthetic", split=split)


ZONE = (200.0, 200.0, 2600.0, 2600.0)      # a square outline: 8 x 8 grid cells tile it exactly, so no edge effects


def flock(rng, N, kind, m=4.0):
    """Bird positions inside ZONE (wrapped at the edges). kind: poisson | clumps (Neyman-Scott, Poisson(m) birds per
    clump) | growing (0.5 sqrt(N) clumps, so clumps hold about 2 sqrt(N) birds)."""
    W = ZONE[2]
    if kind == "poisson": P = rng.uniform(0, W, (N, 2))
    else:
        K = max(2, int(round(N / m))) if kind == "clumps" else max(2, int(round(0.5 * math.sqrt(N))))
        par = rng.uniform(0, W, (K, 2)); size = rng.multinomial(N, np.ones(K) / K)     # parents, then offspring
        P = np.vstack([par[k] + rng.normal(0, 2.0, (s, 2)) for k, s in enumerate(size) if s]) % W
    return P + ZONE[0]


def theory_cv2(kind, N, f=0.15):
    """Expected CV^2 of 'dots in squares / f' when clumps are much smaller than a square: (1-f)/f x E[s^2]/E[s] / N."""
    u = (1 - f) / f
    if kind == "poisson": return u / N
    if kind == "clumps": return u * 5.0 / N                       # m + 1
    K = max(2, round(0.5 * math.sqrt(N))); return u * (N / K + 1 - 1 / K) / N


# ------------------------------------------------------------------------------------------------
def test_grid(root):
    print("\n1. Grid share per flock size")
    rng = np.random.default_rng(11 + SEED)
    sizes = np.exp(rng.uniform(np.log(150), np.log(3000), 60)).astype(int)
    fits = {}
    for kind in ("poisson", "clumps", "growing", "padded"):
        ph, pt, rg = [], [], []
        for i, N in enumerate(sizes):
            if kind == "padded":     # uniform birds in a 4:3 box, outline drawn 2% wider: the 64 squares meet the edges unevenly
                P = rng.uniform([200, 200], [3800, 2800], (int(N), 2)); ph.append(photo_row(i))
                rg.append(dict(image=f"im{i}", x=0, y=0, w=4000, h=3000))
            else:
                P = flock(rng, int(N), kind); ph.append(photo_row(i, complete="zone"))
                rg.append(dict(image=f"im{i}", x=ZONE[0], y=ZONE[1], w=ZONE[2], h=ZONE[3]))
            pt += [dict(image=f"im{i}", x=x, y=y, species="X", t_ms=None) for x, y in P]
        d = f"{root}/grid_{kind}"; write(d, ph, pt, rg)
        ph_, _pt, pts, rgs, _tms = O._load(d)
        fit, _ = O.fit_grid_model(ph_, pts, rgs, np.random.default_rng(0 + SEED), boots=40)
        fits[kind] = fit
        cv = lambda N: math.sqrt(O.cv_model(fit, 0.15, N))
        th = (lambda N: math.sqrt(theory_cv2(kind, N))) if kind != "padded" else (lambda N: float("nan"))
        print(f"   {kind:8}: a {fit['a']:.2f}  b {fit['b']:.2f} (90%: {fit['b_90ci'][0]:.2f} to {fit['b_90ci'][1]:.2f})  c {fit['c']:.2f};  "
              f"15% grid off by: N=300 {cv(300):.1%} [theory {th(300):.1%}], N=3000 {cv(3000):.1%} [theory {th(3000):.1%}]")
    close = lambda kind, N, tol: abs(math.sqrt(O.cv_model(fits[kind], 0.15, N) / theory_cv2(kind, N)) - 1) < tol
    P, C, G, E = fits["poisson"], fits["clumps"], fits["growing"], fits["padded"]
    check(0.8 <= P["b"] <= 1.2 and 0.9 <= P["c"] <= 1.1, "Poisson flocks: b and c near 1 (binomial sampling)")
    check(close("poisson", 300, 0.15) and close("poisson", 3000, 0.15), "Poisson flocks: predicted error within 15% of theory at 300 and 3000 birds")
    check(0.8 <= C["b"] <= 1.2 and close("clumps", 300, 0.15) and close("clumps", 3000, 0.15), "clumps of Poisson(4): b near 1, error within 15% of theory (CV^2 = 5 (1-f)/f / N)")
    check(0.35 <= G["b"] <= 0.75 and G["b_90ci"][1] < 0.9 and close("growing", 300, 0.2) and close("growing", 3000, 0.2),
          "clumps that grow with the flock: b near 0.5 (90% range excludes 1), error within 20% of theory (few clumps per photo: noisy)")
    check(E["b_90ci"][1] < 0.97, f"edge effects of the squares on a padded outline: b below 1 ({E['b']:.2f}), so big flocks fare worse than Poisson")

    # dotting time: planted 45 s + 1.3 s per dot, with 10% messy sessions (phone left open)
    ph, pt = [], []
    for i in range(40):
        n = int(rng.integers(20, 600)); sec = 45 + 1.3 * n + rng.normal(0, 10) + (rng.uniform(300, 900) if rng.random() < 0.1 else 0)
        ph.append(photo_row(i, seconds=sec)); pt += [dict(image=f"im{i}", x=0, y=0, species="X", t_ms=None)] * n
    tm = O.fit_time(pd.DataFrame(ph), {f"im{i}": np.zeros((sum(1 for q in pt if q['image'] == f'im{i}'), 2)) for i in range(40)}, {})
    print(f"   dotting time: {tm['sec_per_dot']:.2f} s per dot + {tm['overhead_sec']:.0f} s  [planted 1.30 + 45, 10% messy sessions]")
    check(1.2 <= tm["sec_per_dot"] <= 1.4 and 30 <= tm["overhead_sec"] <= 60, "dotting speed recovered despite outliers")
    taps = {f"im{i}": np.cumsum(rng.gamma(4, 0.25, 200)) * 1000 for i in range(5)}   # mean gap 1.0 s
    tm2 = O.fit_time(pd.DataFrame([photo_row(i, seconds=60) for i in range(5)]), {f"im{i}": np.zeros((200, 2)) for i in range(5)}, taps)
    check(abs(tm2["sec_per_dot"] - 1.0) < 0.05 and tm2["source"] == "gaps between taps", f"tap gaps fallback: {tm2['sec_per_dot']:.2f} s per dot [planted 1.00]")

    # allocation: Lagrange bisection vs a general solver (SLSQP), on a planted curve with a floor
    p = dict(a=2.0, b=0.5, c=1.0); tmp = dict(sec_per_dot=1.0, overhead_sec=30.0)
    N = np.array([400, 800, 1500, 3000, 6000, 12000, 25000], float); w = np.ones_like(N) / N.sum() ** 2
    budget = O.flock_minutes(N, 0.15, tmp).sum()
    f_l = O.continuous_shares(N, w, p, tmp, budget)
    obj = lambda f: float((w * O.flock_var(N, f, p)).sum())
    r = minimize(obj, np.full(len(N), 0.15), method="SLSQP", bounds=[(0.03, 0.6)] * len(N),
                 constraints=[dict(type="ineq", fun=lambda f: budget - O.flock_minutes(N, f, tmp).sum())], options=dict(ftol=1e-14, maxiter=500))
    print("   Lagrange shares:", np.round(f_l, 3), " SLSQP:", np.round(r.x, 3))
    check(abs(obj(f_l) - r.fun) / r.fun < 0.005 and np.max(np.abs(f_l - r.x)) < 0.01, "Lagrange allocation equals the general solver")
    ratio = np.polyfit(np.log(N), np.log(f_l), 1)[0]
    check(np.all(np.diff(f_l) > 0) and abs(ratio - 0.25) < 0.02, f"bigger flocks get bigger shares: f grows as N^{ratio:.3f} [theory (1-b)/2 = 0.25]")
    p1 = dict(a=1.0, b=1.0, c=1.0)
    f_1 = O.continuous_shares(N, w, p1, tmp, budget)
    check(np.ptp(f_1) < 0.005 and abs(f_1.mean() - 0.15) < 0.005, f"Poisson flocks, no floor: equal shares ({f_1.mean():.3f} each), as Neyman allocation predicts")
    # band MILP vs brute force over every combination of shares
    fl = pd.DataFrame(dict(N=N, w=w)); fl["band"] = fl.N.map(O.size_band)
    choice, v, m = O.band_choice(fl, p, tmp, budget_min=budget)
    bands = sorted(fl.band.unique(), key=lambda s: float(s.split("-")[0].rstrip("+"))); best = (math.inf, None)
    for combo in product(O.SHARES, repeat=len(bands)):
        ch = dict(zip(bands, combo)); vv, mm = O._plan_eval(fl, ch, p, tmp)
        if mm <= budget + 1e-9 and vv < best[0]: best = (vv, ch)
    print(f"   band MILP: {choice}  brute force: {best[1]}")
    check(abs(v - best[0]) <= 1e-12 + 1e-9 * best[0], "band MILP finds the brute-force optimum")

    # end to end on the 'growing clumps' photos spread over 3 site-days, each with one big grid photo
    # (the share used, 15%, must be read back from the saved squares)
    d = f"{root}/grid_growing"; ph = pd.read_csv(f"{d}/photos.csv"); pt = pd.read_csv(f"{d}/points.csv"); rg = pd.read_csv(f"{d}/regions.csv")
    ph["date"] = [f"2027-01-{15 + i % 3}" for i in range(len(ph))]
    extra_ph, extra_pt, extra_rg = [], [], []
    for j, NN in enumerate((6000, 9000, 14000)):
        i = 100 + j; Pb = flock(rng, NN, "growing"); z = ZONE; T = math.sqrt(z[2] * z[3] / 64); q = T * math.sqrt(0.15); ox, oy = rng.uniform(0, T, 2)
        sq = []
        for y in np.arange(z[1] - oy, z[1] + z[3], T):
            for x in np.arange(z[0] - ox, z[0] + z[2], T):
                x0, y0, x1, y1 = max(x, z[0]), max(y, z[1]), min(x + q, z[0] + z[2]), min(y + q, z[1] + z[3])
                if x1 > x0 and y1 > y0: sq.append((x0, y0, x1 - x0, y1 - y0))
        inn = O._inside(Pb, pd.DataFrame(sq, columns=["x", "y", "w", "h"]))
        extra_ph.append(photo_row(i, complete="grid", date=f"2027-01-{15 + j}"))
        extra_pt += [dict(image=f"im{i}", x=x, y=y, species="X", t_ms=None) for x, y in Pb[inn]]
        extra_rg += [dict(image=f"im{i}", x=a_, y=b_, w=c_, h=e_) for a_, b_, c_, e_ in sq]
    write(d, pd.concat([ph, pd.DataFrame(extra_ph)]).to_dict("records"), pd.concat([pt, pd.DataFrame(extra_pt)]).to_dict("records"),
          pd.concat([rg, pd.DataFrame(extra_rg)]).to_dict("records"))
    plan = O.plan_grid(d, f"{d}/plan.json")
    c = plan["comparison"]; tr = plan["tradeoff"]
    check(abs(O.grid_share(pd.DataFrame([r for r in extra_rg if r["image"] == "im100"])) - 0.15) < 0.005, "grid share read back from saved squares (15%)")
    # theory for the planted curve: with b ~ 0.6, the best per-flock shares grow only as N^0.2, and near the optimum error
    # changes only to second order, so the gain is a few percent at most
    check(c["gain_best_bands"] < 0.05 and c["gain_any_share_per_flock"] < 0.10 and not plan["apply"] and all(r["share"] == 0.15 for r in plan["grid_share_by_size"]),
          f"size-dependent shares gain little (bands {c['gain_best_bands']:.1%}, any share per flock {c['gain_any_share_per_flock']:.1%}), so the plan keeps 15% and says why")
    ratio = tr[0]["day_error"] / tr[-1]["day_error"]; expect = math.sqrt(O.cv_model(plan["fitted"], 0.10, 1000) / O.cv_model(plan["fitted"], 0.30, 1000))
    check(all(a_["minutes_per_site_day"] < b_["minutes_per_site_day"] and a_["day_error"] > b_["day_error"] for a_, b_ in zip(tr, tr[1:])) and abs(ratio / expect - 1) < 0.01,
          f"time vs error table: 10% -> 30% costs {tr[-1]['minutes_per_site_day'] / tr[0]['minutes_per_site_day']:.1f}x the minutes, error falls {ratio:.2f}x [curve says {expect:.2f}x]")
    # graceful with no data
    e = f"{root}/empty"; write(e, [], [], [])
    pe = O.plan_grid(e, f"{e}/plan.json")
    check(not pe["apply"] and all(r["share"] == 0.15 for r in pe["grid_share_by_size"]) and pe["fitted"]["source"] == "prior",
          "no data: plan keeps 15% and says it is using the prior")


# ------------------------------------------------------------------------------------------------
def review_data(root, rng, n_extra=30):
    ph, pt, rg, ag = [], [], [], []
    def add(i, who, site, n, complete="image", key=None, split="train", date="2027-01-15"):
        ph.append(photo_row(i, site=site, who=who, complete=complete, key=key, split=split, date=date, seconds=30 + 1.0 * n))
        P = rng.uniform([0, 0], [4000, 3000], (n, 2))
        pt.extend(dict(image=f"im{i}", x=x, y=y, species="X", t_ms=None) for x, y in P)
        rg.append(dict(image=f"im{i}", x=0, y=0, w=4000, h=3000) if complete != "grid" else dict(image=f"im{i}", x=0, y=0, w=300, h=300))
    i = 0
    for k in range(6):                      # already double-dotted: A and B, site S1
        n = int(rng.integers(80, 300))
        add(i, "A", "S1", n, key=f"g{k}"); i += 1; add(i, "B", "S1", n, key=f"g{k}"); i += 1
        ag.append(dict(photo_key=f"g{k}", labeller_a="A", labeller_b="B", count_a=n, count_b=n, agreed=n, only_a=0, only_b=0,
                       union=n, count_gap=0.06, miss_a=0.04 + 0.02 * rng.random(), miss_b=0.06 + 0.02 * rng.random()))
    specs = [("A", "S1")] * 10 + [("B", "S1")] * 10 + [("C", "S1")] * 5 + [("A", "S2")] * 5
    for who, site in specs[:n_extra]:
        add(i, who, site, int(np.exp(rng.uniform(np.log(30), np.log(3000)))), split=rng.choice(["train", "val", "test"])); i += 1
    for _ in range(4):                       # grid photos: never candidates
        add(i, "C", "S2", 500, complete="grid"); i += 1
    return ph, pt, rg, ag


def test_review(root):
    print("\n2. Which photos to double-dot next")
    rng = np.random.default_rng(5 + SEED)
    d = f"{root}/review"; write(d, *review_data(root, rng))
    df = O.review(d, minutes=25)
    print(df[["rank", "first_labeller", "site", "dots", "minutes", "why"]].to_string(index=False))
    ph = pd.read_csv(f"{d}/photos.csv").set_index("image")
    check(len(df) > 0 and df.minutes.sum() <= 25 + 0.005 * len(df), f"{len(df)} photos chosen within the 25-minute budget ({df.minutes.sum():.1f} min)")
    check((df.first_labeller == "C").any() and (df.site == "S2").any(), "picks a photo by labeller C (none double-dotted) and one at site S2 (none)")
    check(not ph.loc[df.image, "complete"].eq("grid").any(), "never picks a grid photo (two people's squares would not overlap)")
    check(df.dots.max() < 2000, f"prefers moderate flocks: largest chosen {df.dots.max()} dots (information levels off, time does not)")
    # optimality against brute force on a small case
    d2 = f"{root}/review_small"; write(d2, *review_data(root, np.random.default_rng(9 + SEED), n_extra=14))
    ph2, pt2, pts2, rgs2, tms2 = O._load(d2)
    _ = O.review(d2, minutes=12)
    # rebuild the same candidate set and value function used inside review()
    p, tau2, _s = O.gap_noise(d2); tm = O.fit_time(ph2, pts2, tms2)
    C, ex = [], []
    for key, g in ph2.groupby("photo_key"):
        r = g.iloc[0]; P, R = O._promised(pts2, rgs2, r.image); n = len(P)
        b = dict(photo_key=key, image=r.image, site=r.site, labeller=r.labeller, split=r.split, size=ramp.size_bin(max(n, 1)),
                 density=O.density_band(O.density(n, O.bird_size(r), R)), info=float(O.photo_info(n, p, tau2)), minutes=float(O.flock_minutes(n, 1.0, tm)))
        if len(g) >= 2: ex += [b, dict(b, labeller=g.iloc[1].labeller, _dup=True)]
        elif r.complete != "grid" and n >= 5: C.append(b)
    keys = {(dd, lv) for r in C + ex for dd, lv in O._levels(r).items()}; prior = float(O.photo_info(100, p, tau2))
    I0 = {k: prior for k in keys}
    for r in ex:
        for dd, lv in O._levels(r).items():
            if not (r.get("_dup") and dd != "labeller"): I0[(dd, lv)] += r["info"]
    w = {(dd, lv): (O.SPLIT_W.get(lv, 0.5) if dd == "split" else O.WEIGHTS[dd]) for dd, lv in keys}
    pick = O.review_milp(C, I0, w, 12)
    v_milp = O.review_value([C[j] for j in pick], I0, w)
    best = 0.0
    for k in range(len(C) + 1):
        for S in combinations(range(len(C)), k):
            if sum(C[j]["minutes"] for j in S) <= 12: best = max(best, O.review_value([C[j] for j in S], I0, w))
    print(f"   {len(C)} candidates: MILP value {v_milp:.4f}, brute force best {best:.4f} (of {2 ** len(C)} subsets)")
    check(v_milp >= 0.99 * best, "MILP with a piecewise-linear log is within 1% of the brute-force optimum")
    e = f"{root}/empty"; dfe = O.review(e, 30)
    check(len(dfe) == 0 and os.path.exists(f"{e}/review_double_dot.csv"), "no data: writes an empty list with headers")


# ------------------------------------------------------------------------------------------------
FP_RATE = 0.3
def cutoff_data(d, rng, dense_shift):
    """Val site-days with sparse and dense photos; birds' scores Beta(6,2) when sparse, Beta(6-3s, 2+1s) when dense.
    Extra dots: 0.3 x N, scores Beta(1.5, 5). Test site-days carry nonsense predictions that must be ignored."""
    ph, pt, rg, pr = [], [], [], []
    i = 0
    for g in range(14):
        split = "test" if g >= 12 else "val"
        for kind in ("sparse", "sparse", "dense", "dense"):
            N = int(rng.integers(90, 140)) if kind == "sparse" else int(rng.integers(160, 220))
            zone = (500, 500, 3000, 2000) if kind == "sparse" else (1000, 1000, 400, 300)
            B = rng.uniform([zone[0], zone[1]], [zone[0] + zone[2], zone[1] + zone[3]], (N, 2))
            ph.append(photo_row(i, site=f"site{g % 5}", date=f"2027-01-{10 + g:02d}", complete="zone", split=split, bird_px=16))
            pt += [dict(image=f"im{i}", x=x, y=y, species="X", t_ms=None) for x, y in B]
            rg.append(dict(image=f"im{i}", x=zone[0], y=zone[1], w=zone[2], h=zone[3]))
            a, b = (6.0, 2.0) if kind == "sparse" else (6.0 - 3 * dense_shift, 2.0 + dense_shift)
            s_t = rng.beta(a, b, N); nf = rng.poisson(FP_RATE * N)
            F = rng.uniform([zone[0], zone[1]], [zone[0] + zone[2], zone[1] + zone[3]], (nf, 2)); s_f = rng.beta(1.5, 5, nf)
            if split == "test": s_t, s_f = np.ones(N), np.ones(nf)          # would wreck the cut-off if it were used
            pr += [dict(image=f"im{i}", x=x + rng.normal(0, 1), y=y + rng.normal(0, 1), score=s) for (x, y), s in zip(B, s_t)]
            pr += [dict(image=f"im{i}", x=x, y=y, score=s) for (x, y), s in zip(F, s_f)]
            i += 1
    write(d, ph, pt, rg); pd.DataFrame(pr).to_csv(f"{d}/predictions_val.csv", index=False)
    def unbiased(a, b):          # N x P(score_bird >= c) + 0.3 N x P(score_extra >= c) = N
        return brentq(lambda c: beta.sf(c, a, b) + FP_RATE * beta.sf(c, 1.5, 5) - 1, 1e-6, 1 - 1e-6)
    return unbiased(6, 2), unbiased(6 - 3 * dense_shift, 2 + dense_shift)


def test_cutoff(root):
    print("\n3. Detector score cut-off")
    rng = np.random.default_rng(3 + SEED)
    d = f"{root}/cut_bands"; c_sp, c_de = cutoff_data(d, rng, dense_shift=1.0)
    r = O.tune_cutoff(d, f"{d}/predictions_val.csv")
    print(f"   planted unbiased cut-offs: sparse {c_sp:.3f}, dense {c_de:.3f}; found {r['by_band']}")
    check(r["val_photos"] == 48 and r["ignored_predictions_outside_val"].get("test", 0) > 0, f"only the 48 validation photos used; test predictions ignored ({r['ignored_predictions_outside_val']})")
    check(abs(r["by_band"].get("sparse", 9) - c_sp) < 0.05 and abs(r["by_band"].get("dense", 9) - c_de) < 0.06, "per-band cut-offs land on the planted unbiased cut-offs")
    L = r["leave_one_site_day_out"]
    check(r["use"] == "by_band" and L["by_band"]["objective"] < L["single"]["objective"], f"bands really differ: per-band wins on held-out site-days "
          f"({L['by_band']['median_abs_error']:.1%} vs {L['single']['median_abs_error']:.1%} median error)")
    check(L["by_band"]["objective"] <= L["f1"]["objective"], f"count-based cut-off beats best-F1 cut-off on count error ({L['by_band']['median_abs_error']:.1%} vs {L['f1']['median_abs_error']:.1%}, bias {L['f1']['bias']:+.1%})")
    d2 = f"{root}/cut_same"; c_sp2, _ = cutoff_data(d2, np.random.default_rng(4 + SEED), dense_shift=0.0)
    r2 = O.tune_cutoff(d2, f"{d2}/predictions_val.csv")
    print(f"   control (no real band difference): planted {c_sp2:.3f}, one cut-off {r2['cutoff']}, bands {r2['by_band']}, use {r2['use']}")
    check(r2["use"] == "single", "no real band difference: the overfitting guard keeps one cut-off")
    check(abs(r2["cutoff"] - c_sp2) < 0.04, "single cut-off lands on the planted unbiased cut-off")
    # too little validation data
    d3 = f"{root}/cut_tiny"; ph = pd.read_csv(f"{d2}/photos.csv"); ph.loc[ph.index >= 2, "split"] = "train"
    shutil.copytree(d2, d3); ph.to_csv(f"{d3}/photos.csv", index=False)
    r3 = O.tune_cutoff(d3, f"{d3}/predictions_val.csv")
    check(r3["status"].startswith("not enough"), "fewer than 3 validation photos: says so and picks nothing")


if __name__ == "__main__":
    t0 = time.time(); root = tempfile.mkdtemp(prefix="opt_test_")
    try:
        test_grid(root); test_review(root); test_cutoff(root)
    finally:
        shutil.rmtree(root, ignore_errors=True)
    print(f"\n{'ALL PASSED' if not FAIL else f'{len(FAIL)} FAILED'} in {time.time() - t0:.0f} s")
    sys.exit(1 if FAIL else 0)
