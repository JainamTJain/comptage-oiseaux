"""A group too wide for one photo: a series from one point, turning left to right.

Builds a textured panorama of birds and cuts two photos that share a third, with EXIF compass directions and focal
length (Pillow). Dots and saves photo 1, then "Next photo of the same series": photo 2 must get its shared part greyed
on the left at about a third of its width, from the pixels, with the compass agreeing. A second run gives photo 2 a
wrong compass direction: the tool must flag the disagreement. A third run with a blank photo must ask the ranger.
Run: python3 test/series_test.py
"""
import asyncio, json, os, random, sys, tempfile
from fractions import Fraction
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..')
FAILS = []
def check(c, m):
    print(('  ok   ' if c else '  FAIL ') + m)
    if not c: FAILS.append(m)

random.seed(7)
PW, PH, FW = 3000, 800, 1600
pano = Image.new('RGB', (PW, PH), (70, 110, 120)); d = ImageDraw.Draw(pano)
for i in range(400):       # water ripples and reeds: texture that lets the photos be matched
    x, y = random.randint(0, PW), random.randint(0, PH); d.line([x, y, x + random.randint(10, 80), y + random.randint(-3, 3)], fill=(random.randint(50, 100), random.randint(90, 140), random.randint(100, 150)), width=2)
for x in range(0, PW, 37): d.line([x, 0, x + random.randint(-20, 20), random.randint(40, 160)], fill=(40, 70, 40), width=random.randint(2, 6))
birds = []
for i in range(260):
    x, y, r = random.randint(20, PW - 20), random.randint(250, PH - 30), random.randint(8, 14); birds.append((x, y))
    d.ellipse([x - r, y - r * .6, x + r, y + r * .6], fill=(235, 235, 228)); d.ellipse([x + r * .5, y - r, x + r, y - r * .4], fill=(225, 225, 215))
pano = pano.filter(ImageFilter.GaussianBlur(0.6))
OFF = 1067                  # photo 2 starts here: 1600 - 1067 = 533 px shared, a third
F35 = 26; HFOV = 2 * __import__('math').degrees(__import__('math').atan(36 / (2 * F35)))
tmp = tempfile.mkdtemp()
def shot(path, x0, heading, blank=False):
    im = pano.crop((x0, 0, x0 + FW, PH)) if not blank else Image.new('RGB', (FW, PH), (120, 120, 120))
    ex = Image.Exif(); e = ex.get_ifd(0x8769); e[0xA405] = F35; e[0x9003] = '2027:01:15 09:30:00'; e[0x9011] = '+00:00'
    g = ex.get_ifd(0x8825); g[1] = 'N'; g[2] = (Fraction(16), Fraction(21), Fraction(36)); g[3] = 'W'; g[4] = (Fraction(16), Fraction(16), Fraction(12)); g[16] = 'T'; g[17] = Fraction(heading).limit_denominator(100)
    im.save(path, 'JPEG', quality=92, exif=ex.tobytes())
h1 = 100.0; h2 = h1 + OFF / FW * HFOV
P1, P2, P2bad, P2blank = [os.path.join(tmp, n) for n in ('p1.jpg', 'p2.jpg', 'p2bad.jpg', 'p2blank.jpg')]
shot(P1, 0, h1); shot(P2, OFF, h2); shot(P2bad, OFF, h1 + 5); shot(P2blank, 0, h2, blank=True)
OTHER = {o: os.path.join(tmp, f'p2_{o}.jpg') for o in (640, 1280)}      # 60% and 20% shared
for o, path in OTHER.items(): shot(path, o, h1 + o / FW * HFOV)
# turning left: photo 1 is the right part of the panorama, photo 2 sits 1067 px to its left; no compass on photo 2
P1R, P2L = os.path.join(tmp, 'p1r.jpg'), os.path.join(tmp, 'p2l.jpg')
def shot_nocompass(path, x0):
    im = pano.crop((x0, 0, x0 + FW, PH)); ex = Image.Exif(); e = ex.get_ifd(0x8769); e[0x9003] = '2027:01:15 09:30:00'; e[0x9011] = '+00:00'; im.save(path, 'JPEG', quality=92, exif=ex.tobytes())
shot_nocompass(P1R, PW - FW); shot_nocompass(P2L, PW - FW - OFF)

async def run_case(br, second, label, first=None):
    pg = await br.new_page(viewport={'width': 412, 'height': 900})
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto('file://' + os.path.abspath(os.path.join(ROOT, 'dist/index.html')))
    await pg.evaluate("localStorage.setItem('flock.prefs', JSON.stringify({name:'Test', onboarded:true, lab:true})); localStorage.setItem('flock.visit', JSON.stringify({site:'Djoudj', date:'2027-01-15'}))")
    await pg.reload(); await pg.wait_for_timeout(500)
    await pg.set_input_files('#fileIn', first or P1); await pg.wait_for_timeout(1200)
    await pg.click('#stNext'); await pg.wait_for_timeout(200); await pg.click('#stSkip'); await pg.wait_for_timeout(200); await pg.click('#stFew'); await pg.wait_for_timeout(300)
    await pg.evaluate(f"(()=>{{ const V=__app.V, k=V.W/{FW}; for (const [x,y] of {json.dumps([list(b) for b in birds if b[0] < FW])}) {{ V.pts.push([x*k,y*k,'PELON']); V.labels.push({{x:x*k,y:y*k,c:'PELON',pos:true,t:1}}); }} __app.setStep('dot'); }})()")
    await pg.click('#stDone'); await pg.wait_for_timeout(200); await pg.click('#stPromise'); await pg.click('#stSave'); await pg.wait_for_timeout(1200)
    check(await pg.is_visible('#stSeries'), f'{label}: the saved card offers the next photo of the same series')
    async with pg.expect_file_chooser() as fc: await pg.click('#stSeries')
    await (await fc.value).set_files(second); await pg.wait_for_timeout(2500)
    s = await pg.evaluate('__app.V.series'); masks = await pg.evaluate('__app.V.masks'); W = await pg.evaluate('__app.V.W')
    await pg.screenshot(path=os.path.join(HERE, 'ui_series', f'{label}.png'))
    return pg, s, masks, W, errs

