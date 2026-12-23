"""train_detector.py: teach a real bird detector from the counters' dots, on a laptop.

STATUS: written against DeepForest's documented interface (version 1.4 or later) but NOT run in the workspace
where it was written (no PyTorch there). Run it first on a small dataset and check each printed step.

Setup on the laptop (once):
    python -m venv venv && source venv/bin/activate        # Windows: venv\\Scripts\\activate
    pip install deepforest pandas numpy scipy opencv-python onnx onnxruntime

One training round (after `python ramp.py merge ... && python ramp.py split data`):
    python train_detector.py data --round 1
Later rounds start from the last champion instead of from the public bird model:
    python train_detector.py data --round 2 --init models/champion.pt

What it does, in order:
 1. Cuts every photo into the parts where the counter promised every bird is dotted (whole photo in tiles, or the
    yellow grid squares). Only those parts are used: outside them, an undotted bird would teach "not a bird".
 2. Turns each dot into a small box the size of one bird (from the Size box), because DeepForest learns boxes.
 3. Starts from weecology's public bird model (trained on 250,000 birds) and fine-tunes it on the train split.
 4. On the validation split, picks the confidence cut-off at which the model's total equals the counters' total.
 5. Writes predictions for the frozen test split, for `python ramp.py evaluate data predictions_test.csv`.
 6. Saves the weights, and tries an ONNX export for the phone app (check the export before shipping it).
"""
import argparse, os, json
import numpy as np, pandas as pd, cv2
import ramp

TILE = 800            # px; the photo is cut into squares this size for training and prediction

def crops(data, split):
    """Write training crops and a DeepForest annotations table for one split."""
    ph, pt, rg = ramp.load(data)
    ph = ph[(ph["mode"] == "label") & (ph.split == split)]
    med_px = float(ph.bird_px.dropna().median()) if ph.bird_px.notna().any() else 16.0
    out = f"{data}/crops_{split}"; os.makedirs(out, exist_ok=True); rows = []
    for _, p in ph.iterrows():
        img = cv2.imread(f"{data}/images/{p.image}.jpg")
        if img is None: continue
        s = img.shape[1] / p.width                       # stored jpg pixels per original pixel
        half = 0.5 * (p.bird_px if pd.notna(p.bird_px) and p.bird_px else med_px) * s
        D = pt[pt.image == p.image][["x", "y"]].to_numpy() * s
        for k, r in enumerate(rg[rg.image == p.image].itertuples()):
            x0, y0, w, h = [int(round(v * s)) for v in (r.x, r.y, r.w, r.h)]
            for ty in range(y0, y0 + h, TILE):
                for tx in range(x0, x0 + w, TILE):
                    tw, th = min(TILE, x0 + w - tx), min(TILE, y0 + h - ty)
                    if tw < 32 or th < 32: continue
                    name = f"{p.image}_{k}_{tx}_{ty}.png"; cv2.imwrite(f"{out}/{name}", img[ty:ty + th, tx:tx + tw])
                    inside = D[(D[:, 0] >= tx) & (D[:, 0] < tx + tw) & (D[:, 1] >= ty) & (D[:, 1] < ty + th)]
                    if not len(inside):
                        rows.append(dict(image_path=name, xmin=0, ymin=0, xmax=0, ymax=0, label="Bird"))   # DeepForest's way to say "no birds here"
                    for x, y in inside:
                        rows.append(dict(image_path=name, xmin=max(0, int(x - tx - half)), ymin=max(0, int(y - ty - half)),
                                         xmax=min(tw, int(x - tx + half)), ymax=min(th, int(y - ty + half)), label="Bird"))
    df = pd.DataFrame(rows); df.to_csv(f"{out}/annotations.csv", index=False)
    print(f"{split}: {df.image_path.nunique()} crops, {(df.xmax > 0).sum()} birds")
    return out

