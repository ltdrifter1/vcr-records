import glob,numpy as np,rasterio
from rasterio.warp import reproject,Resampling
from rasterio.transform import from_origin
from scipy.ndimage import gaussian_filter
def run(z,x0,y0,step,nx,ny,out,blur=0):
  ds=[rasterio.open(p) for p in glob.glob(f'data/t{z}/*.tif')]
  L=min(d.bounds.left for d in ds);T=max(d.bounds.top for d in ds);r=ds[0].res[0];W=round((max(d.bounds.right for d in ds)-L)/r);H=round((T-min(d.bounds.bottom for d in ds))/r)
  m=np.zeros((H,W),'f4')
  for d in ds: i=round((T-d.bounds.top)/r);j=round((d.bounds.left-L)/r);m[i:i+512,j:j+512]=d.read(1)
  if blur: m=gaussian_filter(m,blur)
  o=np.zeros((ny,nx),'f4');reproject(m,o,src_transform=from_origin(L,T,r,r),src_crs='EPSG:3857',dst_transform=from_origin(x0-step/2,y0+(ny-1)*step+step/2,step,step),dst_crs='EPSG:32610',resampling=Resampling.cubic if step<50 else Resampling.average)
  np.save(out,o[::-1]);print(out,r,o.min(),o.max())
run(14,350800,5495000,10,361,411,'data/near.npy');run(11,340000,5484000,150,171,171,'data/far.npy')
