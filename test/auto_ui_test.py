"""Automatic count in the app: after I'm done, the tool's own count appears, with the rings to check,
then the estimate. Also in assist mode (after the learning period), the tool adds the rest after 2 dots.
Run: python3 test/auto_ui_test.py"""
import asyncio, pathlib
from playwright.async_api import async_playwright
HERE = pathlib.Path(__file__).resolve().parent
APP = (HERE.parent / "dist" / "index.html").as_uri()
OUT = HERE / "ui_auto"; FAILS = []
def check(n, c, d=""):
    print(("PASS" if c else "FAIL"), n, d)
    if not c: FAILS.append(n)
async def main():
    OUT.mkdir(exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={"width":412,"height":900}, device_scale_factor=2)
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
        await pg.goto(APP); await pg.wait_for_timeout(400)
        await pg.evaluate("""(async () => { document.querySelector('#intro').classList.remove('on'); __app.PREFS.onboarded = true; __app.PREFS.name = 'Test'; __app.PREFS.lab = true;
          __app.go('photo'); await __app.loadImage(__app.TUT2.url, 0); })()""")
        await pg.wait_for_timeout(500)
        # the person dots 85% of the birds, one species, and reaches the dot step
        await pg.evaluate("""(() => { const A = __app, T = A.TUT2, sc = A.V.W / T.w; A.V.species = ['EUDAL']; A.setStep('dot');
          T.pos.forEach((q, i) => { if (i % 7 !== 3) A.V.pts.push([q[0]*sc, q[1]*sc, 'EUDAL']); }); A.V.birdArea = Math.PI * (T.birdR*sc) ** 2; A.setStep('dot'); })()""")
        n0 = await pg.evaluate("__app.V.pts.length")
        check("no tool rings or count while dotting (learning period)", await pg.locator("#autoBox").count() == 0)
        await pg.click("#stDone"); await pg.wait_for_selector("#autoBox", timeout=8000)
        txt = await pg.inner_text("#autoBox")
        a = await pg.evaluate("__app.AUTO && __app.AUTO.cmp")
        check("the check step shows the automatic count", a and a["auto"] > 30, f"auto {a and a['auto']}, self {a and a['self']}, only tool {a and len(a['onlyAuto'])}")
        check("the person's dots are unchanged by the count", await pg.evaluate("__app.V.pts.length") == n0)
        await pg.screenshot(path=str(OUT / "01_check.png"))
        if await pg.locator("#stAuRev").count():
            await pg.click("#stAuRev"); await pg.wait_for_timeout(300)
            check("review shows the pink-ring card", "rose" in (await pg.inner_text("#stepCard")).lower())
            await pg.screenshot(path=str(OUT / "02_rings.png"))
            # confirm the rings that are real birds (the person taps them)
            await pg.evaluate("""(() => { const A = __app, T = A.TUT2, sc = A.V.W / T.w, R = T.birdR * sc;
              for (const q of A.AUTO.cmp.onlyAuto) if (T.pos.some(t => Math.hypot(t[0]*sc - q[0], t[1]*sc - q[1]) < R * 1.2)) A.V.pts.push([q[0], q[1], 'EUDAL']); })()""")
            await pg.click("#stDone"); await pg.wait_for_selector("#autoBox .auest", timeout=8000)
            c = await pg.evaluate("__app.AUTO.cmp")
            check("after the review, an estimate with an interval", c["reviewed"] and c["est"] and c["lo"] <= c["est"] <= c["hi"], f"estimate {c['est']} [{c['lo']}, {c['hi']}], truth 54")
            check("truth (54) inside the interval", c["lo"] <= 54 <= c["hi"])
            await pg.screenshot(path=str(OUT / "03_estimate.png"))
        # saved with the photo
        await pg.evaluate("(() => { const v = __app.VISIT(); v.site = 'Djoudj test'; v.date = '2027-01-01'; __app.F.promise = true; })()"); await pg.click("#stSave"); await pg.wait_for_timeout(800)
        sid = await pg.evaluate("__app.V.lastSaved")
        saved = await pg.evaluate("(async id => (await __app.DB.get(id)).auto)(__app.V.lastSaved)")
        check("the summary is saved with the photo for the captain", bool(saved) and saved.get("found", 0) > 30, str(saved))
        # assist mode: 2 dots then the tool adds the rest
        await pg.evaluate("""(async () => { const A = __app; A.PREFS.lab = false; await A.loadImage(A.TUT.url, 0); })()""")
        await pg.wait_for_timeout(400)
        await pg.evaluate("""(() => { const A = __app, T = A.TUT, sc = A.V.W / T.w; A.V.species = ['PELON']; A.V.birdArea = Math.PI * (T.birdR*sc) ** 2; A.setStep('dot'); A.V.pts.length = 0;
          T.pos.filter((q, i) => i % 7 === 0).slice(0, 5).forEach(q => A.V.pts.push([q[0]*sc, q[1]*sc, A.V.pts.length ? 'PELON' : 'PELON'])); })()""")
        await pg.evaluate("__app.autoCount(true)"); await pg.wait_for_timeout(1200)
        n = await pg.evaluate("__app.V.pts.length")
        check("assist mode: the tool adds birds after a few dots", 20 <= n <= 50, f"{n} dots for 36 pelicans")
        await pg.screenshot(path=str(OUT / "04_assist.png"))
        # many rings: a stratified sample of 30 is offered and gives an estimate with its margin
        await pg.evaluate("""(async () => { const A = __app; A.PREFS.lab = true; await A.loadImage(A.TUT2.url, 0); })()""")
        await pg.wait_for_timeout(400)
        await pg.evaluate("""(() => { const A = __app, T = A.TUT2, sc = A.V.W / T.w; A.V.species = ['EUDAL']; A.setStep('dot');
          T.pos.forEach((q, i) => { if (i % 4 === 0) A.V.pts.push([q[0]*sc, q[1]*sc, 'EUDAL']); }); A.V.birdArea = Math.PI * (T.birdR*sc) ** 2; A.setStep('dot'); })()""")
        await pg.click("#stDone"); await pg.wait_for_selector("#autoBox", timeout=8000)
        nr = await pg.evaluate("__app.AUTO.cmp.onlyAuto.length")
        if nr > 30:
            check("many rings: a sample is offered", await pg.locator("#stAuSam").count() == 1, f"{nr} rings")
            await pg.click("#stAuSam"); await pg.wait_for_timeout(300)
            shown = await pg.evaluate("__app.V.autoRings ? __app.V.autoRings.length : 0")
            check("only the sampled rings are shown", 25 <= shown <= 33, f"{shown} of {nr}")
            await pg.evaluate("""(() => { const A = __app, T = A.TUT2, sc = A.V.W / T.w, R = T.birdR * sc;
              for (const q of A.V.autoRings) if (T.pos.some(t => Math.hypot(t[0]*sc - q[0], t[1]*sc - q[1]) < R * 1.2)) A.V.pts.push([q[0], q[1], 'EUDAL']); })()""")
            await pg.click("#stDone"); await pg.wait_for_selector("#autoBox .auest", timeout=8000)
            c = await pg.evaluate("__app.AUTO.cmp")
            check("sampled review gives an estimate whose range holds the truth (54)", c["lo"] <= 54 <= c["hi"], f"estimate {c['est']} [{c['lo']}, {c['hi']}]")
            await pg.screenshot(path=str(OUT / "05_sampled.png"))
        else:
            check("many rings: a sample is offered", False, f"only {nr} rings, test photo too easy")
        check("no page errors", not errs, str(errs))
        await b.close()
    print("ALL PASSED" if not FAILS else f"{len(FAILS)} FAILED")
asyncio.run(main())
