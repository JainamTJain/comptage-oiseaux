"""Sectors and lines of sight on the phone, in demo mode (no server): the captain draws a line that overlaps another
and sees the warning; a photo far from its author's line is flagged in review, with a small map; possible double
counts carry what the photos' positions say; the eco guard sees his line on the home screen and how to follow it.
Also: a second view of the same group is never added to the first (the IWC sheet keeps the larger view), and the
"where are the birds" choice is saved with the record.
Run: python3 test/sectors_test.py        Screenshots: test/ui_sectors/
"""
import asyncio, json, os, pathlib
from playwright.async_api import async_playwright

HERE = pathlib.Path(__file__).parent
APP = (HERE / '..' / 'dist' / 'index.html').resolve().as_uri()
OUT = HERE / 'ui_sectors'; OUT.mkdir(exist_ok=True)
FAILS = []
def check(m, c):
    print(('  ok   ' if c else '  FAIL ') + m)
    if not c: FAILS.append(m)

def user(code, role, sector, line=''):
    return {'token': 'a' * 64, 'user': {'code': code, 'name': '', 'role': role, 'sector': sector, 'line': line, 'must_change': False, 'active': True}}

async def open_demo(b, w, h, auth):
    pg = await b.new_page(viewport={'width': w, 'height': h})
    errs, reqs = [], []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('request', lambda r: reqs.append(r.url) if 'workers.dev' in r.url or '127.0.0.1' in r.url else None)
    pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
    await pg.goto(APP)
    await pg.evaluate("localStorage.setItem('flock.prefs', JSON.stringify({onboarded:true, tourSeen:true, name:'T', upload:'', uploadSet:true})); localStorage.setItem('flock.visit', JSON.stringify({site:'Djoudj Grand Lac', date:new Date().toISOString().slice(0,10)})); localStorage.setItem('flock.auth', %s)" % json.dumps(json.dumps(auth)))
    await pg.reload(); await pg.wait_for_timeout(400)
    reqs.clear()
    await pg.evaluate("window.__tour.start()"); await pg.wait_for_timeout(300)
    await pg.evaluate("document.querySelector('#tourRoot').hidden = true")
    return pg, errs, reqs