def predict(m, data, split, min_score):
    """Predict birds on whole photos of one split; write image,x,y,score in original-photo pixels."""
    ph, _, _ = ramp.load(data); ph = ph[ph.split == split]; rows = []
    for _, p in ph.iterrows():
        path = f"{data}/images/{p.image}.jpg"; img = cv2.imread(path)
        if img is None: continue
        s = img.shape[1] / p.width
        b = m.predict_tile(path=path, patch_size=TILE, patch_overlap=0.15)
        if b is None or not len(b): continue
        b = b[b.score >= min_score]
        for r in b.itertuples():
            rows.append(dict(image=p.image, x=(r.xmin + r.xmax) / 2 / s, y=(r.ymin + r.ymax) / 2 / s, score=r.score))
    df = pd.DataFrame(rows, columns=["image", "x", "y", "score"]); return df

def tune_cutoff(data, preds):
    """Choose the score cut-off where the model's total count equals the counters' total on validation photos."""
    T = ramp.truth_counts(data); ph, _, rg = ramp.load(data)
    T = T.merge(ph.drop_duplicates("photo_key")[["photo_key", "split"]], on="photo_key"); T = T[T.split == "val"]
    truth = T.dots.sum(); best = (1e9, 0.3)
    for c in np.arange(0.05, 0.95, 0.01):
        n = 0
        for _, t in T.iterrows():
            P = preds[(preds.image == t.image) & (preds.score >= c)][["x", "y"]].to_numpy()
            n += int(ramp.inside(P, rg[rg.image == t.image]).sum()) if len(P) else 0
        best = min(best, (abs(n - truth), float(c)))
    print(f"validation: cut-off {best[1]:.2f} makes the model's total match the counters' ({truth} birds) within {best[0]}")
    return best[1]

if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("data"); ap.add_argument("--round", type=int, default=1)
    ap.add_argument("--init", help="weights of the previous champion (.pt)"); ap.add_argument("--epochs", type=int, default=10)
    a = ap.parse_args()
    from deepforest import main
    tr, va = crops(a.data, "train"), crops(a.data, "val")
    m = main.deepforest()
    m.load_model(model_name="weecology/deepforest-bird")          # the general bird model, our starting point
    if a.init:
        import torch; m.model.load_state_dict(torch.load(a.init, map_location="cpu")); print("started from", a.init)
    m.config["train"]["csv_file"] = f"{tr}/annotations.csv"; m.config["train"]["root_dir"] = tr
    m.config["validation"]["csv_file"] = f"{va}/annotations.csv"; m.config["validation"]["root_dir"] = va
    m.config["train"]["epochs"] = a.epochs; m.config["batch_size"] = 4; m.config["score_thresh"] = 0.05
    m.create_trainer(); m.trainer.fit(m)
    os.makedirs("models", exist_ok=True); w = f"models/round{a.round}.pt"
    import torch; torch.save(m.model.state_dict(), w); print("saved", w)
    cut = tune_cutoff(a.data, predict(m, a.data, "val", 0.05))
    test = predict(m, a.data, "test", cut); test.to_csv(f"{a.data}/predictions_test.csv", index=False)
    json.dump(dict(round=a.round, weights=w, cutoff=cut), open(f"models/round{a.round}.json", "w"))
    print(f"next: python ramp.py evaluate {a.data} {a.data}/predictions_test.csv --champion <last champion report>")
    try:   # for the phone: ONNX Runtime Web can run this file offline inside the app
        m.model.eval(); dummy = torch.rand(1, 3, TILE, TILE)
        torch.onnx.export(m.model, [dummy[0]], f"models/round{a.round}.onnx", opset_version=17,
                          input_names=["image"], output_names=["boxes", "scores", "labels"])
        print("ONNX export written; test it with onnxruntime on one crop before putting it in the app")
    except Exception as e:
        print("ONNX export failed (common for detection models); export from torchvision's RetinaNet with fixed input size instead:", e)
