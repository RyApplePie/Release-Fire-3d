from combat import *
def member(i,z):
    return {"state":{"id":i,"x":0,"y":1.65,"z":z,"yaw":0,"ready":True,"weapon":0,"guard":0},"combat":new_combat(),"attack_seq":-1,"grenades_pending":{}}
def setup():
    a,b,c=member("a",0),member("b",-3),member("c",-4)
    return {"players":{"a":a,"b":b,"c":c}},a,b,c
def claim(t,seg=0,pos=None,pellets=1):
    return {"id":t["state"]["id"],"life":t["combat"]["life"],"groups":[{"seg":seg,"pellets":pellets,"pos":pos or position(t)}]}
def attack(r,a,w,kind,now=10,claims=None,origin=None,**extra):
    return resolve(r,a,{"kind":kind,"weapon":w,"attack":a["attack_seq"]+1,"life":a["combat"]["life"],"origin":origin or position(a),"dir":[0,0,-1],"claims":claims or [],**extra},now)

import powerups
from server import validate_settings,RULE_DEFAULTS
for multiplier in (.5,1,1.5,2):
 r,a,b,c=setup();r["settings"]={**RULE_DEFAULTS,"damage":multiplier}
 h=attack(r,a,0,"gun",claims=[claim(b)])
 assert abs(b["combat"]["hp"]-(100-14*multiplier))<.001
r,a,b,c=setup();r["settings"]={**RULE_DEFAULTS,"ammo":"all"};a["combat"]["grenades"]=0;a["combat"]["shocks"]=0
assert attack(r,a,6,"throw") and a["combat"]["grenades"]==0
assert attack(r,a,27,"launch",now=11) and a["combat"]["shocks"]==0
r,a,b,c=setup();r["settings"]={**RULE_DEFAULTS,"ammo":"ammo"};a["combat"]["grenades"]=0;a["combat"]["stars_used"]=60
assert attack(r,a,6,"throw") is None
assert attack(r,a,23,"gun",now=11,starStep=1,claims=[claim(b)])
r,a,b,c=setup();r["map"]="range";r["settings"]={**RULE_DEFAULTS,"powerups":False};powerups.init(r)
assert not powerups.public(r) and not powerups.tick(r,20)
for value in (True,3,"2"):
 try:validate_settings({**RULE_DEFAULTS,"damage":value})
 except ValueError:pass
 else:raise AssertionError("invalid multiplier accepted")
print("Host rule validation, server damage scaling, unlimited supply gates, powerup disable passed")
