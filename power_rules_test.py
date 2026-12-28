import combat,powerups
def player(i,x,z):
 return {"state":{"id":i,"x":x,"y":1.65,"z":z,"ready":True,"weapon":0,"yaw":0,"guard":0},"combat":combat.new_combat(),"attack_seq":-1,"grenades_pending":{}}
a=player("a",0,8);b=player("b",0,0);c=player("c",1.5,-30);d=player("d",4,-30)
room={"map":"range","players":{p["state"]["id"]:p for p in [a,b,c,d]}};powerups.init(room)
assert len(powerups.public(room))==3
powerups.grant(b["combat"],"shield",0);b["combat"]["shield"]=5
powerups.grant(a["combat"],"rapid",0)
def shot(seq,now):
 return combat.resolve(room,a,{"kind":"gun","weapon":0,"attack":seq,"life":1,"origin":[0,1.65,8],"dir":[0,0,-1],"claims":[{"id":"b","life":1,"groups":[{"seg":0,"pellets":2,"pos":[0,1.65,0]}]}]},now)
e=shot(1,1);assert e["hits"][0]["shielded"] and b["combat"]["hp"]==100 and b["combat"]["shield"]==0 and not any(b["combat"]["damage"])
e=shot(2,2);assert b["combat"]["hp"]==72
e=shot(3,16);assert not e["hits"]
powerups.grant(b["combat"],"shield",20);powerups.grant(a["combat"],"laser",20)
ch=powerups.start(room,a,{"dir":[0,0,-1],"life":1},20);assert ch and ch["fireAt"]==21500 and not a["combat"]["laser"]
assert not any(e["type"]=="attack" for e in powerups.tick(room,21.49))
e=next(e for e in powerups.tick(room,21.5) if e["type"]=="attack")
assert b["combat"]["hp"]==72 and b["combat"]["shield"]==0 and c["combat"]["hp"]==0 and d["combat"]["hp"]==100
assert next(h for h in e["hits"] if h["id"]=="c")["gib"] and a["combat"]["kills"]==1
pick=powerups.public(room)[0];a["state"].update(x=pick["pos"][0],y=pick["pos"][1]+1.65,z=pick["pos"][2])
assert any(e.get("pickup")==pick["kind"] for e in powerups.tick(room,22))
assert len(powerups.public(room))==2
powerups.tick(room,30.1);assert len(powerups.public(room))==3
print("Passed random pickup, respawn, rapid-fire projectile cap, shield overflow, laser delay, width, shield immunity and gib score.")
