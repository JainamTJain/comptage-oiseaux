"""Species model, trained in the cloud from every phone's named dots (count first, name second).

What it learns from: dots whose species a person named (points.csv species_from = h). Dots renamed by an accepted
suggestion (s) never teach the model, so it cannot learn its own mistakes back.
How it sees a bird: the same features the phone uses (src/engine.js, through backend/species_features.js).
How it is judged: on the frozen test site-days (splits.json), never on photos it trained on. For each species it
picks, on the validation site-days, the confidence above which suggestions are right at least 95% of the time.
When a species may be suggested across photos: at least 200 named training dots from at least 5 photos, and at least
95% precision on 50 or more test dots at that confidence (ramp.py RULES spirit: measured gates, not assumptions).
Output: dist/species_model.json (small: weights for a linear model the phone can run offline) and a report.
Putting it on the phones stays a human decision, as for the detector.

  python backend/train_species.py data [--out dist/species_model.json] [--report backend/state/species_report.json]
"""
import argparse, json, os, subprocess, sys, tempfile
import numpy as np, pandas as pd
from PIL import Image

MIN_TRAIN, MIN_PHOTOS, MIN_TEST, PRECISION = 200, 5, 50, 0.95
HERE = os.path.dirname(os.path.abspath(__file__))

def features(data, photos, points):
    """Feature vector per dot, computed by the phone's own code (node)."""
    tmp = tempfile.mkdtemp(); man, order = [], []
    for _, ph in photos.iterrows():
        pts = points[points.image == ph.image]
        if not len(pts): continue
        p = f"{data}/images/{ph.image}.jpg"
        if not os.path.exists(p): continue
        im = Image.open(p).convert("RGBA"); w, h = im.size; sc = float(ph.scale or 1)   # merged dots are in original pixels
        raw = f"{tmp}/{ph.image}.rgba"; open(raw, "wb").write(im.tobytes())
        bird_px = float(ph.bird_px) / sc if ph.bird_px == ph.bird_px and ph.bird_px else 13.0
        r = max(2.0, 0.444 * bird_px)                                                    # sqrt(area/pi), area = 0.62 px^2
        man.append({"rgba": raw, "w": w, "h": h, "r": r, "pts": [[x / sc, y / sc, None] for x, y in zip(pts.x, pts.y)]})
        order.append(pts.index.values)
    mpath, opath = f"{tmp}/man.json", f"{tmp}/out.json"; json.dump(man, open(mpath, "w"))
    subprocess.run(["node", f"{HERE}/species_features.js", mpath, opath], check=True)
    F = json.load(open(opath)); X = np.full((len(points), len(F[0][0]) if F and F[0] else 48), np.nan)
    for idx, rows in zip(order, F): X[points.index.get_indexer(idx)] = rows
    return X

def softmax_fit(X, y, k, l2=1e-2, iters=400, lr=0.5):
    """Multinomial logistic regression by plain gradient descent, with class weights so rare species count."""
    n, d = X.shape; W = np.zeros((d, k)); b = np.zeros(k); Y = np.eye(k)[y]
    cw = n / (k * np.maximum(1, np.bincount(y, minlength=k))); sw = cw[y][:, None]
    for _ in range(iters):
        Z = X @ W + b; Z -= Z.max(1, keepdims=True); P = np.exp(Z); P /= P.sum(1, keepdims=True)
        G = (P - Y) * sw / n; W -= lr * (X.T @ G + l2 * W); b -= lr * G.sum(0)
    return W, b

def predict(X, W, b):
    Z = X @ W + b; Z -= Z.max(1, keepdims=True); P = np.exp(Z); return P / P.sum(1, keepdims=True)

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("data"); ap.add_argument("--out", default="dist/species_model.json")
    ap.add_argument("--report", default="backend/state/species_report.json"); a = ap.parse_args()
    photos = pd.read_csv(f"{a.data}/photos.csv"); points = pd.read_csv(f"{a.data}/points.csv")
    if "species_from" not in points: points["species_from"] = "h"
    points = points[points.species_from.fillna("h") == "h"].reset_index(drop=True)
    if "split" not in photos or photos.split.isna().all():   # ramp.py split writes it; else read the frozen groups
        S = json.load(open(f"{a.data}/splits.json")) if os.path.exists(f"{a.data}/splits.json") else {"by": "site_day", "groups": {}}
        key = (lambda r: str(r.site)) if S.get("by") == "site" else (lambda r: f"{r.site}|{r.date}")
        photos["split"] = [S["groups"].get(key(r), "train") for _, r in photos.iterrows()]
    points = points.merge(photos[["image", "split"]], on="image", how="inner").reset_index(drop=True)
    report = {"named_dots": int(len(points)), "species": {}, "ready": [], "note": ""}
    if len(points) == 0 or points.species.nunique() < 2:
        report["note"] = "fewer than two named species yet"; json.dump(report, open(a.report, "w"), indent=1); print(report["note"]); return
    X = features(a.data, photos, points); ok = ~np.isnan(X).any(1); points, X = points[ok].reset_index(drop=True), X[ok]
    tr = points.split == "train"; mu, sd = X[tr].mean(0), X[tr].std(0) + 1e-6; Xz = (X - mu) / sd
    cnt = points[tr].groupby("species").agg(n=("x", "size"), photos=("image", "nunique"))
    classes = sorted(cnt.index); idx = {c: i for i, c in enumerate(classes)}
    y = points.species.map(idx).values
    W, b = softmax_fit(Xz[tr.values], y[tr.values], len(classes))
    P = predict(Xz, W, b); pred = P.argmax(1); conf = P.max(1)
    for c in classes:
        i = idx[c]; st = {"train": int(cnt.loc[c, "n"]), "train_photos": int(cnt.loc[c, "photos"])}
        va = (points.split == "val").values; te = (points.split == "test").values
        thr = None   # lowest confidence where validation suggestions of c are right >= 95% of the time
        for t in np.linspace(0.5, 0.99, 50):
            m = va & (pred == i) & (conf >= t)
            if m.sum() >= 10 and (y[m] == i).mean() >= PRECISION: thr = float(t); break
        m = te & (pred == i) & (conf >= (thr or 1.1)); tot = te & (y == i)
        st.update(threshold=thr, test_suggested=int(m.sum()), test_precision=float((y[m] == i).mean()) if m.sum() else None,
                  test_found=float((m & (y == i)).sum() / tot.sum()) if tot.sum() else None, test_named=int(tot.sum()))
        st["ready"] = bool(thr and st["train"] >= MIN_TRAIN and st["train_photos"] >= MIN_PHOTOS and st["test_named"] >= MIN_TEST
                           and st["test_precision"] is not None and st["test_precision"] >= PRECISION)
        report["species"][c] = st
        if st["ready"]: report["ready"].append(c)
    te = (points.split == "test").values
    report["test_accuracy_all"] = float((pred[te] == y[te]).mean()) if te.any() else None
    model = {"version": 1, "dims": "SP_DIMS", "mean": mu.round(5).tolist(), "sd": sd.round(5).tolist(), "classes": classes,
             "W": W.round(5).tolist(), "b": b.round(5).tolist(), "threshold": {c: report["species"][c]["threshold"] for c in classes},
             "ready": report["ready"], "trained_on_named_dots": int(tr.sum())}
    os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True); json.dump(model, open(a.out, "w"))
    json.dump(report, open(a.report, "w"), indent=1)
    print(f"species model: {len(classes)} species, ready to suggest: {report['ready'] or 'none yet'}; test accuracy {report['test_accuracy_all']}")

if __name__ == "__main__": main()
