"""Rehearsal of the species model on made-up photos with known species (run from the repository root).
Four species (one rare), 60 photos over 20 site-days, side views (birds shrink towards the top).
Checks: it trains only on dots a person named; it is scored on frozen test site-days; a species with too few named
dots is never declared ready; a well-sampled species reaches the precision gate."""
import json, os, random, shutil, subprocess, sys, tempfile, hashlib
import numpy as np, pandas as pd
from PIL import Image, ImageDraw, ImageFilter
D = tempfile.mkdtemp(); os.makedirs(f"{D}/images")
KINDS = {"PELON": (236, 236, 230), "PHACA": (34, 36, 40), "PHORU": (236, 150, 170), "ANAAC": (150, 110, 70)}
P, Q = [], []
for k in range(60):
    rnd = random.Random(k); W, H = 640, 480; light = rnd.uniform(0.85, 1.15)
    img = Image.new("RGB", (W, H), tuple(int(v * light) for v in (96, 120, 128))); d = ImageDraw.Draw(img)
    for _ in range(1500):
        x, y = rnd.uniform(0, W), rnd.uniform(0, H); c = rnd.randint(80, 140); d.line((x, y, x + rnd.uniform(5, 18), y), fill=(c - 10, c + 8, c + 14))
    pts = []
    # ANAAC is rare: only a few named dots in the whole set, so it must never be declared ready
    mix = {"PELON": rnd.randint(8, 16), "PHACA": rnd.randint(6, 12), "PHORU": rnd.randint(6, 12), "ANAAC": 1 if k % 6 == 0 else 0}
    for code, n in mix.items():
        for _ in range(n):
            for _t in range(200):
                x, y = rnd.uniform(25, W - 25), rnd.uniform(30, H - 25); r = 5 + 8 * y / H
                if all((x - p[0]) ** 2 + (y - p[1]) ** 2 > (2.3 * max(r, p[3])) ** 2 for p in pts): break
            col = tuple(max(0, min(255, int(v * light * rnd.uniform(0.88, 1.1)))) for v in KINDS[code])
            d.ellipse((x - r * 1.4, y - r * 0.8, x + r * 1.4, y + r * 0.8), fill=col); d.ellipse((x + r * 0.9, y - r * 1.5, x + r * 1.6, y - r * 0.6), fill=col)
            pts.append((x, y, code, r))
    img = img.filter(ImageFilter.GaussianBlur(0.6)); iid = f"img{k:03d}"; img.save(f"{D}/images/{iid}.jpg", quality=90)
    site, date = f"Site{k % 4}", f"2027-02-{1 + k // 12:02d}"
    P.append(dict(image=iid, photo_key=iid, site=site, date=date, scale=1.0, bird_px=22.0, width=W, height=H))
    for i, (x, y, code, r) in enumerate(pts):
        # one dot in ten had its species set by an accepted suggestion, and is wrong half the time: it must not teach
        frm = "s" if i % 10 == 9 else "h"; lab = code if frm == "h" or i % 20 != 19 else "PELON"
        Q.append(dict(image=iid, x=x, y=y, species=lab, species_from=frm))
pd.DataFrame(P).to_csv(f"{D}/photos.csv", index=False); pd.DataFrame(Q).to_csv(f"{D}/points.csv", index=False)
groups = {}
for p in P:
    g = f"{p['site']}|{p['date']}"; h = int(hashlib.sha256(g.encode()).hexdigest()[:8], 16) / 0xFFFFFFFF
    groups[g] = "test" if h < 0.34 else "val" if h < 0.6 else "train"
json.dump({"by": "site_day", "groups": groups}, open(f"{D}/splits.json", "w"))
out, rep = f"{D}/model.json", f"{D}/report.json"
subprocess.run([sys.executable, "backend/train_species.py", D, "--out", out, "--report", rep], check=True)
R = json.load(open(rep)); M = json.load(open(out)); fails = []
def check(name, cond, detail=""):
    print("PASS" if cond else "FAIL", name, detail)
    if not cond: fails.append(name)
check("trains only on dots a person named", R["named_dots"] == sum(1 for q in Q if q["species_from"] == "h"), str(R["named_dots"]))
check("a rare species is never ready", "ANAAC" not in R["ready"], str(R["species"].get("ANAAC")))
check("test accuracy on held-out site-days", (R["test_accuracy_all"] or 0) >= 0.9, str(R["test_accuracy_all"]))
big = [c for c, st in R["species"].items() if st["train"] >= 200 and st["train_photos"] >= 5 and st["test_named"] >= 50]
small = [c for c, st in R["species"].items() if st["train"] < 200]
check("well-sampled species with distinct looks reach the gate", big and set(big) <= set(R["ready"]), f"ready {R['ready']}, well sampled {big}")
check("a species under 200 named training dots waits, however accurate", not (set(small) & set(R["ready"])), f"under 200: {small}")
check("model is small enough to ship to phones", os.path.getsize(out) < 60_000, f"{os.path.getsize(out)} bytes")
shutil.rmtree(D)
print("all species model checks passed" if not fails else f"FAILED: {fails}"); sys.exit(1 if fails else 0)
