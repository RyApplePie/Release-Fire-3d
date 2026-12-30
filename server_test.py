import asyncio
import json
import time
import aiohttp
from pathlib import Path
async def main():
 async with aiohttp.ClientSession() as s:
  base='http://127.0.0.1:18765'
  async with s.get(base+'/') as r:
   assert r.status==200 and await r.read()==Path('Release_Fire_3D_v0.57.1.html').read_bytes()
  async with s.get(base+'/health') as r:
   h=await r.json()
   assert h['version']=='0.57.1' and h['protocol']==32 and h['tick_hz']==50
  try:
   await s.ws_connect(base+'/ws',origin='https://unrelated.example')
  except aiohttp.WSServerHandshakeError as e:
   assert e.status==403
  else:raise AssertionError('cross-origin handshake must be denied')
  members=[]
  async def recv_type(ws,typ):
   while True:
    m=await asyncio.wait_for(ws.receive_json(),4)
    if m.get('type')==typ:return m
  old=await s.ws_connect(base+'/ws',origin=base)
  try:
   await old.send_json({'v':15,'type':'create','name':'Old City','map':'city'})
   assert 'incompatible' in (await recv_type(old,'error'))['message'].lower()
  finally:await old.close()
  try:
   a=await s.ws_connect(base+'/ws',origin=base);members.append(a)
   await a.send_json({'v':32,'type':'create','name':'Host','map':'range'})
   welcome=await recv_type(a,'welcome');room=welcome['room'];ids={welcome['id']};spawns={tuple(welcome['spawn'])}
   for i in range(7):
    w=await s.ws_connect(base+'/ws',origin=base);members.append(w)
    await w.send_json({'v':32,'type':'join','name':f'Peer{i}','room':room,'compact':i==6})
    v=await recv_type(w,'welcome');ids.add(v['id']);spawns.add(tuple(v['spawn']))
   assert len(ids)==len(spawns)==8
   over=await s.ws_connect(base+'/ws',origin=base);members.append(over)
   await over.send_json({'v':32,'type':'join','name':'Ninth','room':room})
   assert 'full' in (await recv_type(over,'error'))['message'].lower()
   print('Passed actual HTML serving, same-origin browser handshake, 8 unique room slots, capacity enforcement and cross-origin rejection.')
   # Compare negotiated full/compact snapshots for the same 8-player room.
   while True:
    full=await recv_type(a,'snapshot')
    if len(full['players'])==8:break
   compact_client=members[7]
   while True:
    compact=await recv_type(compact_client,'snapshot')
    if len(compact['players'])==8:break
   assert compact.get('compact')==1 and not full.get('compact')
   assert all(len(p)==21 and p[17] is False and p[18]=="red" and p[19:]==[0,0] for p in compact["players"])
   assert all(p["crouched"] is False for p in full["players"])
   assert {p[0] for p in compact['players']}=={p['id'] for p in full['players']}
   n=lambda p:len(json.dumps(p,separators=(',',':')).encode())
   ratio=n(compact)/n(full)
   assert ratio<.6
   print(f'Compact 8-player snapshot: {n(compact)} vs {n(full)} bytes ({(1-ratio)*100:.0f}% smaller).')
   # Drain queued packets and check idle cadence, then feed valid movement at 50Hz.
   await asyncio.sleep(.2)
   async def drain(ws):
    while True:
     try:await asyncio.wait_for(ws.receive(),.025)
     except asyncio.TimeoutError:break
   await drain(compact_client)
   idle=[]
   begin=time.monotonic()
   while time.monotonic()-begin<.4:
    try:
     m=await asyncio.wait_for(compact_client.receive_json(),.15)
     if m.get('type')=='snapshot':idle.append(m)
    except asyncio.TimeoutError:pass
   assert len(idle)<=5, f'Idle room should not send 50Hz snapshots: {len(idle)}'
   async def feed():
    start=time.monotonic()
    for seq in range(1,51):
     await a.send_json(dict(type='state',seq=seq,x=seq*.025,y=1.65,z=7.5,yaw=0,pitch=0,weapon=0,walk=1,aim=0,guard=0,move='',phase=0,shots=0,ready=True,life=1))
     await asyncio.sleep(max(0,start+seq*.02-time.monotonic()))
   stream=asyncio.create_task(feed());active=[]
   begin=time.monotonic()
   while time.monotonic()-begin<1.1:
    try:
     m=await asyncio.wait_for(compact_client.receive_json(),.12)
     if m.get('type')=='snapshot':active.append(m)
    except asyncio.TimeoutError:pass
   await stream
   assert len(active)>35, f'Expected faster updates, got {len(active)}'
   latest=next(p for p in active[-1]['players'] if p[0]==welcome['id'])
   assert latest[2]>1.1,latest
   print(f'Idle: {len(idle)} snapshots in ~0.4s; active: {len(active)} snapshots in ~1.1s. Mixed clients correctly receive movement.')
   # The previous range height limit rejected standing atop taller solid props.
   await a.send_json(dict(type='state',seq=51,x=1.25,y=4.1,z=7.5,yaw=0,pitch=0,weapon=0,walk=0,aim=0,guard=0,move='',phase=0,shots=0,ready=True,life=1))
   async def elevated():
    while True:
     m=await recv_type(compact_client,'snapshot')
     if any(p[0]==welcome['id'] and p[3]==4.1 for p in m['players']):return
   await asyncio.wait_for(elevated(),3)
   print("Passed elevated player state through live relay.")

   # A second consenting peer in a new room cannot receive signals from the first.
   isolated=await s.ws_connect(base+'/ws',origin=base);members.append(isolated)
   await isolated.send_json({'v':32,'type':'create','name':'Isolated','map':'range','p2p':True})
   other=await recv_type(isolated,'welcome')
   await compact_client.send_json({'type':'signal','to':other['id'],'description':{'type':'offer','sdp':'test'}})
   await compact_client.send_json({'type':'signal','to':welcome['id'],'description':{'type':'offer','sdp':'test'}})
   async def no_signal(ws):
    until=time.monotonic()+.4
    while time.monotonic()<until:
     try:
      m=await asyncio.wait_for(ws.receive_json(),.12)
      assert m.get('type')!='signal','cross-room / opted-out signaling must not be delivered'
     except asyncio.TimeoutError:pass
   await asyncio.gather(no_signal(isolated),no_signal(a))
   print('Passed cross-room and non-consenting peer signal rejection.')
  finally:
   await asyncio.gather(*(w.close() for w in members),return_exceptions=True)
asyncio.run(main())
