"""Shared multiplayer Skyscraper state. All lift calls, pane breaks and hazards are room-owned."""
import math
import combat
import sky_props_rules

H=3.6
SPAWNS=[(-12.6,1.65,-1.8,1.57),(9,1.65,5.4,-1.57),(0,1.65,-5.4,1.57),(-9,5.25,-5.4,1.57),(9,5.25,1.8,-1.57),(-1.8,5.25,9,-.5),(-9,8.85,-5.4,1.57),(12.6,8.85,5.4,-1.57),(1.8,8.85,9,0)]
PANES={}
for f in range(3):
    y=f*H+1.44
    for c in (1,4,8):
        PANES[f"n{f}-{c}"]=(-18+c*3.6,y,-14.4)
    for c in (2,8):
        PANES[f"s{f}-{c}"]=(-18+c*3.6,y,14.4)
    for r in (1,6):
        PANES[f"e{f}-{r}"]=(19.8,y,-12.6+r*3.6)
        PANES[f"w{f}-{r}"]=(-19.8,y,-12.6+r*3.6)
    if f<2:PANES[f"g{f}"]=(0,f*H+1.3,14.4)
    if f>0:PANES[f"gn{f}"]=(0,f*H+1.3,-14.4)

def initial():
    return {"from":0,"to":0,"start":0,"dir":1,"doors":[],"windows":[],"props":{}}

def timing(s,now):
    span=abs(s["to"]-s["from"])*1800
    elapsed=now-s["start"]
    if not span or elapsed>=span+650:return s["to"]*H,False
    return (s["from"]+(s["to"]-s["from"])*max(0,min(1,(elapsed-350)/span)))*H,True

def inside(x,z):
    return 16.25<x<19.75 and -3.55<z<-.05

def event(room):
    return {"type":"sky","sky":room["sky"]}

def interact(room,p,d,now):
    if "sky" not in room or not p["state"]["ready"] or p["combat"]["hp"]<=0 or d.get("life")!=p["combat"]["life"]:return None
    s=room["sky"];y,moving=timing(s,now)
    if moving:return None
    st=p["state"];x,z,feet=st["x"],st["z"],st["y"]-1.65
    f=round(feet/H)
    rider=inside(x,z) and abs(feet-y)<.4
    if not rider and not (0<=f<=2 and abs(x-14.95)<1.5 and abs(z+1.8)<1.95 and abs(feet-f*H)<.4):return None
    start=s["to"];direction=-1 if start==2 else 1 if start==0 else s["dir"]
    target=start+direction if rider else f
    if target==start:return None
    s.update({"from":start,"to":target,"start":now,"dir":direction if rider else s["dir"]})
    return event(room)

def attack(room,d,result,now=0):
    if "sky" not in room:return None
    s=room["sky"];before=(len(s["doors"]),len(s["windows"]));origin=result["origin"];kind=result["kind"]
    if kind in ("rocket","explode","mineBlast"):
        for f in range(3):
            if f not in s["doors"] and math.dist(origin,(16.2,f*H+1.17,-1.8))<3.4:s["doors"].append(f)
        for key,pos in PANES.items():
            if key not in s["windows"] and math.dist(origin,pos)<3.8:s["windows"].append(key)
    elif kind=="gun":
        # Accept only panes close to the validated shot direction. Client gun
        # pellets supply which surface was actually hit, as with existing hit claims.
        claimed=d.get("panes",[])
        if isinstance(claimed,list):
            for key in claimed[:20]:
                if not isinstance(key,str) or key not in PANES or key in s["windows"]:continue
                v=[a-b for a,b in zip(PANES[key],origin)];distance=math.sqrt(sum(a*a for a in v))
                forward=sum(a*b for a,b in zip(v,result["dir"]))
                if distance<80 and forward>0 and math.sqrt(max(0,distance**2-forward**2))<1.8+forward*.12:s["windows"].append(key)
    props=sky_props_rules.attack(room,d,result,now)
    if props or before!=(len(s["doors"]),len(s["windows"])):return event(room)
    return None

def hazard(room,p,now):
    if "sky" not in room:return None
    s=p["state"];c=p["combat"]
    if c["hp"]<=0 or not s["ready"]:return None
    feet=s["y"]-1.65;lift,_=timing(room["sky"],now*1000)
    # A roof rider must occupy the moving cabin footprint, not the upper landing.
    crush=inside(s["x"],s["z"]) and feet>lift+2.63 and feet+1.77>10.72
    if feet>=-2.6 and not crush:return None
    c["hp"]=0.;c["shield"]=0;c["deaths"]+=1;c["dead_until"]=now+(combat.RESPAWN_SECONDS if crush else 6.5)
    c["protected_until"]=0.;c["scope_start"]=None
    if crush:c["detached"]=sorted(set(c["detached"])|set(range(2,len(combat.SEG_REGION))))
    body=combat.public(p)
    return {"type":"attack","kind":"hazard","attacker":s["id"],"weapon":9,"origin":[s["x"],s["y"],s["z"]],"dir":[0,-1,0],"hits":[{"id":s["id"],"body":body,"groups":[],"guarded":False,"killed":True,"close":False,"charged":False,"gib":crush}],"score":body}
