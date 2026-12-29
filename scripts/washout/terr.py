import math, numpy as np, rasterio, os, concurrent.futures as cf, requests
from rasterio.warp import reproject, Resampling
from rasterio.transform import from_origin
from rasterio.merge import merge
def tile(lon,lat,z):
  n=2**z; return int((lon+180)/360*n), int((1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n)
s=requests.Session()
def get(z,x,y,d):
  p=f'{d}/{z}_{x}_{y}.tif'
  if not os.path.exists(p):
    r=s.get(f'https://s3.amazonaws.com/elevation-tiles-prod/geotiff/{z}/{x}/{y}.tif',timeout=40); r.raise_for_status(); open(p,'wb').write(r.content)
  return p
def grid(z,W,S,E,N,x0,y0,step,nx,ny,out):
  d=f'data/t{z}'; os.makedirs(d,exist_ok=True)
  a,b=tile(W,N,z),tile(E,S,z)
  with cf.ThreadPoolExecutor(6) as ex: ps=list(ex.map(lambda q:get(z,*q,d),[(x,y) for x in range(a[0],b[0]+1) for y in range(a[1],b[1]+1)]))
  ds=[rasterio.open(p) for p in ps]; m,t=merge(ds)
  o=np.zeros((ny,nx),'f4'); reproject(m[0].astype('f4'),o,src_transform=t,src_crs=ds[0].crs,dst_transform=from_origin(x0-step/2,y0+(ny-1)*step+step/2,step,step),dst_crs='EPSG:32610',resampling=Resampling.cubic if step<50 else Resampling.average)
  o=o[::-1]; np.save(out,o); print(out,len(ps),o.shape,o.min(),o.max())
grid(14,-125.10,49.57,-124.97,49.66,350800,5495000,10,361,411,'data/near.npy')
grid(11,-125.45,49.35,-124.65,49.85,340000,5484000,150,171,171,'data/far.npy')
