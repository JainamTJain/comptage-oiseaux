"""A new ranger's first session, end to end, at phone size, with screenshots.
Also proves the send queue end to end: phone -> the real inbox Worker (run locally) -> the weekly download."""
import asyncio, json, os
from shotlang import SFX, LANGJS
from playwright.async_api import async_playwright
import pathlib as _pl
os.chdir(_pl.Path(__file__).resolve().parent)   # paths below are relative to test/
APP_URL = (_pl.Path(__file__).resolve().parent.parent / 'dist' / 'index.html').as_uri()   # the built app in this repository

# The inbox is the real one: backend/cloudflare/worker.js, run on this computer by Cloudflare's own runtime
# (npx wrangler dev, with storage kept in a throwaway folder). Nothing leaves the computer.
import shutil, subprocess, sys, time, urllib.request
WR = os.environ.get('WRANGLER', 'npx wrangler'); INBOX = 'http://127.0.0.1:8787'
shutil.rmtree('wr-state', ignore_errors=True)
subprocess.run(f'{WR} d1 execute comptage-db --local --persist-to {os.path.abspath("wr-state")} --file=schema.sql'.split(), cwd='../backend/cloudflare', check=True, capture_output=True)
wr = subprocess.Popen(f'{WR} dev --local --port 8787 --ip 127.0.0.1 --persist-to {os.path.abspath("wr-state")}'.split(), cwd='../backend/cloudflare', stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
for _ in range(60):
    try: urllib.request.urlopen(INBOX, timeout=1); break
    except Exception: time.sleep(0.5)
KEY = json.loads(urllib.request.urlopen(INBOX + '/setup').read())['read_key']
def inbox(body, path='', token=None):
    req = urllib.request.Request(INBOX + path, data=json.dumps(body).encode(), headers=dict({'Content-Type': 'text/plain'}, **({'X-Token': token} if token else {})))
    try: return json.loads(urllib.request.urlopen(req).read())
    except urllib.error.HTTPError as e: return json.loads(e.read())
try: urllib.request.urlopen(INBOX + '/setup'); print('second /setup must refuse: False')
except urllib.error.HTTPError as e: print('second /setup must refuse:', json.loads(e.read())['ok'] is False)
# accounts: the first administrator, then a ranger with a temporary passcode (as a captain would hand it over)
ADM_TMP = json.loads(urllib.request.urlopen(INBOX + '/setup-admin').read())['temporary_passcode']
ADM = inbox({'code': 'ADM-01', 'passcode': ADM_TMP}, '/auth/login')['token']; inbox({'old': ADM_TMP, 'new': '482915'}, '/auth/change', ADM)
RANGER_TMP = inbox({'code': 'DJ-07', 'name': 'Mamadou Sow', 'role': 'ranger', 'sector': 'S1'}, '/people/create', ADM)['temporary_passcode']
print('a stranger\'s upload is refused:', inbox({'app': 'flock-count', 'kind': 'record', 'record': {'id': 'abcdef', 'count': 1, 'sp': 'PELON', 'v': {}}}, '/upload'))

os.makedirs('ui'+SFX, exist_ok=True)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=False, accept_downloads=True)
        if LANGJS: await ctx.add_init_script(LANGJS)
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
        await pg.goto(APP_URL); await pg.wait_for_timeout(500)
        shot = lambda n: pg.screenshot(path=f'ui{SFX}/{n}.png')
        # first run
        for i in range(3): await shot(f'01_intro{i+1}'); await pg.click('#introNext'); await pg.wait_for_timeout(200)
        await pg.fill('#introName', 'Mamadou Sow'); await shot('01_intro4')
        await pg.click('#introNext'); await pg.wait_for_selector('[data-tut="1"]'); await pg.click('[data-tut="1"]'); await pg.wait_for_timeout(900)                       # starts the pelican example
        await shot('02_tut_species'); await pg.click('#stNext'); await pg.wait_for_timeout(300)
        box = await pg.locator('#cv').bounding_box()
        V = await pg.evaluate("({W:__app.V.W,H:__app.V.H,s:__app.V.s,tx:__app.V.tx,ty:__app.V.ty})")
        demo = await pg.evaluate("__app.TUT.pos")   # the real pelican photo: 36 birds placed by hand
        async def toS_(x, y):
            bb = await pg.locator('#cv').bounding_box(); v = await pg.evaluate("({s:__app.V.s,tx:__app.V.tx,ty:__app.V.ty})")
            return (bb['x'] + v['tx'] + x * v['s'], bb['y'] + v['ty'] + y * v['s'])
        toS = None
        await shot('03_tut_size')
        x0, y0 = await toS_(demo[0][0] - 24, demo[0][1] - 18); x1, y1 = await toS_(demo[0][0] + 24, demo[0][1] + 18)
        await pg.mouse.move(x0, y0); await pg.mouse.down(); await pg.mouse.move(x1, y1, steps=6); await pg.mouse.up(); await pg.wait_for_timeout(400)
        await shot('04_tut_extent'); await pg.click('#stFew'); await pg.wait_for_timeout(300)
        print('auto zoom when dotting starts (want > 1x fit):', round(await pg.evaluate('__app.V.s') / V['s'], 1)); await shot('04b_tut_zoomed')
        await pg.click('#fitBtn'); await pg.wait_for_timeout(200)
        for (x, y) in demo[:5]:
            await pg.mouse.click(*(await toS_(x, y))); await pg.wait_for_timeout(80)
        await shot('05_tut_remove')
        await pg.mouse.click(*(await toS_(demo[0][0], demo[0][1]))); await pg.wait_for_timeout(200)
        for (x, y) in demo[5:-3]:   # leave 3 birds out: the end card must ring them
            await pg.mouse.click(*(await toS_(x, y))); await pg.wait_for_timeout(30)
        await shot('06_tut_rest'); await pg.click('#stDone'); await pg.wait_for_timeout(300); await shot('07_tut_end')
        print('tutorial: records saved (want 0):', await pg.evaluate("__app.RECORDS().length"), ' dots placed', await pg.evaluate("__app.V.pts.length"), 'of', len(demo), '| missed rings (want 4: the removed one and the 3 left out):', await pg.evaluate("__app.V.tutRings && __app.V.tutRings.miss.length"))
        await pg.click('#tutHome'); await pg.wait_for_timeout(300); await shot('08_home_nosite')
        # settings: sending address and key, as the project lead would set them once
        await pg.click('[data-go="settings"]'); await pg.wait_for_timeout(200)
        await pg.click('#s-settings details.more summary'); await pg.fill('#setUpload', INBOX); await pg.dispatch_event('#setUpload', 'change')
        await shot('09_settings')
        await pg.go_back(); await pg.wait_for_timeout(200)
        # sign in with the temporary passcode, then choose one's own (until then nothing can be sent)
        await pg.click('#tryBar'); await pg.wait_for_timeout(300)
        await pg.fill('#aCode', 'dj-07'); await pg.fill('#aPass', RANGER_TMP); await pg.click('#aGo'); await pg.wait_for_timeout(700)
        await pg.fill('#aNew', '913572'); await pg.fill('#aNew2', '913572'); await shot('09b_first_passcode'); await pg.click('#aGo'); await pg.wait_for_timeout(900)
        if await pg.query_selector('#tourOfferLater'): await pg.click('#tourOfferLater'); await pg.wait_for_timeout(200)
        print('signed in as (want DJ-07):', await pg.evaluate("JSON.parse(localStorage.getItem('flock.auth')).user.code"), '| labeller now the code:', await pg.evaluate('__app.PREFS.name'))
        # today's site
        await pg.click('#todayBtn'); await pg.wait_for_timeout(300); await pg.fill('#vSite', 'Djoudj Grand Lac'); await shot('10_today')
        await pg.click('#visitSheet [data-close]'); await pg.wait_for_timeout(300); await shot('11_home')
        # a real photo: the big example flock, through the squares path
        # the photo tile opens the phone's photos directly (no detour through the guided example)
        async with pg.expect_file_chooser(timeout=3000) as fc: await pg.click('.tile.main[data-pick]')
        assert (await fc.value) is not None, 'photo tile must open the photo picker directly'; print('photo tile opens the photo picker directly')
        await pg.evaluate("__app.go('photo')"); await pg.wait_for_timeout(200); await shot('12_photo_empty')
        await pg.evaluate("(()=>{const d=__app.makeDemo(); __app.loadImage(d.url, d.n)})()"); await pg.wait_for_timeout(900)
        await pg.click('#stNext'); await pg.wait_for_timeout(200); await pg.click('#stSkip'); await pg.wait_for_timeout(200)
        await pg.click('#stMany'); await pg.wait_for_timeout(200); await shot('13_zone')
        box = await pg.locator('#cv').bounding_box()
        await pg.mouse.move(box['x'] + 30, box['y'] + box['height'] * .3); await pg.mouse.down(); await pg.mouse.move(box['x'] + box['width'] - 30, box['y'] + box['height'] * .85, steps=8); await pg.mouse.up(); await pg.wait_for_timeout(400)
        print('tool dots before dotting (want 0 in learning period):', await pg.evaluate("__app.V.pts.length"))
        # dot every true bird that falls inside a square, as a careful counter would
        await pg.evaluate("""(()=>{ const d=__app.makeDemo(); const V=__app.V; for (const [x,y] of d.pos) if (__app.inGrid([x,y], V.sample)) { V.pts.push([x,y,'PELON']); V.labels.push({x,y,c:'PELON',pos:true,t:1}); } __app.setStep('dot'); })()""")
        await pg.wait_for_timeout(300); await shot('14_dot_squares')
        await pg.click('#stDone'); await pg.wait_for_timeout(200); await pg.fill('.eyeIn', '350'); await shot('15_check')
        await pg.click('#stSave'); await pg.wait_for_timeout(300)
        print('save without ticking the promise blocked (want 0 records):', await pg.evaluate("__app.RECORDS().length"))
        await pg.click('#stPromise'); await pg.click('#stSave'); await pg.wait_for_timeout(1500); await shot('16_saved')
        print('records:', await pg.evaluate("__app.RECORDS().map(r=>[r.sp,r.count,r.quality,r.source,r.by])"), ' truth', await pg.evaluate("__app.makeDemo().n"))
        await pg.click('#stHome'); await pg.wait_for_timeout(300)
        # a notebook flock with no photo: the number is typed from the notebook
        await pg.click('[data-go="tally"]'); await pg.wait_for_timeout(200)
        await pg.click('#tallySave'); await pg.wait_for_timeout(300)
        assert not await pg.evaluate("__app.RECORDS().some(r=>r.source==='tally')"), 'empty notebook entry must not save'
        await pg.fill('#tallyIn', '13'); await shot('17_tally'); await pg.click('#tallySave'); await pg.wait_for_timeout(1200)
        await pg.go_back(); await pg.wait_for_timeout(200)
        await pg.click('[data-go="list"]'); await pg.wait_for_timeout(200); await shot('18_list'); await pg.go_back()
        await pg.click('[data-go="send"]'); await pg.wait_for_timeout(600); await shot('19_send')
        files = inbox({'action': 'list', 'key': KEY})['files']
        print('queue after sending (want 0):', await pg.evaluate("__app.QUEUE().length"), ' server holds photos', [(f['id'].split('/')[2:4], f['size']) for f in files])
        await pg.click('#s-send details.more summary'); await pg.wait_for_timeout(200); await shot('20_send_more')
        await pg.go_back(); await pg.click('[data-help="home"]'); await pg.wait_for_timeout(300); await pg.click('#helpBody details'); await shot('21_help')
        # English
        await pg.click('#helpSheet [data-close]'); await pg.wait_for_timeout(300); await pg.click('#langBtn'); await pg.wait_for_timeout(300); await shot('22_lang_sheet'); await pg.click('[data-lang=en]'); await pg.wait_for_timeout(300); await shot('22_home_en')
        print('page errors:', errs); await b.close()
