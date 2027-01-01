import json
"""Rehearsal of the whole back office on made-up data where the truth is known.
Builds zips exactly like the app's export, then runs every ramp.py step and checks that it recovers
what we planted: who misses most, how the eye leans, how good the model is."""
import csv, io, json, os, shutil, subprocess, sys, zipfile
import numpy as np, cv2, pandas as pd

rng = np.random.default_rng(7)
OUT = "rehearsal"; shutil.rmtree(OUT, ignore_errors=True); os.makedirs(OUT)
MISS = {"A. Diallo": 0.03, "M. Sow": 0.06, "K. Ba": 0.10}           # planted: share of birds each person misses
SITES = ["Grand Lac", "Djeuss", "Gainth", "Crocodile", "Thiegueul", "Marigot"]
DATES = ["2027-01-15", "2027-01-16", "2027-02-12", "2027-03-10", "2027-03-11"]
truth_pts, preds = {}, []

def dot(points, miss):
    keep = points[rng.random(len(points)) > miss]
    keep = keep + rng.normal(0, 1.5, keep.shape)
    fake = rng.uniform([0, 0], [4000, 3000], (rng.binomial(len(points), 0.005), 2))    # rare invented dots
    return np.vstack([keep, fake])

def grid(W, H, f=0.15, k=64):
    T = (W * H / k) ** 0.5; q = T * f ** 0.5; ox, oy = rng.uniform(0, T, 2); out = []
    y = -oy
    while y < H:
        x = -ox
        while x < W:
            x0, y0, x1, y1 = max(x, 0), max(y, 0), min(x + q, W), min(y + q, H)
            if x1 > x0 and y1 > y0: out.append((x0, y0, x1 - x0, y1 - y0))
            x += T
        y += T
    return out

def inside(p, rects):
    return np.array([any(r[0] <= x <= r[0] + r[2] and r[1] <= y <= r[1] + r[3] for r in rects) for x, y in p], bool) if len(p) else np.zeros(0, bool)

phones = {name: [] for name in MISS}
pid = 0
for site in SITES:
    for date in DATES:
        for _ in range(2):
            pid += 1
            N = int(np.clip(rng.lognormal(np.log(150), 1.1), 15, 4000))
            P = rng.uniform([100, 100], [3900, 2900], (N, 2))
            bird_px = 7 if rng.random() < 0.2 else rng.uniform(12, 30)
            whole = rng.random() < 0.7
            rects = [(0, 0, 4000, 3000)] if whole else grid(4000, 3000)
            eye = round(N * np.exp(-0.05 - 0.08 * np.log10(N / 100) + rng.normal(0, 0.15))) if whole else ""
            img = cv2.imencode(".jpg", rng.integers(0, 255, (24, 32, 3), dtype=np.uint8))[1].tobytes()   # tiny, unique stand-in photo
            src = f"{pid:064x}"
            who = list(MISS)[pid % 3]
            dotters = [who] + ([list(MISS)[(pid + 1) % 3]] if pid % 8 == 0 else [])                       # about 1 in 8 dotted twice
            for w in dotters:
                phones[w].append(dict(img=img, src=src, site=site, date=date, labeller=w, eye=eye, rects=rects, whole=whole,
                                      pts=dot(P, MISS[w]), bird_px=bird_px, half=(w == "K. Ba")))      # K. Ba's phone opens photos at half size
            truth_pts[src] = (P, rects)
            M = P[rng.random(N) > 0.12]
            M = np.vstack([M + rng.normal(0, 2, M.shape), rng.uniform([0, 0], [4000, 3000], (int(N * 0.04), 2))])
            preds.append((src, M))

for w, items in phones.items():
    zp = f"{OUT}/{w.split()[-1]}.zip"; z = zipfile.ZipFile(zp, "w")
    ph = ["image,site,date,labeller,mode,complete,src_sha256,eye_count,dots,seconds,width,height,orig_width,orig_height,bird_px"]
    pt = ["image,x,y,species_code,species_name,labeller,mode,t_ms"]; rg = ["image,x,y,w,h"]
    for i, it in enumerate(items):
        s = 0.5 if it["half"] else 1.0; name = f"images/{w[0]}{i}.jpg"; z.writestr(name, it["img"])
        ph.append(f'{name},"{it["site"]}",{it["date"]},"{w}",label,{"image" if it["whole"] else "grid"},{it["src"]},{it["eye"]},{len(it["pts"])},60,{int(4000*s)},{int(3000*s)},4000,3000,{round(it["bird_px"]*s)}')
        for k, (x, y) in enumerate(it["pts"]): pt.append(f'{name},{x*s:.1f},{y*s:.1f},PHORO,"Phoenicopterus roseus","{w}",label,{k*900}')
        for r in it["rects"]: rg.append(f"{name},{round(r[0]*s)},{round(r[1]*s)},{round(r[2]*s)},{round(r[3]*s)}")
    for f, rows in (("photos.csv", ph), ("points.csv", pt), ("regions_complete.csv", rg)): z.writestr(f, "\n".join(rows))
    z.close()

run = lambda *a: print(subprocess.run([sys.executable, "ramp.py", *a], capture_output=True, text=True).stdout.strip() or "(no output)")
D = f"{OUT}/data"
print("== merge"); run("merge", *sorted(f"{OUT}/{f}" for f in os.listdir(OUT) if f.endswith(".zip")), "-o", D)
print("== merge again (must not duplicate)"); run("merge", f"{OUT}/Diallo.zip", "-o", D)
print("== agree   [planted misses: A. Diallo 3%, M. Sow 6%, K. Ba 10%]"); run("agree", D)
print("== split"); run("split", D)
ph = pd.read_csv(f"{D}/photos.csv")
with open(f"{OUT}/predictions.csv", "w") as f:
    f.write("image,x,y\n")
    for src, M in preds:
        for im in ph[ph.photo_key == src].image: f.write("".join(f"{im},{x:.1f},{y:.1f}\n" for x, y in M))
print("== evaluate on validation (fits the conformal intervals)"); run("evaluate", D, f"{OUT}/predictions.csv", "--split", "val")
print("== evaluate   [planted model: finds 88% of birds, 4% extra dots, so bias about -8%]"); run("evaluate", D, f"{OUT}/predictions.csv")
_rt = json.load(open(f"{D}/report_test.json"))
assert "conformal90" in _rt, "conformal intervals missing from the test report"
print("conformal 90 %: validation photos", _rt["conformal90"]["fit"]["n"], "q", _rt["conformal90"]["fit"]["q"])
print("== reconcile   [planted eye: leans -5% at 100 birds, lower for bigger flocks]"); run("reconcile", D, "--pred", f"{OUT}/predictions.csv")
print("== gate"); run("gate", D, "--report", f"{D}/report_test.json")
print("== status (what the app shows)"); run("status", D, f"{OUT}/status.json", "--report", f"{D}/report_test.json")
