import pathlib as _pl
APP_URL = (_pl.Path(__file__).resolve().parent.parent / 'dist' / 'index.html').as_uri()   # the built app in this repository
import asyncio
from playwright.async_api import async_playwright
async def m():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(APP_URL); await pg.wait_for_timeout(300)
        await pg.evaluate("document.querySelector('#intro').classList.remove('on')")
        await pg.evaluate("""(async()=>{ const d=__app.makeDemo({small:true}); __app.go('photo'); await __app.loadImage(d.url, d.n);
               const s=d.pos[0][2]; __app.V.birdArea = (24*s)*(14*s)*0.62; await new Promise(r => setTimeout(r, 300)); __app.setStep('dot'); })()""")
        await pg.wait_for_timeout(400)
        box = await pg.locator('#cv').bounding_box(); heads = await pg.evaluate("__app.makeDemo({small:true}).pos.map(([x,y,s]) => [x + 5*s, y - 4*s])"); v = await pg.evaluate("({s:__app.V.s,tx:__app.V.tx,ty:__app.V.ty})")
        hx, hy = sorted(heads, key=lambda h: abs(v['tx'] + h[0] * v['s'] - box['width'] / 2) + abs(v['ty'] + h[1] * v['s'] - box['height'] / 2))[0]
        cx, cy = box['x'] + v['tx'] + hx * v['s'] - 15, box['y'] + v['ty'] + hy * v['s'] - 8
        print('under finger:', await pg.evaluate(f"document.elementFromPoint({cx},{cy}).id"), 'mode', await pg.evaluate("__app.V.mode"))
        await pg.mouse.move(cx, cy); await pg.mouse.down(); await pg.wait_for_timeout(450)
        print('loupe display:', await pg.evaluate("getComputedStyle(document.querySelector('#loupe')).display"))
        await pg.mouse.move(cx + 15, cy + 8, steps=5); await pg.wait_for_timeout(100)
        await pg.screenshot(path='ui/loupe.png')
        await pg.mouse.up(); await pg.wait_for_timeout(100)
        print('dots after lift:', await pg.evaluate("__app.V.pts.length"), 'errors', errs)
        await b.close()
asyncio.run(m())
