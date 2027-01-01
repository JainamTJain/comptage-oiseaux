import base64, json, pathlib, hashlib
from PIL import Image, ImageDraw
R = pathlib.Path(__file__).parent
src = (R/'src/app.html').read_text()
cfg = json.loads((R/'config.json').read_text()) if (R/'config.json').exists() else {}
b64 = lambda p: base64.b64encode((R/p).read_bytes()).decode()
from PIL import Image as _I
tut = json.loads((R/'src/assets/tutorial.json').read_text())
tut2 = json.loads((R/'src/assets/tutorial2.json').read_text())
out = (src.replace('{{STYLE}}', (R/'src/style.css').read_text())
          .replace('{{ARC}}', b64('vendor/archivo/archivo-latin-wdth-normal.woff2'))
          .replace('{{AH400}}', b64('vendor/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-400-normal.woff2'))
          .replace('{{AH700}}', b64('vendor/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-700-normal.woff2'))
          .replace('{{HERO}}', b64('src/assets/hero.jpg'))
          .replace('{{TUTJPG}}', b64('src/assets/tutorial.jpg'))
          .replace('{{TUTW}}', str(_I.open(R/'src/assets/tutorial.jpg').width))
          .replace('{{TUTJSON}}', json.dumps(tut))
          .replace('{{TUT2JPG}}', b64('src/assets/tutorial2.jpg'))
          .replace('{{TUT2W}}', str(_I.open(R/'src/assets/tutorial2.jpg').width))
          .replace('{{TUT2JSON}}', json.dumps(tut2))
          .replace('{{WO}}', (R/'i18n/wo.json').read_text() if (R/'i18n/wo.json').exists() else '{}')
.replace('{{TEMPLATE_B64}}', b64('src/iwc_form.xlsx'))
          .replace('{{SPECIES}}', (R/'species.json').read_text())
          .replace('{{JSZIP}}', (R/'vendor/jszip/dist/jszip.min.js').read_text())
          .replace('{{CONFIG}}', json.dumps({'upload_url': cfg.get('upload_url', '')}))
          .replace('{{BUILD}}', hashlib.sha1(src.encode()).hexdigest()[:8])
          .replace('{{ENGINE}}', (R/'src/engine.js').read_text() + '\n' + (R/'src/estimate.js').read_text() + '\n' + (R/'src/geo.js').read_text())
          .replace('{{TEAMJS}}', (R/'src/team.js').read_text())
          .replace('{{SECTORSJS}}', (R/'src/sectors.js').read_text().replace('{{DJMAP}}', (R/'src/assets/djoudj_map.json').read_text().strip())))
d = R/'dist'; d.mkdir(exist_ok=True)
(d/'index.html').write_text(out)
if not (d/'status.json').exists(): (d/'status.json').write_text(json.dumps({'dots': 0}))
ver = hashlib.sha1(out.encode()).hexdigest()[:8]
(d/'sw.js').write_text(f"""const C='flock-{ver}';
self.addEventListener('install',e=>{{e.waitUntil(caches.open(C).then(c=>c.addAll(['./','index.html','manifest.json','icon-192.png','icon-512.png'])));self.skipWaiting();}});
self.addEventListener('activate',e=>{{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C&&!x.startsWith('sat-')).map(x=>caches.delete(x)))));self.clients.claim();}});
self.addEventListener('fetch',e=>{{if(e.request.method!=='GET')return;const u=new URL(e.request.url);if(u.hostname==='tiles.maps.eox.at'){{e.respondWith(caches.open('sat-1').then(c=>c.match(e.request).then(r=>r||fetch(e.request).then(n=>{{c.put(e.request,n.clone());return n;}}))));return;}}if(u.origin!==location.origin)return;if(e.request.url.includes('status.json')){{e.respondWith(fetch(e.request).catch(()=>caches.match(e.request)));return;}}e.respondWith(caches.match(e.request,{{ignoreSearch:true}}).then(r=>r||fetch(e.request).then(n=>{{const cp=n.clone();caches.open(C).then(c=>c.put(e.request,cp));return n;}}).catch(()=>caches.match('index.html'))));}});
""")
(d/'manifest.json').write_text(json.dumps({"name":"Comptage oiseaux d'eau","short_name":"Comptage","start_url":"./index.html","display":"standalone","background_color":"#edf1f2","theme_color":"#0b3c5d","lang":"fr","icons":[{"src":"icon-192.png","sizes":"192x192","type":"image/png"},{"src":"icon-512.png","sizes":"512x512","type":"image/png","purpose":"any maskable"}]}, ensure_ascii=False))
for s in (192, 512):
    im = Image.new('RGB', (s, s), '#0b3c5d'); dr = ImageDraw.Draw(im)
    import random; random.seed(3)
    for i in range(23):
        x, y = random.uniform(.22,.78)*s, random.uniform(.3,.72)*s; r = s*.045
        dr.ellipse([x-r, y-r, x+r, y+r], fill='#f6f4ee')
    dr.ellipse([s*.6-s*.06, s*.5-s*.06, s*.6+s*.06, s*.5+s*.06], fill='#ff4b2b')
    im.save(d/f'icon-{s}.png')
print('built', len(out)//1024, 'KB', ver)
