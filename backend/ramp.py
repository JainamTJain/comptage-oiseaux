"""ramp.py: the back office of the bird counter's labelling ramp.

Runs on any laptop with Python 3.10+ and: pip install numpy pandas scipy
Every step reads and writes plain CSV files, so anyone can open them in Excel.

    python ramp.py merge   phone1.zip phone2.zip ... -o data      # one dataset from every phone's export
    python ramp.py agree   data                                    # how much two dotters disagree on the same photo
    python ramp.py split   data                                    # frozen train / validation / test, by site and day
    python ramp.py evaluate data predictions.csv [--split test]    # score a model honestly
    python ramp.py reconcile data [--pred predictions.csv]         # combine eye, dots and model into one number
    python ramp.py gate    data [--report data/report_test.json]   # are we ready for the next stage? should we stop?
    python ramp.py optimize all data [--plan dist/plan.json]       # grid share plan, double-dot list, cut-off (optimize.py)

Coordinates are always in pixels of the ORIGINAL photo, so photos opened at different sizes line up.
"""
import argparse, csv, hashlib, io, json, math, os, sys, zipfile
from collections import defaultdict
import numpy as np, pandas as pd
from scipy.optimize import linear_sum_assignment

# ---------- rules of thumb, in one place so they are easy to change ----------
RULES = dict(
    min_dots=1000, min_photos=30, min_site_days=5, min_sites=3, min_double=0.10,   # data gate
    max_bias=0.05,              # model may over or under count by at most 5% overall
    stop_px=10, stop_share=0.5,  # stop rule: if more than half the photos show birds under 10 px wide
    test_frac=0.20, val_frac=0.15,
)

# ---------- 1. merge ----------
def merge(zips, out):
    """Read every phone's 'Photos and dots' zip into one folder. A photo saved twice is kept once."""
    os.makedirs(f"{out}/images", exist_ok=True)
    P, D, R = [], [], []
    seen = set(_read(f"{out}/photos.csv").image)   # merging the same zip twice adds nothing
    for zp in zips:
        z = zipfile.ZipFile(zp)
        if "photos.csv" not in z.namelist():
            print(f"skip {zp}: made by an older app version without photos.csv"); continue
        photos = list(csv.DictReader(io.StringIO(z.read("photos.csv").decode("utf-8"))))
        points = list(csv.DictReader(io.StringIO(z.read("points.csv").decode("utf-8"))))
        regions = list(csv.DictReader(io.StringIO(z.read("regions_complete.csv").decode("utf-8"))))
        for p in photos:
            img = p["image"]; data = z.read(img)
            # one id per dotting session: the photo's bytes plus who dotted it and the phone's record name.
            # The same session merged twice collapses; two people dotting the same photo stay two sessions.
            iid = hashlib.sha256(data + p["labeller"].encode() + img.encode()).hexdigest()[:16]
            if iid in seen: continue
            seen.add(iid)
            open(f"{out}/images/{iid}.jpg", "wb").write(data)
            sx = float(p["orig_width"] or p["width"]) / float(p["width"])   # working pixels -> original pixels
            P.append(dict(image=iid, photo_key=p["src_sha256"] or iid, site=p["site"].strip(), date=p["date"],
                          labeller=p["labeller"].strip(), mode=p["mode"], complete=p["complete"],
                          eye=_num(p["eye_count"]), seconds=_num(p["seconds"]), scale=sx,
                          width=int(float(p["orig_width"] or p["width"])), height=int(float(p["orig_height"] or p["height"])),
                          bird_px=_num(p["bird_px"]) * sx if _num(p["bird_px"]) else None, source=os.path.basename(zp)))
            for q in points:
                if q["image"] == img:
                    D.append(dict(image=iid, x=float(q["x"]) * sx, y=float(q["y"]) * sx, species=q["species_code"], t_ms=_num(q.get("t_ms", "")),
                                  species_from=(q.get("species_from") or "h")))   # h: named by a person; s: an accepted suggestion
            for r in regions:
                if r["image"] == img:
                    R.append(dict(image=iid, x=float(r["x"]) * sx, y=float(r["y"]) * sx, w=float(r["w"]) * sx, h=float(r["h"]) * sx))
    _append(f"{out}/photos.csv", P, "image"); _append(f"{out}/points.csv", D, None); _append(f"{out}/regions.csv", R, None)
    ph = _read(f"{out}/photos.csv")
    print(f"dataset: {len(ph)} dotting sessions, {ph.photo_key.nunique()} distinct photos, "
          f"{len(_read(f'{out}/points.csv'))} dots, {(ph['mode'] == 'label').sum()} in labelling mode")

