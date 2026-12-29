import json,requests,rasterio,numpy as np,os,warnings,concurrent.futures as cf,shapely.wkb as wkb
from shapely.geometry import shape
from rasterio.warp import reproject, Resampling
from rasterio.transform import from_origin
warnings.filterwarnings('ignore')
B='https://dataforgood-fb-data.s3.amazonaws.com/forests/v1/alsgedi_global_v6_float/'
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif',GDAL_HTTP_PROXY=os.environ.get('HTTPS_PROXY',''),CURL_CA_BUNDLE=os.environ.get('CURL_CA_BUNDLE','/etc/ssl/certs/ca-certificates.crt'),GDAL_HTTP_MAX_RETRY='4',GDAL_HTTP_RETRY_DELAY='1')
isl=wkb.loads(open('isl/island.wkb','rb').read())
T=[f['properties']['tile'] for f in json.load(open('data/tiles.geojson'))['features'] if shape(f['geometry']).intersects(isl)]
print(len(T),flush=True); os.makedirs('isl/chm',exist_ok=True)
def one(t):
    f=f'isl/chm/{t}.npz'
    if os.path.exists(f): return 1
    for k in range(3):
        try:
            with rasterio.open('/vsicurl/'+B+f'chm/{t}.tif') as d:
                ov=d.overviews(1); n=d.width//32
                a=d.read(1,out_shape=(d.height//32,n),resampling=Resampling.average).astype('f4'); tr=d.transform*rasterio.Affine.scale(d.width/n,d.height/a.shape[0])
            np.savez_compressed(f,a=np.round(a*4).clip(0,255).astype('u1'),tr=np.array(tr)[:6]); print(t,ov,a.shape,a.max(),round(float(a.mean()),1),flush=True); return 1
        except Exception as e: err=e
    print('fail',t,err,flush=True); return 0
with cf.ThreadPoolExecutor(6) as ex: R=list(ex.map(one,T))
print('done',sum(R),'of',len(T))
