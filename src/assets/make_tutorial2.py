"""Rebuild the second guided example from the EverWatch benchmark (Zenodo 11165946, CC0).

The archive everwatch-benchmark.zip is 25.6 GB: this script never downloads it whole.
It reads the ZIP central directory and the needed files with HTTP Range requests.

Crop: 43847144.png from the training split. The evaluation split (test.csv) has only one
crop with exactly 3 species and 40 to 90 birds, and one of those species has only 2 birds,
so the example could not teach naming 3 birds of each species. This training crop has
54 birds of White Ibis, Great Egret and Roseate Spoonbill, each with at least 4 birds,
spaced enough to dot on a phone.

Outputs (committed): tutorial2.jpg (JPEG, at most 250 KB, long side at least 1200 px)
and tutorial2.json {pos:[[x,y,code],...], birdR, credit}.
"""
import csv, io, json, os, sys, time, urllib.request, zipfile
from collections import Counter
from PIL import Image

R = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(R, "..", ".."))
URL = "https://zenodo.org/api/records/11165946/files/everwatch-benchmark.zip/content"
SIZE = 25609424511
CROP = "43847144.png"
CSV_NAME = "everwatch-benchmark/train.csv"
PNG_NAME = "everwatch-benchmark/" + CROP
OUT_SIDE = 1280          # long side, at least 1200; 1500 px vegetation JPEGs miss the 250 KB cap
JPEG_Q = 45
MAX_BYTES = 250 * 1024
CREDIT = "Photo : EverWatch benchmark (Garner, Weinstein et al.), CC0"
# EverWatch label -> IWC code. Codes are checked against species.json; none are invented.
LABEL_CODE = {
    "White Ibis": "EUDAL",
    "Great Egret": "EGRAL",
    "Great Blue Heron": "ARDHE",
    "Roseate Spoonbill": "AJAAJ",
    "Wood Stork": "MYCAM",
    "Snowy Egret": "EGRTH",
    "Anhinga": "ANHAN",
}


class CachedRange(io.RawIOBase):
    """Seekable HTTP Range reader with a window cache, so zipfile's small reads stay cheap."""

    def __init__(self, url, size, window=8 * 1024 * 1024):
        self.url, self.size, self.window = url, size, window
        self.pos = 0
        self.cache_start = 0
        self.cache = b""

    def seekable(self):
        return True

    def readable(self):
        return True

    def tell(self):
        return self.pos

    def seek(self, off, whence=0):
        if whence == 0:
            self.pos = off
        elif whence == 1:
            self.pos += off
        else:
            self.pos = self.size + off
        return self.pos

    def _fetch(self, start, end):
        req = urllib.request.Request(
            self.url,
            headers={"User-Agent": "zenodo-client/1.0", "Range": f"bytes={start}-{end}"},
        )
        last = None
        for attempt in range(6):
            try:
                with urllib.request.urlopen(req, timeout=180) as r:
                    return r.read()
            except Exception as e:
                last = e
                time.sleep(2 ** attempt)
        raise RuntimeError(f"range fetch failed: {last}")

    def read(self, n=-1):
        if n is None or n < 0:
            n = self.size - self.pos
        if n <= 0 or self.pos >= self.size:
            return b""
        n = min(n, self.size - self.pos)
        if not (self.cache_start <= self.pos and self.pos + n <= self.cache_start + len(self.cache)):
            start = self.pos
            end = min(self.size, start + max(n, self.window)) - 1
            self.cache = self._fetch(start, end)
            self.cache_start = start
        off = self.pos - self.cache_start
        data = self.cache[off:off + n]
        self.pos += len(data)
        return data

    def readinto(self, b):
        data = self.read(len(b))
        n = len(data)
        b[:n] = data
        return n


def species_codes():
    rows = json.loads(open(os.path.join(ROOT, "species.json"), encoding="utf-8").read())
    have = {r[0] for r in rows}
    missing = [c for c in LABEL_CODE.values() if c not in have]
    if missing:
        raise SystemExit("species.json is missing codes: " + ", ".join(missing))
    return LABEL_CODE


def open_zip():
    return zipfile.ZipFile(CachedRange(URL, SIZE))


def load_labels(z, csv_name, crop):
    raw = z.read(csv_name).decode("utf-8")
    rows = [r for r in csv.DictReader(io.StringIO(raw)) if r["image_path"] == crop]
    return rows


def inspect_test_split(z):
    """Read test.csv only (range request). The evaluation split has one 3-species 40-90 crop,
    and one of those species has only 2 birds, so naming 3 of each cannot be taught there."""
    raw = z.read("everwatch-benchmark/test.csv").decode("utf-8")
    by = {}
    for r in csv.DictReader(io.StringIO(raw)):
        by.setdefault(r["image_path"], []).append(r["label"])
    hits = []
    for name, labs in by.items():
        known = [x for x in labs if x in LABEL_CODE]
        nsp, n = len(set(known)), len(known)
        if nsp == 3 and 40 <= n <= 90:
            hits.append((name, n, dict(Counter(known))))
    print("test.csv 3-species 40-90 crops:", hits or "none")
    return hits


def main():
    codes = species_codes()
    z = open_zip()
    inspect_test_split(z)
    labels = load_labels(z, CSV_NAME, CROP)
    if not labels:
        raise SystemExit(f"{CROP} is not in {CSV_NAME}")
    png = z.read(PNG_NAME)
    z.close()
    im = Image.open(io.BytesIO(png)).convert("RGB")
    if im.size != (1500, 1500):
        print("note: crop size", im.size, file=sys.stderr)
    src_w, src_h = im.size
    k = OUT_SIDE / max(src_w, src_h)
    out = im.resize((round(src_w * k), round(src_h * k)), Image.LANCZOS)
    jpg_path = os.path.join(R, "tutorial2.jpg")
    out.save(jpg_path, "JPEG", quality=JPEG_Q, optimize=True, subsampling=2)
    nbytes = os.path.getsize(jpg_path)
    if nbytes > MAX_BYTES:
        raise SystemExit(f"tutorial2.jpg is {nbytes} bytes, over {MAX_BYTES}")
    if max(out.size) < 1200:
        raise SystemExit("tutorial2.jpg long side is under 1200 px")

    pos, widths = [], []
    for r in labels:
        lab = r["label"]
        if lab not in codes:
            continue
        xmin, ymin, xmax, ymax = map(float, (r["xmin"], r["ymin"], r["xmax"], r["ymax"]))
        cx, cy = (xmin + xmax) / 2 * k, (ymin + ymax) / 2 * k
        pos.append([round(cx, 1), round(cy, 1), codes[lab]])
        widths.append(((xmax - xmin) + (ymax - ymin)) / 4 * k)
    nsp = len({p[2] for p in pos})
    if not (40 <= len(pos) <= 90 and nsp == 3):
        raise SystemExit(f"crop has {len(pos)} birds and {nsp} species, expected 40-90 birds and 3 species")
    counts = Counter(p[2] for p in pos)
    if min(counts.values()) < 3:
        raise SystemExit("each species needs at least 3 birds so naming can be taught: " + str(dict(counts)))
    bird_r = sorted(widths)[len(widths) // 2]
    meta = {"pos": pos, "birdR": round(bird_r, 1), "credit": CREDIT}
    json.dump(meta, open(os.path.join(R, "tutorial2.json"), "w"), separators=(",", ":"))
    print("wrote", jpg_path, out.size, nbytes, "bytes;", len(pos), "birds", dict(counts), "birdR", meta["birdR"])


if __name__ == "__main__":
    main()
