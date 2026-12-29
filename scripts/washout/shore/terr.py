# elevation: open terrain tiles, z14 near (about 6 m a pixel here), z11 for the horizon
import os,math,numpy as np,rasterio,requests,concurrent.futures as cf
from rasterio.warp import reproject,Resampling
from rasterio.transform import from_origin
from scipy.ndimage import gaussian_filter
from hills import HILLS
import pyproj
IT=pyproj.Transformer.from_crs(32610,4326,always_xy=True).transform
s=requests.Session()
def tile(lon,lat,z):
    n=2**z; return int((lon+180)/360*n),int((1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n)
def get(a):
    z,x,y=a; p=f'data/t{z}/{x}_{y}.tif'; os.makedirs(f'data/t{z}',exist_ok=True)
    if not os.path.exists(p):
        r=s.get(f'https://s3.amazonaws.com/elevation-tiles-prod/geotiff/{z}/{x}/{y}.tif',timeout=40); r.raise_for_status(); open(p,'wb').write(r.content)
    return p
def grid(z,x0,y0,step,nx,ny,out,blur=0):
    c=[IT(x,y) for x in(x0-200,x0+nx*step+200) for y in(y0-200,y0+ny*step+200)]; a=tile(min(q[0] for q in c),max(q[1] for q in c),z); b=tile(max(q[0] for q in c),min(q[1] for q in c),z)
    with cf.ThreadPoolExecutor(6) as ex: ps=list(ex.map(get,[(z,x,y) for x in range(a[0],b[0]+1) for y in range(a[1],b[1]+1)]))
    ds=[rasterio.open(p) for p in ps]; L=min(d.bounds.left for d in ds);T=max(d.bounds.top for d in ds);r=ds[0].res[0];W=round((max(d.bounds.right for d in ds)-L)/r);H=round((T-min(d.bounds.bottom for d in ds))/r)
    m=np.zeros((H,W),'f4')
    for d in ds: i=round((T-d.bounds.top)/r);j=round((d.bounds.left-L)/r);m[i:i+512,j:j+512]=d.read(1)
    if blur: m=gaussian_filter(m,blur)
    o=np.zeros((ny,nx),'f4');reproject(m,o,src_transform=from_origin(L,T,r,r),src_crs='EPSG:3857',dst_transform=from_origin(x0-step/2,y0+(ny-1)*step+step/2,step,step),dst_crs='EPSG:32610',resampling=Resampling.cubic if step<50 else Resampling.average)
    np.save(out,o[::-1]);print(out,len(ps),round(r,2),o.shape,o.min(),o.max(),flush=True)
import sys
for h in sys.argv[1:] or HILLS:
    E,N,W,L=HILLS[h]
    grid(14,E,N,10,W//10+1,L//10+1,f'data/{h}_near.npy')
    grid(11,E+W//2-12825,N+L//2-12825,150,171,171,f'data/{h}_far.npy')