def _num(v):
    try: return float(v)
    except (TypeError, ValueError): return None

COLS = {"photos.csv": ["image", "photo_key", "site", "date", "labeller", "mode", "complete", "eye", "seconds", "scale", "width", "height", "bird_px", "source"],
        "points.csv": ["image", "x", "y", "species", "t_ms"], "regions.csv": ["image", "x", "y", "w", "h"]}
def _append(path, rows, key):
    new = pd.DataFrame(rows, columns=COLS[os.path.basename(path)])      # fixed columns, so an empty week still writes valid files
    if os.path.exists(path):
        old = _read(path); new = pd.concat([old, new], ignore_index=True) if len(old) else new
        if key: new = new.drop_duplicates(key)
    new.to_csv(path, index=False)

def _read(path):
    try: return pd.read_csv(path)
    except (FileNotFoundError, pd.errors.EmptyDataError): return pd.DataFrame(columns=COLS[os.path.basename(path)])
def load(data):
    return _read(f"{data}/photos.csv"), _read(f"{data}/points.csv"), _read(f"{data}/regions.csv")

def inside(xy, rects):
    """True for each point that falls in at least one fully dotted rectangle."""
    ok = np.zeros(len(xy), bool)
    for _, r in rects.iterrows():
        ok |= (xy[:, 0] >= r.x) & (xy[:, 0] <= r.x + r.w) & (xy[:, 1] >= r.y) & (xy[:, 1] <= r.y + r.h)
    return ok

def match(a, b, radius):
    """Pair dots one to one when they are closer than `radius` pixels (Hungarian algorithm). Returns the pairs."""
    if not len(a) or not len(b): return []
    d = np.hypot(a[:, None, 0] - b[None, :, 0], a[:, None, 1] - b[None, :, 1])
    i, j = linear_sum_assignment(np.where(d < radius, d, 1e6))
    return [(p, q) for p, q in zip(i, j) if d[p, q] < radius]

def radius_for(row):
    return max(4.0, 0.5 * row.bird_px) if pd.notna(row.bird_px) and row.bird_px else 8.0 * row.scale