async def tap_map(pg, lon, lat):
    xy = await pg.evaluate("""([lon, lat]) => { const v = SECT._m.view, el = document.querySelector('#mapCanvas'), r = el.getBoundingClientRect(), q = GEO.xy([lon, lat]);
      const vb = el.querySelector('svg').viewBox.baseVal; return [r.left + (q[0] - vb.x) / vb.width * r.width, r.top + (-q[1] - vb.y) / vb.height * r.height]; }""", [lon, lat])
    await pg.mouse.click(xy[0], xy[1]); await pg.wait_for_timeout(120)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()

        print('captain: lines of the sector, a new overlapping line, saving')
        pg, errs, reqs = await open_demo(b, 1440, 900, user('CAP-N', 'captain', 'S1'))
        await pg.evaluate("__app.go('home')"); await pg.wait_for_timeout(300)
        check('home card sums up the sector', '2 lignes' in (await pg.text_content('#postD')))
        await pg.click('#tabbar [data-go="map"]'); await pg.wait_for_timeout(1500)
        check('both lines listed', await pg.locator('.lines-list .ln').count() == 2)
        chk = await pg.text_content('ul.chk')
        check('no overlap between the two demo lines', 'Aucun chevauchement' in chk)
        check('sector water coverage is measured', 'Eau du secteur couverte' in chk)
        await pg.click('#lnAdd'); await pg.wait_for_timeout(200)
        for lon, lat in [(-16.2040, 16.383), (-16.2036, 16.395), (-16.2030, 16.408)]:
            await tap_map(pg, lon, lat)
        await pg.fill('#lnName', 'Essai, au large'); await pg.wait_for_timeout(700)
        chk = await pg.text_content('ul.chk')
        check('a line drawn beside the west-shore line is flagged as overlapping', 'couvrent la même eau' in chk)
        check('the new line has three points', await pg.evaluate("SECT._m.edit.lines[2].path.length") == 3)
        await pg.screenshot(path=str(OUT / 'captain_overlap_1440.png'))
        await pg.select_option('#lnWho', 'DJ-02'); await pg.wait_for_timeout(100)
        await pg.click('#lnDone'); await pg.click('#lnSave'); await pg.wait_for_timeout(600)
        check('saved: three lines in the sector', len([l for l in await pg.evaluate("SECT.lines()") if l['sector'] == 'S1']) == 3)
        check('DJ-02 now follows the new line', await pg.evaluate("SECT._m.edit.assign['DJ-02']") == 'S1-L2')

        print('captain: photo checks in review, double counts')
        await pg.click('#teamTile'); await pg.wait_for_timeout(1200)
        txt = await pg.text_content('#tmBody')
        check('a photo taken far from its line is flagged', 'm de sa ligne' in txt)
        await pg.click('[data-ses="d4"]'); await pg.wait_for_timeout(900)
        check('the photo view shows a map of the line and what the photo saw', await pg.locator('#rvMap svg .m-wedge').count() == 1)
        await pg.screenshot(path=str(OUT / 'captain_review_map_1440.png'))
        await pg.evaluate("closeSheets()")
        await pg.click('[data-tab="results"]'); await pg.wait_for_timeout(900)
        check('the double-count group says what the photos show', await pg.locator('.tm-geo').count() >= 1)
        check('results show the transition panel only to colonel and admins', await pg.locator('text=Passage progressif').count() == 0)
        check('no request reached a server in demo mode', not reqs)
        check('no page errors (captain)', not errs)
        await pg.close()

        print('colonel: sector areas, transition panel')
        pg, errs, reqs = await open_demo(b, 1440, 900, user('COL-01', 'colonel', ''))
        await pg.click('#teamTile'); await pg.wait_for_timeout(900)
        await pg.click('[data-tab="results"]'); await pg.wait_for_timeout(900)
        check('the colonel sees the transition panel', await pg.locator('text=Passage progressif').count() == 1)
        await pg.click('#tabbar [data-go="map"]'); await pg.wait_for_timeout(900)
        await pg.select_option('#mSec', 'S2'); await pg.wait_for_timeout(600)
        await pg.click('#arDraw')
        for lon, lat in [(-16.27, 16.368), (-16.22, 16.368), (-16.22, 16.392), (-16.27, 16.392)]:
            await tap_map(pg, lon, lat)
        await pg.click('#arSave'); await pg.wait_for_timeout(500)
        area = await pg.evaluate("TEAM.sectors().find(s => s.id === 'S2').geo.area")
        check('the colonel redraws S2 (closed ring of 5 points)', len(area) == 5 and area[0] == area[-1])
        check('no page errors (colonel)', not errs)
        await pg.close()

        print('eco guard: his line on the home screen and the map')
        pg, errs, reqs = await open_demo(b, 412, 900, user('DJ-01', 'ranger', 'S1', 'S1-L1'))
        await pg.evaluate("__app.go('home')"); await pg.wait_for_timeout(500)
        check('home shows his line', 'Grand Lac, rive ouest' in (await pg.text_content('#postH')))
        check('with the side and the distance in words', 'côté droit (est)' in (await pg.text_content('#postD')) and '450 m' in (await pg.text_content('#postD')))
        await pg.screenshot(path=str(OUT / 'ranger_home_412.png'))
        await pg.click('#postCard'); await pg.wait_for_timeout(800)
        check('the map says how to follow the line', await pg.locator('ol.how li').count() == 5)
        check('an eco guard cannot edit lines', await pg.locator('#lnAdd').count() == 0)
        await pg.screenshot(path=str(OUT / 'ranger_map_412.png'))
        check('tab bar hidden while dotting a photo', await pg.evaluate("__app.go('photo'), getComputedStyle(document.querySelector('#tabbar')).display") == 'none')
        check('no page errors (eco guard)', not errs)
        await pg.close()

        print('second view of a group, and where the birds are')
        pg = await b.new_page(viewport={'width': 390, 'height': 844}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(APP); await pg.wait_for_timeout(300)
        rows = await pg.evaluate("""(() => {
          const v = { site:'Djoudj', code:'SN1', date:'2027-01-15', countType:'W', coverage:'U', method:'BT', water:'U', ice:'N', tidal:'N', weather:'U', disturbed:'U', part:'' };
          const recs = [
            { sp:'EGRGA', count:30, quality:0, photoId:'p1', v:Object.assign({}, v, { where:'trees' }) },
            { sp:'PHACA', count:12, quality:0, photoId:'p1', v },
            { sp:'EGRGA', count:41, quality:0, photoId:'p2', v:Object.assign({}, v, { grp:'p1', where:'trees' }) },
            { sp:'PHACA', count:9, quality:0, photoId:'p2', v:Object.assign({}, v, { grp:'p1' }) },
            { sp:'EGRGA', count:5, quality:0, photoId:'p3', v } ];
          return __app.countRows(recs).map(r => [r[5], r[7]]);
        })()""")
        got = dict(rows)
        check(f'second view: egrets 41 + another flock 5 = 46 (not 76) {got}', got.get('EGRGA') == 46)
        check('second view: cormorants keep the larger view, 12 (not 21)', got.get('PHACA') == 12)
        # the check step offers the choice, and the record keeps it
        await pg.evaluate("""(async () => { document.querySelector('#intro').classList.remove('on'); __app.PREFS.onboarded = true; __app.PREFS.name = 'T'; __app.PREFS.lab = true;
          const v = __app.VISIT(); v.site = 'Djoudj Grand Lac'; v.date = '2027-01-15';
          const d = __app.makeDemo(); __app.go('photo'); await __app.loadImage(d.url, d.n); })()""")
        await pg.wait_for_timeout(600)
        await pg.click('#stSp'); await pg.wait_for_timeout(150); await pg.click('[data-code="EGRGA"]'); await pg.wait_for_timeout(150)
        await pg.click('#stNext'); await pg.wait_for_timeout(150); await pg.click('#stSkip'); await pg.wait_for_timeout(150); await pg.click('#stFew'); await pg.wait_for_timeout(300)
        check('"I\'m done" is greyed out before the first dot', await pg.is_disabled('#stDone'))
        box = await pg.locator('#cv').bounding_box()
        await pg.mouse.click(box['x'] + box['width'] * 0.4, box['y'] + box['height'] * 0.4); await pg.wait_for_timeout(200)
        check('"I\'m done" turns on as soon as a bird is tapped', not await pg.is_disabled('#stDone'))
        await pg.click('#undoBtn'); await pg.wait_for_timeout(150)
        check('... and greys out again when that dot is undone', await pg.is_disabled('#stDone'))
        await pg.evaluate("(() => { const pts = [[100, 100, 'EGRGA'], [160, 120, 'EGRGA'], [220, 140, 'EGRGA']]; __app.V.pts = pts.map(p => p.slice()); __app.V.labels = pts.map(([x, y, c]) => ({ x, y, c, pos:true, t:1 })); __app.setStep('dot'); })()")
        await pg.wait_for_timeout(200)
        await pg.click('#stDone'); await pg.wait_for_timeout(300)
        await pg.click('#stWhere [data-v="trees"]'); await pg.wait_for_timeout(200)
        check('choosing "in trees" shows what to do', 'feuillage' in (await pg.text_content('#stepCard')))
        await pg.screenshot(path=str(OUT / 'check_trees_390.png'))
        await pg.click('#stPromise'); await pg.click('#stSave'); await pg.wait_for_timeout(500)
        check('the record keeps where the birds were', await pg.evaluate("__app.RECORDS().filter(r => r.photoId).every(r => r.v.where === 'trees')"))
        check('the saved card offers another angle of the same group', await pg.locator('#stView2').count() == 1)
        check('no page errors (photo)', not errs)
        await b.close()
    print('\n' + ('ALL PASSED' if not FAILS else f'{len(FAILS)} FAILED'))
    raise SystemExit(1 if FAILS else 0)

asyncio.run(main())
