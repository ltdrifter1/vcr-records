import sys, os, time, pyarrow.dataset as ds, pyarrow.fs as pfs, pyarrow.compute as pc, pyarrow.parquet as pq
from urllib.parse import urlparse
u=urlparse(os.environ.get('HTTPS_PROXY','')); pfs.initialize_s3(pfs.S3LogLevel.Error)
s3=pfs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options=dict(scheme='http',host=u.hostname,port=u.port) if u.hostname else None,tls_ca_file_path=os.environ.get('CURL_CA_BUNDLE','/etc/ssl/certs/ca-certificates.crt'))
theme,typ,out,cols=sys.argv[1:5]; rel=open('rel.txt').read().strip()
d=ds.dataset(f'overturemaps-us-west-2/release/{rel}/theme={theme}/type={typ}',filesystem=s3,format='parquet')
W,S,E,N=-128.6,48.25,-123.2,50.95
f=(pc.field('bbox','xmin')<E)&(pc.field('bbox','xmax')>W)&(pc.field('bbox','ymin')<N)&(pc.field('bbox','ymax')>S)
c=[q for q in cols.split(',') if q in d.schema.names]
t0=time.time(); t=d.to_table(filter=f,columns=c); pq.write_table(t,out); print(theme,typ,t.num_rows,c,round(time.time()-t0),'s')
