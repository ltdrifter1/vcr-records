import json,requests,rasterio,numpy as np,os
from rasterio.warp import transform_bounds, reproject, Resampling
from rasterio.transform import from_origin
B='https://dataforgood-fb-data.s3.amazonaws.com/forests/v1/alsgedi_global_v6_float/'
if not os.path.exists('data/tiles.geojson'): open('data/tiles.geojson','wb').write(requests.get(B+'tiles.geojson',timeout=100).content)
from shapely.geometry import shape,Point
t=[f['properties']['tile'] for f in json.load(open('data/tiles.geojson'))['features'] if shape(f['geometry']).contains(Point(-125.035,49.61))]
print(t)
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif',GDAL_HTTP_PROXY=os.environ.get('HTTPS_PROXY',''),CURL_CA_BUNDLE=os.environ.get('CURL_CA_BUNDLE','/etc/ssl/certs/ca-certificates.crt'))
x0,y0,x1,y1=350800,5495000,354400,5499100
o=np.zeros((4100,3600),'f4')
with rasterio.open('/vsicurl/'+B+f'chm/{t[0]}.tif') as d:
  b=transform_bounds('EPSG:32610',d.crs,x0-50,y0-50,x1+50,y1+50); w=d.window(*b); a=d.read(1,window=w).astype('f4'); print(d.crs,d.res,a.shape,a.max())
  reproject(a,o,src_transform=d.window_transform(w),src_crs=d.crs,dst_transform=from_origin(x0,y1,1,1),dst_crs='EPSG:32610',resampling=Resampling.bilinear)
np.save('data/chm.npy',o[::-1]); print(o.mean(),(o>3).mean(),np.percentile(o[o>3],[10,50,90,99]))
