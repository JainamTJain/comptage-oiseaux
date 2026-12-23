"""fetch_drive.py: collect every upload from the project's inbox and turn it into one zip,
in exactly the format the phone's "Photos and dots" export uses, so ramp.py merge reads it unchanged.

In the weekly GitHub run:
    INBOX_URL      the inbox address (read from config.json's upload_url if not set)
    INBOX_READ_KEY the read key printed by setup() in the Apps Script (a GitHub secret)
    python backend/fetch_drive.py incoming uploads.zip

To test without Google (a folder laid out like the Drive folder: one sub-folder per day, session_<id>.json + .jpg):
    python backend/fetch_drive.py --local path/to/folder uploads.zip
"""
import argparse, base64, json, os, sys, urllib.request, zipfile

def post(url, body):
    req = urllib.request.Request(url, data=json.dumps(body).encode(), headers={"Content-Type": "text/plain;charset=utf-8"})
    with urllib.request.urlopen(req, timeout=300) as r:      # Apps Script answers through a redirect; urllib follows it
        return json.loads(r.read().decode())

def download_all(dest, url, key):
    """Mirror the inbox into `dest`, skipping files already there (the pipeline caches this folder)."""
    lst = post(url, {"action": "list", "key": key})
    if not lst.get("ok"): sys.exit(f"inbox refused the list: {lst.get('error')}")
    new = 0
    for f in lst["files"]:
        path = os.path.join(dest, f["day"], f["name"])
        if os.path.exists(path) and os.path.getsize(path) == int(f.get("size", -1)): continue
        g = post(url, {"action": "get", "key": key, "id": f["id"]})
        if not g.get("ok"): print("skip", f["name"], g.get("error")); continue
        os.makedirs(os.path.dirname(path), exist_ok=True); open(path, "wb").write(base64.b64decode(g["b64"])); new += 1
    print(f"inbox holds {len(lst['files'])} files; downloaded {new} new")

def to_zip(src, out):
    """Every session_*.json (+ its .jpg) becomes one row of photos.csv, its dots in points.csv, its fully dotted
    rectangles in regions_complete.csv. Hand counts (record_*.json) go to records.csv for the census sheet."""
    P = ["image,site,date,labeller,mode,complete,src_sha256,eye_count,dots,seconds,width,height,orig_width,orig_height,bird_px,phone"]
    D = ["image,x,y,species_code,species_name,labeller,mode,t_ms"]; R = ["image,x,y,w,h"]
    REC = ["record_id,site,date,species,count,quality,source,by,phone"]
    z = zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED); n = 0
    for root, _, files in os.walk(src):
        for fn in sorted(files):
            if not fn.endswith(".json"): continue
            d = json.load(open(os.path.join(root, fn)))
            q = lambda v: '"' + str(v or "").replace('"', "'") + '"'
            if d.get("kind") == "record":
                r = d["record"]; REC.append(",".join(map(str, [r["id"], q(r["v"]["site"]), r["v"]["date"], r["sp"], r["count"], r["quality"], r["source"], q(r.get("by")), d.get("phone", "")])))
                continue
            if d.get("kind") != "session": continue
            jpg = os.path.join(root, fn[:-5] + ".jpg")
            if not os.path.exists(jpg): print("missing photo for", fn); continue
            m = d["meta"]; name = f"images/{d['id']}.jpg"; z.write(jpg, name); n += 1
            bird = round((m.get("birdArea", 0) / 0.62) ** 0.5) if m.get("birdArea") else ""
            P.append(",".join(map(str, [name, q(m.get("site")), m.get("date", ""), q(m.get("labeller")), m.get("mode", "assist"),
                                        (m.get("complete") or {}).get("type", ""), m.get("srcHash") or "", "" if m.get("eye") is None else m["eye"],
                                        len(m.get("pts", [])), m.get("secs", ""), m["w"], m["h"], m.get("origW") or m["w"], m.get("origH") or m["h"], bird, d.get("phone", "")])))
            times = {(round(l["x"], 1), round(l["y"], 1)): l.get("t", "") for l in m.get("labels", []) if l.get("pos")}
            for x, y, c in m.get("pts", []):
                D.append(f'{name},{x},{y},{c},,{q(m.get("labeller"))},{m.get("mode", "assist")},{times.get((round(x, 1), round(y, 1)), "")}')
            for r in (m.get("complete") or {}).get("rects", []):
                R.append(name + "," + ",".join(str(round(v, 1)) for v in [r["x"], r["y"], r["w"], r["h"]]))
    for f, rows in (("photos.csv", P), ("points.csv", D), ("regions_complete.csv", R), ("records.csv", REC)): z.writestr(f, "\n".join(rows))
    z.close(); print(f"{out}: {n} photo sessions, {len(REC) - 1} hand counts")

if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("folder"); ap.add_argument("out"); ap.add_argument("--local", action="store_true")
    a = ap.parse_args()
    if not a.local:
        url = os.environ.get("INBOX_URL") or json.load(open("config.json")).get("upload_url", "")
        key = os.environ.get("INBOX_READ_KEY", "")
        if not url or not key:
            print("inbox not set up yet (no upload_url in config.json or no INBOX_READ_KEY secret): nothing to fetch")
            os.makedirs(a.folder, exist_ok=True)
        else: download_all(a.folder, url, key)
    to_zip(a.folder, a.out)
