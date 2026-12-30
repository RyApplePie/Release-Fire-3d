import asyncio, aiohttp, powerups, server
from aiohttp.test_utils import TestServer
async def main():
 powerups.KINDS=("laser",)
 powerups.PADS["range"]=[[0,0,7.5]]
 async with TestServer(server.make_app()) as app, aiohttp.ClientSession() as session:
  async def get(ws,typ,predicate=lambda m:True):
   async def wait():
    while True:
     m=await ws.receive_json()
     if m.get("type")==typ and predicate(m):return m
   return await asyncio.wait_for(wait(),5)
  a=await session.ws_connect(app.make_url("/ws"));await a.send_json({"v":31,"type":"create","map":"range","name":"A"});wa=await get(a,"welcome")
  b=await session.ws_connect(app.make_url("/ws"));await b.send_json({"v":31,"type":"join","room":wa["room"],"name":"B"});wb=await get(b,"welcome")
  assert len(wa["pickups"])==len(wb["pickups"])==3
  for ws,w in [(a,wa),(b,wb)]:
   x,y,z,yaw=w["spawn"];await ws.send_json(dict(type="state",seq=1,life=1,x=x,y=y,z=z,yaw=yaw,pitch=0,weapon=0,walk=0,aim=0,guard=0,move="",phase=0,shots=0,ready=True,crouched=False))
  event=await get(a,"power",lambda m:m.get("pickup")=="laser")
  assert event["body"]["laser"] and event["body"]["id"]==wa["id"]
  await get(b,"power",lambda m:m.get("pickup")=="laser")
  await asyncio.sleep(3.1)
  x,y,z,_=wa["spawn"];xx,yy,zz,_=wb["spawn"];dx,dz=xx-x,zz-z;n=(dx*dx+dz*dz)**.5
  await a.send_json({"type":"laser","life":1,"dir":[dx/n,0,dz/n]})
  ca=await get(a,"laserCharge");cb=await get(b,"laserCharge");assert ca["fireAt"]==cb["fireAt"] and not ca["body"]["laser"]
  attack=await get(b,"attack",lambda m:m["kind"]=="laser")
  assert attack["hits"][0]["id"]==wb["id"] and attack["hits"][0]["gib"] and attack["score"]["kills"]==1
  await a.close();await b.close()
 print("Passed real two-client pickup sync, laser warning, one-use charge, map-long gib and kill score.")
asyncio.run(main())
