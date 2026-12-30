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






const c=client("Transfer test","range"),r=c.run;
const out=r(`(()=>{
 const actor={body:newBody(),nodes:poseBase.map(n=>add(n,V(0,0,4))),loco:{speed:4},detached:new Set(),marks:[]};
 const part=segments[7],healthy=injuredPart(part,"gold",actor).col;
 actor.body.damage.leftArm=35;const hurt=injuredPart(part,"gold",actor).col;
 actor.body.damage.leftArm=92;const critical=injuredPart(part,"gold",actor).col;
 const progression=healthy===skin&&Array.isArray(hurt)&&Array.isArray(critical)&&len(sub(critical,color(healthy)))>len(sub(hurt,color(healthy)));
 const isolation=injuredPart(segments[8],"gold",actor).col===skin;
 const initialStats=JSON.stringify(bodyStats(actor.body));stainRegion(actor,"torso",.9);const transferTint=Array.isArray(injuredPart(segments[0],"gold",actor).col);
 const noGameplay=JSON.stringify(bodyStats(actor.body))===initialStats;
 clearStains();simTime=1;
 addStain(V(0,0,4),V(0,1,0),.58,poolColor,null,true,{kind:"pool"});
 const wet=bloodContact(V(0,0,4)),dry=bloodContact(V(0,2,4));
 transferFeet(actor,.1,()=>actor.nodes,true,V(0,0,-1));const loaded=actor.transfer.sole.every(x=>x>.20);
 actor.nodes=actor.nodes.map(p=>add(p,V(0,0,.78)));transferFeet(actor,.1,()=>actor.nodes,true,V(0,0,1));
 const printed=decals.filter(d=>d.kind==="footprint").length>=2,used=actor.transfer.sole[0]<.9;
 const count=decals.length;transferFeet(actor,.1,()=>actor.nodes,true,V(0,0,1));const noIdle=decals.length===count;
 actor.nodes=actor.nodes.map(p=>add(p,V(0,1,.8)));transferFeet(actor,.1,()=>actor.nodes,false,V(0,0,1));const noAir=decals.length===count;
 const smear={nodes:poseBase.map(n=>V(n[0],.19,6+n[2])),marks:[{bruise:false}],body:newBody()};smearStep(smear,.1);smear.nodes=smear.nodes.map(p=>add(p,V(.35,0,0)));smearStep(smear,.1);const smeared=decals.some(d=>d.kind==="smear");
 markMeleeBlood(actor,5,31,"swing");const shovel=weaponBlood(actor,5)>0&&weaponBlood(actor,4)===0;
 markMeleeBlood(actor,4,25,"hook");const fists=weaponBlood(actor,4)>0;
 const copied=cloneTransfer(actor),before=copied.weapon[5];markMeleeBlood(actor,5,31,"poke");const copyIndependent=copied.weapon[5]===before&&actor.transfer.weapon[5]>before;
 const wp=peerPose({angle:0,lookPitch:0,pos:V(0,1.65,6),weapon:5,visWalk:0,visAim:0,visGuard:0,phase:0,move:""});
 const dropped=deathCarrier(actor,wp,V()),dr=weaponBlood(actor,5);drawDroppedWeapon(dropped);
 const dropPreserves=dropped.blood===dr;
 drawProgressiveInjury(actor);const cleanBefore=actor.transfer;resetTransfer(actor);const reset=!actor.transfer&&cleanBefore.region.some(x=>x>0);
 player.x=0;player.y=1.65;player.z=4;resetTransfer(player);splashNearby(V(.1,1.2,4),35,null);const splash=transferAmount(player,"torso")>0;
 clearStains();const cleared=bloodContact(V(0,0,4))===0&&bloodContactGrid.size===0;
 return {progression,isolation,transferTint,noGameplay,wet,dry,loaded,printed,used,noIdle,noAir,smeared,shovel,fists,copyIndependent,dropPreserves,reset,splash,cleared}
})()`);
console.log(out);assert(out.wet>.8&&out.dry===0);for(const key of Object.keys(out).filter(k=>!["wet","dry"].includes(k)))assert(out[key],key);
console.log("Passed regional progression, clean unaffected limbs, spatial/height-aware blood pickup, diminishing footprints, no standing/airborne prints, corpse smears, melee and dropped weapon blood, nearby splash, and reset.");

r("resetTargets();menu=false;player.x=0;player.y=1.65;player.z=7.5;player.yaw=0;clearStains();addStain(V(0,0,7.5),V(0,1,0),.65,poolColor,null,true,{kind:'pool'});for(let i=0;i<25;i++)update(1/120);keys={KeyW:true};for(let i=0;i<150;i++)update(1/120)");
assert(r("decals.filter(d=>d.kind==='footprint').length>=4&&decals.filter(d=>d.kind==='footprint').length<=16&&player.transfer.sole[0]<.8"));
console.log("Passed actual player locomotion through pool with footfall-cadenced prints.");
