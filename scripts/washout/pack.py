import warnings; warnings.filterwarnings('ignore')
import pyarrow.parquet as pq, shapely.wkb as wkb, shapely.ops as ops, shapely, pyproj, numpy as np, collections, json, math
from shapely.geometry import LineString, Point, box, Polygon
from shapely.strtree import STRtree
T=pyproj.Transformer.from_crs(4326,32610,always_xy=True).transform
E0,N0=350800,5495000; W,L=3600,4100
def loc(g): return ops.transform(lambda x,y,z=None:(np.asarray(x)-E0,np.asarray(y)-N0),ops.transform(lambda x,y,z=None:T(x,y),wkb.loads(g)))
win=box(6,6,W-6,L-6)
H=np.load('data/near.npy'); F=np.load('data/far.npy'); CH=np.load('data/chm.npy')
print(H.shape,F.shape,CH.shape,H.min(),H.max(),F.min(),F.max())
def hz(x,y):
    x=min(max(x/10,0),359.99);y=min(max(y/10,0),409.99);i,j=int(x),int(y);u,v=x-i,y-j
    return H[j,i]*(1-u)*(1-v)+H[j,i+1]*u*(1-v)+H[j+1,i]*(1-u)*v+H[j+1,i+1]*u*v
def flat(ls,tol=.9):
    ls=ls.simplify(tol); return [int(round(v*2)) for p in ls.coords for v in p[:2]]
def lines(g):
    if g.is_empty: return []
    if g.geom_type=='LineString': return [g]
    if hasattr(g,'geoms'): return [q for p in g.geoms for q in lines(p)]
    return []
segs=[]
for s in pq.read_table('data/segment.parquet').to_pylist():
    g=loc(s['geometry']).intersection(win)
    n=(s['names'] or {}).get('primary')
    for p in lines(g): segs.append((s['class'],s['subclass'],n,p))
# --- trails with a name and a medal: (osm name, shown as, zone, grade or None)
TR=[("Bucket of Blood",0,'top',2),("Sphagnum P.I.",0,'top',3),("Roughneck (Upper)","Roughneck",'top',None),("Bear Buns",0,'top',2),("Teapot",0,'top',1),("Truffle Shuffle",0,'top',2),
("Lower Thirsty Beaver",0,'top',None),("Slick Rock",0,'top',None),("Steam Donkey",0,'top',1),("That Dam Trail",0,'top',2),("Off Broadway",0,'top',None),("Broadway",0,'top',None),
("Short 'n Curly",0,'mid',None),("Shaker",0,'mid',None),("Entrails",0,'mid',None),("Upper Crafty Butcher",0,'mid',None),("Lower Crafty Butcher",0,'mid',None),("Swamp Monster",0,'mid',None),
("Spanker",0,'mid',None),("President's Choice",0,'mid',None),("2 Pack Too Cranked",0,'mid',None),("Round Out",0,'mid',None),("Double Pumper",0,'mid',None),
("Two & A Juice",0,'home',None),("The Pig",0,'home',None),("Bronco's Perserverence","Bronco's Perseverance",'home',None),("Hai Gai",0,'home',None),("DCDH",0,'home',None),("Missing Link",0,'home',None),
("Black Hole",0,'home',None),("Space Nugget",0,'home',None),("Tied Knot",0,'home',None),("Mama Bear",0,'home',None),("Swamp",0,'home',None),("Josh's",0,'home',None),("Bonestorm",0,'home',None),
("Rapture - Genesis","Rapture",'home',None),("Resurrection",0,'home',None),("Out Fox",0,'home',None)]
byname=collections.defaultdict(list)
for c,sc,n,p in segs:
    if c in('path','cycleway','track') and n: byname[n].append(p)
trails=[]; used=set()
for o,shown,z,g in TR:
    m=ops.linemerge(byname[o]) if len(byname[o])>1 else byname[o][0]
    parts=sorted(lines(m),key=lambda q:-q.length)
    p=parts[0]; used.add(o); extra=[q for q in parts[1:] if q.length>25]
    P=list(p.coords)
    if hz(*P[0][:2])<hz(*P[-1][:2]): p=LineString(P[::-1])
    n=max(2,int(p.length/10)); z_=[hz(*p.interpolate(p.length*i/n).coords[0][:2]) for i in range(n+1)]
    avg=(z_[0]-z_[-1])/p.length; st=max((z_[i]-z_[min(n,i+4)])/(40) for i in range(max(1,n-3)))
    est=g is None
    if est: g=0 if avg<.022 and st<.14 else 1 if avg<.085 and st<.33 else 2
    trails.append(dict(n=shown or o,g=g,z=z,e=int(est),p=flat(p)))
    print(f"{shown or o:24s} g{g}{'*' if est else ' '} len {p.length:5.0f} drop {z_[0]-z_[-1]:5.0f} avg {avg*100:5.1f}% max40 {st*100:4.0f}% parts {[round(q.length) for q in parts]}")
    for q in extra: segs.append(('path',None,None,q))
