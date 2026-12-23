"""A new ranger's first session, end to end, at phone size, with screenshots.
Also proves the send queue: a tiny local inbox stands in for the Google Apps Script web app."""
import asyncio, json, threading, base64, os
from http.server import BaseHTTPRequestHandler, HTTPServer
from playwright.async_api import async_playwright
import pathlib as _pl
APP_URL = (_pl.Path(__file__).resolve().parent.parent / 'dist' / 'index.html').as_uri()   # the built app in this repository

GOT = []
class Inbox(BaseHTTPRequestHandler):
    """Behaves like backend/apps_script/Code.gs: uploads are checked for shape, reads need the read key."""
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        def reply(o):
            self.send_response(200); self.send_header('Access-Control-Allow-Origin', '*'); self.send_header('Content-Type', 'application/json'); self.end_headers()
            self.wfile.write(json.dumps(o).encode())
        if body.get('action'):
            if body.get('key') != 'test-read-key': return reply({'ok': False, 'error': 'bad read key'})
            if body['action'] == 'list':
                return reply({'ok': True, 'files': [{'day': d, 'name': n, 'id': f'{d}/{n}', 'size': os.path.getsize(f'inbox/{d}/{n}')} for d in os.listdir('inbox') for n in os.listdir(f'inbox/{d}')]})
            return reply({'ok': True, 'name': body['id'], 'b64': base64.b64encode(open('inbox/' + body['id'], 'rb').read()).decode()})
        GOT.append({k: (len(v) if k == 'jpg' else v) for k, v in body.items()})
        if body.get('app') != 'flock-count': return reply({'ok': False, 'error': 'unknown app'})
        day = (body.get('visit') or {}).get('date') or body['record']['v']['date']; os.makedirs(f'inbox/{day}', exist_ok=True)
        name = f"session_{body['id']}" if body['kind'] == 'session' else f"record_{body['record']['id']}"
        if body.get('jpg'): open(f'inbox/{day}/{name}.jpg', 'wb').write(base64.b64decode(body.pop('jpg')))
        json.dump(body, open(f'inbox/{day}/{name}.json', 'w')); reply({'ok': True})
    def log_message(self, *a): pass
srv = HTTPServer(('127.0.0.1', 8765), Inbox); threading.Thread(target=srv.serve_forever, daemon=True).start()

