"""Prototype server-owned health, damage rules, scores and respawns.
Clients report rendered ray intersections; this is not server-authoritative hit detection.
"""
import math
import time

REGIONS = ("head", "torso", "leftArm", "rightArm", "leftLeg", "rightLeg")
SEG_REGION = (1,0,0,2,3,2,3,2,3,4,5,4,5,4,5)
GUNS = {0:(14,1,32,.095),1:(7,10,75,.79),2:(12,1,28,.24),3:(9,1,25,.073),7:(55,1,88,1.25),8:(5,1,8,.125),11:(26,1,46,.48),15:(6.4,10,66,.54)}
GUNS.update({18:(8,1,22,.067),19:(2.6,5,15,.11),20:(30,1,54,.42),22:(12,2,42,.18),23:(10,1,16,.16)})
GUN_RANGES={15:25,18:45,19:5.8,20:75,22:50,23:60}
SNIPER_CHARGE=3.0
MINIGUN_RAMP=2.2
ROCKET_SPLASH=92.0
ROCKET_DIRECT=58.0
GRENADE_RADIUS=8.0
GRENADE_DAMAGE=165.0
GRENADE_GIB_RADIUS=2.25
MELEE = {"jab":(14,1.25,.37), "hook":(25,1.55,.69), "swing":(31,2,.85), "poke":(19,2.65,.54), "kick":(12,1.72,.69)}
MELEE.update({"batSwing":(24,1.85,.60),"batHeavy":(38,2.1,.96),"slash":(16,1.3,.32),"stab":(29,1.52,.54)})
MELEE.update({"knuckleJab":(19,1.35,.33),"uppercut":(32,1.6,.68),"lunge":(28,1.7,.53),"hammerSwing":(39,2.1,.83),"crush":(90,1.95,1.72),"shove":(8,1.85,.57)})
MELEE_SLOTS={4:("jab","hook","kick"),5:("swing","poke","kick"),12:("batSwing","batHeavy","kick"),13:("slash","stab","kick"),24:("knuckleJab","uppercut","lunge"),25:("hammerSwing","crush","shove")}
RESPAWN_SECONDS = 3
SPAWN_PROTECTION = 3

def finite(v,a,b):
    return type(v) in (int,float) and math.isfinite(v) and a <= v <= b

def vec(v):
    if isinstance(v,list) and len(v)==3 and all(finite(x,-100,100) for x in v):
        return list(map(float,v))
    return None

def distance(a,b):
    return math.dist(a,b)

def position(p):
    s=p["state"];return [s["x"],s["y"]-(.65 if s.get("crouched") else 0),s["z"]]

def blast_damage(seg,dist):
    weight=.39 if seg==0 else .19 if seg==2 else .105
    return GRENADE_DAMAGE*weight*max(0,1-dist/GRENADE_RADIUS)**1.15

def new_combat(life=1,kills=0,deaths=0):
    return {"life":life,"hp":100.,"damage":[0.]*6,"eyes":[0.,0.],"detached":[],"segment":[0.]*15,
            "kills":kills,"deaths":deaths,"dead_until":0.,"protected_until":0.,"grenades":3,"molotovs":3,"medical":3,"gas":3,"shield":0,"rapid_until":0.,"speed_until":0.,"laser":False,"scope_start":None,"scope_seq":-1,"mini_start":None,"mini_last":None,"mines":3,"shocks":3,"slow_until":0.,"burn_until":0.,"air_until":0.,"burn_tick":0.,"burn_owner":None,"lunge_until":0.,"knock_until":0.}

def public(p):
    c=p["combat"]
    return {"id":p["state"]["id"], "protectedUntil":round(c["protected_until"]*1000,3),"shield":c["shield"],"slowUntil":c.get("slow_until",0)*1000,"burnUntil":c.get("burn_until",0)*1000,"airUntil":c.get("air_until",0)*1000,"rapidUntil":c["rapid_until"]*1000,"speedUntil":c["speed_until"]*1000,"laser":c["laser"], **{k:list(c[k]) if isinstance(c[k],list) else c[k] for k in ("life","hp","damage","eyes","detached","kills","deaths")}}

