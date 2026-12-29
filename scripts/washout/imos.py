import rasterio.warp, numpy as np, glob, os, re, collections, rasterio, warnings, math, pyproj
from rasterio.warp import reproject, Resampling
from rasterio.transform import from_origin, Affine
from PIL import Image
warnings.filterwarnings('ignore')
X0,Y1,S=824000,656000,40; NX,NY=(1208000-X0)//S,(Y1-364800)//S; dst=from_origin(X0,Y1,S,S)
print(NX,NY)
# --- elevation: terrarium tiles (web mercator) -> albers
if not os.path.exists('isl/dem.npy'):
    fs=glob.glob('isl/t12/*.png'); T=[tuple(map(int,re.findall(r'(\d+)_(\d+)',f)[0])) for f in fs]
    x0,x1=min(t[0] for t in T),max(t[0] for t in T); y0,y1=min(t[1] for t in T),max(t[1] for t in T)
    M=np.zeros(((y1-y0+1)*256,(x1-x0+1)*256),'f4')
    for f,(x,y) in zip(fs,T):
        a=np.asarray(Image.open(f).convert('RGB')).astype('f4'); M[(y-y0)*256:(y-y0+1)*256,(x-x0)*256:(x-x0+1)*256]=a[...,0]*256+a[...,1]+a[...,2]/256-32768
    R=20037508.342789244; res=2*R/4096/256
    o=np.zeros((NY,NX),'f4'); reproject(M,o,src_transform=from_origin(-R+x0*256*res,R-y0*256*res,res,res),src_crs='EPSG:3857',dst_transform=dst,dst_crs='EPSG:3005',resampling=Resampling.cubic)
    np.save('isl/dem.npy',o); print('dem',o.min(),o.max(),np.unravel_index(o.argmax(),o.shape))
D=np.load('isl/dem.npy'); j,i=np.unravel_index(D.argmax(),D.shape); t=pyproj.Transformer.from_crs(3005,4326,always_xy=True).transform(X0+(i+.5)*S,Y1-(j+.5)*S); print('highest',D.max(),'m at',t,'(Golden Hinde: 2195 m, 49.6626 N 125.7468 W)')
# --- satellite: per square, median of clear pixels; then lay squares down
if not os.path.exists('isl/rgb.npy'):
    sq=collections.defaultdict(list)
    for f in glob.glob('isl/s2/*.npz'): sq[os.path.basename(f).split('_')[1]].append(f)
    def job(k):
        L=[]
        for f in sq[k]:
            z=np.load(f); q=z['s']; t=z['t']; bad=np.isin(q,[0,1,3,8,9,10])|(t.max(0)==0); L.append((bad.mean(),f)); ep=int(z['e']); tr=Affine(*z['tr']); del t,q
        L=[f for _,f in sorted(L)[:6]]; m=np.zeros((3,2745,2745),'f4'); ok=None
        bads=[]
        for f in L: z=np.load(f); t=z['t']; bads.append(np.isin(z['s'],[0,1,3,8,9,10])|(t.max(0)==0)); np.save(f'isl/tmp_{k}_{len(bads)-1}.npy',t); del t
        for c in range(3):
            st=np.stack([np.where(bads[i],np.nan,np.load(f'isl/tmp_{k}_{i}.npy',mmap_mode='r')[c]).astype('f4') for i in range(len(L))]); m[c]=np.nanmedian(st,0); del st
        for i in range(len(L)): os.remove(f'isl/tmp_{k}_{i}.npy')
        e=ep; ok=np.isfinite(m[0]); x0,y0=tr.c,tr.f
        b=rasterio.warp.transform_bounds(f'EPSG:{e}','EPSG:3005',x0,y0-109800,x0+109800,y0); i0=max(0,int((b[0]-X0)//S)); i1=min(NX,int((b[2]-X0)//S)+1); j0=max(0,int((Y1-b[3])//S)); j1=min(NY,int((Y1-b[1])//S)+1)
        o=np.zeros((3,max(0,j1-j0),max(0,i1-i0)),'f4')
        if o.size:
            for c in range(3): reproject(np.where(ok,m[c],-999).astype('f4'),o[c],src_transform=tr,src_crs=f'EPSG:{e}',dst_transform=from_origin(X0+i0*S,Y1-j0*S,S,S),dst_crs='EPSG:3005',src_nodata=-999,dst_nodata=0,resampling=Resampling.bilinear)
        return k,round(ok.mean(),2),j0,i0,o
    import multiprocessing as mp, rasterio.warp
    A=np.zeros((3,NY,NX),'f4'); Wt=np.zeros((NY,NX),'f4')
    with mp.get_context('fork').Pool(3,maxtasksperchild=1) as P:
        for k,c,j0,i0,o in P.imap_unordered(job,sorted(sq)):
            w=(o.max(0)>0).astype('f4'); s_=np.s_[j0:j0+o.shape[1],i0:i0+o.shape[2]]; A[(slice(None),)+s_]+=o*w; Wt[s_]+=w; print(k,c,flush=True)
    A=np.where(Wt>0,A/np.maximum(Wt,1),0); np.save('isl/rgb.npy',A.round().astype('u1')); print('covered',(Wt>0).mean())
A=np.load('isl/rgb.npy'); Image.fromarray(np.moveaxis(A,0,-1)[::6,::6]).resize((NX//6,NY//6)).save('isl/rgb.png')
land=D>1; print('land without a picture',((A.max(0)==0)&land).sum()/land.sum(), 'median rgb of land',[np.median(A[b][land]) for b in range(3)])

import shapely.wkb as wkb, shapely, shapely.ops
from rasterio.features import rasterize
isl=wkb.loads(open('isl/island.wkb','rb').read()); T=pyproj.Transformer.from_crs(4326,3005,always_xy=True).transform
g=shapely.ops.transform(lambda x,y,z=None:T(x,y),isl); open('isl/island3005.wkb','wb').write(wkb.dumps(g)); m=rasterize([g],out_shape=(NY,NX),transform=dst).astype(bool); np.save('isl/mask.npy',m)
print('island km2',g.area/1e6,'pixels without a picture',((A.max(0)==0)&m).sum()/m.sum(),'median land rgb',[np.median(A[b][m]) for b in range(3)],[np.percentile(A[b][m],97) for b in range(3)])
C=np.zeros((NY,NX),'f4')
for f in glob.glob('isl/chm/*.npz'):
    z=np.load(f); o=np.full((NY,NX),-1,'f4'); reproject(z['a'].astype('f4')/4,o,src_transform=Affine(*z['tr']),src_crs='EPSG:3857',dst_transform=dst,dst_crs='EPSG:3005',dst_nodata=-1,src_nodata=None,resampling=Resampling.average); C=np.maximum(C,o)
np.save('isl/can.npy',C.astype('f4')); print('canopy mean on island',C[m].mean(),'share >5m',(C[m]>5).mean(),'max',C.max())