# ---------- 2. agree: two people, same photo ----------
def agree(data):
    """For photos dotted by two people: how far apart are their counts, and which dots only one of them placed."""
    ph, pt, rg = load(data); ph = ph[ph["mode"] == "label"]
    rows, review = [], []
    for key, g in ph.groupby("photo_key"):
        if len(g) < 2: continue
        a, b = g.iloc[0], g.iloc[1]
        both = pd.concat([rg[rg.image == a.image], rg[rg.image == b.image]])
        A = pt[pt.image == a.image][["x", "y"]].to_numpy(); B = pt[pt.image == b.image][["x", "y"]].to_numpy()
        # compare only where BOTH promised every bird was dotted
        A = A[inside(A, rg[rg.image == a.image]) & inside(A, rg[rg.image == b.image])]
        B = B[inside(B, rg[rg.image == a.image]) & inside(B, rg[rg.image == b.image])]
        pairs = match(A, B, radius_for(a)); m = len(pairs)
        n_union = len(A) + len(B) - m
        rows.append(dict(photo_key=key, labeller_a=a.labeller, labeller_b=b.labeller, count_a=len(A), count_b=len(B),
                         agreed=m, only_a=len(A) - m, only_b=len(B) - m, union=n_union,
                         count_gap=abs(len(A) - len(B)) / max(1, (len(A) + len(B)) / 2),
                         miss_a=(len(B) - m) / max(1, n_union), miss_b=(len(A) - m) / max(1, n_union)))
        pa = {p for p, _ in pairs}; pb = {q for _, q in pairs}
        for k, (x, y) in enumerate(A):
            if k not in pa: review.append(dict(photo_key=key, image=a.image, x=round(x, 1), y=round(y, 1), placed_by=a.labeller))
        for k, (x, y) in enumerate(B):
            if k not in pb: review.append(dict(photo_key=key, image=b.image, x=round(x, 1), y=round(y, 1), placed_by=b.labeller))
    if not rows: print("no photo dotted twice yet"); return None
    df = pd.DataFrame(rows); df.to_csv(f"{data}/agreement.csv", index=False)
    pd.DataFrame(review).to_csv(f"{data}/review_disputed_dots.csv", index=False)
    per = pd.concat([df.rename(columns={"labeller_a": "who", "miss_a": "miss"})[["who", "miss"]],
                     df.rename(columns={"labeller_b": "who", "miss_b": "miss"})[["who", "miss"]]]).groupby("who").miss.agg(["mean", "count"])
    s = dict(photos=len(df), median_count_gap=float(df.count_gap.median()), p90_count_gap=float(df.count_gap.quantile(0.9)),
             median_missed_by_one_person=float(pd.concat([df.miss_a, df.miss_b]).median()))
    json.dump(s, open(f"{data}/agreement_summary.json", "w"), indent=1)
    print(f"{len(df)} photos dotted twice. Counts differ by a median of {s['median_count_gap']:.1%} "
          f"(90% of photos under {s['p90_count_gap']:.1%}). One person misses a median {s['median_missed_by_one_person']:.1%} of birds.")
    print("share of birds each person missed:\n" + per.to_string(float_format=lambda v: f"{v:.1%}"))
    print(f"disputed dots to check by zooming in: {len(review)} (review_disputed_dots.csv)")
    return s

def truth_counts(data):
    """Best available count per photo inside its fully dotted area.
    Dotted twice: the union of both people's dots (people mostly MISS birds; they rarely invent them).
    Dotted once: that person's dots."""
    ph, pt, rg = load(data); ph = ph[ph["mode"] == "label"]
    out = []
    for key, g in ph.groupby("photo_key"):
        a = g.iloc[0]; Ra = rg[rg.image == a.image]
        A = pt[pt.image == a.image][["x", "y"]].to_numpy(); A = A[inside(A, Ra)]
        n, gold = len(A), False
        if len(g) > 1:
            b = g.iloc[1]; Rb = rg[rg.image == b.image]
            A2 = A[inside(A, Rb)]; B = pt[pt.image == b.image][["x", "y"]].to_numpy(); B = B[inside(B, Ra) & inside(B, Rb)]
            n, gold = len(A2) + len(B) - len(match(A2, B, radius_for(a))), True
        out.append(dict(photo_key=key, image=a.image, site=a.site, date=a.date, dots=n, gold=gold, eye=a.eye,
                        complete=a.complete, bird_px=a.bird_px))
    return pd.DataFrame(out, columns=["photo_key", "image", "site", "date", "dots", "gold", "eye", "complete", "bird_px"])

