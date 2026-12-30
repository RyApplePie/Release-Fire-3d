const fs=require('fs'),vm=require('vm'),assert=require('assert');
const html=fs.readFileSync('Release_Fire_3D_v0.57.1.html','utf8'),code=html.split('<script>\n')[1].split('\n</script>')[0];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,description){
 let deadline=Date.now()+7500;
 while(Date.now()<deadline){if(fn())return;await sleep(30)}
 throw Error("Timed out: "+description);
}
function client(name,map='yard'){
 const elements={};let draws=0;
 const gl=new Proxy({getShaderParameter:()=>true,getProgramParameter:()=>true,drawArrays:()=>draws++},{get:(o,k)=>k in o?o[k]:(typeof k==="string"&&k.toUpperCase()===k?0:(...args)=>({}))});
 function elem(id){
  return elements[id]??={id,setAttribute(k,v){this[k]=v},style:{setProperty(){}},classList:{toggle(){}},checked:id==="effects",
   value:"1",getContext:()=>gl,addEventListener(){},focus(){},appendChild(){},firstElementChild:{style:{}}}
 }
 const ctx=vm.createContext({console,Math,Float32Array,Array,Map,Set,Number,Date,URL,WebSocket,setInterval,clearInterval,setTimeout,clearTimeout,performance:{now:()=>performance.now()},
  document:{getElementById:elem,addEventListener(){},createElement(){return {style:{},remove(){}}}},window:{addEventListener(){}},
  matchMedia:()=>({matches:false}),requestAnimationFrame(){},innerWidth:1280,innerHeight:720,devicePixelRatio:1});
 const run=s=>vm.runInContext(s,ctx);
 run(code);run("selectMap("+JSON.stringify(map)+")");elem('netName').value=name;elem('netServer').value='http://127.0.0.1:18765';
 return {run,elem,draws:()=>draws,leave:()=>run("netDisconnect()")};
}






const c=client("Death test","range"),r=c.run;
const out=r(`(()=>{
 const actor={angle:0,lookPitch:0,pos:V(0,1.65,4),weapon:0,visWalk:0,visAim:1,visGuard:0,visCrouch:false,phase:0,move:"",loco:{vx:5,vz:0,vy:0,grounded:true}};
 // Evaluate pose with a valid locomotion state filled by the normal update.
 locoReset(actor);locoTick(actor,0,actor.pos,false,true);actor.loco.vx=5;actor.loco.speed=5;
 const pose=peerPose(actor);
 const create=(seg,damage=20,kind="gun",weapon=0,force=.125,air=false)=>{
  const t={nodes:pose.nodes.map(p=>p.slice()),old:[],dead:true,detached:new Set(),body:newBody(),marks:[]};
  const src={...actor,loco:{...actor.loco,grounded:!air,vy:air?4:0}};
  beginDeath(t,src,[{seg,damage,dir:V(0,0,1)}],kind,weapon,V(0,0,1),force,false,pose);return t
 };
 const torso=create(0),head=create(2),leg=create(13),air=create(0,20,"gun",0,.125,true),blast=create(0,100,"explode",6,.35),sniper=create(2,100,"gun",SNIPER,.28);
 const initial=torso.nodes.every((p,i)=>len(sub(p,pose.nodes[i]))<1e-8);
 const v=(t,i)=>mul(sub(t.nodes[i],t.old[i]),120);
 const carry=v(torso,0)[0],headImpulse=v(head,3)[2]-v(head,0)[2],legYield=v(leg,0)[1],airY=v(air,0)[1];
 const durs=[torso.deathTransition.duration,head.deathTransition.duration,leg.deathTransition.duration,air.deathTransition.duration];
 const bypass=!blast.deathTransition&&!sniper.deathTransition;
 const gun=torso.droppedWeapon,startGun=gun.n[0].slice();
 for(let i=0;i<12;i++)stepCorpse(torso,1/120);
 const ongoing=!!torso.deathTransition,move=len(sub(torso.nodes[0],pose.nodes[0]));
 for(let i=0;i<50;i++)stepCorpse(torso,1/120);
 const released=!torso.deathTransition,gunMoved=len(sub(gun.n[0],startGun));
 for(let i=0;i<960;i++)stepCorpse(torso,1/120);
 drawDroppedWeapon(gun);
 const finite=torso.nodes.concat(gun.n).every(p=>p.every(Number.isFinite));
 const settled=torso.nodes[0][1]<.75&&Math.max(...gun.n.map((n,i)=>len(sub(n,gun.o[i]))*120))<.3;
 const droppedLength=Math.abs(len(sub(gun.n[0],gun.n[1]))-gun.d);
 const gib=create(0);gibBody(gib,V(0,1,4));
 const instantGib=!gib.deathTransition&&gib.gibbed;
 player.x=0;player.y=1.65;player.z=4;player.yaw=0;player.pitch=0;
 pvp.deathCamera=makeDeathCamera(head);const first=deathView().eye.slice();for(let i=0;i<45;i++){stepCorpse(head,1/120);deathView(1/120)}
 const cameraDistance=len(sub(first,deathView().eye));
 return {initial,carry,headImpulse,legYield,airY,durs,bypass,ongoing,move,released,gunMoved,finite,settled,droppedLength,instantGib,cameraDistance};
})()`);
console.log(out);
assert(out.initial&&out.carry>4.9&&out.headImpulse>1&&out.legYield<-1&&out.airY>3.9);
assert(out.durs[0]>out.durs[1]&&out.durs[3]<out.durs[0]&&out.bypass&&out.instantGib);
assert(out.ongoing&&out.move>.2&&out.released&&out.gunMoved>.1&&out.finite&&out.settled&&out.droppedLength<.015);
assert(out.cameraDistance>.5);
console.log("Passed inherited movement and airborne momentum, regional impulses and knee yield, fading braces, immediate high-power/gib bypass, colliding weapon drop and camera transition.");
