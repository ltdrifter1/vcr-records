import math, os, requests, concurrent.futures as cf, numpy as np, io, shapely.wkb as wkb, pyarrow.parquet as pq, shapely
from shapely.geometry import box
from shapely.prepared import prep
Z=12
isl=None
for r in pq.read_table('isl/land.parquet').to_pylist():
    n=(r['names'] or {}).get('primary') or ''
    if 'Vancouver Island' in n:
        g=wkb.loads(r['geometry']); print(n,r['class'],r['subtype'],g.geom_type,g.area,g.bounds)
        if isl is None or g.area>isl.area: isl=g
open('isl/island.wkb','wb').write(wkb.dumps(isl)); P=prep(isl.buffer(.06))
def t2l(x,y): n=2**Z; return x/n*360-180, math.degrees(math.atan(math.sinh(math.pi*(1-2*y/n))))
def l2t(lon,lat): n=2**Z; return int((lon+180)/360*n), int((1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n)
b=isl.bounds; x0,y1=l2t(b[0]-.1,b[1]-.08); x1,y0=l2t(b[2]+.1,b[3]+.08)
T=[(x,y) for x in range(x0,x1+1) for y in range(y0,y1+1) if P.intersects(box(t2l(x,y+1)[0],t2l(x,y+1)[1],t2l(x+1,y)[0],t2l(x+1,y)[1]))]
print('tiles',len(T),x0,x1,y0,y1); os.makedirs('isl/t12',exist_ok=True)
S=requests.Session()
def get(t):
    f=f'isl/t12/{t[0]}_{t[1]}.png'
    if os.path.exists(f): return 0
    for k in range(4):
        try:
            r=S.get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{t[0]}/{t[1]}.png',timeout=30)
            if r.status_code==200: open(f,'wb').write(r.content); return len(r.content)
        except Exception as e: err=e
    return -1
with cf.ThreadPoolExecutor(24) as ex: R=list(ex.map(get,T))
print('bytes',sum(r for r in R if r>0),'failed',sum(r<0 for r in R))