# ---------- 3. split: frozen, by site and day ----------
def split(data, by="site_day"):
    """Put whole site-days (or whole sites) into train, validation or test.
    Never photos at random: two photos of the same flock on the same morning look alike, so a model would be
    tested on near copies of its homework. The test list is written once and never changes."""
    ph, _, _ = load(data); path = f"{data}/splits.json"
    S = json.load(open(path)) if os.path.exists(path) else {"by": by, "groups": {}}
    gkey = (lambda r: r.site) if S["by"] == "site" else (lambda r: f"{r.site}|{r.date}")
    new = 0
    for _, r in ph.iterrows():
        k = gkey(r)
        if k in S["groups"]: continue
        h = int(hashlib.sha256(k.encode()).hexdigest()[:8], 16) / 0xFFFFFFFF     # same group -> same answer, on every laptop
        S["groups"][k] = "test" if h < RULES["test_frac"] else "val" if h < RULES["test_frac"] + RULES["val_frac"] else "train"
        new += 1
    json.dump(S, open(path, "w"), indent=1)
    ph["split"] = [S["groups"][gkey(r)] for _, r in ph.iterrows()]
    # every dotting of the same photo follows the photo's first group
    first = ph.groupby("photo_key").split.first(); ph["split"] = ph.photo_key.map(first)
    ph.to_csv(f"{data}/photos.csv", index=False)
    print(f"{new} new {S['by'].replace('_', '-')} groups assigned; photos per split: " + ", ".join(f"{k} {v}" for k, v in ph.drop_duplicates('photo_key').split.value_counts().items()))
    if (ph.split == "test").sum() == 0: print("warning: no test photos yet. Add more site-days before trusting any score.")

# ---------- 4. evaluate ----------
def size_bin(n):
    return "1-50" if n <= 50 else "51-300" if n <= 300 else "301-1000" if n <= 1000 else ">1000"

