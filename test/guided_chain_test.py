"""Guided example chain: several species first, then the path after dotting.
Run the multi-species example, finish, start the chain, step through every stage.
At the end QUEUE, RECORDS and localStorage lines must be byte-identical to before,
and the page must raise no error. Nothing is saved or sent.
Run: python3 test/guided_chain_test.py
"""
import asyncio, json, os, pathlib
from playwright.async_api import async_playwright

HERE = pathlib.Path(__file__).resolve().parent
os.chdir(HERE)
APP = (HERE.parent / "dist" / "index.html").as_uri()
OUT = HERE / "ui_chain"
FAILS = []


def check(name, cond, detail=""):
    print(("PASS" if cond else "FAIL"), name, detail)
    if not cond:
        FAILS.append(name)


async def finish_example(pg, empty_records=True):
    await pg.evaluate("""(() => {
      document.querySelector('#intro').classList.remove('on');
      __app.PREFS.onboarded = true; __app.PREFS.name = 'Mamadou Sow'; __app.PREFS.lab = true;
    })()""")
    await pg.evaluate("__app.openTutChooser()")
    await pg.wait_for_timeout(200)
    first = await pg.locator("[data-tut]").first.get_attribute("data-tut")
    check("chooser puts several species first", first == "2")
    check("several species is marked recommended", await pg.locator("[data-tut='2'] .tutrec").count() == 1)
    await pg.click('[data-tut="2"]')
    await pg.wait_for_timeout(900)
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
    await pg.click("#stFew")
    await pg.wait_for_timeout(350)
    await pg.click("#fitBtn")
    await pg.wait_for_timeout(150)

    for x, y, code in pos:
        await tapBird(x, y)
        await pg.wait_for_timeout(20)
    await pg.click("#stDone")
    await pg.wait_for_timeout(200)

    by = {}
    for x, y, code in pos:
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
            if code != "EUDAL":
                await tapBird(x, y)
                await pg.wait_for_timeout(30)
    await pg.click("#stDone")
    await pg.wait_for_timeout(200)
    await pg.click("#stSort")
    await pg.wait_for_timeout(400)
    if await pg.locator("#stAccept").count() and not await pg.locator("#stAccept").is_disabled():
        await pg.click("#stAccept")
        await pg.wait_for_timeout(250)
    for x, y, code in pos:
        if await pg.locator(f'.spchip[data-sp="{code}"]').count():
            await pg.click(f'.spchip[data-sp="{code}"]')
        await pg.wait_for_timeout(20)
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
    check("end card offers the chain", await pg.locator("#tutChain").count() == 1)
    check("chain button is on screen", await pg.locator("#tutChain").is_visible())
    if empty_records:
        check("nothing saved after the example", await pg.evaluate("__app.RECORDS().length") == 0)
    else:
        check("example still saved nothing new", await pg.evaluate("__app.RECORDS().length") == 1)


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
        await finish_example(pg)
        await pg.screenshot(path=str(OUT / "01_end.png"))

        before = await pg.evaluate("""(() => ({
          queue: localStorage.getItem('flock.queue'),
          records: localStorage.getItem('flock.records'),
          lines: localStorage.getItem('flock.lines'),
          QUEUE: JSON.stringify(__app.QUEUE()),
          RECORDS: JSON.stringify(__app.RECORDS())
        }))()""")

        await pg.click("#tutChain")
        await pg.wait_for_timeout(500)
        stages = [
            ("record", "#chainRec"),
            ("send", "#sendStatus"),
            ("captain list", "[data-ses='chainEx']"),
            ("captain photo", "#viewCv"),
            ("captain map", "#rvMap"),
            ("captain flags", ".rv-facts"),
            ("captain judge", "#rvBack"),
            ("colonel sheet", ".tm-table"),
            ("colonel doubles", ".tm-dbl"),
            ("colonel transition", "#tmPhase"),
            ("export", "#xIWC"),
            ("end", "#chainEnd"),
        ]
        seen = []
        for i in range(20):
            if await pg.locator("#tourRoot").count() == 0 or await pg.locator("#tourRoot").is_hidden():
                break
            title = (await pg.text_content("#tourH") or "").strip()
            seen.append(title)
            await pg.screenshot(path=str(OUT / f"{i+1:02d}.png"))
            print("   ", title)
            if i < len(stages):
                name, sel = stages[i]
                vis = await pg.locator(sel).count() and await pg.locator(sel).first.is_visible()
                check(f"stage {name} visible", vis, sel)
            await pg.click("#tourNext")
            await pg.wait_for_timeout(550)
        check("every chain stage was shown", len(seen) == len(stages), str(seen))
        after = await pg.evaluate("""(() => ({
          queue: localStorage.getItem('flock.queue'),
          records: localStorage.getItem('flock.records'),
          lines: localStorage.getItem('flock.lines'),
          QUEUE: JSON.stringify(__app.QUEUE()),
          RECORDS: JSON.stringify(__app.RECORDS())
        }))()""")
        check("QUEUE byte-identical", after["QUEUE"] == before["QUEUE"] and after["queue"] == before["queue"])
        check("RECORDS byte-identical", after["RECORDS"] == before["RECORDS"] and after["records"] == before["records"])
        check("localStorage lines byte-identical", after["lines"] == before["lines"])
        check("nothing saved after the chain", await pg.evaluate("__app.RECORDS().length") == 0)
        check("nothing queued after the chain", await pg.evaluate("__app.QUEUE().length") == 0)
        check("unsigned home is restored", "DJ-02" not in (await pg.text_content("#hello") or ""))
        check("page errors", not errs, str(errs))

        # signed-in phone: the chain must leave the real account, queue, records and lines untouched
        pg2 = await b.new_page(viewport={"width": 412, "height": 900}, device_scale_factor=2)
        errs2 = []
        pg2.on("pageerror", lambda e: errs2.append(str(e)))
        pg2.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
        await pg2.goto(APP)
        await pg2.wait_for_timeout(400)
        auth = {"token": "b" * 64, "user": {"code": "DJ-07", "name": "Mamadou Sow", "role": "ranger", "sector": "S1", "line": "S1-P1", "must_change": False, "active": True}}
        rec = {"id": "keep1", "at": "2027-01-01T08:00:00.000Z", "sp": "PELON", "count": 7, "quality": 0, "source": "tally", "by": "DJ-07", "v": {"site": "Djoudj Grand Lac", "date": "2027-01-01"}}
        lines = [{"id": "S1-P1", "sector": "S1", "name": "Petit mirador", "path": [[-16.20126, 16.37927]], "side": "both", "reach": 700, "fan": [0, 120], "notes": ""}]
        await pg2.evaluate(
            """([auth, rec, lines]) => {
              localStorage.setItem('flock.prefs', JSON.stringify({onboarded:true, tourSeen:true, name:'DJ-07', lab:true, upload:'', uploadSet:true}));
              localStorage.setItem('flock.visit', JSON.stringify({site:'Djoudj Grand Lac', date:'2027-01-01'}));
              localStorage.setItem('flock.auth', JSON.stringify(auth));
              localStorage.setItem('flock.records', JSON.stringify([rec]));
              localStorage.setItem('flock.queue', JSON.stringify(['keepSess']));
              localStorage.setItem('flock.lines', JSON.stringify(lines));
              localStorage.setItem('flock.assign', JSON.stringify({'DJ-07':'S1-P1'}));
            }""",
            [auth, rec, lines],
        )
        await pg2.reload()
        await pg2.wait_for_timeout(500)
        check("signed-in session survived reload", await pg2.evaluate("JSON.parse(localStorage.getItem('flock.auth') || 'null') && JSON.parse(localStorage.getItem('flock.auth')).user.code") == "DJ-07")
        await finish_example(pg2, empty_records=False)
        before2 = await pg2.evaluate("""(() => ({
          queue: localStorage.getItem('flock.queue'),
          records: localStorage.getItem('flock.records'),
          lines: localStorage.getItem('flock.lines'),
          assign: localStorage.getItem('flock.assign'),
          auth: localStorage.getItem('flock.auth'),
          QUEUE: JSON.stringify(__app.QUEUE()),
          RECORDS: JSON.stringify(__app.RECORDS())
        }))()""")
        await pg2.click("#tutChain")
        await pg2.wait_for_timeout(500)
        for i in range(20):
            if await pg2.locator("#tourRoot").count() == 0 or await pg2.locator("#tourRoot").is_hidden():
                break
            if i == 8:
                check("neighbouring lines look at the same ground", await pg2.locator(".tm-geo.same").count() >= 1)
            if i == 5:
                facts = pg2.locator(".rv-facts").first
                box = await facts.bounding_box()
                card = await pg2.locator("#tourCard").bounding_box()
                overlap = box and card and not (box["y"] + box["height"] < card["y"] or card["y"] + card["height"] < box["y"])
                check("captain warnings are not covered by the tour card", box and not overlap)
            await pg2.click("#tourNext")
            await pg2.wait_for_timeout(550)
        after2 = await pg2.evaluate("""(() => ({
          queue: localStorage.getItem('flock.queue'),
          records: localStorage.getItem('flock.records'),
          lines: localStorage.getItem('flock.lines'),
          assign: localStorage.getItem('flock.assign'),
          auth: localStorage.getItem('flock.auth'),
          QUEUE: JSON.stringify(__app.QUEUE()),
          RECORDS: JSON.stringify(__app.RECORDS())
        }))()""")
        check("signed-in QUEUE byte-identical", after2["QUEUE"] == before2["QUEUE"] and after2["queue"] == before2["queue"])
        check("signed-in RECORDS byte-identical", after2["RECORDS"] == before2["RECORDS"] and after2["records"] == before2["records"])
        check("signed-in lines byte-identical", after2["lines"] == before2["lines"] and after2["assign"] == before2["assign"])
        check("signed-in auth byte-identical", after2["auth"] == before2["auth"])
        check("signed-in page errors", not errs2, str(errs2))
        await b.close()
    if FAILS:
        raise SystemExit("FAILED: " + "; ".join(FAILS))
    print("guided_chain_test: all checks passed")


asyncio.run(main())
