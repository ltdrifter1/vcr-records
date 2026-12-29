import requests, os, re, json, numpy as np, rasterio, warnings, shapely.wkb as wkb, concurrent.futures as cf, pyproj, shapely
from shapely.geometry import box
from rasterio.warp import reproject, Resampling
from rasterio.transform import from_origin
warnings.filterwarnings('ignore')
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif',GDAL_HTTP_PROXY=os.environ.get('HTTPS_PROXY',''),CURL_CA_BUNDLE=os.environ.get('CURL_CA_BUNDLE','/etc/ssl/certs/ca-certificates.crt'),GDAL_HTTP_MAX_RETRY='4',GDAL_HTTP_RETRY_DELAY='1')
B='https://sentinel-cogs.s3.us-west-2.amazonaws.com/'
isl=wkb.loads(open('isl/island.wkb','rb').read())
X0,Y1,S=824000,656000,40; NX,NY=(1208000-X0)//S,(Y1-364800)//S   # west, north edge
print(NX,NY)
S_=requests.Session()
def ls(p,d='/'):
    r=S_.get(B,params={'list-type':2,'prefix':p,'delimiter':d,'max-keys':1000},timeout=40).text
    return re.findall(r'<CommonPrefixes><Prefix>(.*?)</Prefix>',r)
sq=[]
for z,bands in((9,'U'),(10,'U')):
    for p in ls(f'sentinel-s2-l2a-cogs/{z}/U/'):
        sq.append(p)
# keep the squares whose footprint touches the island: read one scene's bbox each
def foot(p):
    for y in (2024,2023):
        for m in (8,7,9):
            q=ls(f'{p}{y}/{m}/')
            if q:
                n=q[0].rstrip('/').split('/')[-1]; j=S_.get(B+q[0]+n+'.json',timeout=40)
                if j.status_code==200: return p,j.json()['bbox'],j.json()['properties'].get('proj:epsg')
    return p,None,None
with cf.ThreadPoolExecutor(16) as ex: F=list(ex.map(foot,sq))
# scenes can be part-filled, so work the square out from its corner in UTM instead
keep=[]
for p,b,e in F:
    if b is None: continue
    if box(*b).buffer(.3).intersects(isl): keep.append(p)
print(len(sq),'squares ->',len(keep),[k.split('/')[1]+k.split('/')[3] for k in keep])
def scenes(p):
    c=[]
    for y in (2025,2024,2023,2022):
        for m in (7,8,9): c+=ls(f'{p}{y}/{m}/')
    def meta(q):
        n=q.rstrip('/').split('/')[-1]
        try: j=S_.get(B+q+n+'.json',timeout=40).json()['properties']; return (j.get('eo:cloud_cover',99),j.get('sentinel:data_coverage',j.get('s2:nodata_pixel_percentage',0) ),q)
        except Exception: return (99,0,q)
    with cf.ThreadPoolExecutor(24) as ex: M=list(ex.map(meta,c))
    return sorted(M)
os.makedirs('isl/s2',exist_ok=True)
def rd(u,n,rs):
    with rasterio.open('/vsicurl/'+u) as d: return d.read(out_shape=(d.count,n,n),resampling=rs),d.crs,d.transform*rasterio.Affine.scale(d.width/n,d.height/n)
def one(a):
    p,q=a; n=q.rstrip('/').split('/')[-1]; f=f'isl/s2/{n}.npz'
    if os.path.exists(f): return n
    for k in range(3):
        try:
            t,crs,tr=rd(B+q+'TCI.tif',2745,Resampling.average); s,_,_=rd(B+q+'SCL.tif',2745,Resampling.nearest)
            np.savez_compressed(f,t=t,s=s[0],e=crs.to_epsg(),tr=np.array(tr)[:6]); return n
        except Exception as e: err=e
    print('fail',n,err); return None

import glob
ONLY=['XR','CA','CB','DU','DV']
jobs=[]
for p in keep:
    if p.split('/')[3] not in ONLY: continue
    c=[]
    for y in (2025,2024,2023,2022,2021):
        for m in (7,8,9): c+=ls(f'{p}{y}/{m}/')
    def meta(q):
        n=q.rstrip('/').split('/')[-1]
        try:
            j=S_.get(B+q+n+'.json',timeout=40).json()['properties']; cv=j.get('sentinel:data_coverage'); cv=100-j.get('s2:nodata_pixel_percentage',0) if cv is None else cv
            return (j.get('eo:cloud_cover',99),cv,q)
        except Exception: return (99,0,q)
    with cf.ThreadPoolExecutor(24) as ex: M=list(ex.map(meta,c))
    g=sorted([m for m in M if m[1]>70],key=lambda m:m[0])[:6]; jobs+=[(p,x[2]) for x in g]; print(p,len(M),[(round(x[0],1),round(x[1])) for x in g],flush=True)
with cf.ThreadPoolExecutor(8) as ex: R=list(ex.map(one,jobs))
print('scenes',len([r for r in R if r]),'of',len(jobs))