def evaluate(data, preds_csv, which="test", champion=None, seed=0):
    """Score a model's dots against the counters' dots, only inside fully dotted areas, only on one split.
    predictions.csv: image,x,y   (one row per predicted bird, original-photo pixels, image = name in photos.csv)."""
    ph, pt, rg = load(data); pr = pd.read_csv(preds_csv)
    if "split" not in ph: sys.exit("run split first")
    T = truth_counts(data).merge(ph.drop_duplicates("photo_key")[["photo_key", "split", "scale"]], on="photo_key")
    T = T[T.split == which]
    if T.empty: sys.exit(f"no photos in the {which} split")
    rows = []
    for _, t in T.iterrows():
        R = rg[rg.image == t.image]
        G = pt[pt.image == t.image][["x", "y"]].to_numpy(); G = G[inside(G, R)]
        Pp = pr[pr.image == t.image][["x", "y"]].to_numpy(); Pp = Pp[inside(Pp, R)] if len(Pp) else Pp.reshape(0, 2)
        m = len(match(Pp, G, radius_for(ph[ph.image == t.image].iloc[0])))
        rows.append(dict(photo_key=t.photo_key, group=f"{t.site}|{t.date}", truth=t.dots, model=len(Pp), hit=m,
                         err=(len(Pp) - t.dots) / max(1, t.dots), bin=size_bin(t.dots)))
    E = pd.DataFrame(rows)
    def summary(e):
        return dict(photos=len(e), median_abs_error=float(e.err.abs().median()), p90_abs_error=float(e.err.abs().quantile(0.9)),
                    bias=float(e.model.sum() / max(1, e.truth.sum()) - 1),
                    precision=float(e.hit.sum() / max(1, e.model.sum())), recall=float(e.hit.sum() / max(1, e.truth.sum())))
    rep = dict(split=which, overall=summary(E), by_size={b: summary(e) for b, e in E.groupby("bin")})
    # bootstrap over site-days: how sure are we of the overall error?
    rng = np.random.default_rng(seed); groups = E.group.unique(); boots = []
    for _ in range(1000):
        pick = rng.choice(groups, len(groups)); e = pd.concat([E[E.group == g] for g in pick])
        boots.append(e.err.abs().median())
    rep["overall"]["median_abs_error_90ci"] = [float(np.quantile(boots, 0.05)), float(np.quantile(boots, 0.95))]
    ag = f"{data}/agreement_summary.json"
    if os.path.exists(ag): rep["two_people_disagree_by"] = json.load(open(ag))["median_count_gap"]
    # conformal 90 % intervals: fitted on the validation photos (run evaluate --split val first), one factor per
    # flock-size band (Mondrian), then checked on this split. The interval is what the app will show beside a model count.
    vp = f"{data}/per_photo_val.csv"
    if which != "val" and os.path.exists(vp):
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import estimate as EST
        V = pd.read_csv(vp)
        fit = EST.conformalFit(V.model.tolist(), V.truth.tolist(), 0.1, V.bin.astype(str).tolist())
        cov = [EST.conformalInterval(r.model, fit, str(r.bin)) for r in E.itertuples()]
        inside90 = [c["low"] <= t <= c["high"] for c, t in zip(cov, E.truth)]
        if fit["q"] == float("inf"): fit["q"] = None
        for g in fit["groups"].values():
            if g["q"] == float("inf"): g["q"] = None
        rep["conformal90"] = dict(fit=fit, coverage=float(np.mean(inside90)) if inside90 else None,
                                  median_width=float(np.median([(c["high"] - c["low"]) / max(1, m) for c, m in zip(cov, E.model)])) if cov else None)
    if champion:
        c = json.load(open(champion))["overall"]; o = rep["overall"]
        better = o["median_abs_error"] < c["median_abs_error"] and abs(o["bias"]) <= max(RULES["max_bias"], abs(c["bias"]))
        rep["promote"] = bool(better)
    out = f"{data}/report_{which}.json"; json.dump(rep, open(out, "w"), indent=1); E.to_csv(f"{data}/per_photo_{which}.csv", index=False)
    o = rep["overall"]
    print(f"{which}: {o['photos']} photos. Median count error {o['median_abs_error']:.1%} "
          f"(90% sure it is between {o['median_abs_error_90ci'][0]:.1%} and {o['median_abs_error_90ci'][1]:.1%}); "
          f"overall bias {o['bias']:+.1%}; {o['precision']:.0%} of model dots are birds; finds {o['recall']:.0%} of birds.")
    for b, s in rep["by_size"].items(): print(f"   flocks {b:>9}: {s['photos']:3} photos, median error {s['median_abs_error']:.1%}, bias {s['bias']:+.1%}")
    if "two_people_disagree_by" in rep:
        print(f"   note: the reference is one person's dots, and one person misses some birds. The model's true recall is likely a few points lower "
              f"than shown; check it on the double-dotted test photos as they accumulate.")
    if "conformal90" in rep and rep["conformal90"]["coverage"] is not None:
        c9 = rep["conformal90"]
        if c9["fit"]["q"] is None or c9["fit"]["q"] == float("inf"):
            print(f"   conformal 90 % intervals: not yet, {c9['fit']['n']} validation photos (at least 9 are needed, 20 per flock-size band)")
        else:
            print(f"   conformal 90 % intervals (fitted on validation): cover {c9['coverage']:.0%} of {which} photos, median width {c9['median_width']:.0%} of the count")
    if "promote" in rep: print("promote new model over champion:", rep["promote"])
    print("report:", out); return rep

