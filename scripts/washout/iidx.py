# the index: overview heights, far colour, the map picture, places, where to start
import os; os.environ.setdefault('X','1')
import numpy as np, json, gzip, pickle, math, shapely, io
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from shapely.geometry import Point, LineString
from shapely.strtree import STRtree
X0,Y1,S=824000,656000,40; NX,NY=9600,7280; YS=Y1-NY*S; OUT='../../data/washout/island/'
D=np.load('isl/dem.npy',mmap_mode='r'); A=np.load('isl/rgb.npy',mmap_mode='r'); M=np.load('isl/mask.npy'); v=pickle.load(open('isl/vec.pkl','rb')); tiles=pickle.load(open('isl/tiles.pkl','rb'))
f=8; ox,oy=NX//f,NY//f; d=np.array(D[:NY//f*f,:NX//f*f],'f4'); d=np.where(d<.5,-6,d).reshape(oy,f,ox,f).mean((1,3))[::-1]; q=np.round((np.clip(d,-12,None)+12)).astype(np.int32)
p=np.pad(q,((1,0),(1,0))); r=(q-(p[1:,:-1]+p[:-1,1:]-p[:-1,:-1])).ravel(); z=((r<<1)^(r>>31)).astype(np.uint16); b=gzip.compress((z&255).astype('u1').tobytes()+(z>>8).astype('u1').tobytes(),9,mtime=0); open(OUT+'heights.bin','wb').write(b); print('heights',len(b))
lift=lambda a:(255*np.clip(a.astype('f4')/255,0,1)**.6)
sea=np.array([34,52,58],'f4')
def small(k): 
    a=np.array(A[:,:NY//k*k,:NX//k*k],'f4').reshape(3,NY//k,k,NX//k,k).mean((2,4)); return np.moveaxis(lift(a),0,-1)
far=small(8); mk=np.array(D[::8,::8])[:oy,:ox]; far[mk<.5]=sea; Image.fromarray(far.round().astype('u1')).save(OUT+'far.webp',quality=80,method=6)
k=4; im=small(k); h=np.array(D[::k,::k])[:NY//k,:NX//k]; m=M[::k,::k][:NY//k,:NX//k]; gy,gx=np.gradient(h/(k*S)); sh=np.clip(1.02+.9*(gx*-.6+gy*.6),.55,1.5); im=np.clip(im*sh[...,None]*1.12,0,255)
wat=(h<.5)&~m; im[wat]=sea; other=(~m)&(~wat); im[other]=im[other]*.35+sea*.55
P=Image.fromarray(im.round().astype('u1')).resize((NX//2,NY//2),Image.LANCZOS) # draw the roads at double, then bring it down
dr=ImageDraw.Draw(P); sc=2/(k*S)
order=[('track',(214,190,140),1),('main',(240,205,110),2),('avenue',(236,236,226),2),('highway',(236,236,226),3)]
for kd,c,w in order:
    for kk,n,c_ in v['W']:
        if kk!=kd or len(c_)<2: continue
        dr.line([(x*sc,NY/2-y*sc) for x,y in c_],fill=c,width=w)
P=P.resize((NX//k,NY//k),Image.LANCZOS); P.save(OUT+'map.webp',quality=72,method=6); P.save('isl/map.png'); print('map',P.size,os.path.getsize(OUT+'map.webp'),'far',os.path.getsize(OUT+'far.webp'))
# places worth a stamp: every town, village and hamlet on the island, and the big lakes
seen=set(); pl=[]
for n,st,c,pop,x,y in sorted(v['places'],key=lambda p:-p[3]):
    if st!='locality' or not n or n in seen: continue
    seen.add(n); pl.append(dict(n=n,x=round(x),d=round(y),t={'city':0,'town':0,'village':1}.get(c,2)))
import shapely.wkb as wkb
lk={}
for n,g,a in v['lakes']:
    if n and a>1.2e6 and (n not in lk or a>lk[n][1]): lk[n]=(wkb.loads(g),a)
for n,(g,a) in sorted(lk.items(),key=lambda t:-t[1][1]): c=g.representative_point(); pl.append(dict(n=n,x=round(c.x),d=round(c.y),t=3,r=round(math.sqrt(a/math.pi))))
print(len(pl),'places',sum(p['t']==3 for p in pl),'lakes')
names={p['n']:p for p in pl}; mains=[(n,LineString(c)) for kk,n,c in v['W'] if kk=='main' and len(c)>1]; tr=STRtree([g for _,g in mains]); allr=[(n,LineString(c)) for kk,n,c in v['W'] if kk in('main','track') and len(c)>1]; ta=STRtree([g for _,g in allr]); st=[]
for n in ['Cumberland','Campbell River','Sayward','Woss','Port McNeill','Port Alice','Holberg','Winter Harbour','Zeballos','Tahsis','Gold River','Port Alberni','Bamfield','Tofino','Nanaimo','Lake Cowichan','Youbou','Port Renfrew','Shawnigan Lake','Jordan River']:
    p=names.get(n)
    if not p: print('no',n); continue
    q=Point(p['x'],p['d']); c=[i for i in tr.query(q.buffer(9000)) if mains[i][1].length>1500]
    pool=mains
    if not c: pool=allr; c=[i for i in ta.query(q.buffer(9000)) if allr[i][1].length>1500]
    i=min(c,key=lambda i:pool[i][1].distance(q)+(0 if pool[i][0] else 700)); g=pool[i][1]; s=min(max(g.project(q),30),g.length-30); a=g.interpolate(s); e=g.interpolate(min(g.length,s+5)); dd=g.distance(q)
    st.append(dict(n=n.upper(),r=pool[i][0].upper(),x=round(a.x,1),d=round(a.y,1),th=round(math.atan2(e.x-a.x,e.y-a.y),2))); print(n,'->',pool[i][0],round(dd))
km={}
for kk,n,c in v['W']: km[kk]=km.get(kk,0)+np.hypot(*np.diff(c,axis=0).T).sum()/1000
J=dict(over=dict(nx=ox,ny=oy,step=f*S,k=1),tiles=[x*64+y for x,y in tiles],places=pl,starts=st,km={a:round(b) for a,b in km.items()}); s=json.dumps(J,ensure_ascii=False,separators=(',',':')); open(OUT+'island.json','w').write(s); print('json',len(s),J['km'])
