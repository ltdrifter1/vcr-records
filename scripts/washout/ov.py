import sys, pyarrow.dataset as ds, pyarrow.fs as fs, pyarrow.compute as pc, os, json
import pyarrow.fs as pfs
theme,typ,out=sys.argv[1:4]
from urllib.parse import urlparse
u=urlparse(os.environ.get('HTTPS_PROXY',''))
pfs.initialize_s3(pfs.S3LogLevel.Error)
s3=fs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options=dict(scheme='http',host=u.hostname,port=u.port) if u.hostname else None,tls_ca_file_path=os.environ.get('CURL_CA_BUNDLE','/etc/ssl/certs/ca-certificates.crt'))
if theme=='ls':
  for f in s3.get_file_info(fs.FileSelector('overturemaps-us-west-2/release')): print(f.path)
  sys.exit()
rel=open('rel.txt').read().strip()
d=ds.dataset(f'overturemaps-us-west-2/release/{rel}/theme={theme}/type={typ}',filesystem=s3,format='parquet')
W,Sx,E,N=-125.085,49.585,-124.985,49.650
b=pc.field('bbox')
t=d.to_table(filter=(pc.field('bbox','xmin')<E)&(pc.field('bbox','xmax')>W)&(pc.field('bbox','ymin')<N)&(pc.field('bbox','ymax')>Sx))
import pyarrow.parquet as pq
pq.write_table(t,out); print(theme,typ,t.num_rows,t.column_names)