# ---------- 5. reconcile ----------
def reconcile(data, preds_csv=None):
    """Three counts for one flock: eye (boat notebook), dots (photo, by a person), model (photo, by the computer).
    None is the truth. We measure each one's lean (bias) and wobble (spread) against the double-dotted photos,
    correct the lean, then trust each in proportion to how little it wobbles."""
    T = truth_counts(data); ph, pt, rg = load(data)
    if preds_csv:
        pr = pd.read_csv(preds_csv)
        T["model"] = [int(inside(pr[pr.image == r.image][["x", "y"]].to_numpy(), rg[rg.image == r.image]).sum()) if (pr.image == r.image).any() else np.nan for _, r in T.iterrows()]
    gold = T[T.gold]
    out = {}
    # (a) how the eye relates to the photo: log(dots) = a + b * log(eye). Used to put the old eye-count series on the new ruler.
    ok = T[(T.eye > 0) & (T.dots > 0) & (T.complete == "image")]          # only photos that show the whole flock
    if len(ok) >= 8:
        b, a = np.polyfit(np.log(ok.eye), np.log(ok.dots), 1)
        resid = np.log(ok.dots) - (a + b * np.log(ok.eye))
        out["eye_to_dots"] = dict(a=float(a), b=float(b), photos=len(ok), spread=float(resid.std()),
                                  examples={str(e): round(float(math.exp(a) * e ** b)) for e in (50, 200, 1000, 5000)})
        print(f"eye -> dots: an eye count of 200 matches about {out['eye_to_dots']['examples']['200']} dots, "
              f"1000 matches about {out['eye_to_dots']['examples']['1000']} (from {len(ok)} whole-flock photos)")
    else: print(f"eye -> dots link needs at least 8 whole-flock photos with an eye count; have {len(ok)}")
    # (b) lean and wobble of each method, in log terms, against gold photos
    meth = {}
    ref = gold if len(gold) >= 5 else T          # fall back to single-dotted photos, and say so
    if len(gold) < 5: print(f"only {len(gold)} double-dotted photos; using single-dotted photos as reference for now")
    for name in ["eye", "dots", "model"]:
        if name not in ref: continue
        e = ref[(ref[name] > 0) & (ref.dots > 0)]
        if name == "dots":
            # one person's dots: they lean low by the share of birds one person misses (from the double-dotted photos),
            # and wobble by about the gap between two people
            ag = f"{data}/agreement_summary.json"
            A = json.load(open(ag)) if os.path.exists(ag) else dict(median_missed_by_one_person=0.05, median_count_gap=0.05)
            meth["dots"] = dict(bias=float(math.log(1 - A["median_missed_by_one_person"])), spread=float(max(0.02, A["median_count_gap"])))
            continue
        if len(e) < 5: continue
        if name == "eye": e = e[e.complete == "image"]
        if len(e) < 5: continue
        r = np.log(e[name]) - np.log(e.dots)
        meth[name] = dict(bias=float(r.mean()), spread=float(max(0.02, r.std(ddof=1))), photos=len(e))
    out["methods"] = meth
    for k, v in meth.items(): print(f"   {k:5}: leans {v['bias']:+.1%} (log), wobbles {v['spread']:.1%}" + (f"  ({v['photos']} photos)" if "photos" in v else "  (from two-person agreement)"))
    # (c) one combined number per flock, with a 90% range
    rows = []
    for _, r in T.iterrows():
        num = den = 0.0; used = []
        for name, v in meth.items():
            val = r.get(name)
            if val is None or not (val > 0): continue
            if name == "eye" and r.complete != "image": continue      # eye counted the whole flock, photo only part
            bias, spread = v["bias"], v["spread"]
            if name == "dots" and r.gold: bias, spread = 0.0, spread / 2     # two people's union is already corrected
            w = 1 / spread ** 2; num += w * (math.log(val) - bias); den += w; used.append(name)
        if den:
            mu, sd = num / den, math.sqrt(1 / den)
            rows.append(dict(photo_key=r.photo_key, site=r.site, date=r.date, eye=r.eye, dots=r.dots, model=r.get("model"),
                             combined=round(math.exp(mu)), low90=round(math.exp(mu - 1.645 * sd)), high90=round(math.exp(mu + 1.645 * sd)),
                             used="+".join(used), flag=_flag(r, meth)))
    pd.DataFrame(rows).to_csv(f"{data}/reconciled.csv", index=False); json.dump(out, open(f"{data}/reconcile.json", "w"), indent=1)
    print(f"reconciled.csv: {len(rows)} flocks with a combined count and a 90% range; "
          f"{sum(1 for x in rows if x['flag'])} flagged because the methods disagree far more than usual")
    return out

def _flag(r, meth):
    """Flag a flock when two methods disagree by more than 3 times their usual wobble: look at that photo again."""
    vals = {k: r.get(k) for k in meth if r.get(k) and r.get(k) > 0}
    for a in vals:
        for b in vals:
            if a < b:
                gap = abs(math.log(vals[a]) - meth[a]["bias"] - math.log(vals[b]) + meth[b]["bias"])
                if gap > 3 * math.hypot(meth[a]["spread"], meth[b]["spread"]): return f"{a} vs {b}"
    return ""

