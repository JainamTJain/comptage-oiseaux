"""Team version, in the browser, against the real server (wrangler dev + local D1 and KV).

A ranger in try mode (nothing sent), first sign-in with a temporary code, choosing a passcode, the queue leaving,
'My work'; a captain's team view, possible double counts and the combined IWC sheets; an administrator creating
an account, renaming a sector and reading the log. Phone size for the ranger, laptop size for the managers.
Screenshots go to test/ui_team/. Run: python3 test/team_ui_test.py
"""
import asyncio, io, json, os, shutil, subprocess, sys, time, urllib.request, urllib.error, zipfile
from shotlang import SFX, LANGJS
import pathlib as _pl
from playwright.async_api import async_playwright
import openpyxl

HERE = _pl.Path(__file__).resolve().parent
os.chdir(HERE)
APP_URL = (HERE.parent / 'dist' / 'index.html').as_uri()
WR = os.environ.get('WRANGLER', 'npx wrangler').split()
PORT = 8792
SRV = f'http://127.0.0.1:{PORT}'
FAILS = []


def check(cond, msg):
    print(('  ok   ' if cond else '  FAIL ') + msg)
    if not cond:
        FAILS.append(msg)


def call(method, path, body=None, token=None):
    req = urllib.request.Request(SRV + path, data=json.dumps(body).encode() if body is not None else None, method=method)
    req.add_header('Content-Type', 'text/plain')
    if token:
        req.add_header('X-Token', token)
    try:
        return json.loads(urllib.request.urlopen(req, timeout=20).read())
    except urllib.error.HTTPError as e:
        return json.loads(e.read())


def signin_new(code, temp, new):
    tok = call('POST', '/auth/login', {'code': code, 'passcode': temp})['token']
    call('POST', '/auth/change', {'old': temp, 'new': new}, tok)
    return tok


INIT = """(srv => { try {
  const p = JSON.parse(localStorage.getItem('flock.prefs') || '{}');
  if (!p.onboarded) localStorage.setItem('flock.prefs', JSON.stringify(Object.assign(p, { onboarded:true, upload:srv, uploadSet:true })));
} catch(e){} })(%s)""" % json.dumps(SRV)


async def new_page(b, w, h, errs, name):
    ctx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, accept_downloads=True)
    await ctx.add_init_script(INIT)
    if LANGJS: await ctx.add_init_script(LANGJS)
    pg = await ctx.new_page()
    pg.on('pageerror', lambda e: errs.append(f'{name}: {e}'))
    pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
    await pg.goto(APP_URL)
    await pg.wait_for_timeout(500)
    return pg


async def sign_in(pg, code, pw, new=None):
    await pg.click('#tryBar'); await pg.wait_for_timeout(300)
    await pg.fill('#aCode', code.lower()); await pg.fill('#aPass', pw); await pg.click('#aGo'); await pg.wait_for_timeout(700)
    if new:
        await pg.fill('#aNew', new); await pg.fill('#aNew2', new); await pg.click('#aGo'); await pg.wait_for_timeout(900)
    await pg.wait_for_timeout(400)
    if await pg.query_selector('#tourOfferLater'):
        await pg.click('#tourOfferLater'); await pg.wait_for_timeout(200)


async def download(pg, sel):
    async with pg.expect_download() as d:
        await pg.click(sel)
    dl = await d.value
    dest = os.path.join('ui_team', dl.suggested_filename)
    await dl.save_as(dest)
    return dest, dl.suggested_filename


def sheet_rows(path):
    wb = openpyxl.load_workbook(path)
    ws = wb['Counts'] if 'Counts' in wb.sheetnames else wb.worksheets[2]
    rows = [[c.value for c in r] for r in ws.iter_rows(min_row=2) if any(c.value is not None for c in r)]
    return rows