# --- other singletrack, tracks and streets
paths=[];tracks=[];streets=[];alleys=[]
grp=collections.defaultdict(list)
for c,sc,n,p in segs:
    if c in('path','cycleway','footway','track') and n in used: continue
    if c in('path','cycleway'): grp[('p',n)].append(p)
    elif c=='footway' and sc is None: grp[('p',None)].append(p)
    elif c in('track','unclassified'): grp[('t',n)].append(p)
    elif c in('residential','secondary','tertiary'): grp[('s'+('2' if c!='residential' or n in('Dunsmuir Avenue','Cumberland Road') else '1'),n)].append(p)
    elif c=='service' and sc=='alley' or (c=='service' and n and 'Alley' in n): grp[('a',n)].append(p)
for (k,n),ps in grp.items():
    m=ops.linemerge(ps) if len(ps)>1 else ps[0]
    for q in lines(m):
        if k=='p' and q.length<(18 if n else 45): continue
        if k=='t' and q.length<40: continue
        if k=='p': paths.append(dict(n=n or '',p=flat(q,1.2)))
        elif k=='t': tracks.append(dict(n=n or '',p=flat(q,1.5)))
        elif k=='a': alleys.append(flat(q,1))
        else: streets.append(dict(n=n or '',c=int(k[1]),p=flat(q,.7)))
print('paths',len(paths),'tracks',len(tracks),'streets',len(streets),'alleys',len(alleys))
# --- buildings: oriented box, storeys, kind, which side faces the street
SL=[LineString([(s['p'][i]/2,s['p'][i+1]/2) for i in range(0,len(s['p']),2)]) for s in streets]; tr=STRtree(SL)
SH=[("WAVERLEY HOTEL",353306,5498238,"hotel"),("ILO-ILO",353310,5498202,"theatre"),("RIDING FOOL",353400,5498230,"hotel"),("CUMBERLAND MUSEUM",353258,5498249,"civic"),("CUMBERLAND HOTEL",353417,5498267,"hotel"),
("KING GEORGE HOTEL",353483,5498231,"hotel"),("CUMBERLAND BREWING",353512,5498273,"shop"),("RIDERS PIZZA",353546,5498281,"shop"),("BIBLIO TACO",353462,5498268,"shop"),("DARK SIDE CHOCOLATES",353452,5498266,"shop"),
("VILLAGE BAKERY",353596,5498250,"shop"),("SEEDS FOOD MARKET",353520,5498237,"shop"),("MOON'S RECORDS",353440,5498225,"shop"),("POST OFFICE",353638,5498290,"civic"),("LIBRARY",353591,5498283,"civic"),("LEGION",353712,5498310,"civic"),
("GAS",353687,5498309,"shop"),("MINI MART",353746,5498255,"shop"),("REC CENTRE",353186,5498194,"civic"),("WESTERN BIKE CO",353388,5498255,"shop"),("DODGE CITY CYCLES",353392,5498226,"shop"),("TARBELL'S",353408,5498228,"shop"),("WEIRD CHURCH",353284,5498348,"church"),("FIRE HALL",353621,5498845,"civic")]
# places file wins over my hand-typed spots
pl={}
for p in pq.read_table('data/place.parquet').to_pylist():
    g=loc(p['geometry']); pl[p['names']['primary'].lower()]=(g.x,g.y,(p['addresses'] or [{}])[0].get('freeform'))
