"""The inbox's storage rule, against the real Worker run locally: when the inbox passes the prune line, the weekly
download removes the oldest photos it already holds a copy of, and never a dots file. Thresholds are shrunk to MB."""
import json, os, pathlib, shutil, subprocess, sys, time, urllib.request
os.chdir(pathlib.Path(__file__).resolve().parent)
WR = os.environ.get('WRANGLER', 'npx wrangler'); INBOX = 'http://127.0.0.1:8789'
shutil.rmtree('wr-prune', ignore_errors=True); shutil.rmtree('prune_in', ignore_errors=True); shutil.rmtree('prune_state', ignore_errors=True)
wr = subprocess.Popen(f'{WR} dev --local --port 8789 --ip 127.0.0.1 --persist-to {os.path.abspath("wr-prune")}'.split(), cwd='../backend/cloudflare', stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
for _ in range(60):
    try: urllib.request.urlopen(INBOX, timeout=1); break
    except Exception: time.sleep(0.5)
KEY = json.loads(urllib.request.urlopen(INBOX + '/setup').read())['read_key']
jpg = open('../src/assets/tutorial.jpg', 'rb').read()                     # 154 KB
post = lambda path, data, ct='text/plain': json.loads(urllib.request.urlopen(urllib.request.Request(INBOX + path, data=data, headers={'Content-Type': ct})).read())
for i, day in enumerate(['2027-01-10', '2027-01-11', '2027-01-12', '2027-01-13', '2027-01-14', '2027-01-15']):
    sid = f'prune{i:04d}x'
    post(f'/photo?app=flock-count&name=session_{sid}&day={day}', jpg, ct='')
    post('', json.dumps({'app': 'flock-count', 'kind': 'session', 'id': sid, 'meta': {'pts': [[1, 2, 'PELON']], 'w': 10, 'h': 10}, 'visit': {'date': day}}).encode())
env = dict(os.environ, INBOX_URL=INBOX, INBOX_READ_KEY=KEY, PRUNE_AT_MB='0.7', PRUNE_TO_MB='0.5')
code = 'import sys; sys.argv=["x"]; sys.path.insert(0,"../backend"); import fetch_inbox as f; f.download_all("prune_in", sys.argv and __import__("os").environ["INBOX_URL"], __import__("os").environ["INBOX_READ_KEY"], state="prune_state")'
r = subprocess.run([sys.executable, '-c', code], env=env, capture_output=True, text=True); print(r.stdout.strip(), r.stderr.strip()[-300:])
left = json.loads(urllib.request.urlopen(urllib.request.Request(INBOX, data=json.dumps({'action': 'list', 'key': KEY}).encode())).read())['files']
print('photos left in the inbox (want the 3 newest):', sorted(f['day'] for f in left if f['name'].endswith('.jpg')))
print('dots files left (want all 6):', sum(f['name'].endswith('.json') for f in left))
print('local copies kept (want 6 photos):', sum(fn.endswith('.jpg') for _, _, fs in os.walk('prune_in') for fn in fs))
print('storage.json:', open('prune_state/storage.json').read())
print('delete of a dots file refused (want 0 deleted):', post('', json.dumps({'action': 'delete', 'key': KEY, 'ids': ['2027-01-15/session_prune0005x.json']}).encode())['deleted'])
wr.terminate()
