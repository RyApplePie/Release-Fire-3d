from combat import *

def member(id,x,y,z,yaw=0):
    return {'state':dict(id=id,x=x,y=y,z=z,yaw=yaw,ready=True,weapon=0,guard=0),'combat':new_combat(),'attack_seq':-1,'grenades_pending':{}}

def setup(distance_=3):
    a=member('a',0,1.65,0);b=member('b',0,1.65,-distance_,math.pi)
    return {'players':{'a':a,'b':b}},a,b

def shot(room,a,b,w,seg,now,n=1,center=False,kind='gun',move=''):
    seq=a['attack_seq']+1
    pt=position(b);pt[1]+=.15 if seg==2 else -.4
    return resolve(room,a,dict(kind=kind,weapon=w,move=move,attack=seq,life=a['combat']['life'],origin=position(a),dir=[0,0,-1],claims=[dict(id=b['state']['id'],life=b['combat']['life'],center=center,groups=[dict(seg=seg,pellets=n,left=n,pos=pt)])]),now)

for w in (0,1,2,3):
    room,a,b=setup();e=shot(room,a,b,w,2,10,10 if w==1 else 1,True)
    assert e and b['combat']['hp']>0,(w,b)
room,a,b=setup(1)
e=shot(room,a,b,1,2,10,10,True)
assert e['hits'][0]['close'] and b['combat']['hp']==0 and a['combat']['kills']==1 and b['combat']['deaths']==1
assert 2 in b['combat']['detached']
room,a,b=setup(1)
b['state']['weapon']=5;b['state']['guard']=1
e=shot(room,a,b,4,0,10,kind='melee',move='jab')
assert e['hits'][0]['guarded'] and b['combat']['hp']>95 and b['combat']['damage'][3]>0
room,a,b=setup(3)
e=shot(room,a,b,4,0,10,kind='melee',move='jab')
assert not e['hits'] and b['combat']['hp']==100
room,a,b=setup(2)
throw=resolve(room,a,dict(kind='throw',weapon=6,attack=0,life=1,origin=position(a),dir=[0,0,-1]),10)
assert throw and a['combat']['grenades']==2
blast=dict(kind='explode',weapon=6,gid=throw['gid'],origin=position(b),dir=[0,1,0],claims=[dict(id='b',life=1,groups=[dict(seg=0,pellets=1,pos=position(b))])])
assert resolve(room,a,blast,10.1) is None
assert resolve(room,a,blast,12.1)['hits'] and 0<b['combat']['hp']<100
assert resolve(room,a,blast,12.2) is None
# Claims cannot cross rooms, apply to stale life generations, or invent damage/pellets.
room,a,b=setup()
assert shot(room,a,b,0,0,10,10)['hits']==[]
assert b['combat']['hp']==100
b['combat']['life']=2
e=resolve(room,a,dict(kind='gun',weapon=0,attack=2,life=1,origin=position(a),dir=[0,0,-1],claims=[dict(id='b',life=1,groups=[dict(seg=0,pellets=1,pos=position(b))])]),11)
assert e and not e['hits']
print("Passed weapon damage caps, point-blank shotgun exception, detachment, guard, melee range, grenade fuse/damage, duplicate suppression and stale-life rejection.")

# Immunity is enforced for all damage types and ends on a valid offensive action.
room,a,b=setup(1)
b['combat']['protected_until']=13
e=shot(room,a,b,1,2,10,10,True)
assert not e['hits'] and e['protected']==['b'] and b['combat']['hp']==100
assert b['combat']['damage']==[0.]*6 and a['combat']['kills']==0
e=shot(room,b,a,0,0,11)
assert b['combat']['protected_until']==0 and e['score']['protectedUntil']==0
e=shot(room,a,b,0,0,12)
assert e['hits'] and b['combat']['hp']<100
room,a,b=setup(1)
b['combat']['protected_until']=13
assert shot(room,a,b,0,0,13)['hits']
print("Passed server-side immunity, no injuries or kills while protected, early attack cancellation and natural expiry.")

# Sniper charge uses server time and is consumed on each shot.
room,a,b=setup(45);a['state']['weapon']=7
assert shot(room,a,b,7,2,10)['hits'][0]['body']['hp']>0
room,a,b=setup(45);a['state']['weapon']=7
assert set_scope(a,{'seq':1,'life':1,'active':True},10)['started']==10000
partial=shot(room,a,b,7,0,11.5)
assert 0<b['combat']['hp']<45 and partial['charge']==.5
assert a['combat']['scope_start']==11.5
room,a,b=setup(62);a['state']['weapon']=7
set_scope(a,{'seq':1,'life':1,'active':True},10)
full=shot(room,a,b,7,2,13)
assert full['hits'][0]['charged'] and b['combat']['hp']==0 and a['combat']['kills']==1
assert full['scopeStarted']==13000
# Every other segment survives a full-charge hit at full health, including neck.
for seg in range(15):
    if seg==2:continue
    room,a,b=setup(60);a['state']['weapon']=7
    set_scope(a,{'seq':1,'life':1,'active':True},10)
    hit=shot(room,a,b,7,seg,13)['hits'][0]
    assert not hit['charged'] and not hit['killed'] and b['combat']['hp']==(20 if seg==0 else 32),(seg,hit)
# Not-quite-full head charge is not an instant kill.
room,a,b=setup(60);a['state']['weapon']=7
set_scope(a,{'seq':1,'life':1,'active':True},10)
assert shot(room,a,b,7,2,12.999)['hits'][0]['body']['hp']>0

room,a,b=setup(40);a['state']['weapon']=7
set_scope(a,{'seq':1,'life':1,'active':True},10)
set_scope(a,{'seq':2,'life':1,'active':False},12.9)
set_scope(a,{'seq':3,'life':1,'active':True},13)
assert shot(room,a,b,7,0,13.01)['charge']<.01 and b['combat']['hp']>40
room,a,b=setup(40);a['state']['weapon']=7
set_scope(a,{'seq':1,'life':1,'active':True},10);b['combat']['protected_until']=14
assert shot(room,a,b,7,0,13)['hits']==[] and b['combat']['hp']==100
# Minigun starts slow, accepts a realistic accelerating sustained cadence,
# and has a low per-bullet cap. Extra rapidly injected shots are limited.
room,a,b=setup();a['state']['weapon']=8
e=shot(room,a,b,8,0,10)
assert e and 95==b['combat']['hp']
room,a,b=setup();a['state']['weapon']=8
now=10;accepted=0
while now<13:
 e=shot(room,a,b,8,0,now)
 accepted+=e is not None
 now+=1/(8+16*min(1,(now-10)/MINIGUN_RAMP))+.002
assert accepted>=45,accepted
room,a,b=setup();a['state']['weapon']=8
accepted=sum(shot(room,a,b,8,0,10+i*.001) is not None for i in range(100))
assert accepted<10,accepted
print("Passed server-owned sniper charging, long-range full-charge kill, scope cancellation, spawn protection, minigun low damage and ramp rate limiter.")
