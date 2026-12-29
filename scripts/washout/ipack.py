# pack the island into 8 km tiles: heights, canopy, colour, roads, lakes, rivers
import numpy as np, json, gzip, io, os, sys, math, pickle, shapely, shapely.wkb as wkb, multiprocessing as mp, warnings, zlib
from shapely.geometry import box, LineString, Polygon
from shapely.strtree import STRtree
from PIL import Image
from scipy import ndimage as ndi
from rasterio.features import rasterize
from rasterio.transform import from_origin
warnings.filterwarnings('ignore')
X0,Y1,S=824000,656000,40; NX,NY=9600,7280; YS=Y1-NY*S; T=200; TX,TY=NX//T,math.ceil(NY/T)
OUT='../../data/washout/island/'; os.makedirs(OUT,exist_ok=True)
D=np.load('isl/dem.npy')[::-1].copy(); A=np.load('isl/rgb.npy')[:,::-1]; Cn=np.load('isl/can.npy')[::-1]; M=np.load('isl/mask.npy')[::-1]
v=pickle.load(open('isl/vec.pkl','rb')); W=v['W']
north=lambda a:a[::-1]
# sea: off the land and low, or on it and dead flat at zero
land=ndi.binary_dilation(M,iterations=1)
sea=~land&(D<1.2); D=np.where(sea,np.minimum(D,-5),D); D=np.where(M&(D<1.5),np.maximum(D,1.5),D); D=np.clip(D,-12,None)
# lakes: flat at their surveyed level, sunk under the surface that gets drawn
L=[]; tf=from_origin(0,NY*S,S,S)
for n,b,a in sorted(v['lakes'],key=lambda l:-l[2]):
    p=wkb.loads(b); x0,y0,x1,y1=p.bounds; i0,j0=max(0,int(x0//S)-1),max(0,int(y0//S)-1); i1,j1=min(NX,int(x1//S)+2),min(NY,int(y1//S)+2)
    if i1-i0<1 or j1-j0<1: continue
    r=rasterize([p],out_shape=(j1-j0,i1-i0),transform=from_origin(i0*S-S/2,j1*S-S/2,S,S),all_touched=False)[::-1].astype(bool); d=D[j0:j1,i0:i1]
    if r.sum()<1:
        i,j=int(round((x0+x1)/2/S)),int(round((y0+y1)/2/S)); lv=float(D[min(j,NY-1),min(i,NX-1)])
    else: lv=float(np.percentile(d[r],30))
    if lv<0.6: continue
    lv-=.4; inner=ndi.binary_erosion(r,iterations=1) if r.sum()>12 else r; d[r]=np.minimum(d[r],lv-1.6); d[inner]=lv-6; L.append((n,p,lv)); Cn[j0:j1,i0:i1][r]=0
print('lakes placed',len(L))
Hq=np.round((D+12)*2).astype(np.int32)          # half metres, finer than the survey is good for
Cq=np.clip(np.round(np.maximum(Cn,0)/2),0,31).astype(np.uint8)
im=np.moveaxis(A,0,-1).astype('f4'); im=(255*np.clip(im/255,0,1)**.6).round().astype('u1')  # lifted: satellite forest is nearly black
KI=dict(highway=0,avenue=1,street=2,main=3,track=4,alley=5,path=6,resi=7)
lines=[LineString(p) if len(p)>1 else None for _,_,p in W]; st=STRtree(lines); lt=STRtree([l[1] for l in L]); rv=[(n,k,LineString(p)) for n,k,p in v['rivers']]; rt=STRtree([r[2] for r in rv])
# bridges: where a road goes over a river or a named stream
BR=[]; road=[i for i,w in enumerate(W) if w[0]!='path']; rst=STRtree([lines[i] for i in road]); q=rst.query([r[2] for r in rv],predicate='intersects')
for a,b in zip(*q):
    g=rv[a][2].intersection(lines[road[b]]); l=lines[road[b]]
    for p in (g.geoms if hasattr(g,'geoms') else [g]):
        if p.geom_type!='Point': continue
        s_=l.project(p); u=l.interpolate(max(0,s_-6)); w=l.interpolate(min(l.length,s_+6)); BR.append((p.x,p.y,math.atan2(w.x-u.x,w.y-u.y),KI[W[road[b]][0]],rv[a][1]))
print('bridges',len(BR)); Bx=np.array([(b[0],b[1]) for b in BR])
def var(out,n):
    n=-2*n-1 if n<0 else 2*n
    while n>127: out.append(n&127|128); n>>=7
    out.append(n)
def poly(out,c,ox,oy):
    q=np.round((c-[ox,oy])*2).astype(int); q=q[np.r_[True,(np.diff(q,axis=0)!=0).any(1)]] if len(q)>1 else q; var(out,len(q)); px=py=0
    for x,y in q.tolist(): var(out,x-px); var(out,y-py); px,py=x,y
def geoms(g): return [g] if g.geom_type in('LineString','Polygon') else [q for p in getattr(g,'geoms',[]) for q in geoms(p)]
def tile(t):
    tx,ty=t; i0,j0=tx*T,ty*T; j1=min(NY,j0+T); s=np.s_[j0:j1,i0:i0+T]
    if not M[s].any(): return None
    def full(a,fill):
        if a.shape[0]==T: return a
        o=np.full((T,)+a.shape[1:],fill,a.dtype); o[:a.shape[0]]=a; return o
    h=full(Hq[s],14); c=full(Cq[s],0); rgb=full(im[s],60); ox,oy=i0*S,j0*S; bx=box(ox,oy,ox+T*S,oy+T*S)
    # heights as the miss of a plane through three neighbours
    p=np.pad(h,((1,0),(1,0))); r=(h-(p[1:,:-1]+p[:-1,1:]-p[:-1,:-1])).ravel(); z=((r<<1)^(r>>31)).astype(np.uint32); z=np.minimum(z,65535).astype(np.uint16)
    b=io.BytesIO(); Image.fromarray(rgb).save(b,'WEBP',quality=84,method=6); web=b.getvalue()
    names=[];ni={}; ways=bytearray(); nw=0; km=[0]*8
    def nid(n):
        if not n: return 0
        if n not in ni: names.append(n); ni[n]=len(names)
        return ni[n]
    for i in sorted(st.query(bx).tolist()):
        k,n,_=W[i]; 
        for q in geoms(lines[i].intersection(bx)):
            if q.geom_type!='LineString' or q.length<12: continue
            ways.append(KI[k]); var(ways,nid(n)); poly(ways,shapely.get_coordinates(q.simplify(2.2 if k in('track','main') else 1.6)),ox,oy); nw+=1; km[KI[k]]+=q.length/1000
    lk=bytearray(); nl=0
    for i in sorted(lt.query(bx).tolist()):
        n,g,lv=L[i]
        for q in geoms(g.buffer(14).intersection(bx)):
            if q.geom_type!='Polygon' or q.area<500: continue
            q=q.simplify(6); var(lk,nid(n)); var(lk,int(round(lv*10))); poly(lk,np.array(q.exterior.coords)[:-1],ox,oy); isl=[r for r in q.interiors if Polygon(r).area>900]; var(lk,len(isl)); [poly(lk,np.array(r.coords)[:-1],ox,oy) for r in isl]; nl+=1
    rb=bytearray(); nr=0
    for i in sorted(rt.query(bx).tolist()):
        n,k,g=rv[i]
        for q in geoms(g.intersection(bx)):
            if q.geom_type!='LineString' or q.length<40: continue
            rb.append(k); var(rb,nid(n)); poly(rb,shapely.get_coordinates(q.simplify(4)),ox,oy); nr+=1
    bb=bytearray(); ib=np.where((Bx[:,0]>=ox)&(Bx[:,0]<ox+T*S)&(Bx[:,1]>=oy)&(Bx[:,1]<oy+T*S))[0]
    for i in ib: x,y,a,k,r=BR[i]; var(bb,int(round((x-ox)*2))); var(bb,int(round((y-oy)*2))); bb.append(int(round(a/math.pi*128))%256); bb.append(k); bb.append(r)
    nb=json.dumps(names,ensure_ascii=False,separators=(',',':')).encode()
    raw=(z&255).astype(np.uint8).tobytes()+(z>>8).astype(np.uint8).tobytes()+c.tobytes(); head=np.array([len(raw),len(nb),nw,len(ways),nl,len(lk),nr,len(rb),len(ib),len(bb)],np.uint32).tobytes()
    gz=gzip.compress(head+raw+nb+bytes(ways)+bytes(lk)+bytes(rb)+bytes(bb),9,mtime=0); out=np.array([len(gz)],np.uint32).tobytes()+gz+web
    open(f'{OUT}{tx}_{ty}.bin','wb').write(out); return tx,ty,len(gz),len(web),km,len(ways)
if __name__=='__main__':
    J=[(x,y) for x in range(TX) for y in range(TY)]
    if len(sys.argv)>1: J=[tuple(map(int,a.split(','))) for a in sys.argv[1:]]
    for f in os.listdir(OUT):
        if f.endswith('.bin'): os.remove(OUT+f)
    with mp.get_context('fork').Pool(4) as P: R=[r for r in P.imap_unordered(tile,J,4) if r]
    km=np.sum([r[4] for r in R],0); print('tiles',len(R),'gz MB',sum(r[2] for r in R)/1e6,'webp MB',sum(r[3] for r in R)/1e6,'largest',max(r[2]+r[3] for r in R),'ways MB raw',sum(r[5] for r in R)/1e6); print('km',dict(zip(KI,km.round().astype(int).tolist())))
    pickle.dump(sorted((r[0],r[1]) for r in R),open('isl/tiles.pkl','wb'))
