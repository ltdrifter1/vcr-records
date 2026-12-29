import pyarrow.dataset as ds,pyarrow.fs as fs,pyarrow.compute as pc,os,json,shapely.wkb as wkb,pyproj,math
from urllib.parse import urlparse
u=urlparse(os.environ['HTTPS_PROXY']); fs.initialize_s3(fs.S3LogLevel.Off)
s3=fs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options=dict(scheme='http',host=u.hostname,port=u.port),tls_ca_file_path=os.environ.get('CURL_CA_BUNDLE','/etc/ssl/certs/ca-certificates.crt'))
f=pc.field; d=ds.dataset('overturemaps-us-west-2/release/2026-12-16.0/theme=buildings/type=building',filesystem=s3,format='parquet')
t=d.to_table(columns=['geometry','height','num_floors','names'],filter=(f('bbox','xmin')<-123.06)&(f('bbox','xmax')>-123.16)&(f('bbox','ymin')<49.335)&(f('bbox','ymax')>49.262)).to_pylist()
T=pyproj.Transformer.from_crs(4326,32610,always_xy=True).transform; o=[]
for r in t:
    h=r['height'] or (r['num_floors'] or 0)*3.1
    if h<55: continue
    g=wkb.loads(r['geometry']); c=g.centroid; x,y=T(c.x,c.y); a=g.area*111320*72600; o.append((round(x),round(y),round(h),round(math.sqrt(a)),(r['names'] or {}).get('primary')))
print(len(t),len(o)); o.sort(key=lambda q:-q[2]); print(o[:8]); json.dump([v for q in o[:260] for v in q[:4]],open('data/sky.json','w'))