async def run():
    os.makedirs('ui_team'+SFX, exist_ok=True)
    s = call('GET', '/setup-admin'); adm = signin_new('ADM-01', s['temporary_passcode'], '482915')
    cap_tmp = call('POST', '/people/create', {'code': 'CAP-1', 'name': 'Capitaine Ndiaye', 'role': 'captain', 'sector': 'S1'}, adm)['temporary_passcode']
    r1_tmp = call('POST', '/people/create', {'code': 'DJ-01', 'name': 'Agent Sow', 'role': 'ranger', 'sector': 'S1'}, adm)['temporary_passcode']
    r2 = signin_new('DJ-02', call('POST', '/people/create', {'code': 'DJ-02', 'role': 'ranger', 'sector': 'S1'}, adm)['temporary_passcode'], '804216')
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        # ---------------- ranger, phone ----------------
        pg = await new_page(b, 390, 844, errs, 'ranger')
        shot = lambda n: pg.screenshot(path=f'ui_team{SFX}/{n}.png')
        print('ranger, try mode')
        check(await pg.is_visible('#tryBar') and await pg.is_hidden('#teamTile'), 'try mode: a slim sign-in bar, no team tile')
        await shot('01_home_try')
        await pg.click('#todayBtn'); await pg.wait_for_timeout(300); await pg.fill('#vSite', 'Djoudj Grand Lac')
        check(await pg.is_hidden('#vSectorF'), 'no sector choice before signing in')
        await pg.click('#visitSheet [data-close]'); await pg.wait_for_timeout(300)
        await pg.click('[data-go="tally"]'); await pg.wait_for_timeout(200)
        await pg.fill('#tallyIn', '10'); await pg.click('#tallySave'); await pg.wait_for_timeout(800); await pg.go_back(); await pg.wait_for_timeout(200)
        await pg.click('[data-go="send"]'); await pg.wait_for_timeout(500); await shot('02_send_try')
        st = await pg.text_content('#sendStatus')
        check('Mode essai' in st and 'En attente' in st, 'send screen explains try mode and that items wait')
        check(await pg.evaluate('__app.QUEUE().length') == 1, 'hand count waits in the queue')
        check(len(call('GET', '/data', token=adm)['records']) == 0, 'nothing reached the server in try mode')
        check((await pg.text_content('#sendNow')).strip() == 'Se connecter pour envoyer', 'main button asks to sign in')
        await pg.click('#sendNow'); await pg.wait_for_timeout(400); await shot('03_signin')
        await pg.fill('#aCode', 'dj-01'); await pg.fill('#aPass', '000000'); await pg.click('#aGo'); await pg.wait_for_timeout(600)
        check('incorrect' in (await pg.text_content('#aErr')), 'wrong passcode explained in plain French')
        await pg.fill('#aPass', r1_tmp); await pg.click('#aGo'); await pg.wait_for_timeout(700); await shot('04_first_passcode')
        check(await pg.is_visible('#aNew'), 'first sign-in asks to choose a passcode')
        await pg.fill('#aNew', '123456'); await pg.fill('#aNew2', '123456'); await pg.click('#aGo'); await pg.wait_for_timeout(600)
        check('facile' in (await pg.text_content('#aErr')), 'too-easy passcode refused')
        await pg.fill('#aNew', '913572'); await pg.fill('#aNew2', '913570'); await pg.click('#aGo'); await pg.wait_for_timeout(300)
        check('identiques' in (await pg.text_content('#aErr')), 'mismatched passcodes caught on the phone')
        await pg.fill('#aNew2', '913572'); await pg.click('#aGo'); await pg.wait_for_timeout(1500)
        if await pg.query_selector('#tourOfferLater'): await pg.click('#tourOfferLater'); await pg.wait_for_timeout(200)
        check(await pg.evaluate('__app.QUEUE().length') == 0, 'queue sent after sign-in')
        recs = call('GET', '/data', token=adm)['records']
        check(len(recs) == 1 and recs[0]['code'] == 'DJ-01' and recs[0]['sector'] == 'S1', 'hand count on the server with code and sector')
        await pg.go_back(); await pg.wait_for_timeout(300); await shot('05_home_signed')
        check((await pg.text_content('#teamTileH')).strip() == 'Mon travail' and await pg.is_hidden('#tryBar'), 'ranger sees My work, the try bar is gone')
        check((await pg.text_content('#hello')).strip() == 'Bonjour DJ-01', 'greeting uses the code, not a personal name')
        # a photo, squares path, as in ui_walk
        # the photo tile opens the phone's photos directly (no detour through the guided example)
        async with pg.expect_file_chooser(timeout=3000) as fc: await pg.click('.tile.main[data-pick]')
        check((await fc.value) is not None, 'photo tile opens the photo picker directly')
        await pg.evaluate("__app.go('photo')"); await pg.wait_for_timeout(200)
        await pg.evaluate("(()=>{const d=__app.makeDemo(); __app.loadImage(d.url, d.n)})()"); await pg.wait_for_timeout(900)
        await pg.click('#stNext'); await pg.wait_for_timeout(200); await pg.click('#stSkip'); await pg.wait_for_timeout(200)
        await pg.click('#stMany'); await pg.wait_for_timeout(200)
        box = await pg.locator('#cv').bounding_box()
        await pg.mouse.move(box['x'] + 30, box['y'] + box['height'] * .3); await pg.mouse.down(); await pg.mouse.move(box['x'] + box['width'] - 30, box['y'] + box['height'] * .85, steps=8); await pg.mouse.up(); await pg.wait_for_timeout(400)
        await pg.evaluate("""(()=>{ const d=__app.makeDemo(); const V=__app.V; for (const [x,y] of d.pos) if (__app.inGrid([x,y], V.sample)) { V.pts.push([x,y,'PELON']); V.labels.push({x,y,c:'PELON',pos:true,t:1}); } __app.setStep('dot'); })()""")
        await pg.wait_for_timeout(300); await pg.click('#stDone'); await pg.wait_for_timeout(200)
        await pg.fill('.eyeIn', '450')
        await pg.click('#stPromise'); await pg.click('#stSave'); await pg.wait_for_timeout(2500)
        await pg.click('#stHome'); await pg.wait_for_timeout(300)
        d = call('GET', '/data', token=adm)
        check(len(d['sessions']) == 1 and d['sessions'][0]['has_photo'] and d['sessions'][0]['code'] == 'DJ-01', 'photo session and photo on the server')
        await pg.click('#teamTile'); await pg.wait_for_timeout(1200); await shot('06_my_work')
        check('1' in (await pg.text_content('.tm-kpis')), 'My work shows the photo sent')
        await pg.click('[data-ses]'); await pg.wait_for_timeout(1500); await shot('07_view_photo')
        check(await pg.is_visible('#viewCv'), 'ranger opens his own photo with its dots')
        await pg.click('#viewSheet [data-close]'); await pg.wait_for_timeout(300)
        # shared phone: an item another agent left here stays for that agent
        await pg.evaluate("""(()=>{ RECORDS.push({id:'share01', at:new Date().toISOString(), sp:'PELON', count:7, quality:0, source:'tally', photoId:null, eye:null, by:'DJ-02', v:Object.assign({}, VISIT)}); QUEUE.push('r:share01'); QOWN['r:share01']='DJ-02'; persist(); })()""")
        await pg.go_back(); await pg.wait_for_timeout(200); await pg.click('[data-go="send"]'); await pg.wait_for_timeout(500)
        check('DJ-02' in (await pg.text_content('#sendOthers')) and 'Tout est envoy' in (await pg.text_content('#sendStatus')), 'shared phone: another agent\'s item waits for that agent, not sent under DJ-01')
        await shot('08b_send_others')
        await pg.evaluate("""(()=>{ RECORDS = RECORDS.filter(r => r.id !== 'share01'); QUEUE = QUEUE.filter(x => x !== 'r:share01'); persist(); })()"""); await pg.go_back(); await pg.wait_for_timeout(200)
        # another agent's entry on this phone cannot be edited or deleted here
        await pg.evaluate("""(()=>{ RECORDS.push({id:'other01', at:new Date().toISOString(), sp:'PHORU', count:5, quality:0, source:'tally', photoId:null, eye:null, by:'DJ-02', acct:'DJ-02', v:Object.assign({}, VISIT)}); persist(); })()""")
        await pg.click('[data-go="list"]'); await pg.wait_for_timeout(300)
        await pg.click('#listBody [data-id="other01"]'); await pg.wait_for_timeout(300)
        check(await pg.is_hidden('#editSheet') or not await pg.evaluate("document.querySelector('#editSheet').classList.contains('on')"), 'shared phone: another agent\'s entry does not open for editing')
        await pg.evaluate("""(()=>{ RECORDS = RECORDS.filter(r => r.id !== 'other01'); persist(); renderList(); })()""")
        # edit a sent hand count, then delete it: the server must leave it out of the totals
        hid = await pg.evaluate("RECORDS.find(r => r.source === 'tally').id")
        await pg.click(f'#listBody [data-id="{hid}"]'); await pg.wait_for_timeout(300)
        await pg.fill('#eCount', '12'); await pg.click('#eSave'); await pg.wait_for_timeout(300)
        await pg.click(f'#listBody [data-id="{hid}"]'); await pg.wait_for_timeout(300)
        await pg.click('#eDelete'); await pg.wait_for_timeout(1500)
        rec = next((r for r in call('GET', '/data', token=adm)['records'] if r['id'] == hid), None)
        check(rec is not None and rec['excluded'] and await pg.evaluate('__app.QUEUE().length') == 0, 'edit then delete: the server leaves the entry out of every sheet')
        await pg.go_back(); await pg.wait_for_timeout(200)

        # a second ranger logs the same species in the same sector, 20 minutes later: a possible double count
        rid = 'hand0002'
        call('POST', '/upload', {'app': 'flock-count', 'version': 4, 'kind': 'record', 'record': {'id': rid, 'at': '', 'sp': 'PELON', 'count': 300, 'quality': 0, 'source': 'tally', 'v': {'site': 'Djoudj Grand Lac', 'date': d['sessions'][0]['day'], 'sector': 'S1'}}}, r2)
        sess_at = d['sessions'][0]['at']
        # give it a time 20 minutes after the photo
        import datetime as _dt
        t2 = (_dt.datetime.fromisoformat(sess_at.replace('Z', '+00:00')) + _dt.timedelta(minutes=20)).isoformat().replace('+00:00', 'Z')
        call('POST', '/upload', {'app': 'flock-count', 'version': 4, 'kind': 'record', 'record': {'id': rid, 'at': t2, 'sp': 'PELON', 'count': 300, 'quality': 0, 'source': 'tally', 'v': {'site': 'Djoudj Grand Lac', 'date': d['sessions'][0]['day'], 'sector': 'S1'}}}, r2)

        # ---------------- captain, laptop ----------------
        print('captain')
        pc = await new_page(b, 1440, 900, errs, 'captain')
        cshot = lambda n: pc.screenshot(path=f'ui_team{SFX}/{n}.png')
        await sign_in(pc, 'CAP-1', cap_tmp, '550193')
        await pc.click('#teamTile'); await pc.wait_for_timeout(1200); await cshot('09_captain_review')
        check(await pc.get_attribute('#tmTabs button.on', 'data-tab') == 'review', 'the captain lands on To validate')
        sid = d['sessions'][0]['id']
        check(await pc.locator(f'#tmBody [data-ses="{sid}"]').count() == 1, 'his ranger\'s photo waits for a decision')
        check(await pc.locator('.rv-flags .tm-tag').count() >= 1, 'each waiting photo shows its warnings or "no warning"')
        await pc.click(f'#tmBody [data-ses="{sid}"]'); await pc.wait_for_timeout(1500); await cshot('09b_captain_review_photo')
        check(await pc.is_visible('#rvOk') and await pc.is_visible('#rvBack') and await pc.is_visible('#rvNo'), 'the photo opens with Validate, Return and Refuse')
        await pc.click('#rvBack'); await pc.wait_for_timeout(300)
        await pc.click('#rvGo'); await pc.wait_for_timeout(300)
        check('raison' in (await pc.text_content('#rvErr')), 'returning needs a reason or a note')
        await pc.click('[data-r="missed"]'); await pc.fill('#rvNoteIn', "Le groupe à gauche n'est pas pointé"); await cshot('09c_captain_return')
        await pc.click('#rvGo'); await pc.wait_for_timeout(1000)
        srv = next(x for x in call('GET', '/data?from=2020-01-01&to=2030-12-31', token=adm)['sessions'] if x['id'] == sid)
        check(srv['review'] == 'back' and srv['review_by'] == 'CAP-1' and srv['review_reason'] == 'missed', 'the return is stored on the server with its reason')
        await pc.evaluate("closeSheets()"); await pc.wait_for_timeout(300)

        # the ranger finds it in My work, reopens it with its dots and saves it again
        print('ranger corrects a returned photo')
        await pg.evaluate("__app.go('home')"); await pg.wait_for_timeout(300)
        await pg.click('#teamTile'); await pg.wait_for_timeout(1500); await shot('06b_my_work_returned')
        check(await pg.locator('.rv-mine [data-fix]').count() == 1 and 'gauche' in (await pg.text_content('.rv-mine')), 'My work shows the returned photo and the captain\'s note')
        n_rec = len([r for r in await pg.evaluate('__app.RECORDS()') if r['photoId'] == sid])
        await pg.click('.rv-mine [data-fix]'); await pg.wait_for_timeout(1500); await shot('06c_reopened')
        check(await pg.evaluate('__app.V.editId') == sid and await pg.evaluate('__app.F.step') == 'check', 'the photo reopens with its dots at Check and save')
        check(await pg.evaluate('__app.V.pts.length') == srv['dots_n'], 'all its dots come back')
        await pg.click('#stSave'); await pg.wait_for_timeout(2500)
        recs = [r for r in await pg.evaluate('__app.RECORDS()') if r['photoId'] == sid]
        check(len(recs) == n_rec, 'saving again keeps one row per species, no copies')
        srv = next(x for x in call('GET', '/data?from=2020-01-01&to=2030-12-31', token=adm)['sessions'] if x['id'] == sid)
        check(srv['review'] == '', 'the corrected photo is back in the captain\'s queue')

        await pc.click('[data-tab="team"]'); await pc.wait_for_timeout(1200); await cshot('10_captain_team')
        rows = await pc.locator('#tmBody tr[data-person]').count()
        check(rows == 3, 'captain team table lists himself and his two rangers')
        check(await pc.is_hidden('#tmSecWrap'), 'captain has no sector filter (his sector only)')
        await pc.click('tr[data-person="DJ-01"]'); await pc.wait_for_timeout(1200); await cshot('11_captain_person')
        check(await pc.locator('#tmPersonBox [data-ses]').count() == 1, 'tapping a ranger lists his photos')
        await pc.click('[data-tab="results"]'); await pc.wait_for_timeout(1200); await cshot('12_captain_results')
        # DJ-02's 300 pelicans sit 20 minutes after both of DJ-01's pelican entries (hand count and photo): two pairs
        check(await pc.locator('.tm-dbl').count() == 1 and await pc.locator('.tm-dbl [data-keep]').count() == 3, 'overlapping entries grouped: one group of 3 (DJ-01 hand + photo, DJ-02)')
        check(await pc.locator('.tm-cmpsum').count() == 1 and 'Concordant' in (await pc.text_content('#tmBody')) or '\u00c0 examiner' in (await pc.text_content('#tmBody')), 'results show the notebook and tool comparison')
        await pc.locator('.tm-cmp').screenshot(path=f'ui_team{SFX}/12b_captain_compare.png')
        pcsv, _ = await download(pc, '#xCmp')
        cmp_txt = open(pcsv, encoding='utf-8-sig').read()
        check('PELON' in cmp_txt and ',450,' in cmp_txt, 'comparison CSV carries the notebook count 450')
        p1, n1 = await download(pc, '#xParkSheet')
        park = sheet_rows(p1)
        pel = [r for r in park if r[5] == 'PELON']
        check(len(pel) == 1 and pel[0][1] == 'Djoudj Grand Lac', 'park sheet: one PELON row under the park site')
        both = pel[0][7]
        exp = sum(r['count'] for r in (await pc.evaluate("TEAM_DATA()"))['records'] if r['sp'] == 'PELON' and not r['excluded'])
        check(both == exp and both > 300, f'park sheet PELON total equals the sum of every entry ({both})')
        await pc.click(f'[data-keep="{rid}"]'); await pc.wait_for_timeout(500); await cshot('13_captain_excluded')
        p2, _ = await download(pc, '#xParkSheet')
        pel2 = [r for r in sheet_rows(p2) if r[5] == 'PELON']
        check(pel2[0][7] == both - 300, 'unticking a double count removes it from the park sheet')
        p3, n3 = await download(pc, '#xSecSheet')
        sec_rows = sheet_rows(p3)
        check(all(r[1] == 'Djoudj Grand Lac - Secteur 1' for r in sec_rows), 'sector sheet names the sector as the site')
        p4, n4 = await download(pc, '#xCheck')
        chk = open(p4, encoding='utf-8-sig').read()
        check('exclu' in chk and 'compté' in chk, 'check list records both decisions')
        await pc.click('[data-tab="people"]'); await pc.wait_for_timeout(1000); await cshot('14_captain_people')
        check(await pc.locator('.tm-create').count() == 1 and await pc.is_hidden('#pcSecF') and await pc.is_hidden('#pcRole'), 'captain adds people to his team, with no role or sector to choose')
        await pc.fill('#pcCode', 'eg-01'); await pc.fill('#pcName', 'Écogarde Diop'); await pc.click('#pcGo'); await pc.wait_for_timeout(900); await cshot('14b_captain_added')
        check(await pc.is_visible('.tm-digits'), 'the new eco guard\'s temporary passcode is shown once')
        await pc.click('#passOk'); await pc.wait_for_timeout(700)
        eg = next((x for x in call('GET', '/people', token=adm)['people'] if x['code'] == 'EG-01'), None)
        check(eg and eg['role'] == 'ranger' and eg['sector'] == 'S1' and eg['created_by'] == 'CAP-1', 'the eco guard is a ranger of the captain\'s sector')
        check(await pc.locator('[data-active="EG-01"]').count() == 1, 'the captain can disable him')
        check('CAP-1' in (await pc.text_content('.tm-people')), 'the list shows who created each account')
        await pc.click('[data-reset="DJ-02"]'); await pc.wait_for_timeout(800); await cshot('15_captain_reset')
        digits = (await pc.text_content('.tm-digits')).replace(' ', '')
        check(len(digits) == 6 and digits.isdigit(), 'reset shows a 6-digit temporary passcode once')
        await pc.click('#passOk'); await pc.wait_for_timeout(300)

        # ---------------- administrator, laptop ----------------
        print('administrator')
        pa = await new_page(b, 1440, 900, errs, 'admin')
        ashot = lambda n: pa.screenshot(path=f'ui_team{SFX}/{n}.png')
        await sign_in(pa, 'ADM-01', '482915')
        await pa.click('#teamTile'); await pa.wait_for_timeout(1000)
        check(await pa.locator('#tmTabs button').count() == 7, 'administrator has seven tabs')
        await pa.click('[data-tab="people"]'); await pa.wait_for_timeout(900)
        await pa.click('.tm-create summary'); await pa.fill('#pcCode', 'col-1'); await pa.fill('#pcName', 'Colonel'); await pa.select_option('#pcRole', 'colonel')
        check(await pa.is_hidden('#pcSecF'), 'no sector asked for a colonel')
        await ashot('20_admin_create'); await pa.click('#pcGo'); await pa.wait_for_timeout(900); await ashot('21_admin_temp')
        check(await pa.is_visible('.tm-digits'), 'new account shows its temporary passcode')
        await pa.click('#passOk'); await pa.wait_for_timeout(500)
        check(await pa.locator('[data-reset="COL-1"]').count() == 1, 'new colonel listed with a reset button')
        await pa.click('[data-tab="sectors"]'); await pa.wait_for_timeout(900)
        await pa.locator('#secRows .tm-secrow').nth(0).locator('[data-f="name"]').fill('Grand Lac')
        await pa.locator('#secRows .tm-secrow').nth(0).locator('[data-f="site_code"]').fill('SN0012')
        await ashot('22_admin_sectors'); await pa.click('#secSave'); await pa.wait_for_timeout(900)
        check(call('GET', '/sectors', token=adm)['sectors'][0]['name'] == 'Grand Lac', 'sector renamed on the server')
        await pa.click('[data-tab="log"]'); await pa.wait_for_timeout(900); await ashot('23_admin_log')
        log = await pa.text_content('#tmBody')
        check('Mo utilisés' in log and 'reset' in log and 'create' in log, 'log shows storage and the actions taken')
        await pa.click('[data-tab="results"]'); await pa.wait_for_timeout(1000); await ashot('24_admin_results')
        check(await pa.is_visible('#tmSecWrap'), 'administrator can filter by sector')
        p5, _ = await download(pa, '#xSecSheet')
        check(any(r[0] == 'SN0012' and r[1].endswith('Grand Lac') for r in sheet_rows(p5)), 'sector sheet carries the new site code')
        p6, _ = await download(pa, '#xParkSheet')
        pel6 = [r for r in sheet_rows(p6) if r[5] == 'PELON']
        check(pel6 and pel6[0][7] == both - 300, f'captain\'s exclusion holds on the administrator\'s own laptop ({pel6[0][7] if pel6 else None})')

        # ---------------- the ranger was reset? (DJ-02 is signed out) ----------------
        print('settings and sign out')
        await pg.go_back(); await pg.wait_for_timeout(300); await pg.click('[data-go="settings"]'); await pg.wait_for_timeout(300); await shot('08_settings_account')
        check('DJ-01' in (await pg.text_content('#acctCard')), 'settings show who is signed in')
        check(await pg.evaluate("document.querySelector('#setName').readOnly"), 'name locked to the account')
        await pg.click('#acOut'); await pg.wait_for_timeout(800)
        check(await pg.evaluate("localStorage.getItem('flock.auth')") == 'null', 'sign out forgets the session on the phone')
        await pg.click('[data-lang]') if False else None
        await pa.close(); await pc.close(); await pg.close(); await b.close()
    check(not errs, f'no page errors {errs}')


def main():
    st = str(HERE / 'wr-teamui')
    shutil.rmtree(st, ignore_errors=True)
    cf = HERE.parent / 'backend' / 'cloudflare'
    subprocess.run(WR + ['d1', 'execute', 'comptage-db', '--local', '--persist-to', st, '--file=schema.sql'], cwd=cf, check=True, capture_output=True)
    srv = subprocess.Popen(WR + ['dev', '--port', str(PORT), '--persist-to', st], cwd=cf, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(60):
            try:
                urllib.request.urlopen(SRV, timeout=1); break
            except Exception:
                time.sleep(0.5)
        asyncio.run(run())
    finally:
        srv.terminate(); srv.wait(); shutil.rmtree(st, ignore_errors=True)
    print('\n' + ('ALL PASSED' if not FAILS else f'{len(FAILS)} FAILED'))
    sys.exit(1 if FAILS else 0)


if __name__ == '__main__':
    main()
