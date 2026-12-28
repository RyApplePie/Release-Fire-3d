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
