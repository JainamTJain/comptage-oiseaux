"""Touching birds: tap the head of every bird of the tight example flock and count how many dots land.
Compares the old remove area (one bird radius) with the new one (half a bird radius), at full-photo zoom and at
the app's automatic zoom. The press-and-hold magnifier is tested in loupe_test.py."""
import pathlib as _pl
APP_URL = (_pl.Path(__file__).resolve().parent.parent / 'dist' / 'index.html').as_uri()   # the built app in this repository
import asyncio
from playwright.async_api import async_playwright
async def run(hit_old):
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        await pg.goto(APP_URL); await pg.wait_for_timeout(300)
        await pg.evaluate("document.querySelector('#intro').classList.remove('on')")
        res = {}
        for zoom in ('fit', 'auto'):
            await pg.evaluate("""(async()=>{ const d=__app.makeDemo({small:true}); __app.go('photo'); await __app.loadImage(d.url, d.n);
               const s=d.pos[0][2]; __app.V.birdArea = (24*s)*(14*s)*0.62; __app.V.sizeBox = {x:d.pos[0][0]-12*s,y:d.pos[0][1]-7*s,w:24*s,h:14*s};
               await new Promise(r => setTimeout(r, 300)); __app.setStep('dot'); })()""")
            await pg.wait_for_timeout(300)
            if zoom == 'fit': await pg.click('#fitBtn'); await pg.wait_for_timeout(200)
            if hit_old:   # put back the old rule: one bird radius
                await pg.evaluate("window.__oldHit = true")
            heads = await pg.evaluate("__app.makeDemo({small:true}).pos.map(([x,y,s]) => [x + 5*s, y - 4*s])")
            box = await pg.locator('#cv').bounding_box(); placed = 0; visible = 0
            for (x, y) in heads:
                v = await pg.evaluate("({s:__app.V.s,tx:__app.V.tx,ty:__app.V.ty})")
                sx, sy = v['tx'] + x * v['s'], v['ty'] + y * v['s']
                if not (0 < sx < box['width'] and 0 < sy < box['height']): continue
                el = await pg.evaluate(f"document.elementFromPoint({box['x'] + sx}, {box['y'] + sy}).id")
                if el != 'cv': continue                      # a button sits on top of this bird: a person would pan first
                visible += 1; await pg.mouse.click(box['x'] + sx, box['y'] + sy); await pg.wait_for_timeout(20)
            n = await pg.evaluate("__app.V.pts.length"); res[zoom] = (n, visible)
            if zoom == 'auto':
                res['close'] = await pg.evaluate("""(()=>{ const H=__app.makeDemo({small:true}).pos.map(([x,y,s])=>[x+5*s,y-4*s]); const R=Math.sqrt(__app.V.birdArea/Math.PI);
                  const nn=H.map((a,i)=>Math.min(...H.filter((_,j)=>j!==i).map(b=>Math.hypot(a[0]-b[0],a[1]-b[1]))));
                  return { heads:H.length, old:nn.filter(d=>d<R).length, now:nn.filter(d=>d<Math.max(0.5*R, 6/__app.V.s)).length }; })()""")
        await b.close()
        return res
async def main():
    res = await run(False)
    c = res.pop('close')
    for z, (n, v) in res.items(): print(f"{z:4} zoom: {n} dots from {v} taps on visible, uncovered heads")
    print(f"heads close enough to a neighbour to be erased by mistake: old rule {c['old']} of {c['heads']}, new rule {c['now']} of {c['heads']}")
asyncio.run(main())