# ---------- 6. gates and the stop rule ----------
def gate(data, report=None, github_output=False):
    ph, pt, _ = load(data); lab = ph[ph["mode"] == "label"]; T = truth_counts(data)
    say = lambda ok, text: print(("  PASS  " if ok else "  WAIT  ") + text) or ok
    result = dict(data_ready=False, model_ready=False, stop=False)
    print("Data gate (enough, and varied enough, to train and test fairly):")
    d = [say(T.dots.sum() >= RULES["min_dots"], f"{int(T.dots.sum())} dots inside fully dotted areas (need {RULES['min_dots']})"),
         say(T.photo_key.nunique() >= RULES["min_photos"], f"{T.photo_key.nunique()} photos (need {RULES['min_photos']})"),
         say(lab.groupby(['site', 'date']).ngroups >= RULES["min_site_days"], f"{lab.groupby(['site', 'date']).ngroups} site-days (need {RULES['min_site_days']})"),
         say(lab.site.nunique() >= RULES["min_sites"], f"{lab.site.nunique()} sites (need {RULES['min_sites']})"),
         say(T.gold.mean() >= RULES["min_double"] if len(T) else False, f"{T.gold.mean():.0%} of photos dotted twice (need {RULES['min_double']:.0%})" if len(T) else "no photos")]
    print("Stop rule (can a photo even show these birds?):")
    px = lab.bird_px.dropna()
    if len(px):
        small = (px < RULES["stop_px"]).mean()
        stop = small > RULES["stop_share"]; result["stop"] = bool(stop)
        print(("  STOP  " if stop else "  OK    ") + f"{small:.0%} of photos with a boxed bird show birds under {RULES['stop_px']} px wide "
              f"(stop if over {RULES['stop_share']:.0%}). Median bird width {px.median():.0f} px.")
    else: print("  ?     no bird boxed with Size yet: ask counters to box one bird per photo")
    if report:
        r = json.load(open(report)); o = r["overall"]; gap = r.get("two_people_disagree_by")
        print("Model gate (may the app show the model's dots as a starting point?):")
        m = [say(r["split"] == "test", "scored on the frozen test split"),
             say(gap is not None and o["median_abs_error"] <= gap or o["median_abs_error"] <= 0.10,
                 f"median count error {o['median_abs_error']:.1%} vs two people disagreeing by {gap:.1%}" if gap is not None else f"median count error {o['median_abs_error']:.1%} (need 10% or less)"),
             say(abs(o["bias"]) <= RULES["max_bias"], f"overall bias {o['bias']:+.1%} (need within ±{RULES['max_bias']:.0%})")]
        result["model_ready"] = bool(all(d) and all(m))
        print("Verdict:", "show model dots on half of new photos; keep the other half dotted from scratch" if all(d) and all(m)
              else "keep dotting from scratch, and look at which WAIT line is failing")
    else:
        print("Verdict:", "ready to train a first model" if all(d) else "keep dotting from scratch: more photos, more places")
    result["data_ready"] = bool(all(d))
    if github_output and os.environ.get("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a") as f:
            for k, v in result.items(): f.write(f"{k}={'true' if v else 'false'}\n")
    return result

