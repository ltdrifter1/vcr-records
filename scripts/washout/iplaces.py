# keep only the places you can ride to: no electoral areas or numbered parcels, and a mapped road (not a footpath)
# inside the circle the game counts as "there"
import json, pickle, re, numpy as np
from shapely.geometry import Point, LineString
from shapely.strtree import STRtree
P='../../data/washout/island/island.json'; J=json.load(open(P)); v=pickle.load(open('isl/vec.pkl','rb'))
R=[LineString(c) for k,n,c in v['W'] if k!='path' and len(c)>1]; T=STRtree(R); keep=[]; gone=[]; names=set()
for p in J['places']:
    r=p['r']+260 if p['t']==3 else [2200,1100,600][p['t']]
    if re.search(r'^Area [A-Z] \(|Electoral Area| \d+$',p['n']): gone.append((p['n'],'not a place')); continue
    d=T.query_nearest(Point(p['x'],p['d']),return_distance=True)[1][0]
    if d>r-60: gone.append((p['n'],f'no road: {d:.0f} m, circle {r}')); continue
    if p['n'] in names: p['n']+=' (the lake)' if p['t']==3 else ' (2)'
    names.add(p['n']); keep.append(p)
print(len(J['places']),'->',len(keep),[sum(p['t']==t for p in keep) for t in range(4)]); print(gone); J['places']=keep; open(P,'w').write(json.dumps(J,ensure_ascii=False,separators=(',',':')))
