# North Shore: one json and one bin for each mountain, in the shape js/washout/shore.js reads
import warnings; warnings.filterwarnings('ignore')
import pyarrow.parquet as pq,shapely.wkb as wkb,shapely.ops as ops,pyproj,numpy as np,collections,json,math,sys,gzip
from shapely.geometry import LineString,Point,box
from shapely.strtree import STRtree
from hills import HILLS
T=pyproj.Transformer.from_crs(4326,32610,always_xy=True).transform
OUT=sys.argv[1]
# osm name, shown as, grade (0 green .. 3 double black), who says so, what is on it
#   T Trailforks rating   V Trailforks riders' vote   P another published guide   None: worked out from the grade of the ground
#   l ladders  k skinny  t teeter  s slab  r roots and rocks  j jumps and rollers  d drops  b long high bridge  g log ride
TR=dict(
fromme=[("Seventh Secret","7th Secret",2,'T','lrsd'),("Leppard",0,1,'T','lrj'),("Crinkum Crankum",0,2,'T','srdl'),("Kirkford",0,2,'T','rsd'),("Upper Oil Can","Upper Oilcan",3,'T','rsdk'),("Lower Oil Can","Lower Oilcan",2,'T','rsdl'),
 ("Expresso",0,2,'T','jrsl'),("Lower Expresso",0,1,'T','jr'),("Ladies Only",0,3,'P','lksdrg'),("Lower Ladies",0,3,'T','sdrlk'),("Pipeline",0,2,'P','ltkrsd'),("The Skull",0,None,None,'rsd'),("Grannies",0,3,'T','rsdk'),("Executioner",0,None,None,'rds'),
 ("Floppy Bunny",0,2,'T','jkd'),("Bobsled",0,1,'T','j'),("Roadside Attraction",0,None,None,'rj'),("King of the Shore",0,None,None,'rl'),("Upper Griffen",0,1,'T','rl'),("Natural High",0,2,'T','rlk'),("Pile of Rocks",0,2,'T','srd'),
 ("Upper Dreamweaver",0,1,'T','rl'),("Dempsey",0,1,'T','rj'),("Lower Digger",0,2,'T','rsl'),("Upper Crippler",0,None,None,'rds')],
seymour=[("Boogie Man","Boogieman",3,'T','lkgbdr'),("Pangor",0,2,'P','lkrds'),("Corkscrew",0,2,'P','rsd'),("Forever After",0,2,'P','slrkd'),("CBC",0,2,'T','rsdl'),("John Deer",0,1,'T','jl'),("Ned's Atomic Dustbin",0,2,'T','rslj'),("Bottletop",0,1,'T','j'),
 ("C-Buster",0,3,'T','rsdk'),("Incline Trail","Incline",2,'T','rsd'),("Dale's Trail",0,None,None,'jlr'),("Severed D",0,None,None,'rdsl'),("Mushroom Trail",0,None,None,'r'),("TNT Trail","TNT",None,None,'rsd'),("Salvation",0,None,None,'rl'),("Boogie Nights",0,None,None,'rlk')],
cypress=[("5th Horseman",0,3,'T','srdl'),("Morgies",0,2,'V','rsj'),("Coiler",0,2,'T','srd'),("Jersey Shore",0,2,'T','srd'),("Meat Sweats",0,None,None,'rsj'),("Roach Hit",0,3,'V','rsdk'),("Wutang",0,2,'T','rsd'),("Reaper",0,None,None,'lkgtd'),
 ("Stupid Grouse",0,None,None,'rj'),("Mystery DH",0,None,None,'rsd'),("Single Lane Traffic",0,None,None,'lrk')])
