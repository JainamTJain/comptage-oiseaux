"""fetch_inbox.py: collect every upload from the project's server (a free Cloudflare Worker: results in D1, photo
bytes in Workers KV) and turn it into one zip, in exactly the format the phone's "Photos and dots" export uses, so
ramp.py merge reads it unchanged. It uses the read key, which can only list, download, export, and delete photos.

Photo storage is 1 GB free. When it passes PRUNE_AT, this script removes the oldest photos it has already
copied (into the cached incoming/ folder), until the inbox is back under PRUNE_TO. Dots, promises and counts are
never removed. What was removed is listed in backend/state/pruned.json, and the app's Send screen shows how full
the inbox is (backend/state/storage.json goes into status.json).

In the weekly GitHub run:
    INBOX_URL      the inbox address (read from config.json's upload_url if not set)
    INBOX_READ_KEY the read key shown once by <server>/setup (a GitHub secret)
    python backend/fetch_inbox.py incoming uploads.zip

To test without the internet (a folder laid out like the inbox: one sub-folder per day, session_<id>.json + .jpg):
    python backend/fetch_inbox.py --local path/to/folder uploads.zip
"""
import argparse, json, os, sys, urllib.error, urllib.request, zipfile

LIMIT = 1e9                                       # Workers KV free storage, bytes
PRUNE_AT = float(os.environ.get("PRUNE_AT_MB", 750)) * 1e6   # start removing old photos above this
PRUNE_TO = float(os.environ.get("PRUNE_TO_MB", 600)) * 1e6   # and stop once the inbox is back under this

def post(url, body, raw=False):
    req = urllib.request.Request(url, data=json.dumps(body).encode(), headers={"Content-Type": "text/plain;charset=utf-8", "User-Agent": "comptage-weekly"})
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            data = r.read()
            return data if raw else json.loads(data.decode())
    except urllib.error.HTTPError as e:          # the inbox answers errors as JSON with a 4xx status
        try: return json.loads(e.read().decode())
        except Exception: return {"ok": False, "error": f"HTTP {e.code}"}