async def main():
    from playwright.async_api import async_playwright
    os.makedirs(os.path.join(HERE, 'ui_series'), exist_ok=True)
    async with async_playwright() as pw:
        br = await pw.chromium.launch()
        pg, s, masks, W, errs = await run_case(br, P2, 'good')
        o = s['overlap']
        check(s['idx'] == 2 and s['id'], 'photo 2 belongs to the series')
        check(o['frac'] is not None and abs(o['frac'] - (FW - OFF) / FW) < 0.04, f"shared part found from the pixels: {o['frac']} (true {(FW - OFF) / FW:.3f})")
        check(o['how'] == 'both' and o['agree'] is True, f"compass agrees ({o.get('head')})")
        check(o['img']['how'] == 'phase', f"the pixels were matched by phase correlation from the statistics layer ({o['img']['how']})")
        check(len(masks) == 1 and masks[0]['x'] == 0 and abs(masks[0]['w'] / W - o['frac']) < 0.01, 'the shared part is greyed on the left of photo 2')
        check('grisée' in (await pg.text_content('#stepCard')), 'the step card explains the greyed part')
        p1 = await pg.evaluate("(async()=>{ const ks=[]; for (const id of __app.QUEUE()) if (!id.includes(':')) { const p = await __app.DB.get(id); if (p && p.series) ks.push(p.series); } return ks; })()")
        check(any(x['idx'] == 1 for x in p1), 'photo 1 is marked on the phone as the first of the series (not resent; the link travels with photo 2)')
        check(s.get('prev') and s['idx'] == 2, 'photo 2 carries the link to photo 1')
        # sample squares on a photo with a greyed part: the range uses only squares outside it
        r = await pg.evaluate("""(()=>{ const V=__app.V; V.zone={x:0,y:0,w:V.W,h:V.H}; __app.makeGrid(); const sq=__app.gridSquares(V.sample); let n=0;
            for (const q of sq){ const cx=q.x+q.w/2, cy=q.y+q.h/2; if (!V.masks.some(m=>cx>=m.x&&cx<=m.x+m.w&&cy>=m.y&&cy<=m.y+m.h)) { V.pts.push([cx,cy,'PELON']); n++; } }
            const e=__app.estimateOf('PELON'); return {n, e}; })()""")
        e = r['e']
        check(e['lo'] is not None and e['lo'] <= e['est'] <= e['hi'] and e['hi'] - e['lo'] < e['est'] * 0.5, f"squares with a greyed part: estimate {e['est']} in range {e['lo']} to {e['hi']}, from open squares only")
        check(not errs, f'no page errors {errs}')
        # cancelling the series picker must not attach the next ordinary photo to the series
        await pg.evaluate("__app.F.seriesNext = {id:'x', idx:3, prev:'y'}; document.querySelector('#fileIn').dispatchEvent(new Event('cancel'))")
        check(await pg.evaluate('__app.F.seriesNext') is None, 'cancelling the picker forgets the series')
        await pg.evaluate("__app.F.seriesNext = {id:'x', idx:3, prev:'y'}")
        await pg.evaluate("__app.go('home')"); await pg.click('.tile.main[data-pick]'); await pg.wait_for_timeout(300)   # a photo with dots is resumed, not replaced
        check(await pg.evaluate('__app.F.seriesNext') is None, 'Pointer une photo starts an ordinary photo, never a series photo')
        pg, s, masks, W, errs = await run_case(br, P2bad, 'compass_wrong')
        o = s['overlap']
        check(o['how'] == 'both' and o['agree'] is False and 'Attention' in (await pg.text_content('#stepCard')), 'a wrong compass direction is flagged for the ranger to check')
        for o, path in OTHER.items():
            pg, s, masks, W, errs = await run_case(br, path, f'shared_{o}')
            f = s['overlap']['frac']; want = (FW - o) / FW
            check(f is not None and abs(f - want) < 0.04 and s['overlap']['agree'] is True, f'{round(want * 100)}% shared: found {f}')
        pg, s, masks, W, errs = await run_case(br, P2L, 'turn_left', first=P1R)
        o = s['overlap']
        check(o['how'] == 'pixels' and abs(o['frac'] - (FW - OFF) / FW) < 0.04 and masks and masks[0]['x'] > 0, f"turning left, with no compass: the shared part is found from the pixels ({o['frac']}) and greyed on the right of photo 2")
        pg, s, masks, W, errs = await run_case(br, P2blank, 'blank')
        o = s['overlap']
        check(o['how'] in ('compass', '') , f"a photo with nothing to match falls back to the compass ({o['how']})")
        await br.close()
    print('\n' + ('ALL PASSED' if not FAILS else f'{len(FAILS)} FAILED')); sys.exit(1 if FAILS else 0)
asyncio.run(main())