def roster(room):
    return [public(p) for p in room["players"].values()]

def set_scope(p,d,now):
    c=p["combat"]
    seq=d.get("seq");active=d.get("active")
    if type(seq) is not int or not c["scope_seq"]<seq<=2**53-1 or type(active) is not bool or d.get("life")!=c["life"] or c["hp"]<=0 or not p["state"]["ready"]:
        return None
    c["scope_seq"]=seq
    c["scope_start"]=now if active else None
    return {"type":"scope","life":c["life"],"seq":seq,"started":None if c["scope_start"] is None else round(now*1000,3)}

def sniper_charge(c,s,now):
    return min(1,max(0,(now-c["scope_start"])/SNIPER_CHARGE)) if c["scope_start"] is not None and s["weapon"]==7 else 0

def permit(p,d,now,delay):
    seq=d.get("attack")
    if type(seq) is not int or not p["attack_seq"] < seq <= 2**53-1:return False
    p["attack_seq"]=seq
    # Allow normal burst delivery after jitter, not arbitrary sustained fire.
    deadline=p.get("attack_deadline",now)
    if deadline>now+.13:return False
    p["attack_deadline"]=max(now-.10,deadline)+delay
    return True

def valid_origin(p,origin):
    return origin is not None and distance(origin,position(p))<=3.5

def valid_claims(room,p,claims,origin,limit,reach,blast=False,all_segments=False):
    if not isinstance(claims,list) or len(claims)>8:return []
    out=[];seen=set();pellets=0
    for claim in claims:
        if not isinstance(claim,dict):continue
        ident=claim.get("id")
        if not isinstance(ident,str) or ident in seen:continue
        t=room["players"].get(ident)
        if not t or (t is p and not blast) or t["combat"]["hp"]<=0 or not t["state"]["ready"]:continue
        if claim.get("life")!=t["combat"]["life"]:continue
        if distance(origin,position(t))>reach+(2.1 if blast else 2.5):continue
        groups=claim.get("groups")
        if not isinstance(groups,list) or len(groups)>15:continue
        good=[];segments=set()
        for g in groups:
            if not isinstance(g,dict):continue
            seg=g.get("seg");n=g.get("pellets");pt=vec(g.get("pos"))
            if type(seg) is not int or not 0<=seg<15 or seg in segments or seg in t["combat"]["detached"]:continue
            if type(n) is not int or not 1<=n<=limit or pt is None:continue
            if blast and not all_segments and seg not in (0,2,7,8,13,14):continue
            if distance(pt,position(t))>3.0 or distance(pt,origin)>reach+.25:continue
            if not blast and pellets+n>limit:continue
            left=g.get("left",0)
            if type(left) is not int or not 0<=left<=n:left=0
            good.append({"seg":seg,"pellets":n,"pos":pt,"left":left})
            segments.add(seg);pellets+=n
        if good:out.append((t,good,claim.get("center") is True));seen.add(ident)
    return out