def download_all(dest, url, key, state="backend/state"):
    """Mirror the server into `dest`, skipping photos already there (the pipeline caches this folder), then prune.
    Layout written: <dest>/<day>/session_<id>.jpg and .json, <dest>/<day>/record_<id>.json (hand counts)."""
    lst = post(url, {"action": "list", "key": key})
    if not lst.get("ok"): sys.exit(f"inbox refused the list: {lst.get('error')}")
    new = 0
    for f in lst["files"]:
        path = os.path.join(dest, f["day"], f["name"])
        if os.path.exists(path) and os.path.getsize(path) == int(f.get("size", -1)): continue
        data = post(url, {"action": "get", "key": key, "id": f["id"]}, raw=True)
        if isinstance(data, dict): print("skip", f["name"], data.get("error")); continue
        os.makedirs(os.path.dirname(path), exist_ok=True); open(path, "wb").write(data); new += 1
    # results: every session (with its dots) and every hand count, page by page in the order received
    since, ns, nr = "", 0, 0
    while True:
        page = post(url, {"action": "export", "key": key, "since": since, "limit": 200})
        if not page.get("ok"): sys.exit(f"inbox refused the export: {page.get('error')}")
        for s in page["sessions"]:
            if s.get("species") in (None, "[]") and not s.get("dots_n"): continue      # a photo whose dots have not arrived yet
            m = json.loads(s.get("meta") or "{}"); m["pts"] = json.loads(s.get("dots") or "[]"); m["complete"] = json.loads(s.get("complete") or "null")
            m.setdefault("labeller", s["code"]); m.setdefault("date", s["day"]); m["sector"] = s.get("sector", "")
            t = m.pop("pt_t", None) or []
            m["labels"] = [{"x": p[0], "y": p[1], "c": p[2], "pos": True, "t": t[i]} for i, p in enumerate(m["pts"]) if i < len(t) and t[i] is not None]
            d = {"kind": "session", "id": s["id"], "meta": m, "phone": m.get("phone", ""), "code": s["code"]}
            p = os.path.join(dest, s["day"], f"session_{s['id']}.json"); os.makedirs(os.path.dirname(p), exist_ok=True); json.dump(d, open(p, "w")); ns += 1
        for r in page["records"]:
            if r.get("source") != "tally": continue                                    # photo records are rebuilt from the sessions
            v = json.loads(r.get("visit") or "{}"); v.setdefault("date", r["day"])
            d = {"kind": "record", "record": {"id": r["id"], "v": v, "sp": r["sp"], "count": r["count"], "quality": r["quality"], "source": r["source"], "by": r["code"]}, "code": r["code"]}
            p = os.path.join(dest, r["day"], f"record_{r['id']}.json"); os.makedirs(os.path.dirname(p), exist_ok=True); json.dump(d, open(p, "w")); nr += 1
        rows = page["sessions"] + page["records"]
        if not rows: break
        last = max(x["received"] for x in rows)
        if last <= since: break
        since = last
        if len(page["sessions"]) < 200 and len(page["records"]) < 800: break
    used = sum(int(f.get("size", 0)) for f in lst["files"])
    print(f"server holds {len(lst['files'])} photos ({used / 1e6:.0f} MB); downloaded {new} new; {ns} sessions, {nr} hand counts")
    # prune: oldest photos first, and only photos this run holds a full copy of
    os.makedirs(state, exist_ok=True); pf = os.path.join(state, "pruned.json")
    pruned = json.load(open(pf)) if os.path.exists(pf) else []
    if used > PRUNE_AT:
        cut = []
        for f in sorted((f for f in lst["files"] if f["name"].endswith(".jpg")), key=lambda f: (f["day"], f["name"])):
            if used <= PRUNE_TO: break
            p = os.path.join(dest, f["day"], f["name"])
            if os.path.exists(p) and os.path.getsize(p) == int(f["size"]): cut.append(f["id"]); used -= int(f["size"])
        for i in range(0, len(cut), 500):
            r = post(url, {"action": "delete", "key": key, "ids": cut[i:i + 500]})
            if not r.get("ok"): print("prune refused:", r.get("error")); break
        pruned += cut; json.dump(pruned, open(pf, "w"), indent=0); print(f"pruned {len(cut)} old photos (copies kept in {dest}/)")
    json.dump({"used_mb": round(used / 1e6), "limit_mb": round(LIMIT / 1e6), "pruned_photos": len(pruned)}, open(os.path.join(state, "storage.json"), "w"))

def to_zip(src, out):
    """Every session_*.json (+ its .jpg) becomes one row of photos.csv, its dots in points.csv, its fully dotted
    rectangles in regions_complete.csv. Hand counts (record_*.json) go to records.csv for the census sheet."""
    P = ["image,site,date,labeller,mode,complete,src_sha256,eye_count,dots,seconds,width,height,orig_width,orig_height,bird_px,phone"]
    D = ["image,x,y,species_code,species_name,labeller,mode,t_ms,species_from"]; R = ["image,x,y,w,h"]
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
            frm = m.get("sp_from") or []      # who named each dot's species: h = a person, s = an accepted suggestion
            for k, pt in enumerate(m.get("pts", [])):
                x, y, c = pt[:3]
                D.append(f'{name},{x},{y},{c},,{q(m.get("labeller"))},{m.get("mode", "assist")},{times.get((round(x, 1), round(y, 1)), "")},{frm[k] if k < len(frm) else "h"}')
            for r in (m.get("complete") or {}).get("rects", []):
                R.append(name + "," + ",".join(str(round(v, 1)) for v in [r["x"], r["y"], r["w"], r["h"]]))
    for f, rows in (("photos.csv", P), ("points.csv", D), ("regions_complete.csv", R), ("records.csv", REC)): z.writestr(f, "\n".join(rows))
    z.close(); print(f"{out}: {n} photo sessions, {len(REC) - 1} hand counts")

if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("folder"); ap.add_argument("out"); ap.add_argument("--local", action="store_true")
    a = ap.parse_args()
    if not a.local:
        url = (os.environ.get("INBOX_URL") or json.load(open("config.json")).get("upload_url", "")).rstrip("/")
        key = os.environ.get("INBOX_READ_KEY", "")
        if not url or not key:
            print("inbox not set up yet (no upload_url in config.json or no INBOX_READ_KEY secret): nothing to fetch")
            os.makedirs(a.folder, exist_ok=True)
        else: download_all(a.folder, url, key)
    to_zip(a.folder, a.out)
