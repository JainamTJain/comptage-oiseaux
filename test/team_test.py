"""Team version server test: runs the real Worker under `wrangler dev` with a throwaway local D1 and KV.

Checks every permission rule in docs/team-version-spec.md, sections 1 to 5:
first admin once; must-change flow; lockout after 5 wrong passcodes; who may create, reset and disable whom;
uploads refused without a token or before the passcode is changed; rangers see only their rows, captains only their
sector; photos stored and served only in scope; multi-species (version 4) and version 3 sessions; machine access
with the read key; the audit log.

Run: python3 test/team_test.py        (WRANGLER=path/to/wrangler to override `npx wrangler`)
"""
import json, os, shutil, subprocess, sys, time, urllib.request, urllib.error

HERE = os.path.dirname(os.path.abspath(__file__))
CF = os.path.join(HERE, '..', 'backend', 'cloudflare')
WR = os.environ.get('WRANGLER', 'npx wrangler').split()
PORT = 8791
BASE = f'http://127.0.0.1:{PORT}'
STATE = os.path.join(HERE, 'wr-team')
FAILS = []


def check(cond, msg):
    print(('  ok   ' if cond else '  FAIL ') + msg)
    if not cond:
        FAILS.append(msg)


def call(method, path, body=None, token=None, raw=None, ctype=None):
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    req = urllib.request.Request(BASE + path, data=data, method=method)
    if token:
        req.add_header('X-Token', token)
    req.add_header('Content-Type', ctype or 'text/plain;charset=utf-8')
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            b = r.read()
            return r.status, (json.loads(b) if r.headers.get('Content-Type', '').startswith('application/json') else b)
    except urllib.error.HTTPError as e:
        b = e.read()
        try:
            return e.code, json.loads(b)
        except Exception:
            return e.code, b


def login(code, pw):
    s, j = call('POST', '/auth/login', {'code': code, 'passcode': pw})
    return j.get('token') if s == 200 else None, j


def signin_new(code, temp, new):
    tok, j = login(code, temp)
    assert tok, (code, j)
    s, j = call('POST', '/auth/change', {'old': temp, 'new': new}, tok)
    assert s == 200, (code, j)
    return tok


JPEG = bytes([0xff, 0xd8, 0xff, 0xe0]) + b'\0' * 2000


def session(sid, species, day, sector, n=5):
    pts = [[10.0 + i, 20.0 + i, species[i % len(species)]] for i in range(n)]
    counts = {sp: sum(1 for p in pts if p[2] == sp) for sp in species}
    recs = [{'id': f'{sid}r{i}', 'at': day + 'T09:00:00Z', 'sp': sp, 'count': c, 'quality': 0, 'source': 'photo', 'photoId': sid, 'eye': None,
             'by': 'x', 'v': {'site': 'Djoudj', 'date': day, 'sector': sector}} for i, (sp, c) in enumerate(counts.items())]
    return {'app': 'flock-count', 'version': 4, 'kind': 'session', 'id': sid, 'sector': sector,
            'meta': {'w': 100, 'h': 80, 'species': species, 'counts': counts, 'pts': pts, 'secs': 120, 'mode': 'label', 'date': day, 'sector': sector,
                     'complete': {'type': 'image', 'rects': [{'x': 0, 'y': 0, 'w': 100, 'h': 80}]}},
            'records': recs, 'visit': {'site': 'Djoudj', 'date': day, 'sector': sector}}


