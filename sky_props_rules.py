"""Deterministic interactive Skyscraper prop state, authoritative room events."""
import json,math
from pathlib import Path
import combat
MANIFEST=json.loads(Path(__file__).with_name("sky_props.json").read_text())
PROPS={p["id"]:p for p in MANIFEST["props"]}
OBSTACLES=MANIFEST["obstacles"]
DROPS=((8.1,-5.4,1),(-7.2,5.4,2))
def clamp(x,a,b):return max(a,min(b,x))
def active(states,ident):
    st=states.get(ident)
    return not st or st["hp"]>0 and "from" not in st
def pose(p,states,now):
    st=states.get(p["id"])
    if not st or "from" not in st:return p["c"][:],0.,0.
    t=clamp((now-st["start"])/st["duration"],0,1)
    q=1-(1-t)**2.4
    return [a+(b-a)*q for a,b in zip(st["from"],st["to"])],st.get("fromAngle",0)+(st["angle"]-st.get("fromAngle",0))*q,st.get("fromTip",0)+(st["tip"]-st.get("fromTip",0))*math.sin(min(1,t*1.6)*math.pi/2)
def chair(p,states,d,strength,now):
    frm,angle,tip=pose(p,states,now);n=math.hypot(d[0],d[2])
    if n<.1:return None
    dx,dz=d[0]/n,d[2]/n
    tip=1.22 if strength>2.4 else tip
    distance=clamp(strength*.36,.24,1.85);rad=.37 if tip>.7 else .25
    to=frm[:];t=.08;f=round(p["lo"][1]/3.6)
    while t<=distance+.01:
        x,z=frm[0]+dx*t,frm[2]+dz*t
        if abs(x)>19.3 or abs(z)>13.9 or (16.25<x<19.75 and -3.55<z<-.05) or any(fl==f and abs(x-a)<1.37 and abs(z-b)<1.37 for a,b,fl in DROPS):break
        if any(b["owner"]!=p["id"] and active(states,b["owner"]) and b["c"][1]+b["s"][1]/2>p["lo"][1]+.10 and b["c"][1]-b["s"][1]/2<p["lo"][1]+.65 and abs(x-b["c"][0])<b["s"][0]/2+rad and abs(z-b["c"][2])<b["s"][2]/2+rad for b in OBSTACLES):break
        to=[x,frm[1],z];t+=.08
    return {"hp":p["hp"],"from":frm,"to":to,"start":now,"duration":clamp(350+strength*130,440,1150),"fromAngle":angle,"fromTip":tip if strength<=2.4 else pose(p,states,now)[2],"angle":angle+(dx*.85-dz*.45)*min(1.8,strength*.34),"tip":tip}
def hit(states,p,damage,d,now,force=0):
    ident=p["id"]
    if p["type"]=="chair":
        st=chair(p,states,d,force or max(1.2,damage*.10),now)
        if st:states[ident]=st;return True
        return False
    old=states.get(ident,{}).get("hp",p["hp"])
    if old<=0:return False
    hp=max(0,old-damage)
    if hp==old:return False
    states[ident]={"hp":hp,"broken":now if not hp else 0}
    return True
def attack(room,d,result,now):
    if "sky" not in room:return False
    states=room["sky"].setdefault("props",{});kind=result["kind"];origin=result["origin"];changed=False;mult=room.get("settings",{}).get("damage",1)
    if kind in ("rocket","explode","mineBlast"):
        for p in PROPS.values():
            q=pose(p,states,now)[0] if p["type"]=="chair" else p["c"]
            dist=math.dist(q,origin)
            if dist<5 and math.floor((q[1]+.01)/3.6)==math.floor((origin[1]+.01)/3.6):changed|=hit(states,p,220*(1-dist/5)*mult,[a-b for a,b in zip(q,origin)],now,5*(1-dist/5))
    elif kind in ("gun","melee"):
        weap=result.get("weapon")
        if kind=="melee":
            move=result.get("move")
            if move not in combat.MELEE:return False
            damage,reach,_=combat.MELEE[move];left=1
        else:
            if weap not in combat.GUNS:return False
            damage,pellets,_,_=combat.GUNS[weap];left=pellets*2;reach=combat.GUN_RANGES.get(weap,80)
        objects=d.get("objects",[])
        if not isinstance(objects,list):return False
        direction=result["dir"]
        used=set()
        for claim in objects[:20]:
            if not isinstance(claim,list) or len(claim)!=2 or not isinstance(claim[0],str) or type(claim[1]) is not int:continue
            ident,n=claim
            if ident in used or ident not in PROPS or n<1 or n>left:continue
            p=PROPS[ident];q=pose(p,states,now)[0] if p["type"]=="chair" else p["c"]
            v=[a-b for a,b in zip(q,origin)];dist=math.sqrt(sum(a*a for a in v));forward=sum(a*b for a,b in zip(v,direction))
            extent=math.sqrt(sum(a*a for a in p["s"]))/2
            if dist>reach+extent or forward < -extent or math.sqrt(max(0,dist**2-forward**2))>extent+.45+max(0,forward)*(.17 if weap in (1,8,15) else .055):continue
            used.add(ident);left-=n;changed|=hit(states,p,max(8,damage)*n*mult,direction,now,4.5 if kind=="melee" and move=="kick" else 0)
    return changed
def push(room,player,d,now):
    if "sky" not in room or d.get("life")!=player["combat"]["life"] or player["combat"]["hp"]<=0 or not player["state"]["ready"]:return False
    ident=d.get("id")
    p=PROPS.get(ident) if isinstance(ident,str) else None
    if not p or p["type"]!="chair":return False
    direct=combat.vec(d.get("dir"))
    if direct is None or math.hypot(direct[0],direct[2])<.1:return False
    states=room["sky"].setdefault("props",{});q,_,_=pose(p,states,now)
    st=player["state"];feet=st["y"]-1.65
    if abs(feet-p["lo"][1])>.55 or math.hypot(st["x"]-q[0],st["z"]-q[2])>1.25:return False
    times=player.setdefault("chair_push_times",{})
    if now-times.get(ident,-1000)<500:return False
    times[ident]=now
    return hit(states,p,0,direct,now,1.85)
