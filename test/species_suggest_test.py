"""Species suggestion on a side-view photo with three species (count first, name second).
A generated photo: white, dark and pink birds that shrink towards the top, as from a boat. The counter dots every bird
as the first species, boxes a near and a far bird, renames three birds of each other species by tapping them, then
asks for suggestions. Checks: the far box changes the bird size with height; a tap renames a dot without adding one;
suggestions never add or remove a dot; sure suggestions are almost all right; accepted ones are marked "s" in the
saved session. Accuracy on real birds is measured separately (see docs, species suggestion bench)."""
import asyncio, base64, io, json, math, pathlib, random
from PIL import Image, ImageDraw, ImageFilter
from playwright.async_api import async_playwright
from shotlang import SFX, LANGJS

APP_URL = (pathlib.Path(__file__).resolve().parent.parent / "dist" / "index.html").as_uri()
OUT = pathlib.Path(__file__).resolve().parent / ("ui" + SFX); OUT.mkdir(exist_ok=True)
FAILS = []
def check(name, cond, detail=""):
    print(("PASS" if cond else "FAIL"), name, detail)
    if not cond: FAILS.append(name)

def make_photo(seed=3):
    rnd = random.Random(seed); W, H = 900, 640
    img = Image.new("RGB", (W, H), (96, 120, 128)); d = ImageDraw.Draw(img)
    for _ in range(4000):   # rippled water
        x, y = rnd.uniform(0, W), rnd.uniform(0, H); c = rnd.randint(84, 140)
        d.line((x, y, x + rnd.uniform(6, 22), y), fill=(c - 10, c + 8, c + 14), width=1)
    kinds = {"PELON": ((236, 236, 230), 40), "PHACA": ((34, 36, 40), 26), "PHORU": ((236, 150, 170), 20)}
    pts = []
    for code, (col, n) in kinds.items():
        for _ in range(n):
            for _t in range(300):
                x, y = rnd.uniform(30, W - 30), rnd.uniform(40, H - 30)
                r = 5 + 9 * y / H                       # side view: far birds smaller
                if all((x - p[0]) ** 2 + (y - p[1]) ** 2 > (2.2 * max(r, p[3])) ** 2 for p in pts): break
            j = lambda v: max(0, min(255, int(v * rnd.uniform(0.85, 1.1))))
            cc = tuple(j(v) for v in col)
            d.ellipse((x - r * 1.4, y - r * 0.8, x + r * 1.4, y + r * 0.8), fill=cc)          # body
            d.ellipse((x + r * 0.9, y - r * 1.5, x + r * 1.6, y - r * 0.6), fill=cc)          # head
            pts.append((x, y, code, r))
    img = img.filter(ImageFilter.GaussianBlur(0.7)); buf = io.BytesIO(); img.save(buf, "JPEG", quality=90)
    return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode(), pts, (W, H)

