"""optimize.py: a small, honest optimisation layer for the back office.

Only numpy, scipy and pandas. No paid service, no AI service, no network. Every part works from files the
learning run already has (photos.csv, points.csv, regions.csv, agreement.csv) and falls back to a stated,
conservative default when there is too little data.

    python backend/optimize.py grid   data [--plan dist/plan.json] [--minutes M]       # 1. share of the outline per flock size
    python backend/optimize.py review data [--minutes 60] [--out FILE]                 # 2. which photos a second person dots next
    python backend/optimize.py cutoff data predictions_val.csv [--lam 1]               # 3. detector score cut-off, validation only
    python backend/optimize.py all    data [--plan dist/plan.json] [--pred-val FILE]   # 1 and 2 (and 3 if the file exists)

The same commands work as `python backend/ramp.py optimize ...`. The maths and its limits: docs/optimization.md.
"""
import argparse, json, math, os, sys
import numpy as np, pandas as pd
from scipy.optimize import Bounds, LinearConstraint, least_squares, milp, minimize_scalar

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ramp  # noqa: E402

# ---------- settings in one place ----------
SHARES = (0.10, 0.15, 0.20, 0.30)         # shares the plan may choose from (the app's settings offer 10, 15 and 20 today)
CURRENT = 0.15                            # today's rule: 15% for every big flock
GRID_FROM = 300                           # the app offers the squares above about 300 birds
SIZE_BANDS = [(300, 1000), (1000, 3000), (3000, 10000), (10000, math.inf)]
SIM_SHARES = (0.05, 0.10, 0.15, 0.20, 0.30, 0.50)   # shares simulated on fully dotted photos
MIN_FIT_DOTS = 60                         # a photo needs this many dots to say anything about grid error
MIN_FIT_PHOTOS = 8                        # fewer fully dotted photos than this: use the prior
MIN_APPLY_PHOTOS = 15                     # fewer than this: never tell the app to change shares
# Prior from the 2026 sampling study on 25,259 real bird positions (32 frames, not Djoudj): 64 squares at 15% missed
# by a median of 9% to 14% on flocks of about 800. Median |error| ~ 0.674 CV gives CV ~ 0.16, so a ~ 3.7 with b = c = 1.
PRIOR = dict(a=3.7, b=1.0, c=1.0)
PRIOR_TIME = dict(sec_per_dot=1.0, overhead_sec=60.0)   # assumption until dotting times arrive
DENSITY_EDGES = (0.05, 0.20)              # share of the promised area covered by birds: sparse / medium / dense


def _say(*a):
    print(*a, flush=True)


# ---------- shared helpers ----------
def _load(data):
    ph, pt, rg = ramp.load(data)
    ph = ph[ph["mode"] == "label"].copy()
    pts = {k: g[["x", "y"]].to_numpy(float) for k, g in pt.groupby("image")}
    tms = {k: g["t_ms"].to_numpy(float) for k, g in pt.groupby("image")} if "t_ms" in pt else {}
    rgs = {k: g[["x", "y", "w", "h"]].reset_index(drop=True) for k, g in rg.groupby("image")}
    return ph, pt, pts, rgs, tms


def _inside(P, R):
    if R is None or not len(P): return np.zeros(len(P), bool)
    ok = np.zeros(len(P), bool)
    for x, y, w, h in R[["x", "y", "w", "h"]].to_numpy(float):
        ok |= (P[:, 0] >= x) & (P[:, 0] <= x + w) & (P[:, 1] >= y) & (P[:, 1] <= y + h)
    return ok


def _promised(pts, rgs, image):
    P = pts.get(image, np.zeros((0, 2))); R = rgs.get(image)
    return P[_inside(P, R)], R


def bird_size(row):
    """Bird width in original pixels; the same fallback as ramp.radius_for (half a bird = 8 px x scale)."""
    b = row.get("bird_px")
    return float(b) if pd.notna(b) and b else 16.0 * float(row.get("scale", 1.0) or 1.0)


def density(n, bird_px, R):
    """Share of the promised area covered by birds (n x bird area / area). Known before dotting only roughly."""
    area = float((R.w * R.h).sum()) if R is not None and len(R) else 0.0
    return n * bird_px ** 2 / area if area > 0 else np.nan


def density_band(rho):
    if not np.isfinite(rho): return "unknown"
    return "sparse" if rho < DENSITY_EDGES[0] else "medium" if rho < DENSITY_EDGES[1] else "dense"


def size_band(n):
    for lo, hi in SIZE_BANDS:
        if lo <= n < hi: return f"{lo}-{hi if hi < math.inf else ''}".rstrip("-") + ("+" if hi == math.inf else "")
    return f"<{GRID_FROM}"


def grid_share(R, default=CURRENT):
    """Read the share a ranger used from the saved squares: (square side / spacing)^2."""
    if R is None or len(R) < 4: return default
    q = float(max(R.w.max(), R.h.max()))
    xs = np.unique(np.round(R.x[R.w > 0.99 * q].to_numpy(float), 1))
    d = np.diff(xs); d = d[d > 0.999 * q]
    if not len(d): return default
    f = (q / float(np.median(d))) ** 2
    return float(f) if 0.01 < f < 1 else default


