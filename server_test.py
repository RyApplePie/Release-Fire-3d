import asyncio
import aiohttp
from pathlib import Path
async def main():
 async with aiohttp.ClientSession() as s:
  base='http://127.0.0.1:18765'
  async with s.get(base+'/') as r:
   assert r.status==200 and await r.read()==Path('Release_Fire_3D_v0.10.html').read_bytes()
  async with s.get(base+'/health') as r:
   h=await r.json()
   assert h['version']=='0.10' and h['tick_hz']==30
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
  try:
   a=await s.ws_connect(base+'/ws',origin=base);members.append(a)
   await a.send_json({'v':1,'type':'create','name':'Host','map':'range'})
   welcome=await recv_type(a,'welcome');room=welcome['room'];ids={welcome['id']};spawns={tuple(welcome['spawn'])}
   for i in range(7):
    w=await s.ws_connect(base+'/ws',origin=base);members.append(w)
    await w.send_json({'v':1,'type':'join','name':f'Peer{i}','room':room})
    v=await recv_type(w,'welcome');ids.add(v['id']);spawns.add(tuple(v['spawn']))
   assert len(ids)==len(spawns)==8
   over=await s.ws_connect(base+'/ws',origin=base);members.append(over)
   await over.send_json({'v':1,'type':'join','name':'Ninth','room':room})
   assert 'full' in (await recv_type(over,'error'))['message'].lower()
   print('Passed actual HTML serving, same-origin browser handshake, 8 unique room slots, capacity enforcement and cross-origin rejection.')
  finally:
   await asyncio.gather(*(w.close() for w in members),return_exceptions=True)
asyncio.run(main())