b_=[]; geo=[]
for b in pq.read_table('data/building.parquet').to_pylist():
    g=loc(b['geometry'])
    if not win.contains(g.centroid) or g.area<14: continue
    r=g.minimum_rotated_rectangle; q=list(r.exterior.coords)[:4]
    e=[(q[1][0]-q[0][0],q[1][1]-q[0][1]),(q[2][0]-q[1][0],q[2][1]-q[1][1])]; l=[math.hypot(*v) for v in e]
    k=0 if l[0]>=l[1] else 1; a=math.atan2(e[k][1],e[k][0]); ln,wd=l[k],l[1-k]; fill=g.area/r.area
    if fill<.8: s=math.sqrt(max(.55,fill)); ln*=s; wd*=s
    c=r.centroid
    i=tr.nearest(Point(c.x,c.y)); s=SL[i]; t=s.interpolate(s.project(c)); dx,dy=t.x-c.x,t.y-c.y
    ca,sa=math.cos(a),math.sin(a); u,v=(dx*ca+dy*sa)/ (ln/2+3),(-dx*sa+dy*ca)/(wd/2+3)
    f=(0 if v>0 else 2) if abs(v)>=abs(u) else (1 if u>0 else 3)   # 0 +w side, 2 -w side, 1 +l end, 3 -l end
    kind=3 if g.area<42 or b['class'] in('shed','garage','greenhouse','roof','shelter') else 2 if g.area>420 or b['class'] in('school','industrial') else 0
    dist=math.hypot(dx,dy)
    if streets[i]['n']=='Dunsmuir Avenue' and 2380<c.x<3000 and dist<34 and g.area>60: kind=1
    if b['class'] in('retail','hotel','commercial') and kind==0: kind=1
    st=b['num_floors'] or (2 if (b['height'] or 0)>5.5 or (g.area>95 and kind==0) else 1)
    b_.append([round(c.x*2),round(c.y*2),round(ln*4),round(wd*4),round((a%math.pi)*200),kind,min(4,int(st)),f if abs((a%math.pi)-a)<1e-6 else {0:2,2:0,1:3,3:1}[f],i if dist<60 else -1]); geo.append(g)
bt=STRtree(geo); shops=[]
for n,x,y,k in SH:
    p=Point(x-E0,y-N0); c=[j for j in bt.query(p.buffer(38)) if geo[j].area>45]
    c.sort(key=lambda j:geo[j].distance(p)+(0 if not any(s['i']==int(j) for s in shops) else 9))
    if not c: print('no building for',n); continue
    j=int(c[0]); shops.append(dict(n=n,i=j,k=k)); b_[j][5]=1 if k in('shop','hotel','theatre') else 4 if k=='church' else 2
    if k in('hotel',): b_[j][6]=2
    print(n,'->',j,round(geo[j].distance(p),1),b_[j])
print('buildings',len(b_),collections.Counter(b[5] for b in b_),'dupes',[s['n'] for s in shops if sum(q['i']==s['i'] for q in shops)>1])
# --- water, parks
lake=None;creeks=[];ponds=[]
for b in pq.read_table('data/water.parquet').to_pylist():
    g=loc(b['geometry'])
    if b['subtype']=='reservoir': lake=[int(round(v*2)) for p in g.simplify(3).exterior.coords for v in p[:2]]
    elif b['subtype']=='water' and g.area>1000 and g.area<1e6 and win.intersects(g): ponds.append([int(round(v*2)) for p in g.simplify(2).exterior.coords for v in p[:2]])
    elif b['subtype']=='stream':
        for p in lines(g.intersection(win)):
            if p.length>60 or (b['names'] or {}).get('primary'): creeks.append(p)
creeks=[flat(q,1.5) for q in lines(ops.linemerge(creeks)) if q.length>90]
# --- canopy, 6 m cells, 4 bits
S=6; nx,ny=W//S,L//S+1; C=np.zeros((ny,nx),np.uint8)
for j in range(ny):
    for i in range(nx):
        c=CH[j*S:min(L,(j+1)*S),i*S:(i+1)*S]
        if c.size and (c>3).mean()>.34: C[j,i]=min(15,max(1,round(np.percentile(c,88)/2.2)))
print('canopy cells',(C>0).sum(),'of',C.size,'mean h',C[C>0].mean()*2.2)
if nx*ny%2: raise SystemExit('odd')
fl=C.ravel(); pk=(fl[0::2]|(fl[1::2]<<4)).astype(np.uint8)
off=float(math.floor(H.min())); k=100
near=np.round((H-off)*k).astype(np.uint16); far=np.round(np.maximum(0,F)*20).astype(np.uint16)
m=dict(near=dict(nx=361,ny=411,step=10,k=k,off=off),far=dict(n=171,x0=340000-E0,y0=5484000-N0,step=150,k=20),can=dict(nx=nx,ny=ny,step=S,k=2.2),trails=trails,paths=paths,tracks=tracks,streets=streets,alleys=alleys,build=[v for b in b_ for v in b],shops=shops,lake=lake,ponds=ponds,creeks=creeks)
D='../../data/washout/'
s=json.dumps(m,separators=(',',':'),default=int); open(D+'cumberland.json','w').write(s)
open(D+'cumberland.bin','wb').write(near.tobytes()+far.tobytes()+pk.tobytes())
import gzip; print('json',len(s),'gz',len(gzip.compress(s.encode())),'bin',near.nbytes+far.nbytes+pk.nbytes)