def resolve(room,p,d,now=None):
    now=time.monotonic() if now is None else now
    c=p["combat"];s=p["state"];kind=d.get("kind");weapon=d.get("weapon")
    rules=room.get("settings",{});unlimited=rules.get("ammo","off");mult=rules.get("damage",1)
    if type(weapon) is not int or not 0<=weapon<=27 or not s["ready"]:return None
    origin=vec(d.get("origin"));direction=vec(d.get("dir"));move=d.get("move","")
    if direction is None:return None
    n=math.sqrt(sum(x*x for x in direction))
    if not .5<=n<=1.5:return None
    direction=[x/n for x in direction]
    charge=0.0;scope_started=None
    blast=kind=="explode" and weapon==6
    special=kind in ("rocket","bolt","ignite","burn","utility","heal","gas","oil","oilBurn","saw","mine","mineBlast","shock")
    direct_id=None;direct_seg=None;pin=None
    pending_map=p.setdefault("projectiles_pending",{})
    if kind=="launch" and weapon in (9,10,14,16,17,19,21,26,27):
        if c["hp"]<=0 or d.get("life")!=c["life"] or not valid_origin(p,origin):return None
        burst=d.get("burst",0)
        if burst==1:
            if weapon in (14,16,17,19,26,27) or now>=c["rapid_until"] or now-p.get("special_burst",(-10,0))[0]>.20 or p["special_burst"][1]!=weapon:return None
            seq=d.get("attack")
            if type(seq) is not int or seq<=p["attack_seq"]:return None
            p["attack_seq"]=seq;p["special_burst"]=(-10,0)
        else:
            supply={14:"molotovs",16:"medical",17:"gas",26:"mines",27:"shocks"}.get(weapon)
            if weapon==19 and d.get("oil") is not True:return None
            if supply and c[supply]<=0 and unlimited!="all":return None
            if not permit(p,d,now,{9:1.15,10:.75,14:.8,16:.8,17:.8,19:1.05,21:.85,26:.8,27:.8}[weapon]):return None
            p["special_burst"]=(now,weapon)
            if supply and unlimited!="all":c[supply]-=1
        gid=d["attack"];pending_map[gid]={"time":now,"origin":origin,"weapon":weapon,"life":c["life"],"zone":None,"last":0,"seen":set()}
        c["protected_until"]=0.
        return {"type":"attack","kind":"launch","attacker":s["id"],"weapon":weapon,"origin":origin,"dir":direction,"gid":gid,"hits":[],"score":public(p)}
    if special:
        gid=d.get("gid");item=pending_map.get(gid) if type(gid) is int else None
        if not item or origin is None or item["weapon"]!=weapon:return None
        age=now-item["time"]
        if kind=="mine":
            if weapon!=26 or item["zone"] is not None or not 0<=age<=5 or distance(origin,item["origin"])>15*(age+.4)+5:return None
            item["zone"]=origin;item["ignited"]=now
            return {"type":"attack","kind":"mine","attacker":s["id"],"weapon":weapon,"origin":origin,"dir":direction,"gid":gid,"hits":[],"score":public(p)}
        if kind=="mineBlast":
            if weapon!=26 or item["zone"] is None or not .65<=now-item["ignited"]<=36 or distance(origin,item["zone"])>.2:return None
            groups=valid_claims(room,p,d.get("claims"),origin,1,5,True)
            if not any(distance(g["pos"],origin)<=2.7 for _,gs,_ in groups for g in gs):return None
            del pending_map[gid];damage=cap=92
        elif kind=="shock":
            if weapon!=27 or not 0<=age<=8.5 or distance(origin,item["origin"])>15*(age+.4)+5:return None
            del pending_map[gid];groups=valid_claims(room,p,d.get("claims"),origin,1,6.6,True);damage=cap=15
        elif kind=="saw":
            if weapon!=21 or not 0<=age<=6 or distance(origin,item["origin"])>34*(age+.4)+3 or len(item["seen"])>=8:return None
            groups=valid_claims(room,p,d.get("claims"),origin,1,1.2)
            groups=[(t,gs,center) for t,gs,center in groups if t["state"]["id"] not in item["seen"]]
            if not groups:return None
            item["seen"].update(t["state"]["id"] for t,_,_ in groups);damage=42;cap=64
        elif kind=="oil":
            if weapon!=19 or item["zone"] is not None or not 0<=age<=4 or distance(origin,item["origin"])>20*(age+.4)+5:return None
            impact=vec(d.get("impact"))
            if impact is None or distance(impact,origin)>4.5:return None
            item["zone"]=origin;item["ignited"]=now
            groups=valid_claims(room,p,d.get("claims"),impact,1,1.3);damage=cap=13
        elif kind=="oilBurn":
            if weapon!=19 or item["zone"] is None or not 0<=now-item["ignited"]<=7.5 or now-item["last"]<.39 or distance(origin,item["zone"])>.15:return None
            item["last"]=now;groups=valid_claims(room,p,d.get("claims"),origin,1,3.5,True)
            groups=[(t,[g for g in gs if g["seg"]==0 and math.hypot(g["pos"][0]-origin[0],g["pos"][2]-origin[2])<=2.8 and abs(g["pos"][1]-origin[1])<2.1],center) for t,gs,center in groups]
            damage=cap=7
        elif kind=="utility":
            if weapon not in (16,17) or item["zone"] is not None or not 0<=age<=5 or distance(origin,item["origin"])>15*(age+.4)+5:return None
            item["zone"]=origin;item["ignited"]=now
            return {"type":"attack","kind":"utility","attacker":s["id"],"weapon":weapon,"origin":origin,"dir":direction,"gid":gid,"hits":[],"score":public(p)}
        elif kind in ("heal","gas"):
            if weapon!=(16 if kind=="heal" else 17) or item["zone"] is None or distance(origin,item["zone"])>.14:return None
            elapsed=now-item["ignited"]
            if not 0<=elapsed<=11 or now-item["last"]<(.68 if kind=="heal" else .46):return None
            if kind=="gas" and elapsed<.65:return None
            item["last"]=now
            radius=4.1 if kind=="heal" else 4.5*max(0,min(1,(elapsed-.7+.28)/2.2))
            center=[origin[0],origin[1]+(.55 if kind=="heal" else min(1.5,radius*.52)),origin[2]]
            groups=valid_claims(room,p,d.get("claims"),origin,1,radius+1.65,True)
            groups=[(t,[g for g in gs if g["seg"]==0 and distance(g["pos"],center)<=radius+.18 and abs(g["pos"][1]-center[1])<2.5],False) for t,gs,_ in groups]
            if kind=="heal":
                healed=[]
                for t,gs,_ in groups:
                    if not gs:continue
                    tc=t["combat"];tc["hp"]=min(100,tc["hp"]+9)
                    detached_regions={SEG_REGION[i] for i in tc["detached"]}
                    for i in range(6):
                        if i not in detached_regions:tc["damage"][i]=max(0,tc["damage"][i]-7.65)
                    tc["eyes"]=[max(0,v-5.85) for v in tc["eyes"]]
                    tc["segment"]=[max(0,v-7.65) if i not in tc["detached"] else v for i,v in enumerate(tc["segment"])]
                    healed.append(public(t))
                return {"type":"attack","kind":"heal","weapon":weapon,"attacker":s["id"],"origin":origin,"dir":direction,"gid":gid,"hits":[],"healed":healed,"score":public(p)}
            damage=cap=4
        elif kind=="burn":
            if weapon!=14 or item["zone"] is None or now-item["ignited"]>7 or now-item["last"]<.43 or distance(origin,item["zone"])>.12:return None
            item["last"]=now
            groups=valid_claims(room,p,d.get("claims"),origin,1,3.6,True)
            groups=[(t,[g for g in gs if g["seg"]==0],center) for t,gs,center in groups]
            damage=cap=10
        else:
            if item["zone"] is not None or age<0 or age>5 or distance(origin,item["origin"])>{9:23,10:65,14:15}[weapon]*(age+.40)+3:return None
            if kind=="ignite" and weapon==14:
                item["zone"]=origin;item["ignited"]=now
                return {"type":"attack","kind":"ignite","attacker":s["id"],"weapon":weapon,"origin":origin,"dir":direction,"gid":gid,"hits":[],"score":public(p)}
            if (kind,weapon) not in (("rocket",9),("bolt",10)):return None
            del pending_map[gid]
            if kind=="rocket":
                direct_id=d.get("direct");direct_seg=d.get("directSeg")
                if type(direct_seg) is not int or not 0<=direct_seg<15:direct_id=None;direct_seg=None
                groups=valid_claims(room,p,d.get("claims"),origin,1,5.2,True,True);damage=ROCKET_SPLASH;cap=150
            else:
                groups=valid_claims(room,p,d.get("claims"),origin,1,1.0)
                damage=42;cap=75
                pin=vec(d.get("pin"))
                if pin is not None and distance(origin,pin)>14.1:pin=None
    elif blast:
        gid=d.get("gid");pending=p["grenades_pending"].get(gid) if type(gid) is int else None
        if not pending or not 1.5<=now-pending[0]<=6 or origin is None or distance(origin,pending[1])>28:return None
        del p["grenades_pending"][gid]
        groups=valid_claims(room,p,d.get("claims"),origin,1,GRENADE_RADIUS,True)
        damage,cap=GRENADE_DAMAGE,GRENADE_DAMAGE
    else:
        if c["hp"]<=0 or d.get("life")!=c["life"] or not valid_origin(p,origin):return None
        if kind=="gun" and weapon in GUNS:
            damage,pellets,cap,delay=GUNS[weapon]
            if now<c["rapid_until"]:pellets*=2;cap*=2
            if weapon==8:
                start=c["mini_start"] if c["mini_last"] is not None and now-c["mini_last"]<=.3 else now
                ramp=min(1,max(0,(now-start)/MINIGUN_RAMP))
                delay=1/(8+16*ramp)
            if weapon==23:
                step=d.get("starStep")
                if type(step) is not int or step not in (1,2,3) or c.get("stars_used",0)>=60 and unlimited=="off":return None
                if step!=1 and (c.get("star_step",0)!=step-1 or now-c.get("star_last",0)>1):return None
                if step==1 and c.get("star_step",0) in (1,2) and now-c.get("star_last",0)<.30:return None
                if step==3:delay=.46
            if not permit(p,d,now,delay):return None
            if weapon==8:
                c["mini_start"]=start;c["mini_last"]=now
            else:c["mini_start"]=c["mini_last"]=None
            if weapon==7:
                charge=sniper_charge(c,s,now)
                if c["scope_start"] is not None:
                    c["scope_start"]=now;scope_started=round(now*1000,3)
            else:c["scope_start"]=None
            groups=valid_claims(room,p,d.get("claims"),origin,pellets,GUN_RANGES.get(weapon,80))
            if weapon==23:
                if unlimited=="off":c["stars_used"]=c.get("stars_used",0)+1
                c["star_step"]=step;c["star_last"]=now
        elif kind=="melee" and weapon in MELEE_SLOTS and move in MELEE_SLOTS[weapon]:
            damage,reach,delay=MELEE[move];cap={4:26,5:45,12:45,13:35,24:48,25:135}[weapon]
            if not permit(p,d,now,delay):return None
            if move=="lunge":
                if now<c.get("lunge_until",0):return None
                c["lunge_until"]=now+2.4
            groups=valid_claims(room,p,d.get("claims"),origin,1,reach)
        elif kind=="throw" and weapon==6:
            if c["grenades"]<=0 and unlimited!="all" or not permit(p,d,now,.8):return None
            c["protected_until"]=0.
            if unlimited!="all":c["grenades"]-=1
            gid=d["attack"];p["grenades_pending"][gid]=(now,origin)
            return {"type":"attack","kind":"throw","attacker":s["id"],"weapon":6,"origin":origin,"dir":direction,"gid":gid,"hits":[],"score":public(p)}
        else:return None
    if not blast and not special:c["protected_until"]=0.
    results=[];protected=[]
    for t,gs,center in groups:
        if not gs:continue
        tc=t["combat"];ts=t["state"]
        if now<tc["protected_until"]:
            protected.append(ts["id"]);continue
        close=kind=="gun" and weapon==1 and center and sum(g["pellets"] for g in gs if g["seg"]==2)>=5 and distance(origin,position(t))<=2.1 and any(g["seg"]==2 and distance(origin,g["pos"])<=1.65 for g in gs)
        guarded=False
        if kind=="melee" and ts["weapon"] in MELEE_SLOTS and ts["guard"]>=.72:
            dx=origin[0]-ts["x"];dz=origin[2]-ts["z"];length=math.hypot(dx,dz) or 1
            guarded=(dx*math.sin(ts["yaw"])-dz*math.cos(ts["yaw"]))/length>.42
        for g in gs:
            seg=g["seg"]
            if kind=="rocket":
                dist=distance(origin,g["pos"]);weight=.39 if seg==0 else .19 if seg==2 else .105
                g["damage"]=ROCKET_SPLASH*weight*max(0,1-dist/5.2)**1.15 if seg in (0,2,7,8,13,14) else 0
                if t is p:g["damage"]*=.34
                elif ts["id"]==direct_id and seg==direct_seg and dist<1.7:g["damage"]+=ROCKET_DIRECT
            elif kind=="mineBlast":g["damage"]=92*max(.15,1-distance(origin,g["pos"])/5) if seg==0 else 0
            elif kind=="shock":g["damage"]=(3 if t is p else 15)*max(.15,1-distance(origin,g["pos"])/6.6) if seg==0 else 0
            elif kind=="saw":g["damage"]=48 if seg==2 else 35 if seg==0 else 42
            elif kind=="oil":g["damage"]=13
            elif kind=="oilBurn":g["damage"]=7
            elif kind=="bolt":g["damage"]=65 if seg==2 else 42 if seg==0 else 25
            elif kind=="burn":g["damage"]=10
            elif kind=="gas":g["damage"]=4
            elif blast:
                g["damage"]=blast_damage(seg,distance(origin,g["pos"]))
            else:
                g["damage"]=damage*g["pellets"]*((1.25 if kind=="melee" else 1.55) if seg==2 else 1 if seg==0 else .85)
                if weapon==19:g["damage"]*=.9
                if weapon==15:g["damage"]*=max(.05,min(1,1-(distance(origin,g["pos"])-3)/22))
        total=sum(g["damage"] for g in gs)
        if total<=0:continue
        allowed=max(100,total) if close else min(total,cap)
        charged_head=kind=="gun" and weapon==7 and charge>=1 and any(g["seg"]==2 for g in gs)
        if kind=="gun" and weapon==7:
            # Full charge: head 100, torso 80, other parts 68. Only an
            # actually fully charged headshot can eliminate a full-health target.
            ceiling=100 if any(g["seg"]==2 for g in gs) else 80 if any(g["seg"]==0 for g in gs) else 68
            allowed=100 if charged_head else min(99.9,allowed+(ceiling-allowed)*charge)
        scale=allowed/total*mult
        if guarded:scale*=.12 if ts["weapon"]==5 else .20
        if tc["shield"]>0:
            if kind=="shock":
                tc["knock_until"]=max(tc.get("knock_until",0),now+1.8)
                if t is not p:tc["air_until"]=max(tc.get("air_until",0),now+1.8)
            tc["shield"]=max(0,tc["shield"]-total*scale)
            for g in gs:g["damage"]=0
            results.append({"id":ts["id"],"body":public(t),"groups":gs,"shielded":True,"killed":False})
            continue
        for g in gs:
            seg=g["seg"];region=SEG_REGION[seg]
            if guarded:region=3;seg=8;g["seg"]=seg
            amount=g["damage"]*scale;g["damage"]=round(amount,3)
            tc["hp"]=max(0,tc["hp"]-amount);tc["damage"][region]=min(100,tc["damage"][region]+amount)
            tc["segment"][seg]+=amount
            if seg==2 and kind in ("gun","bolt"):
                frac=g["left"]/g["pellets"]
                tc["eyes"][0]=min(100,tc["eyes"][0]+amount*frac);tc["eyes"][1]=min(100,tc["eyes"][1]+amount*(1-frac))
            if kind=="saw" and region>=2:
                tc["damage"][region]=min(100,tc["damage"][region]+amount*.65)
                if tc["damage"][region]>=100:tc["detached"]=sorted(set(tc["detached"])|{i for i,r in enumerate(SEG_REGION) if r==region})
            if kind=="bolt" and region>=2:
                tc["damage"][region]=100
                tc["detached"]=sorted(set(tc["detached"])|{i for i,r in enumerate(SEG_REGION) if r==region})
            if kind=="bolt" and seg==2 and tc["hp"]<=.00001:tc["detached"]=sorted(set(tc["detached"])|{2})
            threshold=62 if seg==2 else 55
            if seg not in (0,1) and (seg!=2 or tc["hp"]<=.00001) and tc["segment"][seg]>=threshold and (amount>=25 or tc["segment"][seg]>=threshold*1.35):
                if seg not in tc["detached"]:tc["detached"].append(seg)
        if weapon==19:
            tc["burn_until"]=max(tc.get("burn_until",0),now+(3.2 if kind=="oil" else 2.3 if kind=="oilBurn" else 1.6))
            tc["burn_owner"]=s["id"]
            if kind in ("oil","oilBurn"):tc["slow_until"]=max(tc.get("slow_until",0),now+(2.8 if kind=="oil" else 1.3))
        if move=="shove" and not guarded:tc["slow_until"]=max(tc.get("slow_until",0),now+2.4)
        if kind=="shock":
            tc["knock_until"]=max(tc.get("knock_until",0),now+1.8)
            if t is not p:tc["air_until"]=max(tc.get("air_until",0),now+1.8)
        killed=tc["hp"]<=.00001
        gib=killed and ((blast and any(g["damage"]>0 and distance(origin,g["pos"])<=GRENADE_GIB_RADIUS for g in gs)) or (kind=="rocket" and ((ts["id"]==direct_id and any(g["seg"]==direct_seg and distance(origin,g["pos"])<1.7 for g in gs)) or (t is p and any(distance(origin,g["pos"])<2.3 for g in gs)))))
        gib=gib or killed and (kind=="mineBlast" or move=="crush")
        if gib:
            tc["detached"]=sorted(set(tc["detached"])|set(range(2,len(SEG_REGION))))
        if killed:
            tc["hp"]=0.;tc["deaths"]+=1;tc["dead_until"]=now+RESPAWN_SECONDS
            if t is not p:c["kills"]+=1
        results.append({"id":ts["id"],"body":public(t),"groups":gs,"guarded":guarded,"killed":killed,"close":close,"charged":charged_head,"gib":gib})
    if kind=="bolt" and not any(h.get("killed") and any(g["seg"]==2 for g in h["groups"]) for h in results):pin=None
    return {"type":"attack","kind":kind,"attacker":s["id"],"weapon":weapon,"move":move,"origin":origin,"dir":direction,
            "gid":d.get("gid") if blast or special else None,"impact":impact if kind=="oil" else None,"pin":pin,"charge":charge,"scopeStarted":scope_started,"scopeSeq":c["scope_seq"],"life":c["life"],"hits":results,"protected":protected,"score":public(p)}

