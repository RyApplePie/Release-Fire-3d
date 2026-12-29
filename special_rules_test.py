from combat import *
def member(i,z):
 return {"state":{"id":i,"x":0,"y":1.65,"z":z,"yaw":0,"ready":True,"weapon":9,"guard":0},"combat":new_combat(),"attack_seq":-1,"grenades_pending":{}}
def setup():
 a,b=member("a",0),member("b",-4)
 return {"players":{"a":a,"b":b}},a,b
def launch(room,a,w,now=10):
 return resolve(room,a,{"kind":"launch","weapon":w,"attack":a["attack_seq"]+1,"life":1,"origin":position(a),"dir":[0,0,-1]},now)
def claim(t,seg=0,point=None):
 return {"id":t["state"]["id"],"life":t["combat"]["life"],"groups":[{"seg":seg,"pellets":1,"pos":point or position(t)}]}
def impact(room,a,ev,kind,origin,claims,now=10.3,**extra):
 return resolve(room,a,{"kind":kind,"weapon":ev["weapon"],"gid":ev["gid"],"origin":origin,"dir":[0,0,-1],"claims":claims,**extra},now)
r,a,b=setup();e=launch(r,a,9);b["combat"]["hp"]=90
h=impact(r,a,e,"rocket",position(b),[claim(b)],direct="b",directSeg=0)
assert h["hits"][0]["gib"] and a["combat"]["kills"]==1
assert impact(r,a,e,"rocket",position(b),[claim(b)]) is None
r,a,b=setup();e=launch(r,a,9);h=impact(r,a,e,"rocket",[0,0,0],[claim(a,0,[0,1,0])])
assert 80<a["combat"]["hp"]<100 and not h["hits"][0]["killed"]
r,a,b=setup();a["combat"]["hp"]=5;e=launch(r,a,9);h=impact(r,a,e,"rocket",[0,0,0],[claim(a,0,[0,1,0])])
assert h["hits"][0]["gib"] and a["combat"]["kills"]==0
r,a,b=setup();e=launch(r,a,10);h=impact(r,a,e,"bolt",position(b),[claim(b,7)])
assert b["combat"]["hp"]==75 and b["combat"]["damage"][2]==100 and b["combat"]["detached"]==[3,5,7]
r,a,b=setup();b["combat"]["hp"]=60;e=launch(r,a,10);h=impact(r,a,e,"bolt",position(b),[claim(b,2)],pin=[0,1,-8])
assert h["hits"][0]["killed"] and 2 in b["combat"]["detached"] and h["pin"]==[0,1,-8]
r,a,b=setup();e=launch(r,a,14);z=position(b);h=impact(r,a,e,"ignite",z,[]);assert h and a["combat"]["molotovs"]==2
b["combat"]["hp"]=20
assert impact(r,a,e,"burn",z,[claim(b)],10.65)["hits"] and b["combat"]["hp"]==10
assert impact(r,a,e,"burn",z,[claim(b)],10.7) is None
assert impact(r,a,e,"burn",z,[claim(b)],11.25)["hits"][0]["killed"]
r,a,b=setup();b["combat"]["shield"]=50;e=launch(r,a,10);h=impact(r,a,e,"bolt",position(b),[claim(b,7)])
assert h["hits"][0]["shielded"] and b["combat"]["damage"][2]==0 and not b["combat"]["detached"]
print("Rocket direct gib, reduced self damage, self gib, bolt sever/pin, fire zone ticks, cooldown and shield passed.")
