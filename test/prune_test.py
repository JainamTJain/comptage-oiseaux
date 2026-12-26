"""The server's storage rule, against the real Worker run locally (KV for photos, D1 for results): when photo storage
passes the prune line, the weekly download removes the oldest photos it already holds a copy of; dots and counts stay
in D1 for good. Thresholds are shrunk to MB."""
import json, os, pathlib, shutil, subprocess, sys, time, urllib.request, urllib.error
os.chdir(pathlib.Path(__file__).resolve().parent)
WR = os.environ.get('WRANGLER', 'npx wrangler'); SRV = 'http://127.0.0.1:8789'
for d in ('wr-prune', 'prune_in', 'prune_state'): shutil.rmtree(d, ignore_errors=True)
subprocess.run(f'{WR} d1 execute comptage-db --local --persist-to {os.path.abspath("wr-prune")} --file=schema.sql'.split(), cwd='../backend/cloudflare', check=True, capture_output=True)
wr = subprocess.Popen(f'{WR} dev --local --port 8789 --ip 127.0.0.1 --persist-to {os.path.abspath("wr-prune")}'.split(), cwd='../backend/cloudflare', stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
for _ in range(60):
    try: urllib.request.urlopen(SRV, timeout=1); break
    except Exception: time.sleep(0.5)

def call(path, data=None, ct='text/plain', token=None, method=None):
    h = {'Content-Type': ct}
    if token: h['X-Token'] = token
    req = urllib.request.Request(SRV + path, data=data, headers=h, method=method)
    try: return json.loads(urllib.request.urlopen(req).read())
    except urllib.error.HTTPError as e: return json.loads(e.read())
js = lambda o: json.dumps(o).encode()
KEY = call('/setup')['read_key']
temp = call('/setup-admin')['temporary_passcode']
adm = call('/auth/login', js({'code': 'ADM-01', 'passcode': temp}))['token']; call('/auth/change', js({'old': temp, 'new': '482915'}), token=adm)
rt = call('/people/create', js({'code': 'DJ-01', 'role': 'ranger', 'sector': 'S1'}), token=adm)['temporary_passcode']
tok = call('/auth/login', js({'code': 'DJ-01', 'passcode': rt}))['token']; call('/auth/change', js({'old': rt, 'new': '913572'}), token=tok)
jpg = open('../src/assets/tutorial.jpg', 'rb').read()                     # 154 KB
for i, day in enumerate(['2027-01-10', '2027-01-11', '2027-01-12', '2027-01-13', '2027-01-14', '2027-01-15']):
    sid = f'prune{i:04d}x'
    call(f'/photo?name=session_{sid}&day={day}&sector=S1', jpg, ct='application/octet-stream', token=tok)
    call('/upload', js({'app': 'flock-count', 'version': 4, 'kind': 'session', 'id': sid, 'meta': {'pts': [[1, 2, 'PELON']], 'species': ['PELON'], 'w': 10, 'h': 10, 'date': day}, 'visit': {'date': day, 'sector': 'S1'}}), token=tok)
env = dict(os.environ, INBOX_URL=SRV, INBOX_READ_KEY=KEY, PRUNE_AT_MB='0.7', PRUNE_TO_MB='0.5')
code = 'import sys, os; sys.path.insert(0,"../backend"); import fetch_inbox as f; f.download_all("prune_in", os.environ["INBOX_URL"], os.environ["INBOX_READ_KEY"], state="prune_state")'
r = subprocess.run([sys.executable, '-c', code], env=env, capture_output=True, text=True); print(r.stdout.strip(), r.stderr.strip()[-300:])
left = call('/', js({'action': 'list', 'key': KEY}))['files']
print('photos left on the server (want the 3 newest):', sorted(f['day'] for f in left if f['name'].endswith('.jpg')))
sessions = call('/data?from=2027-01-01&to=2027-12-31', token=adm, method='GET')['sessions']
print('sessions with dots kept (want all 6):', sum(1 for s in sessions if s['dots_n'] == 1), '| marked as pruned (want 3):', sum(s['photo_pruned'] for s in sessions))
print('local copies kept (want 6 photos):', sum(fn.endswith('.jpg') for _, _, fs in os.walk('prune_in') for fn in fs))
print('storage.json:', open('prune_state/storage.json').read())
print('delete of anything but a photo refused (want 0 deleted):', call('/', js({'action': 'delete', 'key': KEY, 'ids': ['_cfg/readkey', 'x.json']}))['deleted'])
wr.terminate()
