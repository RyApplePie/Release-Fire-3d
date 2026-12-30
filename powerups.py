"""Room-owned pickups and map-wide laser attacks."""
import json
import math
import random
from pathlib import Path
import combat

PADS=json.loads(Path(__file__).with_name("power_pads.json").read_text())
KINDS=("rapid","shield","speed","laser")
DURATION=15
WIDTH=3.6

def public(room):
    return list(room["power_pickups"].values())

def spawn(room,slot):
    pads=[p for p in PADS[room["map"]] if all(math.dist(p,o["pos"])>=5 for o in public(room))]
    room["power_pickups"][slot]={"id":slot,"kind":random.choice(KINDS),"pos":random.choice(pads or PADS[room["map"]])}

def init(room):
    room.update(power_pickups={},power_slots={},laser_charges={},power_next=0)
    if room.get("settings",{}).get("powerups",True):
        for slot in range(3):spawn(room,slot)

def grant(c,kind,now):
    if kind=="shield":c["shield"]=50
    elif kind=="rapid":c["rapid_until"]=now+DURATION
    elif kind=="speed":c["speed_until"]=now+DURATION
    else:c["laser"]=True

def start(room,p,d,now):
    if not room.get("settings",{}).get("powerups",True):return None
    c=p["combat"];s=p["state"];ident=s["id"]
    if not s["ready"] or c["hp"]<=0 or not c["laser"] or ident in room["laser_charges"] or d.get("life")!=c["life"]:return None
    direction=combat.vec(d.get("dir"))
    if direction is None or math.hypot(direction[0],direction[2])<.5:return None
    # Use the last validated player position and a horizontal direction.
    length=math.hypot(direction[0],direction[2])
    direction=[direction[0]/length,0,direction[2]/length]
    c["laser"]=False;c["protected_until"]=0;c["scope_start"]=None
    charge={"id":ident,"life":c["life"],"origin":combat.position(p),"dir":direction,"start":now*1000,"fireAt":(now+1.5)*1000}
    room["laser_charges"][ident]=charge
    return {"type":"laserCharge",**charge,"body":combat.public(p)}

def finish(room,p,ch,now):
    origin=ch["origin"];direction=ch["dir"];s=p["state"];c=p["combat"];hits=[];protected=[]
    for t in room["players"].values():
        tc=t["combat"];ts=t["state"]
        if t is p or not ts["ready"] or tc["hp"]<=0:continue
        x=ts["x"]-origin[0];z=ts["z"]-origin[2]
        if x*direction[0]+z*direction[2]<0 or abs(x*direction[2]-z*direction[0])>WIDTH/2:continue
        if now<tc["protected_until"]:protected.append(ts["id"]);continue
        shielded=tc["shield"]>0
        if shielded:tc["shield"]=0
        else:
            tc["hp"]=0;tc["damage"]=[100.]*6;tc["eyes"]=[100.,100.];tc["detached"]=list(range(2,15));tc["deaths"]+=1;tc["dead_until"]=now+combat.RESPAWN_SECONDS;c["kills"]+=1
        hits.append({"id":ts["id"],"body":combat.public(t),"groups":[{"seg":0,"damage":0 if shielded else 100,"pos":combat.position(t),"pellets":1}],"shielded":shielded,"killed":not shielded,"gib":not shielded})
    return {"type":"attack","kind":"laser","weapon":6,"attacker":s["id"],"origin":origin,"dir":direction,"hits":hits,"protected":protected,"score":combat.public(p)}

def tick(room,now):
    if not room.get("settings",{}).get("powerups",True):return []
    events=[]
    for ident,ch in list(room["laser_charges"].items()):
        p=room["players"].get(ident)
        if not p or p["combat"]["hp"]<=0 or p["combat"]["life"]!=ch["life"]:
            del room["laser_charges"][ident];events.append({"type":"laserCancel","id":ident})
        elif now*1000>=ch["fireAt"]:
            del room["laser_charges"][ident];events.append(finish(room,p,ch,now))
    if now<room["power_next"]:return events
    room["power_next"]=now+.1
    changed=False
    for slot,when in list(room["power_slots"].items()):
        if now>=when:
            del room["power_slots"][slot];spawn(room,slot);changed=True
    for slot,pick in list(room["power_pickups"].items()):
        x,y,z=pick["pos"]
        for p in room["players"].values():
            s=p["state"];c=p["combat"]
            if not s["ready"] or c["hp"]<=0 or (pick["kind"]=="laser" and c["laser"]) or (pick["kind"]=="shield" and c["shield"]>=50):continue
            if math.hypot(s["x"]-x,s["z"]-z)>1.1 or abs(s["y"]-1.65-y)>.85:continue
            grant(c,pick["kind"],now);del room["power_pickups"][slot];room["power_slots"][slot]=now+8
            events.append({"type":"power","body":combat.public(p),"pickup":pick["kind"],"pickups":public(room)});changed=True;break
    if changed:events.append({"type":"power","pickups":public(room)})
    return events
