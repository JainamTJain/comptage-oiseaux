"""Overlapping photos: the 'part already counted' tool greys a rectangle, removes its dots, refuses taps there,
and the saved fully-dotted area leaves it out."""
import asyncio, pathlib
from shotlang import SFX, LANGJS
def _mk():
    import pathlib as _p; d=_p.Path(__file__).resolve().parent/('ui'+SFX); d.mkdir(exist_ok=True); return d
from playwright.async_api import async_playwright

APP_URL = (pathlib.Path(__file__).resolve().parent.parent / "dist" / "index.html").as_uri()
FAILS = []
def check(name, cond, detail=""):
    print(("PASS" if cond else "FAIL"), name, detail)
    if not cond: FAILS.append(name)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        if LANGJS: await pg.add_init_script(LANGJS)
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(APP_URL); await pg.wait_for_timeout(400)
        await pg.evaluate("""(() => { document.querySelector('#intro').classList.remove('on');
          __app.PREFS.onboarded = true; __app.PREFS.name = 'Test'; __app.PREFS.lab = true;
          const v = __app.VISIT(); v.site = 'Djoudj Grand Lac'; v.date = '2027-01-15'; })()""")
        await pg.evaluate("(async () => { const d = __app.makeDemo(); __app.go('photo'); await __app.loadImage(d.url, d.n); })()")
        await pg.wait_for_timeout(700)
        await pg.click("#stSp"); await pg.wait_for_timeout(200); await pg.click('[data-code="PELON"]'); await pg.wait_for_timeout(150)
        await pg.click("#stNext"); await pg.wait_for_timeout(150); await pg.click("#stSkip"); await pg.wait_for_timeout(150)
        await pg.click("#stFew"); await pg.wait_for_timeout(400)
        # dots spread over the photo
        await pg.evaluate("""(() => { const V = __app.V; for (let i = 0; i < 40; i++){ const x = (i % 10 + .5) * V.W / 10, y = (Math.floor(i / 10) + .5) * V.H / 4; V.pts.push([x, y, 'PELON']); V.labels.push({x, y, c:'PELON', pos:true, t:i}); } __app.setStep('dot'); })()""")
        await pg.wait_for_timeout(200)
        await pg.click("#moreBtn"); await pg.wait_for_timeout(300)
        check("tool offered while dotting", await pg.is_visible("#tMask"))
        await pg.click("#tMask"); await pg.wait_for_timeout(300)
        check("mask mode on", await pg.evaluate("__app.V.mode") == "mask")
        # drag over the left 30 % of the photo, in screen coordinates
        box = await pg.locator('#cv').bounding_box()
        pos = await pg.evaluate("(() => { const V = __app.V; const sx = x => x * V.s + V.tx, sy = y => y * V.s + V.ty; return [sx(0), sy(0), sx(V.W * .3), sy(V.H)]; })()")
        await pg.mouse.move(box['x'] + pos[0] + 2, box['y'] + pos[1] + 2); await pg.mouse.down()
        await pg.mouse.move(box['x'] + pos[2], box['y'] + pos[3] - 2, steps=10); await pg.mouse.up(); await pg.wait_for_timeout(300)
        masks = await pg.evaluate("__app.V.masks")
        n = await pg.evaluate("__app.V.pts.length")
        check("one grey part made", len(masks) == 1, str(masks))
        check("dots in the grey part removed (3 columns of 10 x 4)", n == 28, str(n))
        await pg.screenshot(path=str(_mk() / "30_mask.png"))
        # a tap inside is refused
        tx = box['x'] + pos[0] + (pos[2] - pos[0]) / 2; ty = box['y'] + (pos[1] + pos[3]) / 2
        await pg.mouse.click(tx, ty); await pg.wait_for_timeout(300)
        check("tap in the grey part adds nothing", await pg.evaluate("__app.V.pts.length") == n)
        reg = await pg.evaluate("__app.completeRegion()")
        W = await pg.evaluate("__app.V.W"); H = await pg.evaluate("__app.V.H")
        area = sum(r['w'] * r['h'] for r in reg['rects'])
        check("fully dotted area = photo minus grey part", abs(area - W * H * 0.7) / (W * H) < 0.02, f"{area} vs {W*H*0.7}")
        check("no promised rectangle overlaps the grey part", not any(min(r['x']+r['w'], m['x']+m['w']) - max(r['x'], m['x']) > 0.5 and min(r['y']+r['h'], m['y']+m['h']) - max(r['y'], m['y']) > 0.5 for r in reg['rects'] for m in masks), str(reg['rects'][:3]))
        await pg.click("#stDone"); await pg.wait_for_timeout(200)
        check("check step explains the grey part", await pg.locator(".ckmask").count() == 1)
        await pg.screenshot(path=str(_mk() / "31_mask_check.png"))
        await pg.click("#stPromise"); await pg.click("#stSave"); await pg.wait_for_timeout(800)
        sess = await pg.evaluate("(async () => { const id = __app.QUEUE().filter(x => !x.includes(':')).pop(); const s = await __app.DB.get(id); return { masks:s.masks, n:s.pts.length, complete:s.complete }; })()")
        check("session keeps the grey part and the reduced area", len(sess['masks']) == 1 and sess['n'] == 28 and len(sess['complete']['rects']) >= 1, str(sess)[:200])
        # undo brings the dots back in a fresh case
        check("no page errors", not errs, str(errs))

        # January 2027: the tool can no longer be left on by surprise; parts snap to the edge, adjust and come off one by one
        pg = await b.new_page(viewport={"width": 390, "height": 844}); errs2 = []; pg.on("pageerror", lambda e: errs2.append(str(e)))
        pg.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
        await pg.goto(APP_URL); await pg.wait_for_timeout(300)
        await pg.evaluate("""(async () => { document.querySelector('#intro').classList.remove('on'); __app.PREFS.onboarded = true; __app.PREFS.name = 'Test'; __app.PREFS.lab = true;
          const v = __app.VISIT(); v.site = 'Djoudj'; v.date = '2027-01-15'; const d = __app.makeDemo(); __app.go('photo'); await __app.loadImage(d.url, d.n); })()""")
        await pg.wait_for_timeout(600)
        await pg.click("#stSp"); await pg.wait_for_timeout(150); await pg.click('[data-code="PELON"]'); await pg.wait_for_timeout(150)
        await pg.click("#stNext"); await pg.wait_for_timeout(150); await pg.click("#stSkip"); await pg.wait_for_timeout(150); await pg.click("#stFew"); await pg.wait_for_timeout(300)
        await pg.evaluate("""(() => { const V = __app.V; for (let i = 0; i < 40; i++){ const x = (i % 10 + .5) * V.W / 10, y = (Math.floor(i / 10) + .5) * V.H / 4; V.pts.push([x, y, 'PELON']); V.labels.push({x, y, c:'PELON', pos:true, t:i}); } __app.setStep('dot'); })()""")
        await pg.wait_for_timeout(200)
        box = await pg.locator('#cv').bounding_box()
        S = "(() => { const V = __app.V; return [V.s, V.tx, V.ty, V.W, V.H]; })()"
        async def at(fx, fy):
            s_, tx_, ty_, W_, H_ = await pg.evaluate(S); return box['x'] + fx * W_ * s_ + tx_, box['y'] + fy * H_ * s_ + ty_
        await pg.click("#moreBtn"); await pg.wait_for_timeout(250); await pg.click("#tMask"); await pg.wait_for_timeout(250)
        check("a bar over the photo says the tool is on", await pg.is_visible("#maskBar"))
        x, y = await at(.5, .5); await pg.mouse.click(x, y); await pg.wait_for_timeout(200)
        check("a tap instead of a drag keeps the tool on, with the bar still visible", await pg.evaluate("__app.V.mode") == "mask" and await pg.is_visible("#maskBar"))
        await pg.click("#maskCancel"); await pg.wait_for_timeout(150)
        check("Annuler leaves the tool: back to dotting", await pg.evaluate("__app.V.mode") == "edit" and not await pg.is_visible("#maskBar"))
        await pg.mouse.click(x + 7, y + 31); await pg.wait_for_timeout(200)
        check("... and a tap places a dot again", await pg.evaluate("__app.V.pts.length") == 41)
        await pg.click("#undoBtn"); await pg.wait_for_timeout(150)
        # draw a strip that stops 2 % short of the right edge and of the top and bottom: it snaps to the edges
        await pg.click("#moreBtn"); await pg.wait_for_timeout(250); await pg.click("#tMask"); await pg.wait_for_timeout(250)
        x0, y0 = await at(.72, .03); x1, y1 = await at(.98, .97)
        await pg.mouse.move(x0, y0); await pg.mouse.down(); await pg.mouse.move(x1, y1, steps=8); await pg.mouse.up(); await pg.wait_for_timeout(250)
        m = (await pg.evaluate("__app.V.masks"))[0]; W, H = (await pg.evaluate(S))[3:]
        check("a strip ending near the edge snaps to it", abs(m['x'] + m['w'] - W) < 1 and m['y'] == 0 and abs(m['h'] - H) < 1, str(m))
        check("the tool turns itself off after drawing", await pg.evaluate("__app.V.mode") == "edit")
        n0 = await pg.evaluate("__app.V.pts.length")
        # drag the inner edge's handle from 72 % to 45 %: the part grows and the dots it now covers go
        hx, hy = await at(m['x'] / W, .5); tx, _ = await at(.45, .5)
        await pg.mouse.move(hx, hy); await pg.mouse.down(); await pg.mouse.move(tx, hy, steps=8); await pg.mouse.up(); await pg.wait_for_timeout(250)
        m2 = (await pg.evaluate("__app.V.masks"))[0]
        check("dragging the handle moves the edge", abs(m2['x'] / W - .45) < .03, f"{m['x'] / W:.2f} -> {m2['x'] / W:.2f}")
        check("dots under the moved edge are removed", await pg.evaluate("__app.V.pts.length") < n0)
        check("one undo puts the edge back", (await pg.evaluate("(__app.undo(), __app.V.masks[0].x)")) == m['x'])
        # a tap inside the part asks, then removes that part only
        cx, cy = await at(.9, .5); await pg.mouse.click(cx, cy); await pg.wait_for_timeout(250)
        check("tapping a grey part removes it after a question", (await pg.evaluate("(__app.V.masks || []).length")) == 0)
        check("no page errors (tool behaviour)", not errs2, str(errs2))
        await b.close()
    print("ALL PASSED" if not FAILS else f"{len(FAILS)} FAILED: {FAILS}")

asyncio.run(main())
