"""Three species on one photo: distinct colours and marks, remove only the active species,
per-species counts and grid estimates, one record per species, IWC rows."""
import asyncio, base64, io, pathlib
from shotlang import SFX, LANGJS
def _mk():
    import pathlib as _p; d=_p.Path(__file__).resolve().parent/('ui'+SFX); d.mkdir(exist_ok=True); return d
import openpyxl
from playwright.async_api import async_playwright

APP_URL = (pathlib.Path(__file__).resolve().parent.parent / "dist" / "index.html").as_uri()
FAILS = []

def check(name, cond, detail=""):
    print(("PASS" if cond else "FAIL"), name, detail)
    if not cond:
        FAILS.append(name)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        if LANGJS: await pg.add_init_script(LANGJS)
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
        await pg.goto(APP_URL)
        await pg.wait_for_timeout(400)
        await pg.evaluate("""(() => {
          document.querySelector('#intro').classList.remove('on');
          __app.PREFS.onboarded = true; __app.PREFS.name = 'Mamadou Sow'; __app.PREFS.lab = true;
          const v = __app.VISIT(); v.site = 'Djoudj Grand Lac'; v.date = '2027-01-15'; v.code = 'SN00123';
        })()""")

        # guided example stays single species: no species bar
        await pg.evaluate("__app.startTutorial()")
        await pg.wait_for_timeout(800)
        check("tutorial hides the species bar", await pg.evaluate("document.querySelector('#spBar').hidden"))
        await pg.evaluate("__app.closePhoto(); __app.go('home')")
        await pg.wait_for_timeout(200)

        await pg.evaluate("""(async () => {
          const d = __app.makeDemo();
          __app.go('photo');
          await __app.loadImage(d.url, d.n);
        })()""")
        await pg.wait_for_timeout(700)
        await pg.click("#stSp")
        await pg.wait_for_timeout(200)
        await pg.click('[data-code="PELON"]')
        await pg.wait_for_timeout(150)
        await pg.click("#stNext")
        await pg.wait_for_timeout(150)
        await pg.click("#stSkip")
        await pg.wait_for_timeout(150)
        await pg.click("#stFew")
        await pg.wait_for_timeout(400)

        check("species bar visible while dotting", await pg.evaluate("!document.querySelector('#spBar').hidden"))
        check("first chip is the coral mark 1", await pg.evaluate("""(() => {
          const chip = document.querySelector('#spBar [data-sp="PELON"]');
          return chip && chip.querySelector('.mk').textContent === '1' && __app.spColor('PELON') === '#ff4b2b';
        })()"""))

        # add two more species through the existing picker
        for code in ("PHORU", "ANAAC"):
            await pg.click("#spAdd")
            await pg.wait_for_timeout(200)
            await pg.fill("#spSearch", code)
            await pg.wait_for_timeout(150)
            await pg.click(f'[data-code="{code}"]')
            await pg.wait_for_timeout(150)

        species = await pg.evaluate("__app.photoSpecies()")
        colors = await pg.evaluate("__app.photoSpecies().map(c => __app.spColor(c))")
        marks = await pg.evaluate("__app.photoSpecies().map(c => __app.spMark(c))")
        check("three species on the photo", species == ["PELON", "PHORU", "ANAAC"], str(species))
        check("three distinct colours", len(set(colors)) == 3, str(colors))
        check("marks are 1, 2, 3", marks == ["1", "2", "3"], str(marks))
        check("palette has 10 colours", await pg.evaluate("__app.PALETTE.length") == 10)

        # place dots: 4 pelicans, 3 flamingos, 2 ducks, at known image points
        await pg.evaluate("""(() => {
          const pts = [
            [80, 80, 'PELON'], [120, 90, 'PELON'], [160, 100, 'PELON'], [200, 110, 'PELON'],
            [90, 180, 'PHORU'], [140, 190, 'PHORU'], [190, 200, 'PHORU'],
            [100, 260, 'ANAAC'], [150, 270, 'ANAAC']
          ];
          __app.V.pts = pts.map(p => p.slice());
          __app.V.labels = pts.map(([x, y, c]) => ({ x, y, c, pos: true, t: 1 }));
          __app.V.species = ['PELON', 'PHORU', 'ANAAC'];
          __app.setStep('dot');
        })()""")
        await pg.wait_for_timeout(200)

        async def tap_img(x, y):
            box = await pg.locator("#cv").bounding_box()
            v = await pg.evaluate("({s: __app.V.s, tx: __app.V.tx, ty: __app.V.ty})")
            await pg.mouse.click(box["x"] + v["tx"] + x * v["s"], box["y"] + v["ty"] + y * v["s"])
            await pg.wait_for_timeout(80)

        # active species is ANAAC (last added). A tap on a PELON dot must not remove it.
        await pg.evaluate("__app.addPhotoSpecies('ANAAC')")  # already present: just make active
        before = await pg.evaluate("__app.V.pts.length")
        await tap_img(80, 80)
        after_pts = await pg.evaluate("__app.V.pts.map(p => p[2])")
        check("tap on another species does not remove that dot", after_pts.count("PELON") == 4, str(after_pts))
        check("tap beside or on another species adds an active-species dot", after_pts.count("ANAAC") == 3, f"before {before} after {after_pts}")

        # undo the accidental add, then switch to PELON and remove one pelican
        await pg.evaluate("__app.undo()")
        await pg.click('#spBar [data-sp="PELON"]')
        await pg.wait_for_timeout(100)
        await tap_img(80, 80)
        left = await pg.evaluate("__app.V.pts.filter(p => p[2] === 'PELON').length")
        others = await pg.evaluate("__app.V.pts.filter(p => p[2] !== 'PELON').length")
        check("tap removes a dot of the active species", left == 3, str(left))
        check("other species dots stay", others == 5, str(others))

        # undo restores the pelican across the species switch
        await pg.evaluate("__app.undo()")
        restored = await pg.evaluate("__app.V.pts.filter(p => p[2] === 'PELON').length")
        check("undo restores a dot of another species", restored == 4, str(restored))

        counts = await pg.evaluate("Object.fromEntries(__app.photoSpecies().map(c => [c, __app.speciesCount(c)]))")
        check("per-species counts", counts == {"PELON": 4, "PHORU": 3, "ANAAC": 2}, str(counts))

        await pg.click("#stDone")
        await pg.wait_for_timeout(200)
        summary = await pg.locator("#stepCard").inner_text()
        check("check step lists every species", all(s in summary for s in ("4", "3", "2")), summary.replace("\n", " | "))
        check("one notebook field per species", await pg.locator(".eyeIn").count() == 3)
        await pg.fill('.eyeIn[data-sp="PELON"]', '5'); await pg.fill('.eyeIn[data-sp="PHORU"]', '3')
        await pg.screenshot(path=str(_mk() / "15b_check_species.png"))
        await pg.click("#stPromise")
        await pg.click("#stSave")
        await pg.wait_for_timeout(800)

        recs = await pg.evaluate("__app.RECORDS().filter(r => r.photoId).map(r => [r.sp, r.count, r.quality, r.source, r.photoId])")
        check("one record per species", len(recs) == 3, str(recs))
        check("records share one photo id", len({r[4] for r in recs}) == 1, str(recs))
        eyes = await pg.evaluate("Object.fromEntries(__app.RECORDS().filter(r => r.photoId).map(r => [r.sp, r.eye]))")
        check("notebook count kept per species", eyes == {"PELON": 5, "PHORU": 3, "ANAAC": None}, str(eyes))
        check("record counts match", sorted((r[0], r[1]) for r in recs) == [("ANAAC", 2), ("PELON", 4), ("PHORU", 3)], str(recs))

        sid = recs[0][4]
        meta = await pg.evaluate(f"""(async () => {{
          const p = await __app.DB.get('{sid}');
          const {{ blob, ...meta }} = p;
          return meta;
        }})()""")
        check("session species is an array", meta.get("species") == ["PELON", "PHORU", "ANAAC"], str(meta.get("species")))
        check("session colors use the coral first", (meta.get("colors") or {}).get("PELON") == "#ff4b2b", str(meta.get("colors")))
        check("session counts", meta.get("counts") == {"PELON": 4, "PHORU": 3, "ANAAC": 2}, str(meta.get("counts")))
        check("every dot keeps its species code", all(len(pt) == 3 and pt[2] in meta["species"] for pt in meta.get("pts", [])), str(len(meta.get("pts", []))))
        check("upload version constant is 4", "version:4" in open(pathlib.Path(__file__).resolve().parent.parent / "src" / "app.html").read())

        rows = await pg.evaluate("__app.countRows()")
        codes = sorted(r[5] for r in rows)
        check("IWC sheet has one row per species", codes == ["ANAAC", "PELON", "PHORU"], str(codes))
        by = {r[5]: r[7] for r in rows}
        check("IWC counts", by == {"PELON": 4, "PHORU": 3, "ANAAC": 2}, str(by))

        # grid estimates per species on a fresh photo
        await pg.evaluate("""(async () => {
          const d = __app.makeDemo();
          __app.go('photo');
          await __app.loadImage(d.url, d.n);
          __app.V.species = ['PELON', 'PHORU', 'ANAAC'];
          __app.V.zone = { x: 20, y: 20, w: __app.V.W - 40, h: __app.V.H - 40 };
          __app.makeGrid();
          const g = __app.V.sample;
          const put = (code, n) => {
            let placed = 0;
            for (let y = g.zone.y + 4; y < g.zone.y + g.zone.h && placed < n; y += 6)
              for (let x = g.zone.x + 4; x < g.zone.x + g.zone.w && placed < n; x += 6)
                if (__app.inGrid([x, y], g)) { __app.V.pts.push([x, y, code]); placed++; }
            return placed;
          };
          window.__gridPlaced = { PELON: put('PELON', 6), PHORU: put('PHORU', 4), ANAAC: put('ANAAC', 2) };
        })()""")
        placed = await pg.evaluate("window.__gridPlaced")
        est = await pg.evaluate("""Object.fromEntries(__app.photoSpecies().map(c => {
          const e = __app.estimateOf(c); return [c, e && e.est];
        }))""")
        f = await pg.evaluate("__app.V.sample.f")
        expect = {c: round(placed[c] / f) for c in placed}
        check("grid estimate is per species", est == expect, f"placed {placed} f {f} est {est} expect {expect}")

        print("page errors:", errs)
        check("no page errors", not errs, str(errs))
        await b.close()

    if FAILS:
        raise SystemExit("failed: " + ", ".join(FAILS))
    print("all multispecies checks passed")

asyncio.run(main())