def tick_arsenal(room,now):
    events=[]
    for t in room["players"].values():
        tc=t["combat"]
        if tc["hp"]<=0 or now>=tc.get("burn_until",0) or now<tc.get("burn_tick",0):continue
        tc["burn_tick"]=now+.65
        if now<tc["protected_until"]:continue
        owner=room["players"].get(tc.get("burn_owner"))
        if tc["shield"]>0:
            tc["shield"]=max(0,tc["shield"]-3*room.get("settings",{}).get("damage",1));amount=0
        else:
            amount=min(3*room.get("settings",{}).get("damage",1),tc["hp"]);tc["hp"]=max(0,tc["hp"]-amount);tc["damage"][1]=min(100,tc["damage"][1]+amount);tc["segment"][0]+=amount
        killed=tc["hp"]<=.00001
        if killed:
            tc["hp"]=0;tc["deaths"]+=1;tc["dead_until"]=now+RESPAWN_SECONDS
            if owner and owner is not t:owner["combat"]["kills"]+=1
        st=t["state"];q=position(t);q[1]-=.6
        events.append({"type":"attack","kind":"oilBurn","weapon":19,"attacker":tc.get("burn_owner") or st["id"],"origin":q,"dir":[0,1,0],"hits":[{"id":st["id"],"body":public(t),"groups":[{"seg":0,"damage":amount,"pellets":1,"pos":q}],"killed":killed,"shielded":amount==0,"gib":False}],"score":public(owner or t)})
    return events