async def main():
    url, truth, (W, H) = make_photo()
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        if LANGJS: await pg.add_init_script(LANGJS)
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(APP_URL); await pg.wait_for_timeout(400)
        await pg.evaluate("""(() => { document.querySelector('#intro').classList.remove('on');
          __app.PREFS.onboarded = true; __app.PREFS.name = 'Mamadou Sow'; __app.PREFS.lab = true;
          const v = __app.VISIT(); v.site = 'Djoudj Grand Lac'; v.date = '2027-02-10'; })()""")
        await pg.evaluate(f"(async () => {{ __app.go('photo'); await __app.loadImage({json.dumps(url)}, {len(truth)}); }})()")
        await pg.wait_for_timeout(700)
        sx = await pg.evaluate("__app.V.W") / W
        T = [(x * sx, y * sx, c, r * sx) for x, y, c, r in truth]
        near = max(T, key=lambda q: q[1]); far = min(T, key=lambda q: q[1])
        # species step, then the two size boxes, set as the size step would set them
        await pg.click("#stSp"); await pg.wait_for_timeout(150); await pg.click('[data-code="PELON"]'); await pg.wait_for_timeout(120)
        await pg.click("#stNext"); await pg.wait_for_timeout(150)
        box = lambda q: {"x": q[0] - q[3] * 1.4, "y": q[1] - q[3] * 1.5, "w": q[3] * 3, "h": q[3] * 2.3}
        await pg.evaluate(f"(() => {{ const r = {json.dumps(box(near))}; __app.V.birdArea = r.w * r.h * 0.62; __app.V.sizeBox = r; __app.V.mode = 'view'; __app.setStep('size'); }})()")
        await pg.wait_for_timeout(150)
        check("after the first box, the size step offers a far bird", await pg.evaluate("!!document.querySelector('#stFar')"))
        await pg.screenshot(path=str(OUT / "40_size_far_offer.png"))
        await pg.click("#stFar"); await pg.wait_for_timeout(120)
        check("far-bird drawing mode", await pg.evaluate("__app.F.sizeFar === true && __app.V.mode === 'size'"))
        await pg.evaluate(f"(() => {{ __app.V.sizeBox2 = {json.dumps(box(far))}; __app.F.sizeFar = false; __app.setStep('extent'); }})()")
        rN = await pg.evaluate(f"__app.birdRAt(0, {near[1]})"); rF = await pg.evaluate(f"__app.birdRAt(0, {far[1]})")
        check("bird size follows height in the photo", rN > rF * 1.6, f"near {rN:.1f} far {rF:.1f}")
        await pg.click("#stFew"); await pg.wait_for_timeout(300)
        for code in ("PHACA", "PHORU"):
            await pg.click("#spAdd"); await pg.wait_for_timeout(200); await pg.fill("#spSearch", code); await pg.wait_for_timeout(150)
            await pg.click(f'[data-code="{code}"]'); await pg.wait_for_timeout(150)
        # count first: every bird dotted as PELON
        xy = json.dumps([[q[0], q[1]] for q in T])
        await pg.evaluate("(() => { const T = " + xy + "; __app.V.pts = T.map(([x, y]) => [x, y, 'PELON']);"
                          " __app.V.labels = T.map(([x, y]) => ({ x, y, c:'PELON', pos:true, t:1 })); __app.setStep('dot'); })()")
        await pg.wait_for_timeout(200)
        n0 = await pg.evaluate("__app.V.pts.length")
        check("sort button shown with several species", await pg.evaluate("!!document.querySelector('#stSort')"))
        await pg.click("#stSort"); await pg.wait_for_timeout(200)
        check("sorting asks for named birds first", await pg.evaluate("!__app.V.sugg"))

        async def tap_img(x, y):   # a tap at the bird's place on screen, through the app's own tap handler
            await pg.evaluate(f"__app.tapAt(__app.V.tx + {x} * __app.V.s, __app.V.ty + {y} * __app.V.s)"); await pg.wait_for_timeout(40)
        named = set()
        for code in ("PHACA", "PHORU"):
            await pg.click(f'#spBar [data-sp="{code}"]'); await pg.wait_for_timeout(80)
            for i, q in [(i, q) for i, q in enumerate(T) if q[2] == code][:3]:
                await tap_img(q[0], q[1]); named.add(i)
        n1 = await pg.evaluate("__app.V.pts.length")
        labs = await pg.evaluate("__app.V.pts.map(p => p[2])")
        check("taps renamed birds without adding or removing a dot", n1 == n0 and sum(1 for i in named if labs[i] == T[i][2]) == len(named), f"{n0} -> {n1}")
        await pg.click('#spBar [data-sp="PELON"]'); await pg.wait_for_timeout(80)
        await pg.click("#stSort"); await pg.wait_for_timeout(300)
        sug = await pg.evaluate("(__app.V.sugg || []).map(q => [q.i, q.c, q.margin])")
        sure = [q for q in sug if q[2] >= 0.3]
        right = sum(1 for q in sure if T[q[0]][2] == q[1])
        check("suggestions offered", len(sug) > 10, str(len(sug)))
        check("sure suggestions are right at least 95% of the time", sure and right / len(sure) >= 0.95, f"{right}/{len(sure)}")
        await pg.wait_for_timeout(1800)
        chips = await pg.evaluate("[...document.querySelectorAll('#spBar .spchip')].map(c => { const r = c.getBoundingClientRect(); return [c.dataset.sp, Math.round(r.top), Math.round(r.height)]; })")
        card = await pg.evaluate("(() => { const r = document.querySelector('.stepcard').getBoundingClientRect(); return Math.round(r.top); })()")
        await pg.screenshot(path=str(OUT / "41_species_suggestions.png"))
        await pg.locator(".stepcard").screenshot(path=str(OUT / "42_suggestion_card.png"))
        await pg.click("#stAccept"); await pg.wait_for_timeout(200)
        n2 = await pg.evaluate("__app.V.pts.length")
        check("accepting never adds or removes a dot", n2 == n0, f"{n0} -> {n2}")
        fin = await pg.evaluate("__app.V.pts.map(p => [p[2], p[3] || 'h'])")
        acc = sum(1 for i, f in enumerate(fin) if f[0] == T[i][2]) / len(T)
        check("species right on most dots after accepting the sure ones", acc >= 0.8, f"{acc:.0%} (was {sum(1 for q in T if q[2] == 'PELON') / len(T):.0%})")
        check("accepted dots are marked as suggestions", sum(1 for f in fin if f[1] == "s") == len(sure), str(sum(1 for f in fin if f[1] == 's')))
        await pg.click("#stDone"); await pg.wait_for_timeout(200)
        await pg.evaluate("__app.F.promise = true"); await pg.click("#stSave"); await pg.wait_for_timeout(600)
        sess = await pg.evaluate("(async () => { const q = __app.QUEUE().filter(x => !String(x).startsWith('r:')); const s = await __app.DB.get(q[q.length - 1]); return { n:s.pts.length, from:s.sp_from, far:!!s.sizeBox2 }; })()")
        check("saved session keeps who named each species", sess["from"] and sess["from"].count("s") == len(sure) and len(sess["from"]) == sess["n"], str(sess["from"] and sess["from"].count("s")))
        check("saved session keeps the far size box", sess["far"])
        check("no page errors", not errs, str(errs[:2]))
        await b.close()
    print("all species suggestion checks passed" if not FAILS else f"FAILED: {FAILS}")
    raise SystemExit(1 if FAILS else 0)
asyncio.run(main())