# ways to show by name that are not on the medal list: the climbs and the old hiking trails
KEEP={"Baden Powell Trail","Old Buck Trail","Old Buck Access Trail","Bridle Trail","Good Sir Martin Trail","Cypress East Climb Trail","Skid Road Ascent","Lower Griffen","Lower Dreamweaver","Cedar Tree Trail","St. Mary's Trail","St. Georges Trail","Richard Juryn Trail","Perimeter Trail","Mountain Path","Brothers Creek Trail","Millstream Trail","Skyline Trail","Lynn Loop Trail","Lower Lynn Loop Trail","Varley Trail","Cedar Mill Trail","Hyannis Trail","Brewis Trail","Cypress Falls Trail","Mount Seymour Trail","Incline Railway Trail","Kilmer Trail","Dempsey Connector","Executioner Ascent","Griffin Ascent","Dempsey Ascent Trail","Heritage Tree Trail","Warden's Climb","Powerline","Powerlines Trail","Powerline Road / BLT","Grouse Mountain Highway","Eagle Lake Access Road"}
HOME=dict(fromme=("FROMME PARKING LOT",3136,1832),seymour=("OLD BUCK TRAILHEAD","Old Buck Trail"),cypress=("CLIMB TRAIL","Cypress East Climb Trail"))
def lines(g):
    if g.is_empty: return []
    if g.geom_type=='LineString': return [g]
    return [q for p in g.geoms for q in lines(p)] if hasattr(g,'geoms') else []
def ints(P): return [int(round(v*2)) for p in P for v in p[:2]]
def flat(ls,tol=.9): return ints(ls.simplify(tol).coords)
SEG=pq.read_table('data/segment.parquet',columns=['geometry','names','class','subclass','road_flags']).to_pylist(); WAT=pq.read_table('data/water.parquet').to_pylist(); BLD=pq.read_table('data/building.parquet').to_pylist()
def merge(ps,gap=32):
    'end to end, over the short bits it shares with a road'
    L=[list(q.coords) for q in lines(ops.linemerge(ps) if len(ps)>1 else ps[0])]
    while len(L)>1:
        b=None
        for i in range(len(L)):
            for j in range(i+1,len(L)):
                for a,c in((0,0),(0,-1),(-1,0),(-1,-1)):
                    d=math.dist(L[i][a][:2],L[j][c][:2])
                    if b is None or d<b[0]: b=(d,i,j,a,c)
        if b[0]>gap: break
        d,i,j,a,c=b; A=L[i] if a==-1 else L[i][::-1]; B=L[j] if c==0 else L[j][::-1]; L=[q for k,q in enumerate(L) if k not in(i,j)]+[A+(B[1:] if d<.5 else B)]
    return sorted((LineString([p[:2] for p in q]) for q in L),key=lambda q:-q.length)
