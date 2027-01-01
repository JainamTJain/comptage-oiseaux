"""Photo context: time, place, direction and light read offline from the photo file.

Writes JPEGs with real EXIF (Pillow): a phone photo facing the afternoon sun at Djoudj, a morning photo with the sun
behind, a drone photo looking down, and a photo with no EXIF. Checks readExif and photoContext under node, then
picks the drone photo in the real app and checks it is treated as a view from above.
Run: python3 test/photo_context_test.py
"""
import asyncio, json, os, subprocess, sys, tempfile
from fractions import Fraction
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..')
FAILS = []
def check(c, m):
    print(('  ok   ' if c else '  FAIL ') + m)
    if not c: FAILS.append(m)

def dms(x):
    x = abs(x); d = int(x); m = int((x - d) * 60); s = round(((x - d) * 60 - m) * 60, 2)
    return (Fraction(d), Fraction(m), Fraction(s).limit_denominator(100))

def jpeg(path, taken=None, lat=None, lon=None, direction=None, make=None, xmp=None):
    im = Image.new('RGB', (640, 480), (40, 90, 110)); ex = Image.Exif()
    if make: ex[0x010F] = make
    if taken:
        ex.get_ifd(0x8769)[0x9003] = taken; ex.get_ifd(0x8769)[0x9011] = '+00:00'
    if lat is not None:
        g = ex.get_ifd(0x8825)
        g[1] = 'N' if lat >= 0 else 'S'; g[2] = dms(lat); g[3] = 'E' if lon >= 0 else 'W'; g[4] = dms(lon)
        if direction is not None: g[16] = 'T'; g[17] = Fraction(direction).limit_denominator(100)
    kw = {'exif': ex.tobytes()} if (make or taken or lat is not None) else {}
    if xmp: kw['xmp'] = xmp.encode()
    im.save(path, 'JPEG', **kw)

tmp = tempfile.mkdtemp()
P = {k: os.path.join(tmp, k + '.jpg') for k in ['backlit', 'morning', 'drone', 'plain']}
jpeg(P['backlit'], '2027:01:15 15:30:00', 16.36, -16.27, 225)       # afternoon, camera facing south-west into the sun
jpeg(P['morning'], '2027:01:15 08:45:00', 16.36, -16.27, 290)       # low sun in the east, camera facing west
jpeg(P['drone'], '2027:01:15 10:00:00', 16.36, -16.27, None, 'DJI',
     '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF><rdf:Description drone-dji:RelativeAltitude="+60.2" drone-dji:GimbalPitchDegree="-89.9"/></rdf:RDF></x:xmpmeta>')
jpeg(P['plain'])

js = """
const fs=require('fs'); const m={exports:{}}; new Function('module','document','window',fs.readFileSync(process.argv[1],'utf8'))(m,undefined,{});
const out={}; for (const [k,p] of Object.entries(JSON.parse(process.argv[2]))){ const b=fs.readFileSync(p); const ab=b.buffer.slice(b.byteOffset,b.byteOffset+b.length);
  const x=m.exports.readExif(ab); out[k]={exif:x, ctx:m.exports.photoContext(x,{lat:16.36,lon:-16.27})}; }
console.log(JSON.stringify(out));
"""
r = json.loads(subprocess.run(['node', '-e', js, os.path.join(ROOT, 'src/engine.js'), json.dumps(P)], capture_output=True, text=True, check=True).stdout)
b, mo, d, pl = r['backlit'], r['morning'], r['drone'], r['plain']
print('reading the file')
check(abs(b['exif']['lat'] - 16.36) < 1e-4 and abs(b['exif']['lon'] + 16.27) < 1e-4, f"GPS read, west is negative ({b['exif'].get('lat')}, {b['exif'].get('lon')})")
check(b['exif']['dir'] == 225, 'camera direction read')
check(b['ctx']['taken'] == '2027-01-15T15:30:00.000Z', 'time read with its offset')
check(d['exif'].get('drone') and d['exif'].get('pitch') == -89.9 and abs(d['exif'].get('relAlt') - 60.2) < 1e-6, 'drone make, gimbal pitch and height read from XMP')
check(pl['exif'] == {} and 'light' not in pl['ctx'] and pl['ctx']['view'] == 'side', 'a photo with no EXIF gives no light verdict and stays a side view')
print('light and view')
check(38 <= b['ctx']['sunEl'] <= 42 and 215 <= b['ctx']['sunAz'] <= 230, f"15:30 at Djoudj: sun about 40 degrees high in the south-west ({b['ctx']['sunEl']}, {b['ctx']['sunAz']})")
check(b['ctx']['light'] == 'back', 'facing the afternoon sun is against the light')
check(mo['ctx']['light'] == 'good', f"morning with the sun behind is good light (sun {mo['ctx']['sunEl']} degrees)")
check(d['ctx']['view'] == 'aerial' and d['ctx'].get('drone'), 'a drone looking down is a view from above')

async def app():
    from playwright.async_api import async_playwright
    async with async_playwright() as pw:
        br = await pw.chromium.launch(); pg = await br.new_page(viewport={'width': 412, 'height': 900})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('file://' + os.path.abspath(os.path.join(ROOT, 'dist/index.html')))
        await pg.evaluate("localStorage.setItem('flock.prefs', JSON.stringify({name:'Test', onboarded:true, lab:true})); localStorage.setItem('flock.visit', JSON.stringify({site:'Djoudj', date:'2027-01-15'}))")
        await pg.reload(); await pg.wait_for_timeout(600)
        await pg.set_input_files('#fileIn', P['drone']); await pg.wait_for_timeout(1200)
        check(await pg.evaluate("__app.V.photo && __app.V.photo.view") == 'aerial', 'in the app, the drone photo is kept as a view from above')
        check('dessus' in (await pg.text_content('#stepCard')), 'the first step says one size box is enough')
        await pg.set_input_files('#fileIn', P['backlit']); await pg.wait_for_timeout(1200)
        check(await pg.evaluate("__app.V.photo && __app.V.photo.light") == 'back' and 'silhouette' in (await pg.text_content('#stepCard')), 'a photo against the light warns at the first step')
        check(not errs, f'no page errors {errs}')
        await br.close()
asyncio.run(app())
print('\n' + ('ALL PASSED' if not FAILS else f'{len(FAILS)} FAILED')); sys.exit(1 if FAILS else 0)
