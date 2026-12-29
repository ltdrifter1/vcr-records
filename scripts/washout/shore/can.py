# canopy height: Meta / WRI 1 m model
import json,os,requests,rasterio,numpy as np,shutil,sys
from rasterio.warp import transform_bounds,reproject,Resampling
from rasterio.transform import from_origin
from shapely.geometry import shape,Point
from hills import HILLS
import pyproj
IT=pyproj.Transformer.from_crs(32610,4326,always_xy=True).transform
B='https://dataforgood-fb-data.s3.amazonaws.com/forests/v1/alsgedi_global_v6_float/'
F=[(f['properties']['tile'],shape(f['geometry'])) for f in json.load(open('../data/tiles.geojson'))['features']]
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif',GDAL_HTTP_PROXY=os.environ.get('HTTPS_PROXY',''),CURL_CA_BUNDLE=os.environ.get('CURL_CA_BUNDLE','/etc/ssl/certs/ca-certificates.crt'))
h=sys.argv[1]; E,N,W,L=HILLS[h]; o=np.zeros((L,W),'f4'); done=set()
for x,y in((E,N),(E+W,N),(E,N+L),(E+W,N+L)):
    for t in [q for q,g in F if g.contains(Point(*IT(x,y)))]:
        if t in done: continue
        done.add(t)
        with rasterio.open('/vsicurl/'+B+f'chm/{t}.tif') as d:
            b=transform_bounds('EPSG:32610',d.crs,E-50,N-50,E+W+50,N+L+50); w=d.window(*b).intersection(rasterio.windows.Window(0,0,d.width,d.height)); a=d.read(1,window=w).astype('f4'); q=np.zeros_like(o)
            reproject(a,q,src_transform=d.window_transform(w),src_crs=d.crs,dst_transform=from_origin(E,N+L,1,1),dst_crs='EPSG:32610',resampling=Resampling.bilinear); o=np.maximum(o,q)
np.save(f'data/{h}_chm.npy',o[::-1]); print(h,done,o.mean(),(o>3).mean(),np.percentile(o[o>3],[10,50,90,99]))