def status(data, out, report=None):
    """The small file the app shows on its Send screen, and anyone can open in a browser: how far the learning has got."""
    ph, pt, _ = load(data); lab = ph[ph["mode"] == "label"]; T = truth_counts(data)
    import contextlib
    with contextlib.redirect_stdout(io.StringIO()): g = gate(data, report)
    need = []
    if T.dots.sum() < RULES["min_dots"]: need.append((f"{RULES['min_dots']:,} points".replace(",", " "), f"{RULES['min_dots']:,} dots"))
    if T.photo_key.nunique() < RULES["min_photos"]: need.append((f"{RULES['min_photos']} photos", f"{RULES['min_photos']} photos"))
    if lab.groupby(["site", "date"]).ngroups < RULES["min_site_days"]: need.append((f"{RULES['min_site_days']} journées de comptage", f"{RULES['min_site_days']} count days"))
    if lab.site.nunique() < RULES["min_sites"]: need.append((f"{RULES['min_sites']} sites", f"{RULES['min_sites']} sites"))
    if len(T) and T.gold.mean() < RULES["min_double"]: need.append(("une photo sur dix pointée par deux personnes", "one photo in ten dotted by two people"))
    stage = "stop" if g["stop"] else "model_ready" if g["model_ready"] else "training" if g["data_ready"] else "collecting"
    nxt = {"collecting": (("Prochaine étape quand il y aura " + ", ".join(n[0] for n in need) + ".") if need else "", ("Next stage when there are " + ", ".join(n[1] for n in need) + ".") if need else ""),
           "training": ("Assez de points : le modèle est entraîné et vérifié chaque lundi.", "Enough dots: the model is trained and checked every Monday."),
           "model_ready": ("Le modèle compte aussi bien que deux personnes entre elles. Le responsable décide de l'activer.", "The model counts as closely as two people agree. The project lead decides to switch it on."),
           "stop": ("Les oiseaux sont trop petits sur la plupart des photos : rapprochez-vous ou zoomez avant de photographier.", "Birds are too small in most photos: get closer or zoom before taking the photo.")}[stage]
    s = dict(updated=pd.Timestamp.now('UTC').isoformat(timespec="minutes"), stage=stage, dots=int(T.dots.sum()), photos=int(T.photo_key.nunique()),
             site_days=int(lab.groupby(["site", "date"]).ngroups), sites=int(lab.site.nunique()), double_dotted=float(T.gold.mean()) if len(T) else 0.0,
             next=dict(fr=nxt[0], en=nxt[1]))
    if report and os.path.exists(report):
        o = json.load(open(report))["overall"]; s["model"] = dict(median_error=o["median_abs_error"], bias=o["bias"], photos=o["photos"])
    st = os.path.join(os.path.dirname(os.path.abspath(__file__)), "state", "storage.json")   # written by fetch_inbox.py
    if os.path.exists(st): s["storage"] = json.load(open(st))
    json.dump(s, open(out, "w"), ensure_ascii=False, indent=1); print("status:", json.dumps(s, ensure_ascii=False)); return s

if __name__ == "__main__":
    if sys.argv[1:2] == ["optimize"]:          # planning tools live in optimize.py; this only forwards to them
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import optimize; sys.exit(optimize.main(sys.argv[2:]))
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("merge"); s.add_argument("zips", nargs="+"); s.add_argument("-o", "--out", default="data")
    s = sub.add_parser("agree"); s.add_argument("data")
    s = sub.add_parser("split"); s.add_argument("data"); s.add_argument("--by", choices=["site_day", "site"], default="site_day")
    s = sub.add_parser("evaluate"); s.add_argument("data"); s.add_argument("pred"); s.add_argument("--split", default="test"); s.add_argument("--champion")
    s = sub.add_parser("reconcile"); s.add_argument("data"); s.add_argument("--pred")
    s = sub.add_parser("gate"); s.add_argument("data"); s.add_argument("--report"); s.add_argument("--github-output", action="store_true")
    s = sub.add_parser("status"); s.add_argument("data"); s.add_argument("out"); s.add_argument("--report")
    a = ap.parse_args()
    if a.cmd == "merge": merge(a.zips, a.out)
    elif a.cmd == "agree": agree(a.data)
    elif a.cmd == "split": split(a.data, a.by)
    elif a.cmd == "evaluate": evaluate(a.data, a.pred, a.split, a.champion)
    elif a.cmd == "reconcile": reconcile(a.data, a.pred)
    elif a.cmd == "gate": gate(a.data, a.report, a.github_output)
    elif a.cmd == "status": status(a.data, a.out, a.report)
