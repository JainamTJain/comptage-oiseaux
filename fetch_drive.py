"""fetch_drive.py: collect every upload from the project's Drive folder and turn it into one zip,
in exactly the format the phone's "Photos and dots" export uses, so ramp.py merge reads it unchanged.

In the cloud pipeline (GitHub Actions), with two secrets set once by the project owner:
    GDRIVE_SA_JSON   the key file of a Google service account (the folder is shared with its email, as Viewer)
    DRIVE_FOLDER_ID  the id of the Drive folder the inbox writes to
    python backend/fetch_drive.py incoming uploads.zip

To test without Google (folder of .json and .jpg files laid out like the Drive folder):
    python backend/fetch_drive.py --local path/to/folder uploads.zip
"""
import argparse, io, json, os, sys, zipfile

def download_all(dest):
    """Mirror the Drive folder into `dest`, skipping files already there (the pipeline caches this folder)."""
    from google.oauth2 import service_account
    from googleapiclient.discovery import build
    from googleapiclient.http import MediaIoBaseDownload
    creds = service_account.Credentials.from_service_account_info(json.loads(os.environ["GDRIVE_SA_JSON"]),
                                                                  scopes=["https://www.googleapis.com/auth/drive.readonly"])
    drive = build("drive", "v3", credentials=creds, cache_discovery=False)
    def children(fid):
        token = None
        while True:
            r = drive.files().list(q=f"'{fid}' in parents and trashed=false", fields="nextPageToken, files(id, name, mimeType, size)",
                                   pageSize=1000, pageToken=token, supportsAllDrives=True, includeItemsFromAllDrives=True).execute()
            yield from r.get("files", []); token = r.get("nextPageToken")
            if not token: return
    new = 0
    for day in children(os.environ["DRIVE_FOLDER_ID"]):
        if day["mimeType"] != "application/vnd.google-apps.folder": continue
        os.makedirs(f"{dest}/{day['name']}", exist_ok=True)
        for f in children(day["id"]):
            path = f"{dest}/{day['name']}/{f['name']}"
            if os.path.exists(path) and os.path.getsize(path) == int(f.get("size", -1)): continue
            buf = io.BytesIO(); dl = MediaIoBaseDownload(buf, drive.files().get_media(fileId=f["id"]))
            done = False
            while not done: _, done = dl.next_chunk()
            open(path, "wb").write(buf.getvalue()); new += 1
    print(f"downloaded {new} new files")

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
    if not a.local: download_all(a.folder)
    to_zip(a.folder, a.out)