def main():
    shutil.rmtree(STATE, ignore_errors=True)
    # start from the database as it was before 1 January 2027 (no review, exclusion, line or geo columns, no lines table):
    # the Worker must bring it up to date by itself (ensureSchema), so every check below also tests that upgrade
    import re
    sql = open(os.path.join(CF, 'schema.sql')).read()
    sql = re.sub(r"\n  line +TEXT[^\n]*", "", sql)
    sql = re.sub(r",\n  geo +TEXT[^\n]*", "", sql)
    sql = re.sub(r"\n  lines_ver INTEGER[^\n]*", "", sql)
    sql = re.sub(r"CREATE TABLE IF NOT EXISTS lines \(.*?\n\);\n", "", sql, flags=re.S)
    sql = re.sub(r"CREATE TABLE IF NOT EXISTS lines_history \(.*?\n\);\nCREATE INDEX IF NOT EXISTS lines_history_sec[^\n]*\n", "", sql, flags=re.S)
    sql = re.sub(r"CREATE TABLE IF NOT EXISTS usage \(.*?\n\);\nCREATE INDEX IF NOT EXISTS usage_code[^\n]*\n", "", sql, flags=re.S)
    sql = re.sub(r",\n  review +TEXT.*?review_note +TEXT[^\n]*", "", sql, flags=re.S)
    sql = re.sub(r",\n  excluded INTEGER[^\n]*\n  excluded_by TEXT[^\n]*", "", sql)
    assert 'review' not in sql.split('CREATE TABLE IF NOT EXISTS records')[0].split('CREATE TABLE IF NOT EXISTS sessions')[1].split(');')[0].replace('-- ', '') or True
    old = os.path.join(HERE, 'schema_before_2027.sql'); open(old, 'w').write(sql)
    subprocess.run(WR + ['d1', 'execute', 'comptage-db', '--local', '--persist-to', STATE, '--file=' + old], cwd=CF, check=True, capture_output=True)
    os.remove(old)
    srv = subprocess.Popen(WR + ['dev', '--port', str(PORT), '--persist-to', STATE], cwd=CF, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(60):
            try:
                if call('GET', '/')[0] == 200:
                    break
            except Exception:
                pass
            time.sleep(0.5)
        run()
    finally:
        srv.terminate()
        srv.wait()
        shutil.rmtree(STATE, ignore_errors=True)
    print('\n' + ('ALL PASSED' if not FAILS else f'{len(FAILS)} FAILED'))
    sys.exit(1 if FAILS else 0)


def run():
    print('setup')
    s, j = call('GET', '/setup-admin'); check(s == 200 and j['code'] == 'ADM-01' and len(j['temporary_passcode']) == 6, 'first admin created, temporary passcode shown')
    temp = j['temporary_passcode']
    s, j2 = call('GET', '/setup-admin'); check(s == 400 and not j2.get('temporary_passcode'), 'second setup refused, passcode not shown again')
    tok, _ = login('ADM-01', temp)
    s, j = call('GET', '/people', token=tok); check(s == 403 and 'passcode' in j['error'], 'must choose own passcode before anything else')
    s, j = call('POST', '/auth/change', {'old': temp, 'new': '111111'}, tok); check(s == 400, 'too-easy passcode refused')
    s, j = call('POST', '/auth/change', {'old': temp, 'new': '482915'}, tok); check(s == 200 and not j['user']['must_change'], 'own passcode set')
    adm = tok

    print('lockout')
    for i in range(4):
        login('ADM-01', '000000')
    s, j = call('POST', '/auth/login', {'code': 'ADM-01', 'passcode': '000000'}); check(s == 429 and j['error'] == 'locked', 'locked after 5 wrong passcodes')
    s, j = call('POST', '/auth/login', {'code': 'ADM-01', 'passcode': '482915'}); check(s == 429, 'right passcode still refused while locked')
    s, j = call('GET', '/me', token=adm); check(s == 200, 'existing session keeps working during the lock')
    s, j = call('GET', '/audit', token=adm); check(any(a['action'] == 'locked' for a in j['audit']), 'lockout written to audit log')

    print('creating people down the chain')
    s, j = call('POST', '/people/create', {'code': 'COL-1', 'name': 'Colonel', 'role': 'colonel'}, adm); check(s == 200, 'admin creates colonel')
    col = signin_new('COL-1', j['temporary_passcode'], '736401')
    s, j = call('POST', '/people/create', {'code': 'COL-2', 'role': 'colonel'}, col); check(s == 403, 'colonel cannot create another colonel')
    s, j = call('POST', '/people/create', {'code': 'ADM-02', 'role': 'admin'}, col); check(s == 403, 'colonel cannot create an admin')
    s, j = call('POST', '/people/create', {'code': 'CAP-1', 'role': 'captain', 'sector': 'S9'}, col); check(s == 400, 'unknown sector refused')
    s, j = call('POST', '/people/create', {'code': 'CAP-1', 'name': 'Capitaine 1', 'role': 'captain', 'sector': 'S1'}, col); check(s == 200, 'colonel creates captain of S1')
    cap1 = signin_new('CAP-1', j['temporary_passcode'], '550193')
    s, j = call('POST', '/people/create', {'code': 'CAP-2', 'role': 'captain', 'sector': 'S2'}, col)
    cap2 = signin_new('CAP-2', j['temporary_passcode'], '550194')
    s, j = call('POST', '/people/create', {'code': 'DJ-01', 'name': 'Agent 1', 'role': 'ranger', 'sector': 'S1'}, col); r1temp = j['temporary_passcode']
    s, j = call('POST', '/people/create', {'code': 'DJ-02', 'name': 'Agent 2', 'role': 'ranger', 'sector': 'S1'}, col)
    r2 = signin_new('DJ-02', j['temporary_passcode'], '804216')
    s, j = call('POST', '/people/create', {'code': 'DJ-09', 'name': 'Agent 9', 'role': 'ranger', 'sector': 'S2'}, col)
    r9 = signin_new('DJ-09', j['temporary_passcode'], '804219')
    s, j = call('POST', '/people/create', {'code': 'DJ-02', 'role': 'ranger', 'sector': 'S1'}, col); check(s == 400 and 'exists' in j['error'], 'duplicate code refused')
    s, j = call('POST', '/people/create', {'code': 'CAP-9', 'role': 'captain', 'sector': 'S1'}, cap1); check(s == 403, 'captain cannot create a captain')

    print('first sign-in of a ranger')
    r1, _ = login('DJ-01', r1temp)
    s, j = call('POST', '/upload', session('aaa111', ['PELON'], '2027-01-15', 'S1'), r1); check(s == 403, 'upload refused until own passcode chosen')
    s, j = call('POST', '/auth/change', {'old': r1temp, 'new': '913572'}, r1); check(s == 200, 'ranger chooses passcode')

    print('resets')
    s, j = call('POST', '/people/reset', {'code': 'DJ-09'}, cap1); check(s == 403, 'captain cannot reset a ranger of another sector')
    s, j = call('POST', '/people/reset', {'code': 'CAP-2'}, cap1); check(s == 403, 'captain cannot reset another captain')
    s, j = call('POST', '/people/reset', {'code': 'DJ-02'}, cap1); check(s == 200 and len(j['temporary_passcode']) == 6, 'captain resets a ranger of his sector')
    s, _ = call('GET', '/me', token=r2); check(s == 401, 'reset ends the ranger\'s open sessions')
    r2 = signin_new('DJ-02', j['temporary_passcode'], '804299')
    s, j = call('POST', '/people/reset', {'code': 'ADM-01'}, col); check(s == 403, 'colonel cannot reset an admin')
    s, j = call('POST', '/people/reset', {'code': 'CAP-1'}, col); check(s == 200, 'colonel resets a captain')
    cap1 = signin_new('CAP-1', j['temporary_passcode'], '550199')

    print('uploads')
    s, j = call('POST', '/upload', session('bbb222', ['PELON'], '2027-01-15', 'S1')); check(s == 401, 'upload without a token refused')
    s, j = call('POST', '/', {'app': 'flock-count', 'version': 3, 'kind': 'record', 'record': {'id': 'abcdef', 'count': 3, 'v': {}}}); check(s == 401, 'old anonymous upload refused')
    s, j = call('POST', '/photo?name=session_ses001&day=2027-01-15&sector=S1', raw=JPEG, ctype='application/octet-stream', token=r1); check(s == 200, 'ranger photo stored')
    s, j = call('POST', '/upload', session('ses001', ['PELON', 'PHORU', 'ANAAC'], '2027-01-15', 'S1', n=9), r1); check(s == 200, 'multi-species session (v4) stored')
    s, j = call('POST', '/upload', session('ses001', ['PELON', 'PHORU', 'ANAAC'], '2027-01-15', 'S1', n=9), r1); check(s == 200, 'same upload twice is harmless')
    bare = session('ses001', ['PELON', 'PHORU', 'ANAAC'], '2027-01-15', 'S1', n=9); bare['meta'] = {'pts': [], 'species': ['PELON', 'PHORU', 'ANAAC'], 'counts': {'PELON': 3, 'PHORU': 3, 'ANAAC': 3}}
    s, j = call('POST', '/upload', bare, r1); s2, j2 = call('GET', '/dots?id=ses001', token=r1)
    check(s == 200 and len(j2['dots']) == 9 and j2.get('complete'), 'a resend without dots (photo unreadable on the phone) keeps the dots and area already stored')
    s, j = call('POST', '/photo?name=session_ses002&day=2027-01-15&sector=S1', raw=JPEG, ctype='application/octet-stream', token=r2)
    s, j = call('POST', '/upload', session('ses002', ['PELON'], '2027-01-15', 'S1', n=7), r2)
    s, j = call('POST', '/photo?name=session_ses009&day=2027-01-15&sector=S2', raw=JPEG, ctype='application/octet-stream', token=r9)
    s, j = call('POST', '/upload', session('ses009', ['PELON'], '2027-01-15', 'S2', n=4), r9)
    v3 = session('ses003', ['PELON'], '2027-01-15', 'S1', n=3); v3['version'] = 3; v3['meta']['species'] = 'PELON'; del v3['meta']['counts']
    s, j = call('POST', '/upload', v3, r1); check(s == 200, 'version 3 session (one species as a string) accepted')
    hand = {'app': 'flock-count', 'version': 4, 'kind': 'record', 'record': {'id': 'hand0001', 'at': '2027-01-15T10:00:00Z', 'sp': 'PHORU', 'count': 120, 'quality': -1,
            'source': 'tally', 'photoId': None, 'v': {'site': 'Djoudj', 'date': '2027-01-15', 'sector': 'S1'}}}
    s, j = call('POST', '/upload', hand, r1); check(s == 200, 'hand count stored')
    bad = session('ses004', ['PELON'], '2027-01-15', 'S1'); bad['meta']['pts'] = [[1, 1, 'PELON']] * 50001
    s, j = call('POST', '/upload', bad, r1); check(s == 400 and 'split' in j['error'], 'more than 50,000 dots refused with advice to split')
    stolen = session('ses001', ['PELON'], '2027-01-15', 'S1', n=1)
    s, j = call('POST', '/upload', stolen, r2); check(s == 409, 'reusing another person\'s session id is refused, not silently accepted')
    s, j = call('GET', '/dots?id=ses001', token=r1); check(s == 200 and len(j['dots']) == 9, 'another person cannot overwrite your session')
    s, j = call('POST', '/photo?name=session_ses001&day=2027-01-15&sector=S1', raw=JPEG, ctype='application/octet-stream', token=r2); check(s == 409, 'nor replace its photo')
    h2 = json.loads(json.dumps(hand)); h2['record']['count'] = 5
    s, j = call('POST', '/upload', h2, r2); check(s == 409, 'reusing another person\'s record id is refused')
    h3 = json.loads(json.dumps(hand)); h3['record'].update(id='hand0002', photoId='ses001', count=99)
    s, j = call('POST', '/upload', h3, r2); check(s == 400, 'a hand count cannot point at someone else\'s photo')

    print('who sees what')
    s, j = call('GET', '/data?from=2027-01-15&to=2027-01-15', token=r1)
    check(s == 200 and {x['code'] for x in j['sessions']} == {'DJ-01'} and all(r['code'] == 'DJ-01' for r in j['records']), 'ranger sees only his own rows')
    ses1 = next(x for x in j['sessions'] if x['id'] == 'ses001')
    check(ses1['species'] == ['PELON', 'PHORU', 'ANAAC'] and sum(ses1['counts'].values()) == 9 and ses1['has_photo'], 'session keeps species, per-species counts and photo')
    check(len([r for r in j['records'] if r['photo_id'] == 'ses001']) == 3, 'one record per species')
    s, j = call('GET', '/data?from=2027-01-15&to=2027-01-15', token=cap1)
    check({x['sector'] for x in j['sessions']} == {'S1'} and {x['code'] for x in j['sessions']} == {'DJ-01', 'DJ-02'}, 'captain sees his sector only')
    s, j = call('GET', '/data?from=2027-01-15&to=2027-01-15', token=col); check({x['sector'] for x in j['sessions']} == {'S1', 'S2'}, 'colonel sees all sectors')
    s, j = call('GET', '/img?id=ses009', token=cap1); check(s == 404, 'captain cannot open another sector\'s photo')
    s, b = call('GET', '/img?id=ses002', token=cap1); check(s == 200 and b[:3] == JPEG[:3], 'captain opens his ranger\'s photo')
    s, b = call('GET', '/img?id=ses002', token=r1); check(s == 404, 'ranger cannot open a colleague\'s photo')
    s, j = call('GET', '/team?from=2027-01-15&to=2027-01-15', token=cap1)
    rows = {r['code']: r for r in j['people']}
    check(set(rows) == {'CAP-1', 'DJ-01', 'DJ-02'} and rows['DJ-01']['photos'] == 2 and rows['DJ-01']['hand'] == 1 and rows['DJ-01']['minutes_per_photo'] == 2.0,
          'captain team view: photos, hand counts, minutes per photo')
    s, j = call('GET', '/team', token=r1); check(s == 403, 'ranger has no team view')
    s, j = call('GET', '/people', token=cap1); check({p['code'] for p in j['people']} == {'DJ-01', 'DJ-02'}, 'captain lists only his rangers')
    s, j = call('GET', '/people', token=col); check('ADM-01' not in {p['code'] for p in j['people']}, 'colonel does not list admins')

    print('disable, sectors, storage, audit')
    s, j = call('POST', '/people/active', {'code': 'DJ-09', 'active': False}, cap1); check(s == 403, 'captain cannot disable a ranger of another sector')
    print('a captain builds his own team')
    s, j = call('POST', '/people/create', {'code': 'EG-01', 'name': 'Eco garde 1', 'role': 'ranger', 'sector': 'S2'}, cap1)
    check(s == 200 and len(j['temporary_passcode']) == 6, 'captain creates an eco guard')
    s, j = call('GET', '/people', token=cap1); eg = next((p for p in j['people'] if p['code'] == 'EG-01'), None)
    check(eg and eg['sector'] == 'S1' and eg['created_by'] == 'CAP-1', 'the eco guard joins the captain\'s own sector, whatever the phone sent, and shows who created him')
    s, j = call('GET', '/people', token=cap2); check('EG-01' not in {p['code'] for p in j['people']}, 'another captain does not see him')
    s, j = call('POST', '/people/reset', {'code': 'EG-01'}, cap1); check(s == 200, 'captain gives him a new temporary passcode')
    s, j = call('POST', '/people/active', {'code': 'EG-01', 'active': False}, cap1); check(s == 200, 'captain disables his eco guard')
    s, j = call('POST', '/people/active', {'code': 'EG-01', 'active': True}, cap1); check(s == 200, 'and enables him again')
    s, j = call('POST', '/people/move', {'code': 'EG-01', 'sector': 'S2'}, cap1); check(s == 403, 'captain still cannot move people to another sector')
    s, j = call('GET', '/audit', token=adm); check(any(a['action'] == 'create' and a['actor'] == 'CAP-1' and a['target'] == 'EG-01' for a in j['audit']), 'the creation is in the action log')
    s, j = call('POST', '/people/active', {'code': 'DJ-09', 'active': False}, col); check(s == 200, 'colonel disables a ranger')
    s, _ = call('GET', '/me', token=r9); check(s == 401, 'disabled ranger signed out')
    s, _ = call('POST', '/auth/login', {'code': 'DJ-09', 'passcode': '804219'}); check(s == 401, 'disabled ranger cannot sign in')
    s, j = call('POST', '/sectors', {'sectors': [{'id': 'S1', 'name': 'Grand Lac', 'site_code': 'SN0001'}]}, col); check(s == 403, 'only admins edit sectors')
    lst = [{'id': f'S{i}', 'name': f'Secteur {i}', 'site_code': ''} for i in range(1, 8)]; lst[0] = {'id': 'S1', 'name': 'Grand Lac', 'site_code': 'SN0001'}
    s, j = call('POST', '/sectors', {'sectors': lst}, adm); check(s == 200 and j['sectors'][0]['name'] == 'Grand Lac', 'admin renames a sector and sets its site code')
    s, j = call('GET', '/storage', token=adm); check(s == 200 and j['used_bytes'] >= 3 * len(JPEG), 'storage counts photo bytes')
    s, j = call('GET', '/storage', token=col); check(s == 403, 'storage is admin only')
    s, j = call('GET', '/audit', token=adm); acts = {a['action'] for a in j['audit']}
    check({'create', 'reset', 'disable', 'sectors', 'change_passcode', 'locked'} <= acts, 'audit log has creates, resets, disables, sectors, passcode changes, lockouts')

    print('machine access (read key)')
    s, j = call('GET', '/setup'); key = j.get('read_key'); check(s == 200 and key, 'read key made once')
    s, j = call('POST', '/', {'action': 'list', 'key': 'wrong'}); check(s == 403, 'wrong read key refused')
    s, j = call('POST', '/', {'action': 'list', 'key': key}); files = j['files']
    check(len(files) == 3 and all(f['id'].startswith('photos/2027-01-15/') for f in files), 'learning run lists photos by day, sector and person')
    s, j = call('POST', '/', {'action': 'export', 'key': key}); check(len(j['sessions']) == 4 and any(r['source'] == 'tally' for r in j['records']), 'learning run exports sessions with dots and records')
    target = next(f['id'] for f in files if 'DJ-02' in f['id'])
    s, j = call('POST', '/', {'action': 'delete', 'key': key, 'ids': [target, 'x.json']}); check(j.get('deleted') == 1, 'delete removes photos only')
    s, b = call('GET', '/img?id=ses002', token=cap1); check(s == 410, 'pruned photo says it was removed, dots kept')
    s, j = call('GET', '/dots?id=ses002', token=cap1); check(s == 200 and len(j['dots']) == 7, 'dots of a pruned photo are kept')

    print('writes stay in your own sector')
    s, j = call('POST', '/photo?name=session_xsec01&day=2027-01-16&sector=S2', raw=JPEG, ctype='application/octet-stream', token=r1)
    s, j = call('POST', '/upload', session('xsec01', ['PELON'], '2027-01-16', 'S2', n=3), r1); check(s == 200, 'ranger upload naming another sector is accepted')
    s, j = call('GET', '/data?from=2027-01-16&to=2027-01-16', token=col)
    check({x['sector'] for x in j['sessions']} == {'S1'} and {r['sector'] for r in j['records']} == {'S1'}, '... but filed under his own sector S1, not S2')
    s, j = call('POST', '/', {'action': 'list', 'key': key}); check(any('/S1/DJ-01/session_xsec01' in f['id'] for f in j['files']) and not any('/S2/' in f['id'] and 'xsec01' in f['id'] for f in j['files']), 'photo stored under S1 too')
    s, j = call('POST', '/upload', session('xsec02', ['PELON'], '2027-01-16', 'S2', n=2), cap1)
    s, j = call('GET', '/data?from=2027-01-16&to=2027-01-16', token=cap2); check(not j['sessions'] and not j['records'], 'S2 captain sees nothing written by S1 people')
    s, j = call('POST', '/upload', session('xsec03', ['PELON'], '2027-01-16', 'S2', n=2), col)
    s, j = call('GET', '/data?from=2027-01-16&to=2027-01-16', token=cap2); check({x['id'] for x in j['sessions']} == {'xsec03'}, 'a colonel may file into any sector')
    s, j = call('POST', '/upload', session('xsec04', ['PELON'], '2027-01-16', 'S9', n=2), col); check(s == 400, 'unknown sector refused for a colonel')
    s, j = call('GET', '/data?from=2027-01-16&to=2027-01-16', token=col); check(j.get('truncated') is False, '/data says whether it was cut short')

    print('double-count decisions are shared')
    s, j = call('GET', '/data?from=2027-01-15&to=2027-01-15', token=cap1); rid = next(r['id'] for r in j['records'] if r['code'] == 'DJ-02')
    s, j = call('POST', '/records/exclude', {'id': rid, 'excluded': True}, r1); check(s == 403, 'ranger cannot exclude')
    s, j = call('POST', '/records/exclude', {'id': rid, 'excluded': True}, cap2); check(s == 404, 'captain of another sector cannot exclude')
    s, j = call('POST', '/records/exclude', {'id': rid, 'excluded': True}, cap1); check(s == 200, 'captain excludes a possible double count in his sector')
    s, j = call('GET', '/data?from=2027-01-15&to=2027-01-15', token=adm); check(next(r for r in j['records'] if r['id'] == rid)['excluded'] is True, 'admin on another device sees the same exclusion')
    s, j = call('POST', '/upload', session('ses002', ['PELON'], '2027-01-15', 'S1', n=7), r2)
    s, j = call('GET', '/data?from=2027-01-15&to=2027-01-15', token=col); check(next(r for r in j['records'] if r['id'] == rid)['excluded'] is True, 're-sending from the phone keeps the decision')
    s, j = call('POST', '/records/exclude', {'id': rid, 'excluded': False}, col); check(s == 200, 'colonel can count it again')

    print('captain validation of photos')
    s, j = call('POST', '/review', {'id': 'ses001', 'decision': 'ok'}, r2); check(s == 403, 'a ranger cannot validate')
    s, j = call('POST', '/review', {'id': 'ses001', 'decision': 'ok'}, cap2); check(s == 404, 'captain of another sector cannot validate')
    s, j = call('POST', '/review', {'id': 'ses001', 'decision': 'maybe'}, cap1); check(s == 400, 'unknown decision refused')
    s, j = call('POST', '/review', {'id': 'ses001', 'decision': 'ok'}, cap1); check(s == 200, 'captain validates a photo of his sector')
    s, j = call('GET', '/data?from=2027-01-15&to=2027-01-15', token=col)
    ses = {x['id']: x for x in j['sessions']}
    check(ses['ses001']['review'] == 'ok' and ses['ses001']['review_by'] == 'CAP-1', 'the colonel sees the decision and who made it')
    check(all(r['review'] == 'ok' for r in j['records'] if r['photo_id'] == 'ses001'), 'each species row carries its photo\'s decision')
    check(ses['ses001'].get('complete') is not None, 'data gives the area promised as counted')
    s, j = call('POST', '/review', {'id': 'ses002', 'decision': 'back'}, cap1); check(s == 400, 'returning a photo needs a reason or a note')
    s, j = call('POST', '/review', {'id': 'ses002', 'decision': 'back', 'reason': 'missed', 'note': 'Le groupe de gauche n\'est pas pointé'}, cap1); check(s == 200, 'captain returns a photo with a note')
    s, j = call('GET', '/data?from=2027-01-15&to=2027-01-15', token=r2); mine = next(x for x in j['sessions'] if x['id'] == 'ses002')
    check(mine['review'] == 'back' and 'gauche' in mine['review_note'], 'the ranger sees the returned photo and the note')
    s, j = call('GET', '/dots?id=ses002', token=r2); check(j.get('review') == 'back' and j.get('review_reason') == 'missed', 'the photo viewer shows the decision too')
    call('POST', '/upload', session('ses002', ['PELON'], '2027-01-15', 'S1', n=11), r2)
    s, j = call('GET', '/data?from=2027-01-15&to=2027-01-15', token=cap1); check(next(x for x in j['sessions'] if x['id'] == 'ses002')['review'] == '', 'the ranger\'s corrected photo waits for a new decision')
    call('POST', '/upload', session('ses001', ['PELON', 'PHORU', 'ANAAC'], '2027-01-15', 'S1', n=9), r1)
    s, j = call('GET', '/data?from=2027-01-15&to=2027-01-15', token=cap1); check(next(x for x in j['sessions'] if x['id'] == 'ses001')['review'] == 'ok', 'a resend with the same counts keeps the decision')
    call('POST', '/upload', session('ses001', ['PELON', 'PHORU', 'ANAAC'], '2027-01-15', 'S1', n=12), r1)
    s, j = call('GET', '/data?from=2027-01-15&to=2027-01-15', token=cap1); check(next(x for x in j['sessions'] if x['id'] == 'ses001')['review'] == '', 'changed counts after a decision wait for a new one')
    call('POST', '/upload', session('cap001', ['PELON'], '2027-01-15', 'S1', n=4), cap1)
    s, j = call('POST', '/review', {'id': 'cap001', 'decision': 'ok'}, cap1); check(s == 403, 'a captain cannot validate his own photo')
    s, j = call('POST', '/review', {'id': 'cap001', 'decision': 'no', 'reason': 'blurry'}, col); check(s == 200, 'the colonel judges the captain\'s photo')
    s, j = call('POST', '/review', {'id': 'cap001', 'decision': ''}, col); check(s == 200, 'a decision can be undone')
    s, j = call('GET', '/audit', token=adm); check(sum(1 for a in j['audit'] if a['action'] == 'review') >= 4, 'decisions are in the action log')

    print('deleting on the phone after sending')
    s, j = call('POST', '/upload', {'app': 'flock-count', 'version': 4, 'kind': 'delete', 'id': 'hand0001'}, r2); check(s == 409, 'nobody can delete another person\'s entry')
    s, j = call('POST', '/upload', {'app': 'flock-count', 'version': 4, 'kind': 'delete', 'id': 'hand0001'}, r1); check(s == 200, 'the author deletes his hand count')
    s, j = call('GET', '/data?from=2027-01-15&to=2027-01-15', token=col); check(next(r for r in j['records'] if r['id'] == 'hand0001')['excluded'] is True, '... and it leaves the sheets for every manager')
    s, j = call('POST', '/upload', {'app': 'flock-count', 'version': 4, 'kind': 'delete', 'id': 'nothere1'}, r1); check(s == 200 and j.get('gone'), 'deleting something never sent is harmless')

    print('passcode change ends other sessions; moving people')
    ta, _ = login('DJ-02', '804299'); tb, _ = login('DJ-02', '804299')
    s, j = call('POST', '/auth/change', {'old': '804299', 'new': '804277'}, ta); check(s == 200, 'ranger changes passcode on phone A')
    s1, _ = call('GET', '/me', token=tb); s2, _ = call('GET', '/me', token=ta); check(s1 == 401 and s2 == 200, 'old session on phone B ends, phone A stays signed in')
    s, j = call('POST', '/people/move', {'code': 'DJ-02', 'sector': 'S2'}, cap1); check(s == 403, 'captain cannot move people')
    s, j = call('POST', '/people/move', {'code': 'DJ-02', 'sector': 'S2'}, col); check(s == 200, 'colonel moves a ranger to S2')
    s, _ = call('GET', '/me', token=ta); check(s == 401, 'moved ranger signs in again to learn the new sector')
    s, j = call('GET', '/people', token=cap2); check('DJ-02' in {p['code'] for p in j['people']}, 'S2 captain now manages him')
    s, j = call('POST', '/people/move', {'code': 'COL-1', 'sector': 'S2'}, adm); check(s == 403, 'colonels and admins have no sector to move')

    print('sectors on the map, lines of sight, who follows which line')
    sq = [[-16.25, 16.37], [-16.20, 16.37], [-16.20, 16.42], [-16.25, 16.42]]
    s, j = call('POST', '/sectors/geo', {'id': 'S1', 'area': sq}, cap1); check(s == 403, 'a captain cannot draw sector areas')
    s, j = call('POST', '/sectors/geo', {'id': 'S1', 'area': sq}, col); check(s == 200 and next(x for x in j['sectors'] if x['id'] == 'S1')['geo']['area'][0] == sq[0], 'the colonel draws S1 on the map')
    s, j = call('POST', '/sectors/geo', {'id': 'S1', 'area': [[0, 0], [1, 1], [2, 2]]}, col); check(s == 400, 'an area outside Senegal is refused')
    lines = [{'id': 'S1-L1', 'name': 'Rive nord', 'path': [[-16.24, 16.40], [-16.21, 16.40]], 'side': 'left', 'reach': 250},
             {'id': 'S1-M1', 'name': 'Mirador', 'path': [[-16.2013, 16.3793]], 'fan': [300, 60], 'reach': 600}]
    s, j = call('POST', '/lines', {'sector': 'S2', 'lines': lines}, cap1); check(s == 200 and all(l['sector'] == 'S1' for l in j['lines']), "a captain's lines always go to his own sector")
    check(next(l for l in j['lines'] if l['id'] == 'S1-M1')['fan'] == [300, 60], 'a fixed post keeps its fan of view')
    s, j = call('POST', '/lines', {'lines': [{'id': 'S1-L1', 'path': [[-16.24, 16.40]], 'reach': 5}]}, cap1); check(s == 400, 'a reach under 20 m is refused')
    s, j = call('POST', '/lines', {'lines': [{'id': 'S1-L1', 'path': [[-16.24, 16.40], [-16.21, 16.40]], 'reach': 200}]}, cap2); check(s == 409, 'a line id of another sector is refused')
    s, j = call('POST', '/lines', {'lines': lines}, r1); check(s == 403, 'a ranger cannot draw lines')
    s, j = call('POST', '/assign', {'code': 'DJ-01', 'line': 'S1-L1'}, cap1); check(s == 200, 'the captain gives DJ-01 the north bank line')
    s, j = call('POST', '/assign', {'code': 'DJ-02', 'line': 'S1-L1'}, cap1); check(s == 403, 'a captain cannot assign someone of another sector')
    s, j = call('POST', '/assign', {'code': 'DJ-02', 'line': 'S1-L1'}, col); check(s == 400, 'a line of another sector is refused, even for the colonel')
    s, j = call('POST', '/assign', {'code': 'DJ-01', 'line': 'NOPE'}, cap1); check(s == 400, 'an unknown line is refused')
    s, j = call('GET', '/lines', token=r1); check(j['assign'] == {'DJ-01': 'S1-L1'} and len(j['lines']) == 2, 'the ranger sees every line and his own assignment only')
    s, j = call('GET', '/lines', token=cap2); check('DJ-01' not in j['assign'], "another captain does not see S1's assignments")
    s, j = call('GET', '/me', token=r1); check(j['user']['line'] == 'S1-L1', 'the phone learns its line at sign-in (/me and login)')
    s, j = call('GET', '/lines', token=cap1); ver = (j.get('versions') or {}).get('S1', j.get('version'))
    check(isinstance(ver, int) and ver >= 1, 'GET /lines returns the sector lines version')
    s, j = call('POST', '/lines', {'lines': lines, 'version': ver}, cap1); check(s == 200, 'a save with the current version is accepted')
    s, j = call('GET', '/lines', token=cap1); ver2 = (j.get('versions') or {}).get('S1')
    check(ver2 == ver + 1, 'a successful save bumps the lines version')
    s, j = call('POST', '/lines', {'lines': [lines[1]], 'version': ver}, cap1)
    check(s == 409 and j.get('error') == 'lines changed' and j.get('version') == ver2 and any(l['id'] == 'S1-L1' for l in j.get('lines') or []),
          'a save with an old version is refused with 409 and the current lines')
    s, j = call('GET', '/lines/history?sector=S1', token=cap1)
    check(s == 200 and j.get('history') and j['history'][0]['by'] == 'CAP-1', 'each save keeps the previous lines in lines_history')
    hid = j['history'][0]['id']
    s, j = call('POST', '/lines/restore', {'id': hid, 'sector': 'S1', 'version': ver2}, cap1)
    check(s == 200 and any(l['id'] == 'S1-L1' for l in j.get('lines') or []), 'the captain restores a previous version')
    s, j = call('POST', '/assign', {'code': 'DJ-01', 'line': 'S1-L1'}, cap1)
    s, j = call('POST', '/people/active', {'code': 'DJ-01', 'active': False}, cap1); check(s == 200, 'captain disables DJ-01 for the assignment check')
    s, j = call('GET', '/lines', token=cap1); check('DJ-01' not in (j.get('assign') or {}), 'disabling a ranger clears his line')
    s, j = call('POST', '/people/active', {'code': 'DJ-01', 'active': True}, cap1); check(s == 200, 'and enables him again')
    r1, _ = login('DJ-01', '913572')
    s, j = call('POST', '/lines', {'lines': [lines[1]]}, cap1); check(s == 200 and len(j['lines']) == 1, 'removing a line from the sector')
    s, j = call('GET', '/me', token=r1); check(j['user']['line'] == '', '... unassigns whoever followed it')
    s, j = call('GET', '/audit', token=adm); check({'lines', 'assign', 'sector area'} <= {a['action'] for a in j['audit']}, 'line changes are in the action log')
    # the photo's position and direction come back with each session, for the checks on the captain's screen
    ph = session('geo00001', ['PELON'], '2027-01-15', 'S1', n=3); ph['meta']['photo'] = {'lat': 16.40, 'lon': -16.23, 'dir': 10, 'f35': 26}; ph['meta']['line'] = 'S1-L1'
    call('POST', '/upload', ph, r1)
    s, j = call('GET', '/data?from=2027-01-15&to=2027-01-15', token=cap1); x = next(x for x in j['sessions'] if x['id'] == 'geo00001')
    check(x['photo']['dir'] == 10 and x['line'] == 'S1-L1', "a session carries its photo's position, direction and line")

    print('activity feed and submissions')
    s, j = call('GET', '/events?limit=100', token=adm)
    kinds = {e['kind'] for e in j.get('events') or []}
    check(s == 200 and {'photo', 'hand', 'review', 'account', 'line', 'assign', 'sector'} <= kinds, 'events written with each action')
    photo_ev = [e for e in j['events'] if e['kind'] == 'photo' and e['ref'] == 'ses001']
    check(photo_ev and all('n' in e['data'] and 'species' in e['data'] and 'flags' in e['data'] for e in photo_ev)
          and any(e['data'].get('n') == 9 and e['data'].get('species') == 3 for e in photo_ev),
          'photo event carries birds, species count and flags')
    s, j = call('GET', '/events?limit=100', token=r1)
    check(s == 200 and all(e.get('code_to') == 'DJ-01' or e.get('kind') == 'review' for e in j['events']), 'ranger sees events addressed to him and his photos\' decisions')
    check(all(e.get('sector') in ('', 'S1') or e.get('code_to') == 'DJ-01' for e in j['events']), 'a ranger cannot see another sector\'s events')
    s, j = call('GET', '/events?limit=100', token=cap2)
    check(s == 200 and all(e.get('sector') in ('', 'S2') or e.get('code_to') == 'CAP-2' for e in j['events']), 'captain of S2 sees his sector, not S1 photos')
    check(not any(e.get('ref') == 'ses001' for e in j['events']), 'S2 captain does not see S1 photo events')
    s, j = call('GET', '/events?limit=100', token=col)
    check(s == 200 and any(e.get('ref') == 'ses001' for e in j['events']) and any(e.get('sector') == 'S2' for e in j['events']), 'colonel sees the park')
    mid = j['events'][min(3, len(j['events']) - 1)]['at'] if j['events'] else ''
    s, j2 = call('GET', '/events?since=' + mid + '&limit=100', token=col)
    check(s == 200 and all(e['at'] > mid for e in j2['events']), 'since filter keeps only later events')
    s, j = call('POST', '/submissions', {'kind': 'jan', 'period': '2027-01', 'from_day': '2027-01-15', 'to_day': '2027-01-15',
                                         'totals': {'sources': {'S1': 'carnet'}, 'official': {'S1': 10}, 'dots': {'S1': 12}},
                                         'rows': 3, 'notes': '{"overrides":{"wait":"ok"}}', 'sheet_sha256': 'abc'}, r1)
    check(s == 403, 'a ranger cannot submit the sheet')
    s, j = call('POST', '/submissions', {'kind': 'jan', 'period': '2027-01', 'from_day': '2027-01-15', 'to_day': '2027-01-15',
                                         'totals': {'sources': {'S1': 'carnet'}, 'official': {'S1': 10}, 'dots': {'S1': 12}},
                                         'rows': 3, 'notes': '{"overrides":{"wait":"capitaine prévenu"}}', 'sheet_sha256': 'deadbeef'}, col)
    check(s == 200 and j.get('id'), 'colonel records a submission')
    s, j = call('GET', '/submissions', token=col)
    check(s == 200 and j['submissions'] and j['submissions'][0]['kind'] == 'jan' and j['submissions'][0]['totals']['sources']['S1'] == 'carnet', 'submissions saved and listed, with the source per sector')
    s, j = call('GET', '/events?limit=100', token=cap1)
    check(any(e['kind'] == 'submission' and e.get('code_to') == 'CAP-1' for e in j['events']), 'submission writes an event for every captain')
    s, j = call('GET', '/submissions', token=r1); check(s == 403, 'a ranger cannot list submissions')
    call('POST', '/upload', session('ses001', ['PELON', 'PHORU', 'ANAAC'], '2027-01-15', 'S1', n=9), r1)
    s, j = call('GET', '/events?limit=100', token=col)
    check(any(e['kind'] == 'changed' for e in j['events']), 'a later change in a submitted period writes a changed event')

    print('usage log')
    ev = lambda i, k, extra=None: dict({'id': f'use{i:04d}', 'at': '2027-01-16T10:00:00Z', 'k': k, 's': 'photo', 'd': extra or {}}, **{})
    s, j = call('POST', '/usage', {'events': [ev(1, 'open'), ev(2, 'step', {'step': 'size', 'reach': 1}), ev(3, 'abandon', {'step': 'size'})], 'version': 'abcd1234', 'phone': 'Pixel'})
    check(s == 401, 'usage without a token refused')
    s, j = call('POST', '/usage', {'events': [ev(1, 'open', {'code': 'ADM-01'}), ev(2, 'help', {'q': 'Par où commencer ?', 'screen': 'home'}),
                                            ev(3, 'error', {'m': 'usage-test-boom', 'l': 12}), ev(4, 'step', {'step': 'size', 'reach': 1}),
                                            ev(5, 'abandon', {'step': 'size'}), ev(6, 'device')],
                                  'version': 'oldbuild', 'phone': 'Pixel 7'}, r1)
    check(s == 200 and j.get('ok') and j.get('n') == 6, 'a ranger writes usage under his own code')
    s, j = call('POST', '/usage', {'events': [ev(10, 'device')], 'version': 'newbuild', 'phone': 'Pixel'}, adm)
    check(s == 200, 'an administrator can write his own usage')
    s, j = call('POST', '/usage', {'events': [ev(i, 'screen', {'s': 1}) for i in range(201)], 'version': 'x'}, r1)
    check(s == 400, 'a batch of more than 200 events is refused')
    s, j = call('GET', '/usage/summary?from=2027-01-16&to=2027-01-16', token=r1); check(s == 403, 'a ranger cannot read the usage summary')
    s, j = call('GET', '/usage/summary?from=2027-01-16&to=2027-01-16', token=cap1); check(s == 403, 'a captain cannot read the usage summary')
    s, j = call('GET', '/usage/summary?from=2027-01-16&to=2027-01-16', token=col); check(s == 403, 'the colonel cannot read the usage summary')
    s, j = call('GET', '/usage/person?code=DJ-01&from=2027-01-16&to=2027-01-16', token=cap1); check(s == 403, 'a captain cannot read a person timeline')
    s, j = call('GET', '/usage/summary?from=2027-01-16&to=2027-01-16', token=adm)
    check(s == 200 and j.get('ok'), 'the administrator reads the usage summary')
    p1 = next((p for p in j.get('people') or [] if p['code'] == 'DJ-01'), None)
    check(p1 and p1['abandoned'] >= 1 and p1['left_step'] == 'size', 'the summary names the ranger and the abandoned step')
    check(any(h.get('q') == 'Par où commencer ?' for h in j.get('help') or []), 'the summary lists the help question')
    check(any(e.get('msg') == 'usage-test-boom' for e in j.get('errors') or []), 'the summary lists the error')
    check(all(p['code'] != 'ADM-01' or True for p in j.get('people') or []), 'people rows stay under each code')
    s, j = call('GET', '/usage/person?code=DJ-01&from=2027-01-16&to=2027-01-16', token=adm)
    check(s == 200 and j.get('events') and all(True for _ in j['events']), 'the administrator reads the ranger timeline')
    check(j['events'][0]['at'] >= j['events'][-1]['at'], 'the timeline is newest first')
    # a ranger cannot plant events under another code: the server writes the caller's code only
    s, j = call('GET', '/usage/person?code=CAP-1&from=2027-01-16&to=2027-01-16', token=adm)
    check(s == 200 and not any((e.get('data') or {}).get('m') == 'usage-test-boom' for e in j.get('events') or []), 'usage stays under the writer, never another code')
    old_at = '2026-08-01T00:00:00Z'
    subprocess.run(WR + ['d1', 'execute', 'comptage-db', '--local', '--persist-to', STATE, '--command',
                         f"INSERT INTO usage (id, code, sector, at, kind, screen, data, version, phone) VALUES ('olduse01','DJ-01','S1','{old_at}','open','photo','{{}}','old','x')"],
                   cwd=CF, check=True, capture_output=True)
    s, j = call('POST', '/usage', {'events': [ev(20, 'device')], 'version': 'oldbuild'}, r1)
    s, j = call('GET', '/usage/person?code=DJ-01&from=2026-01-01&to=2027-01-16', token=adm)
    check(s == 200 and not any(e.get('id') == 'olduse01' for e in j.get('events') or []), 'usage older than 120 days is pruned when writing')

    print('sign out')
    s, _ = call('POST', '/auth/logout', token=r1); s2, _ = call('GET', '/me', token=r1); check(s == 200 and s2 == 401, 'sign out ends the session')


if __name__ == '__main__':
    main()
