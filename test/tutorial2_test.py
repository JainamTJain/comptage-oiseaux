"""Second guided example: a drone photo looking straight down, three species.
Tap every truth position, name three birds of each species, sort, accept the sure suggestions,
then check the end-card numbers. Nothing is saved. Run: python3 test/tutorial2_test.py
"""
import asyncio, os, pathlib
from playwright.async_api import async_playwright

HERE = pathlib.Path(__file__).resolve().parent
os.chdir(HERE)
APP = (HERE.parent / "dist" / "index.html").as_uri()
OUT = HERE / "ui_tut2"
FAILS = []


def check(name, cond, detail=""):
    print(("PASS" if cond else "FAIL"), name, detail)
    if not cond:
        FAILS.append(name)


async def main():
    OUT.mkdir(exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={"width": 412, "height": 900}, device_scale_factor=2)
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
        await pg.goto(APP)
        await pg.wait_for_timeout(400)
        await pg.evaluate("""(() => {
          document.querySelector('#intro').classList.remove('on');
          __app.PREFS.onboarded = true; __app.PREFS.name = 'Mamadou Sow'; __app.PREFS.lab = true;
        })()""")

        await pg.evaluate("__app.openTutChooser()")
        await pg.wait_for_timeout(200)
        check("chooser offers both examples", await pg.locator("[data-tut]").count() == 2)
        await pg.screenshot(path=str(OUT / "01_chooser.png"))
        await pg.click('[data-tut="2"]')
        await pg.wait_for_timeout(900)
        await pg.screenshot(path=str(OUT / "02_intro.png"))
        check("example 2 intro card", await pg.locator("#tut2Go").count() == 1)
        check("photo treated as aerial", await pg.evaluate("__app.V.photo && __app.V.photo.view === 'aerial'"))
        check("learning period: no tool dots", await pg.evaluate("__app.V.pts.length") == 0)
        await pg.click("#tut2Go")
        await pg.wait_for_timeout(250)
        await pg.click("#stNext")
        await pg.wait_for_timeout(250)

        pos = await pg.evaluate("__app.TUT2.pos")
        tw = await pg.evaluate("__app.TUT2.w")
        scale = (await pg.evaluate("__app.V.W")) / tw

        async def toS(x, y):
            bb = await pg.locator("#cv").bounding_box()
            v = await pg.evaluate("({s:__app.V.s,tx:__app.V.tx,ty:__app.V.ty})")
            return (bb["x"] + v["tx"] + x * scale * v["s"], bb["y"] + v["ty"] + y * scale * v["s"])

        async def tapBird(x, y):
            # zoom so two close birds stay separable, then tap the truth position
            ix, iy = x * scale, y * scale
            await pg.evaluate(
                """([ix, iy]) => {
                  const r = document.querySelector('#cv').getBoundingClientRect();
                  const V = __app.V; V.s = 1.8; V.userZoom = true;
                  V.tx = r.width / 2 - ix * V.s; V.ty = r.height / 2 - iy * V.s;
                }""",
                [ix, iy],
            )
            bb = await pg.locator("#cv").bounding_box()
            await pg.mouse.click(bb["x"] + bb["width"] / 2, bb["y"] + bb["height"] / 2)

        x0, y0 = pos[0][0], pos[0][1]
        a = await toS(x0 - 22, y0 - 18)
        c = await toS(x0 + 22, y0 + 18)
        await pg.mouse.move(*a)
        await pg.mouse.down()
        await pg.mouse.move(*c, steps=6)
        await pg.mouse.up()
        await pg.wait_for_timeout(350)
        check("aerial photo skips the far size box", await pg.evaluate("!__app.V.sizeBox2 && __app.F.step === 'extent'"))
        await pg.screenshot(path=str(OUT / "03_extent.png"))
        await pg.click("#stFew")
        await pg.wait_for_timeout(350)
        await pg.click("#fitBtn")
        await pg.wait_for_timeout(150)

        for x, y, code in pos:
            await tapBird(x, y)
            await pg.wait_for_timeout(20)
        await pg.screenshot(path=str(OUT / "04_dotted.png"))
        check("every bird dotted", await pg.evaluate("__app.V.pts.length") == len(pos), str(await pg.evaluate("__app.V.pts.length")))
        await pg.click("#stDone")
        await pg.wait_for_timeout(200)
        check("naming stage", "Nommez" in ((await pg.text_content("#stepCard h3")) or ""))

        by = {}
        for i, (x, y, code) in enumerate(pos):
            by.setdefault(code, []).append((x, y))
        for code, birds in by.items():
            if code != "EUDAL":
                await pg.click("#spAdd")
                await pg.wait_for_timeout(200)
                await pg.fill("#spSearch", code)
                await pg.wait_for_timeout(150)
                await pg.click(f'[data-code="{code}"]')
                await pg.wait_for_timeout(150)
            else:
                await pg.click('.spchip[data-sp="EUDAL"]')
                await pg.wait_for_timeout(100)
            for x, y in birds[:3]:
                # naming: tap the existing dot. Same species does nothing useful if already named;
                # another species is renamed. For EUDAL the dots are already that species after counting.
                if code != "EUDAL":
                    await tapBird(x, y)
                    await pg.wait_for_timeout(30)
        await pg.screenshot(path=str(OUT / "05_named.png"))
        named = await pg.evaluate("""(() => {
          const n = {};
          for (const p of __app.V.pts) n[p[2]] = (n[p[2]] || 0) + 1;
          return n;
        })()""")
        check("three named of each other species", named.get("EGRAL", 0) >= 3 and named.get("AJAAJ", 0) >= 3, str(named))
        if await pg.locator("#stDone").is_disabled():
            print("name counts", await pg.evaluate("(() => { const n={}; for (const p of __app.V.pts) n[p[2]]=(n[p[2]]||0)+1; return n; })()"))
        await pg.click("#stDone")
        await pg.wait_for_timeout(200)
        check("sort stage", await pg.locator("#stSort").count() == 1)
        await pg.click("#stSort")
        await pg.wait_for_timeout(400)
        await pg.screenshot(path=str(OUT / "06_sort.png"))
        if await pg.locator("#stAccept").count() and not await pg.locator("#stAccept").is_disabled():
            await pg.click("#stAccept")
            await pg.wait_for_timeout(250)

        # check dashed rings: put remaining dots on the truth species by tapping
        for x, y, code in pos:
            if await pg.locator(f'.spchip[data-sp="{code}"]').count():
                await pg.click(f'.spchip[data-sp="{code}"]')
            await pg.wait_for_timeout(20)
            # find nearest dot; if wrong species, tap to rename
            wrong = await pg.evaluate(
                """([x, y, code, sc]) => {
                  const pts = __app.V.pts; let bi = -1, bd = 1e9;
                  for (let i = 0; i < pts.length; i++) {
                    const d = (pts[i][0] - x * sc) ** 2 + (pts[i][1] - y * sc) ** 2;
                    if (d < bd) { bd = d; bi = i; }
                  }
                  return bi >= 0 && pts[bi][2] !== code;
                }""",
                [x, y, code, scale],
            )
            if wrong:
                await tapBird(x, y)
                await pg.wait_for_timeout(20)

        await pg.click("#stDone")
        await pg.wait_for_timeout(400)
        await pg.screenshot(path=str(OUT / "07_end.png"))
        card = await pg.text_content("#stepCard")
        rings = await pg.evaluate("__app.V.tutRings")
        check("end card is shown", "Bravo" in card or "Well done" in card)
        check("credit on the end card", "EverWatch benchmark (Garner, Weinstein et al.), CC0" in card)
        check("nothing saved", await pg.evaluate("__app.RECORDS().length") == 0)
        n = len(pos)
        miss = len(rings["miss"]) if rings else -1
        extra = len(rings["extra"]) if rings else -1
        wrongn = len(rings.get("wrong") or []) if rings else -1
        print("end rings missed", miss, "extra", extra, "wrong", wrongn, "of", n)
        check("found every bird", miss == 0, f"missed {miss}")
        check("no extra dots", extra == 0, f"extra {extra}")
        check("species match the truth", wrongn == 0, f"wrong {wrongn}")
        check("per-species table", await pg.locator(".tut2tab tr").count() >= 4)
        check("finished example remembered", 2 in (await pg.evaluate("__app.PREFS.tutDone || []")))
        check("page errors", not errs, str(errs))
        await b.close()
    if FAILS:
        raise SystemExit("FAILED: " + "; ".join(FAILS))
    print("tutorial2_test: all checks passed")


asyncio.run(main())