for hill in sys.argv[2:] or HILLS:
    E0,N0,W,Ln=HILLS[hill]
    print('=====',hill); win=box(6,6,W-6,Ln-6); loc=lambda g:ops.transform(lambda x,y,z=None:((lambda q:(np.asarray(q[0])-E0,np.asarray(q[1])-N0))(T(x,y))),wkb.loads(g))
    big=box(-123.27,49.3,-122.9,49.43); H=np.load(f'data/{hill}_near.npy'); F=np.load(f'data/{hill}_far.npy'); CH=np.load(f'data/{hill}_chm.npy'); H=H[:Ln//10+1,:W//10+1]; ny,nx=H.shape
    CH=CH[:Ln,:W]
    def hz(x,y):
        x=min(max(x/10,0),nx-1.01);y=min(max(y/10,0),ny-1.01);i,j=int(x),int(y);u,v=x-i,y-j
        return H[j,i]*(1-u)*(1-v)+H[j,i+1]*u*(1-v)+H[j+1,i]*(1-u)*v+H[j+1,i+1]*u*v
    segs=[];bridges=[]
    for s in SEG:
        g=loc(s['geometry'])
        if not g.intersects(win): continue
        n=(s['names'] or {}).get('primary')
        for f in s['road_flags'] or []:
            if 'is_bridge' in f['values'] and s['class'] in('path','footway','track','cycleway'):
                a,b=f['between'] or (0,1); bridges.append(ops.substring(g,a,b,normalized=True))
        for p in lines(g.intersection(win)): segs.append((s['class'],s['subclass'],n,p))
    by=collections.defaultdict(list)
    for c,sc,n,p in segs:
        if n and c in('path','track','cycleway','footway','bridleway'): by[n].append(p)
    trails=[];used=set();rest=[]
    for o,shown,g,src,ft in TR[hill]:
        if not by[o]: print('!! missing',o); continue
        parts=merge(by[o]); p=parts[0]; used.add(o); rest+=[q for q in parts[1:] if q.length>40]
        if hz(*p.coords[0])<hz(*p.coords[-1]): p=LineString(list(p.coords)[::-1])
        n=max(2,int(p.length/10)); z=[hz(*p.interpolate(p.length*i/n).coords[0]) for i in range(n+1)]; avg=(z[0]-z[-1])/p.length; st=max((z[i]-z[min(n,i+4)])/40 for i in range(max(1,n-3)))
        est=g is None
        if est: g=0 if avg<.05 and st<.14 else 1 if avg<.12 and st<.33 else 2 if avg<.24 or st<.5 else 3
        br=[]
        for b in bridges:
            if b.length>2.5 and b.length<70 and p.distance(b)<1.5 and p.distance(Point(b.coords[0]))<2.5 and p.distance(Point(b.coords[-1]))<2.5:
                a,c=sorted((p.project(Point(b.coords[0])),p.project(Point(b.coords[-1])))); br.append([round(a),round(c)])
        br.sort(); trails.append(dict(n=shown or o,g=g,z='top',e=int(est),f=ft,b=[v for q in br for v in q],p=flat(p)))
        print(f"{shown or o:22s} g{g}{'*' if est else src} len {p.length:5.0f} drop {z[0]-z[-1]:4.0f} avg {avg*100:5.1f}% max40 {st*100:4.0f}% parts {[round(q.length) for q in parts][:5]} bridges {br}")
    grp=collections.defaultdict(list); gone=collections.Counter()
    for c,sc,n,p in segs:
        if n in used and c in('path','cycleway','footway','track'): continue
        if c in('path','cycleway','footway','bridleway','track') and n and n not in KEEP and not n.endswith('Fire Access Road') and c!='track': gone[n]+=p.length; continue
        if c in('path','cycleway','bridleway') or(c=='footway' and sc is None): grp[('p',n)].append(p)
        elif c=='track' or n in('Grouse Mountain Highway','Eagle Lake Access Road'): grp[('t',n)].append(p)
        elif c in('motorway','trunk') : grp[('s3',n)].append(p)
        elif c in('primary','secondary','tertiary'): grp[('s2',n)].append(p)
        elif c in('residential','unclassified','living_street'): grp[('s1',n)].append(p)
        elif c=='service' and sc in(None,'alley'): grp[('a',n)].append(p)
    for q in rest: grp[('p',None)].append(q)
    paths=[];tracks=[];streets=[];alleys=[]
    for (k,n),ps in grp.items():
        for q in lines(ops.linemerge(ps) if len(ps)>1 else ps[0]):
            if q.length<(18 if n else 45) or(k in 'ta' and q.length<40): continue
            if k=='p': paths.append(dict(n=n or '',p=flat(q,1.2)))
            elif k=='t': tracks.append(dict(n=(n or '').replace('Grouse Mountain Highway','Mountain Highway').replace(' / BLT',''),p=flat(q,1.5)))
            elif k=='a': alleys.append(flat(q,1))
            else: streets.append(dict(n=n or '',c=int(k[1]),p=flat(q,.7)))
    print('left out',len(gone),'named unofficial trails,',round(sum(gone.values())/1000,1),'km; paths',len(paths),'tracks',len(tracks),'streets',len(streets),'alleys',len(alleys),'bridges',len(bridges))
    SL=[LineString([(s['p'][i]/2,s['p'][i+1]/2) for i in range(0,len(s['p']),2)]) for s in streets]; tr=STRtree(SL); b_=[]; big=0
    for b in BLD:
        x0,x1,y0,y1=(b['bbox'][k] for k in('xmin','xmax','ymin','ymax')); u,v=T((x0+x1)/2,(y0+y1)/2)
        if not(E0<u<E0+W and N0<v<N0+Ln): continue
        g=loc(b['geometry'])
        if not win.contains(g.centroid) or g.area<20: continue
        r=g.minimum_rotated_rectangle; q=list(r.exterior.coords)[:4]; e=[(q[1][0]-q[0][0],q[1][1]-q[0][1]),(q[2][0]-q[1][0],q[2][1]-q[1][1])]; l=[math.hypot(*v) for v in e]; k=0 if l[0]>=l[1] else 1; a=math.atan2(e[k][1],e[k][0]); ln,wd=l[k],l[1-k]; fill=g.area/r.area
        if fill<.8: s=math.sqrt(max(.55,fill)); ln*=s; wd*=s
        c=r.centroid; i=int(tr.nearest(Point(c.x,c.y))); s=SL[i]; t=s.interpolate(s.project(c)); dx,dy=t.x-c.x,t.y-c.y; ca,sa=math.cos(a),math.sin(a); u,v=(dx*ca+dy*sa)/(ln/2+3),(-dx*sa+dy*ca)/(wd/2+3)
        f=(0 if v>0 else 2) if abs(v)>=abs(u) else (1 if u>0 else 3); kind=3 if g.area<42 or b['class'] in('shed','garage','greenhouse','roof','shelter') else 2 if g.area>520 or b['class'] in('school','industrial') else 1 if b['class'] in('retail','hotel','commercial') else 0
        st=b['num_floors'] or(2 if (b['height'] or 0)>5.5 or g.area>95 and kind==0 else 1); b_.append([round(c.x*2),round(c.y*2),round(ln*4),round(wd*4),round((a%math.pi)*200),kind,min(4,int(st)),f if abs((a%math.pi)-a)<1e-6 else {0:2,2:0,1:3,3:1}[f],i if math.hypot(dx,dy)<60 else -1])
    ponds=[];creeks=[]
    for b in WAT:
        x0,x1,y0,y1=(b['bbox'][k] for k in('xmin','xmax','ymin','ymax')); u0,v0=T(x0,y0);u1,v1=T(x1,y1)
        if u1<E0 or u0>E0+W or v1<N0 or v0>N0+Ln: continue
        g=loc(b['geometry'])
        if b['subtype'] in('pond','lake','reservoir') and g.geom_type=='Polygon' and 700<g.area<1e6 and win.contains(g.centroid): ponds.append(flat(g.simplify(1.5).exterior,1))
        elif g.geom_type in('LineString','MultiLineString') and b['subtype'] in('stream','river','canal'):
            for p in lines(g.intersection(win)):
                if p.length>60: creeks.append(p)
    creeks=[flat(q,1.5) for q in lines(ops.linemerge(creeks)) if q.length>90]
    S=6; cx,cy=W//S,Ln//S+1; cy+=cx*cy%2; C=np.zeros((cy,cx),np.uint8)
    for j in range(cy):
        for i in range(cx):
            c=CH[min(Ln-S,j*S):min(Ln,(j+1)*S),i*S:(i+1)*S]
            if c.size and (c>3).mean()>.34: C[j,i]=min(15,max(1,round(np.percentile(c,88)/2.8)))
    fl=C.ravel(); pk=(fl[0::2]|(fl[1::2]<<4)).astype(np.uint8)
    hm=HOME[hill]
    if len(hm)==2: # the bottom of that trail
        q=merge([p for c,sc,n,p in segs if n==hm[1]])[0]; e=min((q.coords[0],q.coords[-1]),key=lambda p:hz(*p[:2])); hm=(hm[0],round(e[0]),round(e[1]))
    off=float(math.floor(H.min()))-3; k=60; near=np.round((H-off)*k).astype(np.uint16); far=np.round(np.maximum(0,F)*20).astype(np.uint16); assert (H.max()-off)*k<65535
    m=dict(near=dict(nx=nx,ny=ny,step=10,k=k,off=off),far=dict(n=171,x0=W//2-12825,y0=Ln//2-12825,step=150,k=20),can=dict(nx=cx,ny=cy,step=S,k=2.8),home=dict(n=hm[0],x=hm[1],d=hm[2]),trails=trails,paths=paths,tracks=tracks,streets=streets,alleys=alleys,build=[v for b in b_ for v in b],shops=[],lake=[],ponds=ponds,creeks=creeks)
    s=json.dumps(m,separators=(',',':'),default=int); open(f'{OUT}/{hill}.json','w').write(s); open(f'{OUT}/{hill}.bin','wb').write(near.tobytes()+far.tobytes()+pk.tobytes())
    print('home',hm,'buildings',len(b_),collections.Counter(b[5] for b in b_),'ponds',len(ponds),'creeks',len(creeks),'canopy',round((C>0).mean(),2),round(C[C>0].mean()*2.8,1),'m | json',len(s),'gz',len(gzip.compress(s.encode())),'bin',near.nbytes+far.nbytes+pk.nbytes,near.shape)