asyncio.run(main())
import zipfile
# the weekly run's download step, against the same inbox: it must get back exactly what the phone sent

env = dict(os.environ, INBOX_URL=INBOX, INBOX_READ_KEY=KEY)
print(subprocess.run([sys.executable, '../backend/fetch_inbox.py', 'fetched', 'fetched.zip'], env=env, capture_output=True, text=True).stdout.strip())
z = zipfile.ZipFile('fetched.zip'); print('fetched photos.csv rows:', len(z.read('photos.csv').decode().splitlines()) - 1, '| dots:', len(z.read('points.csv').decode().splitlines()) - 1, '| hand counts:', len(z.read('records.csv').decode().splitlines()) - 1)
env['INBOX_READ_KEY'] = 'wrong'
print('with a wrong key:', subprocess.run([sys.executable, '../backend/fetch_inbox.py', 'fetched2', 'f2.zip'], env=env, capture_output=True, text=True).stderr.strip()[-60:])

m = json.load(open([os.path.join(r, f) for r, _, fs in os.walk('fetched') for f in fs if f.startswith('session_') and f.endswith('.json')][0]))
print('first session: dots', len(m['meta']['pts']), '| promise', (m['meta'].get('complete') or {}).get('type'), '| labeller', m['meta'].get('labeller'), '| sector', m['meta'].get('sector'), '| tap times kept', sum(1 for l in m['meta']['labels'] if l.get('t') is not None))
wr.terminate()
