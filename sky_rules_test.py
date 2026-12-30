import sky_rules as s
import combat
room={"sky":s.initial()}
p={"state":{"id":"p","ready":True,"x":14.95,"y":5.25,"z":-1.8},"combat":combat.new_combat()}
assert s.interact(room,p,{"life":1},1000)["sky"]["to"]==1
assert s.timing(room["sky"],1000)[1]
assert not s.timing(room["sky"],3500)[1]
p["state"]["x"]=18
assert s.interact(room,p,{"life":1},3500)["sky"]["to"]==2
assert s.attack(room,{},{"kind":"rocket","origin":[16.2,1.17,-1.8]})["sky"]["doors"]==[0]
assert s.attack(room,{"panes":["g0"]},{"kind":"gun","origin":[0,1.65,13.4],"dir":[0,0,1]})["sky"]["windows"]==["g0"]
p["state"]["y"]=11.58
h=s.hazard(room,p,6.1)
assert h["hits"][0]["gib"] and len(h["hits"][0]["body"]["detached"])==13
assert p["combat"]["deaths"]==1 and s.hazard(room,p,6.2) is None
p["combat"]=combat.new_combat();p["state"]["y"]=-1.2
assert not s.hazard(room,p,6.2)["hits"][0]["gib"]
print("Server elevator state, validated breach and pane events, roof crush gib and pit death passed.")
import sky_props_rules as pr
p=next(p for p in pr.PROPS.values() if p["type"]=="light" and p["c"][1]<3.6)
room={"sky":s.initial()}
o=[p["c"][0],p["c"][1]-1,p["c"][2]]
ev={"kind":"gun","origin":o,"dir":[0,1,0],"weapon":0}
assert not pr.attack(room,{"objects":[["invalid",1]]},ev,100)
assert pr.attack(room,{"objects":[[p["id"],1]]},ev,100)
assert 0<room["sky"]["props"][p["id"]]["hp"]<p["hp"]
assert pr.attack(room,{"objects":[[p["id"],1]]},ev,300)
assert room["sky"]["props"][p["id"]]["hp"]==0
print("Validated prop identity and progressive light damage passed.")
