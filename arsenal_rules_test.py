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
r,a,b,c=setup()
assert attack(r,a,18,"gun",claims=[claim(b)])["hits"]
r,a,b,c=setup()
assert attack(r,a,20,"gun",claims=[claim(b)])["hits"]
r,a,b,c=setup()
assert attack(r,a,22,"gun",claims=[claim(b,pellets=2)])["hits"]
r,a,b,c=setup()
assert attack(r,a,23,"gun",claims=[claim(b)],starStep=1)["hits"]
assert attack(r,a,23,"gun",10.16,claims=[claim(b)],starStep=2)["hits"]
assert attack(r,a,23,"gun",10.32,claims=[claim(b)],starStep=3)["hits"]
assert a["combat"]["stars_used"]==3
assert not attack(r,a,23,"gun",10.9,claims=[claim(b,pellets=3)],starStep=1)["hits"]
r,a,b,c=setup()
b["state"]["z"]=-20
assert not attack(r,a,19,"gun",claims=[claim(b,pellets=5)])["hits"]
r,a,b,c=setup()
e=attack(r,a,19,"launch",oil=True);assert e
q=[0,0,-3];h=attack(r,a,19,"oil",10.3,[claim(b)],q,gid=e["gid"],impact=position(b))
assert h["impact"]==position(b) and h["hits"] and b["combat"]["slow_until"]>12 and b["combat"]["burn_until"]>13
hp=b["combat"]["hp"];assert tick_arsenal(r,10.4) and b["combat"]["hp"]==hp-3
assert attack(r,a,19,"oilBurn",10.8,[claim(b)],q,gid=e["gid"])["hits"]
assert not attack(r,a,19,"oilBurn",10.9,[claim(b)],q,gid=e["gid"])
r,a,b,c=setup()
e=attack(r,a,21,"launch");assert e
assert attack(r,a,21,"saw",10.3,[claim(b,7)],position(b),gid=e["gid"])["hits"]
assert b["combat"]["damage"][2]>42
assert attack(r,a,21,"saw",10.4,[claim(b,7)],position(b),gid=e["gid"]) is None
assert attack(r,a,21,"saw",10.5,[claim(c,7)],position(c),gid=e["gid"])["hits"]
r,a,b,c=setup();b["state"]["z"]=-1
assert attack(r,a,24,"melee",claims=[claim(b)],move="lunge")["hits"]
assert not attack(r,a,24,"melee",11.0,[claim(b)],move="lunge")
assert not attack(r,a,24,"melee",13,[claim(b)],move="kick")
r,a,b,c=setup();b["state"]["z"]=-1;b["combat"]["hp"]=50
assert attack(r,a,25,"melee",claims=[claim(b)],move="crush")["hits"][0]["gib"]
r,a,b,c=setup();b["state"]["z"]=-1
assert attack(r,a,25,"melee",claims=[claim(b)],move="shove")["hits"]
assert b["combat"]["slow_until"]>11
r,a,b,c=setup();e=attack(r,a,26,"launch");q=[0,0,0]
assert attack(r,a,26,"mine",10.25,origin=q,gid=e["gid"])
assert not attack(r,a,26,"mineBlast",10.4,[claim(a,0,[0,1,0])],q,gid=e["gid"])
a["combat"]["hp"]=40
assert attack(r,a,26,"mineBlast",11.1,[claim(a,0,[0,1,0])],q,gid=e["gid"])["hits"][0]["gib"]
r,a,b,c=setup();e=attack(r,a,27,"launch");q=[0,0,-1]
h=attack(r,a,27,"shock",10.05,[claim(a,0,[0,1,0]),claim(b,0,[0,1,-3])],q,gid=e["gid"])
assert h["hits"] and a["combat"]["hp"]>96 and b["combat"]["air_until"]>11.7
r,a,b,c=setup();b["combat"]["shield"]=50;e=attack(r,a,27,"launch")
h=attack(r,a,27,"shock",10.05,[claim(b,0,[0,1,-3])],[0,0,-1],gid=e["gid"])
assert h["hits"][0]["shielded"] and b["combat"]["hp"]==100 and b["combat"]["knock_until"]>11.7 and b["combat"]["air_until"]>11.7
print("Validated all 10 weapons: gun ranges, oil direct impact/DoT/slow, saw piercing/dedup, melee variants, mine arming/self-gib, shock air control.")