os.makedirs('ui', exist_ok=True)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=False, accept_downloads=True)
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
        await pg.goto(APP_URL); await pg.wait_for_timeout(500)
        shot = lambda n: pg.screenshot(path=f'ui/{n}.png')
        # first run
        for i in range(3): await shot(f'01_intro{i+1}'); await pg.click('#introNext'); await pg.wait_for_timeout(200)
        await pg.fill('#introName', 'Mamadou Sow'); await shot('01_intro4')
        await pg.click('#introNext'); await pg.wait_for_timeout(900)                       # starts the guided example
        await shot('02_tut_species'); await pg.click('#stNext'); await pg.wait_for_timeout(300)
        box = await pg.locator('#cv').bounding_box()
        V = await pg.evaluate("({W:__app.V.W,H:__app.V.H,s:__app.V.s,tx:__app.V.tx,ty:__app.V.ty})")
        demo = await pg.evaluate("__app.makeDemo({small:true}).pos")
        async def toS_(x, y):
            bb = await pg.locator('#cv').bounding_box(); v = await pg.evaluate("({s:__app.V.s,tx:__app.V.tx,ty:__app.V.ty})")
            return (bb['x'] + v['tx'] + x * v['s'], bb['y'] + v['ty'] + y * v['s'])
        toS = None
        await shot('03_tut_size')
        x0, y0 = await toS_(demo[0][0] - 12, demo[0][1] - 9); x1, y1 = await toS_(demo[0][0] + 12, demo[0][1] + 9)
        await pg.mouse.move(x0, y0); await pg.mouse.down(); await pg.mouse.move(x1, y1, steps=6); await pg.mouse.up(); await pg.wait_for_timeout(400)
        await shot('04_tut_extent'); await pg.click('#stFew'); await pg.wait_for_timeout(300)
        print('auto zoom when dotting starts (want > 1x fit):', round(await pg.evaluate('__app.V.s') / V['s'], 1)); await shot('04b_tut_zoomed')
        await pg.click('#fitBtn'); await pg.wait_for_timeout(200)
        for (x, y, s) in demo[:5]:
            await pg.mouse.click(*(await toS_(x, y))); await pg.wait_for_timeout(80)
        await shot('05_tut_remove')
        await pg.mouse.click(*(await toS_(demo[0][0], demo[0][1]))); await pg.wait_for_timeout(200)
        for (x, y, s) in demo[5:]:
            await pg.mouse.click(*(await toS_(x, y))); await pg.wait_for_timeout(30)
        await shot('06_tut_rest'); await pg.click('#stDone'); await pg.wait_for_timeout(300); await shot('07_tut_end')
        print('tutorial: records saved (want 0):', await pg.evaluate("__app.RECORDS().length"), ' dots placed', await pg.evaluate("__app.V.pts.length"), 'of', len(demo))
        await pg.click('#tutHome'); await pg.wait_for_timeout(300); await shot('08_home_nosite')
        # settings: sending address and key, as the project lead would set them once
        await pg.click('[data-go="settings"]'); await pg.wait_for_timeout(200)
        await pg.click('#s-settings details.more summary'); await pg.fill('#setUpload', 'http://127.0.0.1:8765/exec'); await pg.dispatch_event('#setUpload', 'change')
        await shot('09_settings')
        await pg.go_back(); await pg.wait_for_timeout(200)
        # today's site
        await pg.click('#todayBtn'); await pg.wait_for_timeout(300); await pg.fill('#vSite', 'Djoudj Grand Lac'); await shot('10_today')
        await pg.click('#visitSheet [data-close]'); await pg.wait_for_timeout(300); await shot('11_home')
        # a real photo: the big example flock, through the squares path
        await pg.click('[data-go="photo"]'); await pg.wait_for_timeout(200); await shot('12_photo_empty')
        await pg.evaluate("(()=>{const d=__app.makeDemo(); __app.loadImage(d.url, d.n)})()"); await pg.wait_for_timeout(900)
        await pg.click('#stNext'); await pg.wait_for_timeout(200); await pg.click('#stSkip'); await pg.wait_for_timeout(200)
        await pg.click('#stMany'); await pg.wait_for_timeout(200); await shot('13_zone')
        box = await pg.locator('#cv').bounding_box()
        await pg.mouse.move(box['x'] + 30, box['y'] + box['height'] * .3); await pg.mouse.down(); await pg.mouse.move(box['x'] + box['width'] - 30, box['y'] + box['height'] * .85, steps=8); await pg.mouse.up(); await pg.wait_for_timeout(400)
        print('tool dots before dotting (want 0 in learning period):', await pg.evaluate("__app.V.pts.length"))
        # dot every true bird that falls inside a square, as a careful counter would
        await pg.evaluate("""(()=>{ const d=__app.makeDemo(); const V=__app.V; for (const [x,y] of d.pos) if (__app.inGrid([x,y], V.sample)) { V.pts.push([x,y,'PELON']); V.labels.push({x,y,c:'PELON',pos:true,t:1}); } __app.setStep('dot'); })()""")
        await pg.wait_for_timeout(300); await shot('14_dot_squares')
        await pg.click('#stDone'); await pg.wait_for_timeout(200); await pg.fill('#eyeIn', '350'); await shot('15_check')
        await pg.click('#stSave'); await pg.wait_for_timeout(300)
        print('save without ticking the promise blocked (want 0 records):', await pg.evaluate("__app.RECORDS().length"))
        await pg.click('#stPromise'); await pg.click('#stSave'); await pg.wait_for_timeout(1500); await shot('16_saved')
        print('records:', await pg.evaluate("__app.RECORDS().map(r=>[r.sp,r.count,r.quality,r.source,r.by])"), ' truth', await pg.evaluate("__app.makeDemo().n"))
        await pg.click('#stHome'); await pg.wait_for_timeout(300)
        # count by hand
        await pg.click('[data-go="tally"]'); await pg.wait_for_timeout(200)
        for _ in range(3): await pg.click('#tapBtn')
        await pg.click('[data-add="10"]'); await shot('17_tally'); await pg.click('#tallySave'); await pg.wait_for_timeout(1200)
        await pg.go_back(); await pg.wait_for_timeout(200)
        await pg.click('[data-go="list"]'); await pg.wait_for_timeout(200); await shot('18_list'); await pg.go_back()
        await pg.click('[data-go="send"]'); await pg.wait_for_timeout(600); await shot('19_send')
        print('queue after sending (want 0):', await pg.evaluate("__app.QUEUE().length"), ' inbox received', len(GOT), 'items:', [(g['kind'], g.get('jpg', 0) > 1000) for g in GOT])
        await pg.click('#s-send details.more summary'); await pg.wait_for_timeout(200); await shot('20_send_more')
        await pg.go_back(); await pg.click('[data-help="home"]'); await pg.wait_for_timeout(300); await pg.click('#helpBody details'); await shot('21_help')
        # English
        await pg.click('#helpSheet [data-close]'); await pg.wait_for_timeout(300); await pg.click('#langBtn'); await pg.wait_for_timeout(200); await shot('22_home_en')
        print('page errors:', errs); await b.close()
asyncio.run(main())
s = GOT[0] if GOT else {}
print('first upload: kind', s.get('kind'), '| meta keys', sorted(s.get('meta', {}).keys())[:12], '| dots', len(s.get('meta', {}).get('pts', [])))

# the weekly run's download step, against the same stand-in inbox: it must get back exactly what the phone sent
import subprocess, sys, zipfile
env = dict(os.environ, INBOX_URL='http://127.0.0.1:8765/exec', INBOX_READ_KEY='test-read-key')
print(subprocess.run([sys.executable, '../backend/fetch_drive.py', 'fetched', 'fetched.zip'], env=env, capture_output=True, text=True).stdout.strip())
z = zipfile.ZipFile('fetched.zip'); print('fetched photos.csv rows:', len(z.read('photos.csv').decode().splitlines()) - 1, '| dots:', len(z.read('points.csv').decode().splitlines()) - 1, '| hand counts:', len(z.read('records.csv').decode().splitlines()) - 1)
env['INBOX_READ_KEY'] = 'wrong'
print('with a wrong key:', subprocess.run([sys.executable, '../backend/fetch_drive.py', 'fetched2', 'f2.zip'], env=env, capture_output=True, text=True).stderr.strip()[-60:])
