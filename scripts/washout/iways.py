# island roads, trails, lakes, rivers, places -> isl/vec.pkl in local albers metres
import numpy as np, pickle, collections, pyproj, shapely, shapely.wkb as wkb, shapely.ops as ops, pyarrow.parquet as pq, math
from shapely.affinity import translate
X0,YS=824000,656000-7280*40
tr=pyproj.Transformer.from_crs(4326,3005,always_xy=True).transform
def alb(g):
    g=np.asarray(g); c=shapely.get_coordinates(g); x,y=tr(c[:,0],c[:,1]); return shapely.set_coordinates(g,np.column_stack([x-X0,y-YS]))
isl0=wkb.loads(open('isl/island.wkb','rb').read()); b=shapely.buffer(shapely.simplify(isl0,.0004),.0012); shapely.prepare(b)
t=pq.read_table('isl/segment.parquet'); g=shapely.from_wkb(t['geometry'].to_numpy(zero_copy_only=False)); inn=shapely.intersects(b,g); ix=np.where(inn)[0]; print('segments',len(ix))
g=alb(g[ix]); cl=np.array(t['class'].to_pylist(),dtype=object)[ix]; sc=np.array(t['subclass'].to_pylist(),dtype=object)[ix]; nm=[(t['names'][int(i)].as_py() or {}).get('primary') for i in ix]; sf=[((t['road_surface'][int(i)].as_py() or [{}])[0] or {}).get('value') for i in ix]
import re
MAIN=re.compile(r'\b(Main|Mainline|Main Line|Forest Service|FSR|Forestry)\b',re.I)
grp=collections.defaultdict(list); km=collections.Counter()
for i,q in enumerate(g):
    c,n,s=cl[i],nm[i],sf[i]; L=q.length
    if q.geom_type!='LineString' or L<8: continue
    un=s in('gravel','unpaved','dirt')
    if c in('motorway','trunk','primary'): k='highway'
    elif c in('secondary',): k='avenue' if not un else 'main'
    elif c in('tertiary','unclassified'): k='main' if un or (n and MAIN.search(n)) or (c=='unclassified' and s!='paved') else 'street'
    elif c in('residential','living_street'): k='resi' if not un else 'alley'
    elif c=='track': k='main' if n and MAIN.search(n) else 'track'
    elif c=='service': 
        if sc[i] in('driveway','parking_aisle','drive_through') or (not n and L<160): continue
        k='alley'
    elif c in('path','bridleway') and (n or L>120): k='path'
    elif c=='cycleway' and n and not (s=='paved'): k='path'
    elif c=='unknown' and L>200: k='track'
    else: continue
    grp[(k,n if k!='track' or n else '')].append(q); km[k]+=L/1000
print({k:round(v) for k,v in km.items()})
W=[]
for (k,n),L in grp.items():
    m=ops.linemerge(L) if len(L)>1 else L[0]
    for q in (m.geoms if hasattr(m,'geoms') else [m]):
        if k in('path','alley') and q.length<60: continue
        if k=='track' and q.length<40: continue
        W.append((k,n or '',q))
print('merged ways',len(W)); 
# water
w=pq.read_table('isl/water.parquet'); g=shapely.from_wkb(w['geometry'].to_numpy(zero_copy_only=False)); st=w['subtype'].to_pylist(); wc=w['class'].to_pylist(); wn=[(q or {}).get('primary') for q in w['names'].to_pylist()]
ti=shapely.get_type_id(g); print(collections.Counter(zip(st,wc)).most_common(14))
sel=np.where(shapely.intersects(b,g))[0]; lakes=[];rivers=[]
ga=alb(g[sel])
for j,i in enumerate(sel):
    q=ga[j]
    if ti[i] in(3,6) and st[i] in('lake','reservoir','pond','water','river'):
        if st[i]=='river' or wc[i]=='river': continue
        for p in (q.geoms if ti[i]==6 else [q]):
            if p.area>6000: lakes.append((wn[i] or '',p,p.area))
    elif ti[i] in(1,5) and st[i] in('river','stream','canal'):
        for p in (q.geoms if ti[i]==5 else [q]):
            if st[i]=='river' or wn[i]: rivers.append((wn[i] or '',1 if st[i]=='river' else 0,p))
print('lakes',len(lakes),'named',len({n for n,_,_ in lakes if n}),'largest',sorted(((round(a/1e6,1),n) for n,_,a in lakes),reverse=True)[:12]); print('rivers',len(rivers),round(sum(p.length for *_,p in rivers)/1000),'km')
# places
d=pq.read_table('isl/division.parquet').to_pylist(); P=[]
for r in d:
    q=wkb.loads(r['geometry'])
    if not b.contains(q) : continue
    x,y=tr(q.x,q.y); P.append(((r['names'] or {}).get('primary'),r['subtype'],r['class'],r['population'] or 0,x-X0,y-YS))
print(len(P),collections.Counter((p[1],p[2]) for p in P)); print([p[0] for p in sorted(P,key=lambda p:-p[3])][:60])
l=pq.read_table('isl/land.parquet').to_pylist(); pk=[]
for r in l:
    if r['class'] in('peak','volcano') and (r['names'] or {}).get('primary'):
        q=wkb.loads(r['geometry']); 
        if q.geom_type=='Point' and b.contains(q): x,y=tr(q.x,q.y); pk.append((r['names']['primary'],x-X0,y-YS))
print('peaks',len(pk))
pickle.dump(dict(W=[(k,n,shapely.get_coordinates(q)[:,:2]) for k,n,q in W],lakes=[(n,wkb.dumps(p),a) for n,p,a in lakes],rivers=[(n,k,shapely.get_coordinates(p)[:,:2]) for n,k,p in rivers],places=P,peaks=pk),open('isl/vec.pkl','wb'))
