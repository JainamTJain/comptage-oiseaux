import json, numpy as np
rng=np.random.default_rng(1)
D=json.load(open('mdba_points.json'))
imgs=[(k,np.array(v['pts'])) for k,v in D.items() if len(v['pts'])>=200]
def zone(P):
    x0,y0=P.min(0); x1,y1=P.max(0); pad=0.02*max(x1-x0,y1-y0); return x0-pad,y0-pad,x1+pad,y1+pad
def block(P,f,reps=400):
    x0,y0,x1,y1=zone(P); W,H=x1-x0,y1-y0; N=len(P); out=[]
    s=np.sqrt(f)
    for _ in range(reps):
        w,h=W*s,H*s; bx=x0+rng.random()*(W-w); by=y0+rng.random()*(H-h)
        n=((P[:,0]>=bx)&(P[:,0]<bx+w)&(P[:,1]>=by)&(P[:,1]<by+h)).sum(); out.append((n/f-N)/N)
    return np.array(out)
def grid(P,f,k,reps=400):
    x0,y0,x1,y1=zone(P); W,H=x1-x0,y1-y0; N=len(P); out=[]; counted=[]
    T=np.sqrt(W*H/k); q=T*np.sqrt(f)
    for _ in range(reps):
        ox,oy=rng.random()*T,rng.random()*T            # uniform random grid position
        # quadrat lower-left corners at (x0 - ox + i*T + 0, ...) covering the zone
        rx=((P[:,0]-x0+ox)%T); ry=((P[:,1]-y0+oy)%T)
        inq=(rx<q)&(ry<q); n=inq.sum(); out.append((n/f-N)/N); counted.append(n)
    return np.array(out), np.mean(counted)
rows=[]
for f in (0.05,0.10,0.20):
    e=np.concatenate([block(P,f) for _,P in imgs]); rows.append(('one block',f,'-',np.median(np.abs(e)),np.percentile(np.abs(e),95),f))
    for k in (9,16,25,36,64):
        es=[];cs=[]
        for _,P in imgs:
            e,c=grid(P,f,k); es.append(e); cs.append(c/len(P))
        e=np.concatenate(es); rows.append(('grid',f,k,np.median(np.abs(e)),np.percentile(np.abs(e),95),np.mean(cs)))
print(f"{len(imgs)} real flocks, {sum(len(P) for _,P in imgs)} birds, sizes {min(len(P) for _,P in imgs)}-{max(len(P) for _,P in imgs)}")
print("design      fraction  quadrats   median error   95% of estimates within   birds dotted (share)")
for r in rows: print(f"{r[0]:10} {r[1]:7.0%} {str(r[2]):>8} {r[3]:13.1%} {r[4]:18.1%} {r[5]:18.1%}")
json.dump([[r[0],r[1],r[2],float(r[3]),float(r[4]),float(r[5])] for r in rows],open('mc_results.json','w'))