# =====================================================================================
# 1. Grid share per flock size (non-linear least squares + Lagrange / integer allocation)
# =====================================================================================
def simulate_grid(P, zone, rng, shares=SIM_SHARES, reps=120, k=64):
    """Mean squared relative error of 'dots in squares / f' over random grid positions, like the app's makeGrid."""
    x0, y0, w, h = zone; N = len(P); T = math.sqrt(w * h / k)
    reps = int(max(30, min(reps, 3_000_000 // max(N, 1))))
    ox, oy = rng.random(reps) * T, rng.random(reps) * T
    rx = (P[None, :, 0] - x0 + ox[:, None]) % T
    ry = (P[None, :, 1] - y0 + oy[:, None]) % T
    out = []
    for f in shares:
        q = T * math.sqrt(f); n = ((rx < q) & (ry < q)).sum(1)
        out.append(float(np.mean(((n / f - N) / N) ** 2)))
    return np.array(out)


def grid_error_table(ph, pts, rgs, rng):
    """One row per (fully dotted photo, share): N, f, CV^2, density."""
    rows = []
    for key, g in ph.groupby("photo_key"):
        r = g.iloc[0]
        if r.complete == "grid": continue
        P, R = _promised(pts, rgs, r.image)
        if len(P) < MIN_FIT_DOTS: continue
        if r.complete == "zone" and R is not None and len(R) == 1:
            zone = tuple(R.iloc[0][["x", "y", "w", "h"]])          # the outline the ranger drew
        else:
            (x0, y0), (x1, y1) = P.min(0), P.max(0); pad = 0.02 * max(x1 - x0, y1 - y0, 1)
            zone = (x0 - pad, y0 - pad, x1 - x0 + 2 * pad, y1 - y0 + 2 * pad)   # the outline a ranger would draw
        cv2 = simulate_grid(P, zone, rng)
        rho = len(P) * bird_size(r) ** 2 / (zone[2] * zone[3])
        for f, v in zip(SIM_SHARES, cv2):
            rows.append(dict(photo=key, N=len(P), f=f, cv2=max(v, 1e-8), rho=rho))
    return pd.DataFrame(rows, columns=["photo", "N", "f", "cv2", "rho"])


def cv_model(p, f, N):
    """CV^2 of the grid estimate = a u^c N^-b, with u = (1-f)/f.
    Poisson flocks give a = b = c = 1 (binomial sampling). Clumps of m birds raise a to about m + 1.
    Clumps that grow with the flock, or edge effects of the 64 squares, show up as b below 1."""
    u = (1 - np.asarray(f, float)) / np.asarray(f, float)
    return p["a"] * u ** p["c"] * np.asarray(N, float) ** -p["b"]


def fit_cv(tab, fix_b=None):
    """Non-linear fit by Gamma deviance (scipy least_squares). A plain fit on log CV^2 is biased: one photo's
    simulated CV^2 is a noisy number whose noise grows with N, and the log of a noisy number averages too low."""
    y = tab.cv2.to_numpy(float); f = tab.f.to_numpy(float); N = tab.N.to_numpy(float); u = (1 - f) / f
    X = np.column_stack([np.ones_like(u), np.log(u), -np.log(N)]); (la, c0, b0), *_ = np.linalg.lstsq(X, np.log(y), rcond=None)
    def unpack(t):
        return dict(a=math.exp(t[0]), b=1.0 if fix_b is not None else t[1], c=t[2])
    def resid(t):
        r = y / cv_model(unpack(t), f, N)
        return np.sign(r - 1) * np.sqrt(np.maximum(2 * (r - 1 - np.log(r)), 0))
    t0 = [la, float(np.clip(b0, 0.05, 1.45)), float(np.clip(c0, 0.3, 1.9))]
    lo, hi = [-30, 0.0, 0.2], [30, 1.5, 2.0]
    if fix_b is not None: t0[1], lo[1], hi[1] = 1.0, 1.0 - 1e-9, 1.0 + 1e-9
    r = least_squares(resid, t0, bounds=(lo, hi))
    return {k: float(v) for k, v in unpack(r.x).items()}


def fit_grid_model(ph, pts, rgs, rng, boots=100):
    tab = grid_error_table(ph, pts, rgs, rng)
    n = tab.photo.nunique() if len(tab) else 0
    if n < MIN_FIT_PHOTOS:
        return dict(PRIOR, source="prior", n_photos=int(n), boot=[dict(PRIOR)],
                    note=f"only {n} fully dotted photos with {MIN_FIT_DOTS}+ dots (need {MIN_FIT_PHOTOS}); using the prior"), tab
    spread = np.log(tab.drop_duplicates("photo").N).std()
    fix_b = 1.0 if spread < 0.3 else None            # all flocks the same size: the size effect cannot be measured
    fit = fit_cv(tab, fix_b)
    photos = tab.photo.unique(); by = {p: g for p, g in tab.groupby("photo")}; B = []
    for _ in range(boots):
        pick = rng.choice(photos, len(photos)); B.append(fit_cv(pd.concat([by[p] for p in pick]), fix_b))
    bb = np.array([x["b"] for x in B]); cc = np.array([x["c"] for x in B])
    resid = np.log(tab.cv2) - np.log(cv_model(fit, tab.f, tab.N))
    pr = pd.DataFrame(dict(r=resid.groupby(tab.photo).mean(), rho=tab.groupby("photo").rho.first()))
    rho_corr = float(pd.Series(pr.r).corr(np.log(pr.rho), method="spearman")) if len(pr) > 4 else float("nan")
    fit.update(source="data", n_photos=int(n), N_range=[int(tab.N.min()), int(tab.N.max())],
               b_90ci=[float(np.quantile(bb, .05)), float(np.quantile(bb, .95))],
               c_90ci=[float(np.quantile(cc, .05)), float(np.quantile(cc, .95))],
               b_fixed=fix_b is not None, residual_vs_density_spearman=rho_corr, boot=B,
               note="b fixed at 1: flock sizes too alike to measure a size effect" if fix_b is not None else "")
    return fit, tab


def fit_time(ph, pts, tms):
    """Dotting time: seconds = overhead + sec_per_dot x dots. Robust fit on whole sessions, else tap gaps, else prior."""
    s = ph[["image", "seconds"]].copy(); s["dots"] = [len(pts.get(i, ())) for i in s.image]
    s = s[(s.seconds > 0) & (s.dots > 0)]
    if len(s) >= 5 and np.log(s.dots).std() > 0.3:
        d, sec = s.dots.to_numpy(float), s.seconds.to_numpy(float)
        r = least_squares(lambda p: p[0] + p[1] * d - sec, x0=[30.0, 1.0], loss="cauchy", f_scale=20.0, bounds=([0, 0], [np.inf, np.inf]))
        if r.x[1] > 0.1:
            return dict(sec_per_dot=float(r.x[1]), overhead_sec=float(r.x[0]), source="seconds per session (robust Cauchy fit)", sessions=len(s))
    gaps = np.concatenate([np.diff(np.sort(v)) / 1000 for v in tms.values() if len(v) > 1] or [np.zeros(0)])
    gaps = gaps[(gaps > 0) & (gaps < 20)]
    if len(gaps) >= 50:
        spd = float(gaps.mean())
        over = float(np.median(s.seconds - spd * s.dots)) if len(s) else PRIOR_TIME["overhead_sec"]
        return dict(sec_per_dot=spd, overhead_sec=max(0.0, over), source="gaps between taps", taps=int(len(gaps)))
    return dict(PRIOR_TIME, source="prior (no dotting times yet)")


def planning_flocks(ph, pts, rgs):
    """Flock sizes per site-day, from the data: dots for whole flocks, dots / share for grid photos."""
    rows = []
    for key, g in ph.groupby("photo_key"):
        r = g.iloc[0]; P, R = _promised(pts, rgs, r.image)
        f = grid_share(R) if r.complete == "grid" else 1.0
        N = len(P) / f if len(P) else (float(r.eye) if pd.notna(r.eye) else 0.0)
        if N > 0: rows.append(dict(day=f"{r.site}|{r.date}", N=float(N), grid=r.complete == "grid", share_used=f))
    return pd.DataFrame(rows, columns=["day", "N", "grid", "share_used"])


def flock_var(N, f, p):
    """Variance of the grid estimate in birds^2: N^2 CV^2. Zero when everything is dotted."""
    f = np.minimum(np.asarray(f, float), 1.0)
    return np.where(f >= 1, 0.0, np.asarray(N, float) ** 2 * cv_model(p, np.minimum(f, 0.999999), N))


def flock_minutes(N, f, tm):
    return (tm["overhead_sec"] + tm["sec_per_dot"] * np.asarray(f) * np.asarray(N)) / 60.0


def continuous_shares(N, w, p, tm, budget_min, lo=0.03, hi=0.6):
    """Neyman-style allocation: minimise sum w_i Var_i(f_i) subject to total minutes <= budget.
    For each Lagrange multiplier lam, each flock solves a 1-D problem; lam is found by bisection.
    With c = 1 this gives f_i proportional to N_i^((1-b)/2): equal shares when b = 1 (Poisson-like flocks),
    bigger shares for bigger flocks when b < 1."""
    N, w = np.asarray(N, float), np.asarray(w, float); m = tm["sec_per_dot"] * N / 60.0
    base = tm["overhead_sec"] * len(N) / 60.0
    def shares(lam):  # noqa
        return np.array([minimize_scalar(lambda f: wi * flock_var(Ni, f, p) + lam * mi * f, bounds=(lo, hi), method="bounded",
                                         options=dict(xatol=1e-6)).x for Ni, wi, mi in zip(N, w, m)])
    if base + (m * hi).sum() <= budget_min: return np.full(len(N), hi)
    if base + (m * lo).sum() >= budget_min: return np.full(len(N), lo)
    a, b = -12.0, 12.0                                   # bisection on log10(lam)
    for _ in range(60):
        mid = (a + b) / 2; t = base + (m * shares(10 ** mid)).sum()
        a, b = (a, mid) if t < budget_min else (mid, b)
    return shares(10 ** b)


def band_choice(fl, p, tm, shares=SHARES, budget_min=None, max_var=None):
    """Integer programme: one share per size band. Minimise the summed relative variance of each day's total
    under a time budget (or, with max_var, minimise time under an error ceiling). Solved with scipy's milp."""
    bands = sorted(fl.band.unique(), key=lambda s: float(s.split("-")[0].rstrip("+")))
    V = np.array([[(fl.w * flock_var(fl.N, f, p))[fl.band == b].sum() for f in shares] for b in bands])
    M = np.array([[flock_minutes(fl.N, f, tm)[fl.band == b].sum() for f in shares] for b in bands])
    nb, ns = V.shape
    Aeq = np.kron(np.eye(nb), np.ones(ns))
    if max_var is None:
        cons = [LinearConstraint(Aeq, 1, 1), LinearConstraint(M.ravel()[None], -np.inf, budget_min + 1e-9)]; obj = V.ravel()
    else:
        cons = [LinearConstraint(Aeq, 1, 1), LinearConstraint(V.ravel()[None], -np.inf, max_var * (1 + 1e-9))]; obj = M.ravel()
    res = milp(obj, constraints=cons, integrality=np.ones(nb * ns), bounds=Bounds(0, 1))
    if not res.success: return None
    pick = res.x.reshape(nb, ns).argmax(1)
    return dict(zip(bands, [shares[j] for j in pick])), float(V[np.arange(nb), pick].sum()), float(M[np.arange(nb), pick].sum())


def _plan_eval(fl, choice, p, tm):
    f = fl.band.map(choice).fillna(1.0).to_numpy()
    return float((fl.w * flock_var(fl.N, f, p)).sum()), float(flock_minutes(fl.N, f, tm).sum())


def _fmt_n(n):
    return f"{int(n):,}".replace(",", " ")


def plan_grid(data, plan_path=None, minutes=None, seed=0):
    rng = np.random.default_rng(seed)
    ph, pt, pts, rgs, tms = _load(data)
    p, _tab = fit_grid_model(ph, pts, rgs, rng)
    tm = fit_time(ph, pts, tms)
    fl = planning_flocks(ph, pts, rgs)
    totals = fl.groupby("day").N.sum() if len(fl) else pd.Series(dtype=float)
    big = fl[fl.N >= GRID_FROM].copy()
    illustrative = big.empty
    if illustrative:                                    # no big flocks yet: a stated, made-up mix so the maths still runs
        big = pd.DataFrame(dict(day="example", N=[500.0, 1700.0, 5500.0, 20000.0])); totals = pd.Series({"example": big.N.sum()})
    big["band"] = big.N.map(size_band); big["w"] = 1.0 / big.day.map(totals).to_numpy() ** 2
    ndays = big.day.nunique()
    now = {b: CURRENT for b in big.band.unique()}
    v_now, m_now = _plan_eval(big, now, p, tm)
    budget = float(minutes) if minutes else m_now
    best = band_choice(big, p, tm, budget_min=budget)
    if best is None:                                    # budget below the smallest share: take the smallest everywhere
        best = ({b: min(SHARES) for b in now}, *_plan_eval(big, {b: min(SHARES) for b in now}, p, tm))
    choice, v_plan, m_plan = best
    same_err = band_choice(big, p, tm, max_var=v_now)
    f_cont = continuous_shares(big.N, big.w, p, tm, budget)
    v_cont = float((big.w * flock_var(big.N, f_cont, p)).sum())
    # how often does the plan beat 15% everywhere when the curve is re-fitted on resampled photos?
    wins = [_plan_eval(big, choice, q, tm)[0] < _plan_eval(big, now, q, tm)[0] for q in p["boot"]]
    p_better = float(np.mean(wins))
    err = lambda v: math.sqrt(v / ndays)
    by_size = []
    for lo, hi in SIZE_BANDS:
        b = size_band(lo)
        if b in choice: sh, seen = choice[b], True
        else:                                           # no flock of this size yet: borrow the nearest band's share
            near = min(choice, key=lambda k: abs(math.log(float(k.split("-")[0].rstrip("+"))) - math.log(lo))) if choice else None
            sh, seen = (choice[near] if near else CURRENT), False
        by_size.append(dict(min=lo, max=None if hi == math.inf else hi, share=sh, seen_in_data=seen and not illustrative))
    gain = max(0.0, 1 - err(v_plan) / err(v_now)) if v_now > 0 else 0.0
    gain_any = max(0.0, 1 - err(v_cont) / err(v_now)) if v_now > 0 else 0.0
    tradeoff = []                                       # the decision that matters most: one share for all, time vs error
    for sh in SHARES:
        v_s, m_s = _plan_eval(big, {b_: sh for b_ in now}, p, tm)
        tradeoff.append(dict(share=sh, minutes_per_site_day=round(m_s / ndays, 1), day_error=round(err(v_s), 4)))
    apply = bool(p["source"] == "data" and p["n_photos"] >= MIN_APPLY_PHOTOS and not illustrative and p_better >= 0.9 and gain >= 0.05)
    if not apply:
        for r in by_size: r["share"] = CURRENT
    pct = lambda x: f"{x:.1%}"
    pct_fr = lambda x: f"{x * 100:.1f} %".replace(".", ",")
    lines_en = [f"{_fmt_n(r['min'])}{'+' if r['max'] is None else ' to ' + _fmt_n(r['max'])} birds: {r['share']:.0%}" for r in by_size]
    lines_fr = [f"{_fmt_n(r['min'])}{' et plus' if r['max'] is None else ' à ' + _fmt_n(r['max'])} oiseaux : {r['share']:.0%}".replace("%", " %") for r in by_size]
    if apply:
        en = (f"Use a share that depends on the flock size ({'; '.join(lines_en)}). Same dotting time; the typical error of a day's total "
              f"falls from {pct(err(v_now))} to {pct(err(v_plan))} (better in {p_better:.0%} of re-fits).")
        fr = (f"Utilisez une part selon la taille du groupe ({' ; '.join(lines_fr)}). Même temps de pointage ; l'erreur habituelle du total "
              f"d'une journée passe de {pct_fr(err(v_now))} à {pct_fr(err(v_plan))}.")
    else:
        why_en = (f"only {p['n_photos']} fully dotted photos of {MIN_FIT_DOTS}+ birds (need {MIN_APPLY_PHOTOS})" if p["n_photos"] < MIN_APPLY_PHOTOS
                  else "no big flocks recorded yet" if illustrative
                  else f"the best other plan cuts the error by only {gain:.1%} (need 5%)" if gain < 0.05
                  else f"the best other plan wins in only {p_better:.0%} of re-fits (need 90%)")
        why_fr = (f"seulement {p['n_photos']} photos entièrement pointées de {MIN_FIT_DOTS} oiseaux ou plus (il en faut {MIN_APPLY_PHOTOS})" if p["n_photos"] < MIN_APPLY_PHOTOS
                  else "pas encore de grand groupe enregistré" if illustrative
                  else "une autre part ne ferait pas assez mieux")
        en = f"Keep {CURRENT:.0%} for every big flock: {why_en}."
        fr = f"Gardez {CURRENT:.0%} pour tous les grands groupes : {why_fr}.".replace("%", " %")
    t_now = next(t for t in tradeoff if t["share"] == CURRENT)
    alt = [t for t in tradeoff if t["share"] != CURRENT]
    en += (f" At {CURRENT:.0%}, the squares take about {t_now['minutes_per_site_day']:.0f} min of dotting per site-day and a day's total is off by about "
           f"{pct(t_now['day_error'])} (one standard error); " + "; ".join(f"{t['share']:.0%}: {t['minutes_per_site_day']:.0f} min, {pct(t['day_error'])}" for t in alt) + ".")
    fr += (f" À {CURRENT * 100:.0f} %, les carrés demandent environ {t_now['minutes_per_site_day']:.0f} min de pointage par site et par jour, et le total "
           f"d'une journée est juste à {pct_fr(t_now['day_error'])} près (un écart type) ; "
           + " ; ".join(f"{t['share'] * 100:.0f} % : {t['minutes_per_site_day']:.0f} min, {pct_fr(t['day_error'])}" for t in alt) + ".")
    plan = dict(updated=pd.Timestamp.now("UTC").isoformat(timespec="minutes"), apply=apply, grid_share_by_size=by_size,
                fitted={k: (round(v, 4) if isinstance(v, float) else v) for k, v in p.items() if k != "boot"},
                time={k: (round(v, 3) if isinstance(v, float) else v) for k, v in tm.items()},
                n_photos=int(p["n_photos"]), big_flocks=int(len(big)) if not illustrative else 0, days=int(ndays),
                comparison=dict(minutes_now=round(m_now, 1), minutes_plan=round(m_plan, 1), day_error_now=round(err(v_now), 4),
                                day_error_plan=round(err(v_plan), 4), day_error_any_share=round(err(v_cont), 4),
                                minutes_for_same_error=round(same_err[2], 1) if same_err else None, plan_better_in_refits=round(p_better, 3),
                                gain_best_bands=round(gain, 4), gain_any_share_per_flock=round(gain_any, 4),
                                plan_if_applied={k: v for k, v in choice.items()}, illustrative_mix=illustrative),
                tradeoff=tradeoff,
                advice=dict(fr=fr, en=en))
    plan_path = plan_path or f"{data}/plan.json"
    os.makedirs(os.path.dirname(os.path.abspath(plan_path)), exist_ok=True)
    json.dump(plan, open(plan_path, "w"), ensure_ascii=False, indent=1)
    _say("1. Grid share per flock size")
    if p["source"] == "data":
        _say(f"   error curve from {p['n_photos']} fully dotted photos ({p['N_range'][0]} to {p['N_range'][1]} dots): "
             f"CV^2 = {p['a']:.2f} u^{p['c']:.2f} N^-{p['b']:.2f}, u = (1-f)/f   (b 90%: {p['b_90ci'][0]:.2f} to {p['b_90ci'][1]:.2f}; Poisson flocks: 1, 1, 1)")
        _sh = lambda N: math.sqrt(cv_model(p, CURRENT, N))
        _say(f"   at 15%: a flock of 500 is off by about {_sh(500):.1%} (one standard error), 5 000 by {_sh(5000):.1%}, 20 000 by {_sh(20000):.1%}")
        if np.isfinite(p.get("residual_vs_density_spearman", np.nan)):
            _say(f"   leftover error vs density (Spearman): {p['residual_vs_density_spearman']:+.2f}  (near 0: density adds little beyond size)")
    else:
        _say(f"   {p['note']}: CV^2 = {p['a']} x (1-f)/f x 1/N")
    _say(f"   dotting time: {tm['sec_per_dot']:.2f} s per dot + {tm['overhead_sec']:.0f} s per photo ({tm['source']})")
    _say(f"   {'made-up example mix (no big flocks yet)' if illustrative else f'{len(big)} big flocks on {ndays} site-days'}: "
         f"15% everywhere takes {m_now:.0f} min, error of a day's total {err(v_now):.1%}")
    _say("   one share for all big flocks: " + "; ".join(f"{t['share']:.0%} -> {t['minutes_per_site_day']:.0f} min per site-day, day error {t['day_error']:.1%}" for t in tradeoff))
    _say(f"   best one-share-per-band plan for {budget:.0f} min: {choice} -> {err(v_plan):.1%} ({gain:.0%} better); "
         f"best possible share per flock -> {err(v_cont):.1%} ({gain_any:.0%} better)")
    if same_err: _say(f"   same error as today in {same_err[2]:.0f} min with {same_err[0]}")
    _say(f"   plan beats 15% everywhere in {p_better:.0%} of re-fits. Apply: {apply}")
    _say("   " + en); _say(f"   written: {plan_path}")
    return plan


# =====================================================================================
# 2. Which photos to double-dot next (0-1 integer programme with diminishing returns)
# =====================================================================================
WEIGHTS = dict(all=1.0, labeller=1.0, site=1.0, size=1.0, density=1.0)
SPLIT_W = dict(test=1.0, val=0.5, train=0.25)        # gold photos in the test split feed the model gate directly


def gap_noise(data):
    """Miss rate p and its photo-to-photo spread tau^2 from agreement.csv (method of moments), else priors."""
    path = f"{data}/agreement.csv"
    if os.path.exists(path):
        a = pd.read_csv(path)
        if len(a) >= 3:
            m = pd.concat([a.miss_a, a.miss_b]).to_numpy(float); u = pd.concat([a.union, a.union]).to_numpy(float)
            p = float(np.clip(m.mean(), 0.005, 0.5)); tau2 = max(1e-4, float(m.var(ddof=1) - np.mean(p * (1 - p) / np.maximum(u, 1))))
            return p, tau2, f"from {len(a)} double-dotted photos"
    return 0.05, 0.03 ** 2, "prior (5% missed, spread 3 points)"


def photo_info(n, p, tau2):
    """Information one double-dotted photo of n birds gives about the miss rate: 1 / (tau^2 + p(1-p)/n).
    Grows with n, then levels off once photo-to-photo differences dominate. Cost keeps growing with n."""
    return 1.0 / (tau2 + p * (1 - p) / np.maximum(np.asarray(n, float), 1))


def _levels(r):
    return dict(all="all", labeller=r["labeller"], site=r["site"], size=r["size"], density=r["density"], split=r["split"])


def review_value(sel_rows, I0, w):
    """Exact objective: sum over strata of weight x log(1 + new information / information so far)."""
    add = {}
    for r in sel_rows:
        for d, lv in _levels(r).items():
            add[(d, lv)] = add.get((d, lv), 0.0) + r["info"]
    return float(sum(w[k] * math.log1p(v / I0[k]) for k, v in add.items()))


def review_milp(C, I0, w, budget, K=10):
    """max sum_l w_l phi_l(sum_{p in l} info_p x_p)  s.t. sum cost_p x_p <= budget, x binary.
    phi_l(u) = log(1 + u / I0_l) is concave, so a piecewise-linear version with falling slopes is exact enough
    and stays a mixed-integer LINEAR programme (scipy.optimize.milp, HiGHS)."""
    n = len(C)
    if n == 0: return []
    keys = sorted({(d, lv) for r in C for d, lv in _levels(r).items()})
    kidx = {k: i for i, k in enumerate(keys)}
    U = np.zeros(len(keys))
    for r in C:
        for d, lv in _levels(r).items(): U[kidx[(d, lv)]] += r["info"]
    lens, slopes = [], []
    for k, i in kidx.items():
        br = I0[k] * ((1 + U[i] / I0[k]) ** (np.arange(K + 1) / K) - 1)        # equal steps of phi: good fit where it bends
        ln = np.diff(br); lens.append(ln); slopes.append(w[k] * np.diff(np.log1p(br / I0[k])) / np.maximum(ln, 1e-12))
    L = len(keys); nv = n + L * K
    c = np.concatenate([np.zeros(n), -np.concatenate(slopes)])
    A = np.zeros((L + 1, nv))
    for j, r in enumerate(C):
        for d, lv in _levels(r).items(): A[kidx[(d, lv)], j] -= r["info"]
        A[L, j] = r["minutes"]
    for i in range(L): A[i, n + i * K: n + (i + 1) * K] = 1.0
    ub = np.concatenate([np.zeros(L), [budget]])
    res = milp(c, constraints=LinearConstraint(A, -np.inf, ub), integrality=np.concatenate([np.ones(n), np.zeros(L * K)]),
               bounds=Bounds(np.zeros(nv), np.concatenate([np.ones(n), np.concatenate(lens)])))
    return [j for j in range(n) if res.success and res.x[j] > 0.5]


def review(data, minutes=60.0, out=None, tm=None):
    ph, pt, pts, rgs, tms = _load(data)
    out = out or f"{data}/review_double_dot.csv"
    cols = ["rank", "image", "photo_key", "site", "date", "first_labeller", "second_dotter_not", "dots", "minutes", "split", "size_band", "density_band", "why"]
    _say("2. Which photos a second person should dot next")
    if ph.empty:
        pd.DataFrame(columns=cols).to_csv(out, index=False); _say("   no photos yet"); return pd.DataFrame(columns=cols)
    tm = tm or fit_time(ph, pts, tms)
    p, tau2, src = gap_noise(data)
    if "split" not in ph: ph["split"] = "unknown"
    rows, existing = [], []
    for key, g in ph.groupby("photo_key"):
        r = g.iloc[0]; P, R = _promised(pts, rgs, r.image); n = len(P)
        base = dict(photo_key=key, image=r.image, site=r.site, date=r.date, labeller=r.labeller, split=r.split if isinstance(r.split, str) else "unknown",
                    dots=n, size=ramp.size_bin(max(n, 1)), density=density_band(density(n, bird_size(r), R)), info=float(photo_info(n, p, tau2)),
                    minutes=float(flock_minutes(n, 1.0, tm)), complete=r.complete)
        if len(g) >= 2:
            existing.append(base)
            existing.append(dict(base, labeller=g.iloc[1].labeller, _dup=True))   # the second person's level gets the photo too
        elif r.complete != "grid" and n >= 5:   # two people's squares would barely overlap, so grid photos cannot be compared
            rows.append(base)
    prior = float(photo_info(100, p, tau2))      # a level with nothing yet starts as if it had one 100-bird photo
    keys = {(d, lv) for r in rows + existing for d, lv in _levels(r).items()}
    I0 = {k: prior for k in keys}; w = {}
    for r in existing:
        for d, lv in _levels(r).items():
            if r.get("_dup") and d != "labeller": continue
            I0[(d, lv)] += r["info"]
    for d, lv in keys:
        w[(d, lv)] = SPLIT_W.get(lv, 0.5) if d == "split" else WEIGHTS[d]
    pick = review_milp(rows, I0, w, minutes)
    sel = [rows[j] for j in pick]
    # order by marginal value (greedy pass over the chosen set) and say why
    order, left, cur = [], list(sel), []
    while left:
        gains = [review_value(cur + [r], I0, w) - review_value(cur, I0, w) for r in left]
        j = int(np.argmax(gains)); cur.append(left.pop(j)); order.append(cur[-1])
    nd = {k: 0 for k in keys}
    for r in existing:
        for d, lv in _levels(r).items():
            if not (r.get("_dup") and d != "labeller"): nd[(d, lv)] += 1
    out_rows = []
    for i, r in enumerate(order, 1):
        why = [f"{d} {lv}: {nd[(d, lv)]} done" for d, lv in _levels(r).items() if d in ("labeller", "site", "density", "size") and nd[(d, lv)] < 3]
        out_rows.append(dict(rank=i, image=r["image"], photo_key=r["photo_key"], site=r["site"], date=r["date"], first_labeller=r["labeller"],
                             second_dotter_not=r["labeller"], dots=r["dots"], minutes=round(r["minutes"], 2), split=r["split"],
                             size_band=r["size"], density_band=r["density"], why="; ".join(why) or "adds precision to the overall gap"))
    df = pd.DataFrame(out_rows, columns=cols); df.to_csv(out, index=False)
    n_photos, n_double = ph.photo_key.nunique(), len(existing) // 2
    need = max(0, math.ceil(ramp.RULES["min_double"] * n_photos) - n_double)
    _say(f"   miss-rate noise {src}: p = {p:.1%}, photo-to-photo spread {math.sqrt(tau2):.1%}")
    _say(f"   {len(rows)} candidates (single-dotted, outline or whole photo); {n_double} photos already double-dotted; "
         f"{need} more needed for the {ramp.RULES['min_double']:.0%} target")
    _say(f"   chosen for {minutes:.0f} min: {len(df)} photos, {df.minutes.sum():.0f} min, dots {df.dots.min() if len(df) else 0} to {df.dots.max() if len(df) else 0}")
    _say(f"   written: {out}")
    return df


# =====================================================================================
# 3. Detector score cut-off on validation only (1-D search, per-density bands, leave-one-site-day-out)
# =====================================================================================
def _objective(counts, truth, lam):
    """Columns are candidate cut-offs. median |count error| + lam x |overall bias|."""
    e = counts / truth[:, None] - 1
    return np.median(np.abs(e), 0) + lam * np.abs(counts.sum(0) / truth.sum() - 1)


def _best(counts, truth, lam):
    J = _objective(counts, truth, lam); ties = np.flatnonzero(J <= J.min() + 1e-12)
    return int(ties[len(ties) // 2])                    # middle of the flat best stretch: least sensitive to noise


def _bands_at(counts_j, bpx, area):
    rho = counts_j * bpx ** 2 / np.maximum(area, 1e-9)
    return np.array([density_band(r) for r in rho])


def _fit_rules(idx, counts, truth, bpx, area, hits, coarse_j, lam, min_band):
    jg = _best(counts[idx], truth[idx], lam)
    bands = _bands_at(counts[idx, jg], bpx[idx], area[idx]); by = {}
    for b in np.unique(bands):
        sub = idx[bands == b]
        if len(sub) >= min_band: by[str(b)] = _best(counts[sub], truth[sub], lam)
    tot = int(np.argmin(np.abs(counts[idx].sum(0) - truth[idx].sum())))          # train_detector.py's rule today
    cc = counts[idx][:, coarse_j].sum(0); hh = hits[idx].sum(0)
    f1 = 2 * hh / np.maximum(cc + truth[idx].sum(), 1)
    return dict(single=jg, by_band=by, total=tot, f1=int(coarse_j[int(np.argmax(f1))]))


def _apply(rule, kind, i, counts, bpx, area):
    if kind == "by_band":
        b = str(_bands_at(counts[[i], rule["single"]], bpx[[i]], area[[i]])[0])
        return counts[i, rule["by_band"].get(b, rule["single"])]
    return counts[i, rule[kind]]


def _summ(pred, truth, lam):
    e = pred / truth - 1; med = float(np.median(np.abs(e))); bias = float(pred.sum() / truth.sum() - 1)
    return dict(median_abs_error=round(med, 4), bias=round(bias, 4), objective=round(med + lam * abs(bias), 4))


def tune_cutoff(data, preds_csv, lam=1.0, out=None, min_band=5, margin=0.01, n_coarse=16):
    ph, pt, rg = ramp.load(data)
    out = out or f"{data}/cutoff.json"
    _say("3. Detector score cut-off (validation site-days only)")
    if "split" not in ph: sys.exit("run `ramp.py split` first")
    pr = pd.read_csv(preds_csv)
    if "score" not in pr: sys.exit("predictions need a score column (image,x,y,score), e.g. train_detector.predict(m, data, 'val', 0.05)")
    split_of = ph.set_index("image").split.to_dict()
    pr_split = pr.image.map(split_of).fillna("unknown")
    ignored = {k: int(v) for k, v in pr_split[pr_split != "val"].value_counts().items()}
    pr = pr[pr_split == "val"]                          # never look at test (or train) predictions
    T = ramp.truth_counts(data).merge(ph.drop_duplicates("photo_key")[["photo_key", "split", "scale"]], on="photo_key")
    T = T[(T.split == "val") & (T.dots > 0)].reset_index(drop=True)
    res = dict(val_photos=int(len(T)), ignored_predictions_outside_val=ignored, lam=lam)
    if len(T) < 3:
        res.update(status="not enough validation photos (need 3)"); json.dump(res, open(out, "w"), indent=1)
        _say(f"   {res['status']}; ignored predictions outside val: {ignored}"); return res
    ph1 = ph.set_index("image")
    by_img = {k: g for k, g in pr.groupby("image")}
    S, G, truth, bpx, area, groups, radius = [], [], [], [], [], [], []
    for _, t in T.iterrows():
        R = rg[rg.image == t.image]; q = by_img.get(t.image)
        if q is not None and len(q):
            P = q[["x", "y"]].to_numpy(float); keep = _inside(P, R); s = q.score.to_numpy(float)[keep]; P = P[keep]
        else: P, s = np.zeros((0, 2)), np.zeros(0)
        o = np.argsort(s); S.append((s[o], P[o]))
        g = pt[pt.image == t.image][["x", "y"]].to_numpy(float); G.append(g[_inside(g, R)])
        row = ph1.loc[t.image]; truth.append(float(t.dots)); bpx.append(bird_size(row)); area.append(float((R.w * R.h).sum()))
        groups.append(f"{t.site}|{t.date}"); radius.append(ramp.radius_for(row))
    truth, bpx, area, groups = map(np.array, (truth, bpx, area, groups))
    allsc = np.concatenate([s for s, _ in S]) if any(len(s) for s, _ in S) else np.array([0.0])
    C = np.unique(np.concatenate([[0.0], np.quantile(allsc, np.linspace(0, 1, 301))]))
    counts = np.array([[len(s) - np.searchsorted(s, c, "left") for c in C] for s, _ in S], float)
    coarse_j = np.unique(np.searchsorted(C, np.quantile(allsc, np.linspace(0.02, 0.98, n_coarse))))
    hits = np.array([[len(ramp.match(P[s >= C[j]], g, rad)) for j in coarse_j] for (s, P), g, rad in zip(S, G, radius)], float)
    idx = np.arange(len(T))
    full = _fit_rules(idx, counts, truth, bpx, area, hits, coarse_j, lam, min_band)
    ins = {k: _summ(np.array([_apply(full, k, i, counts, bpx, area) for i in idx]), truth, lam) for k in ("single", "by_band", "total", "f1")}
    ug = np.unique(groups)
    loso = None
    if len(ug) >= 4:
        held = {k: np.zeros(len(T)) for k in ("single", "by_band", "total", "f1")}
        for g in ug:
            tr, te = idx[groups != g], idx[groups == g]
            rule = _fit_rules(tr, counts, truth, bpx, area, hits, coarse_j, lam, min_band)
            for k in held:
                for i in te: held[k][i] = _apply(rule, k, i, counts, bpx, area)
        loso = {k: _summ(v, truth, lam) for k, v in held.items()}
    use = "by_band" if loso and full["by_band"] and loso["by_band"]["objective"] < loso["single"]["objective"] - margin else "single"
    jg = full["single"]; m = sum(len(ramp.match(P[s >= C[jg]], g, rad)) for (s, P), g, rad in zip(S, G, radius))
    res.update(status="ok", val_site_days=int(len(ug)), use=use, cutoff=round(float(C[jg]), 4),
               by_band={str(b): round(float(C[j]), 4) for b, j in full["by_band"].items()},
               cutoff_total_match=round(float(C[full["total"]]), 4), cutoff_max_f1=round(float(C[full["f1"]]), 4),
               at_cutoff=dict(precision=round(m / max(1, counts[:, jg].sum()), 4), recall=round(m / max(1, sum(len(g) for g in G)), 4)),
               in_sample=ins, leave_one_site_day_out=loso,
               note="per-band cut-offs are used only if they beat one cut-off by more than "
                    f"{margin:.0%} on held-out site-days; bands are set from the model's own count, known when it runs")
    json.dump(res, open(out, "w"), indent=1)
    _say(f"   {len(T)} validation photos on {len(ug)} site-days; ignored predictions outside val: {ignored or 'none'}")
    _say(f"   cut-off {res['cutoff']} (median |error| + {lam} x |bias|); total-match rule {res['cutoff_total_match']}; best-F1 rule {res['cutoff_max_f1']}")
    _say(f"   per density band: {res['by_band'] or 'too few photos per band'}")
    for name, d in (("in sample", ins), ("leave one site-day out", loso)):
        if d: _say(f"   {name:>22}: " + "; ".join(f"{k} med {v['median_abs_error']:.1%} bias {v['bias']:+.1%}" for k, v in d.items()))
    if not loso: _say("   fewer than 4 validation site-days: per-band cut-offs cannot be checked, so one cut-off is used")
    _say(f"   use: {use}; written: {out}")
    return res


# ---------- command line ----------
def main(argv=None):
    ap = argparse.ArgumentParser(prog="optimize", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("grid"); s.add_argument("data"); s.add_argument("--plan"); s.add_argument("--minutes", type=float)
    s = sub.add_parser("review"); s.add_argument("data"); s.add_argument("--minutes", type=float, default=60.0); s.add_argument("--out")
    s = sub.add_parser("cutoff"); s.add_argument("data"); s.add_argument("pred"); s.add_argument("--lam", type=float, default=1.0); s.add_argument("--out")
    s = sub.add_parser("all"); s.add_argument("data"); s.add_argument("--plan"); s.add_argument("--review-minutes", type=float, default=60.0)
    s.add_argument("--pred-val")
    a = ap.parse_args(argv)
    if a.cmd == "grid": plan_grid(a.data, a.plan, a.minutes)
    elif a.cmd == "review": review(a.data, a.minutes, a.out)
    elif a.cmd == "cutoff": tune_cutoff(a.data, a.pred, a.lam, a.out)
    else:
        plan_grid(a.data, a.plan); review(a.data, a.review_minutes)
        if a.pred_val and os.path.exists(a.pred_val): tune_cutoff(a.data, a.pred_val)
        else: _say("3. Detector score cut-off: skipped (no validation predictions with scores yet)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
