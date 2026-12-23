import pathlib as _pl
APP_URL = (_pl.Path(__file__).resolve().parent.parent / 'dist' / 'index.html').as_uri()   # the built app in this repository
import asyncio, base64, json, sys, io
from PIL import Image
from playwright.async_api import async_playwright
APP=APP_URL
async def detect_many(jobs):
    """jobs: list of (path, maxside, opts) -> list of dict(pts, W, H, pol, typ)"""
    out=[]
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await b.new_page(); await pg.goto(APP)
        cache={}
        for path,maxside,opts in jobs:
            k=(path,maxside)
            if k not in cache:
                im=Image.open(path).convert('RGB'); s=min(1,maxside/max(im.size))
                if s<1: im=im.resize((round(im.width*s),round(im.height*s)),Image.LANCZOS)
                buf=io.BytesIO(); im.save(buf,'PNG'); cache[k]=(base64.b64encode(buf.getvalue()).decode(), s)
            b64,s=cache[k]
            r=await pg.evaluate("""async ([b64,opts])=>{const im=new Image(); await new Promise(r=>{im.onload=r; im.src='data:image/png;base64,'+b64});
              const c=document.createElement('canvas'); c.width=im.width; c.height=im.height; const x=c.getContext('2d'); x.drawImage(im,0,0);
              const d=x.getImageData(0,0,c.width,c.height).data; const t0=performance.now();
              const r=__app.detect(d,c.width,c.height,Object.assign({sens:55,polarity:'auto',zone:null,birdArea:0},opts));
              return {pts:r.pts,W:c.width,H:c.height,pol:r.pol,typ:r.typ,ms:performance.now()-t0}}""",[b64,opts])
            r['scale']=s; out.append(r)
        await b.close()
    return out
def match(pts, boxes, scale=1, grow=0.25):
    """greedy one-to-one: a dot matches a box if inside the box grown by 25%"""
    B=[[x1*scale,y1*scale,x2*scale,y2*scale] for x1,y1,x2,y2 in boxes]
    cand=[]
    for i,(x1,y1,x2,y2) in enumerate(B):
        w,h=x2-x1,y2-y1; cx,cy=(x1+x2)/2,(y1+y2)/2
        for j,(px,py) in enumerate(pts):
            if x1-grow*w<=px<=x2+grow*w and y1-grow*h<=py<=y2+grow*h: cand.append(((px-cx)**2+(py-cy)**2,i,j))
    cand.sort(); ub,up=set(),set(); tp=0
    for d,i,j in cand:
        if i in ub or j in up: continue
        ub.add(i); up.add(j); tp+=1
    return dict(gt=len(B), pred=len(pts), tp=tp, fp=len(pts)-tp, fn=len(B)-tp, missed=[i for i in range(len(B)) if i not in ub], false=[j for j in range(len(pts)) if j not in up])
