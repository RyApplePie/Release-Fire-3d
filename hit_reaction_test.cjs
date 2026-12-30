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






const c=client("Reaction test","range"),r=c.run;
r("menu=false;const target=targets[0],base=target.nodes.map(p=>p.slice());const group=(seg,damage,dir=V(1,0,0))=>({seg,damage,dir,pos:base[segments[seg].b],pellets:1,eyeLeft:0,eyeRight:0});const stepReaction=(t,n=9)=>{for(let i=0;i<n;i++)hitStep(t,1/120)}");
r("applyShot(target,[group(2,16)],null,0);stepReaction(target);const head=hitPose(base,target)");
assert(r("target.body.hp===84&&head[3][0]>base[3][0]+.035&&len(sub(head[3],base[3]))>len(sub(head[0],base[0]))*2"));
console.log("Head movement",r("len(sub(head[3],base[3]))"));
r("target.reaction=null;hitImpulse(target,[group(8,24)],'gun',0,null,V(1,0,0));stepReaction(target);const arm=hitPose(base,target)");
assert(r("len(sub(arm[9],base[9]))>len(sub(arm[8],base[8]))*1.7&&len(sub(arm[9],base[9]))>.035"));
r("target.reaction=null;hitImpulse(target,[group(14,24)],'gun',0,null,V(0,0,1));stepReaction(target);const leg=hitPose(base,target)");
assert(r("len(sub(leg[13],base[13]))>len(sub(leg[12],base[12]))&&len(sub(leg[15],base[15]))<=.090001"));
r("target.reaction=null;hitImpulse(target,[group(0,12)],'gun',0,null,V(1,0,0));stepReaction(target);const weak=len(target.reaction.offset[1]);target.reaction=null;hitImpulse(target,[group(0,60)],'gun',1,null,V(1,0,0));stepReaction(target);const strong=len(target.reaction.offset[1]);");
assert(r("strong>weak*1.7"));
r("for(let i=0;i<1200;i++){hitImpulse(target,[group(0,12)],'gun',8,null,V(1,0,0));hitStep(target,1/120)}");
assert(r("hitPose(base,target).every((p,i)=>p.every(Number.isFinite)&&len(sub(p,base[i]))<=HIT_LIMITS[i]+.00001)"));
r("stepReaction(target,180)");assert(r("target.reaction===null"));
r("const peer={angle:0,lookPitch:0,pos:[0,1.65,0],weapon:0,visWalk:0,visGuard:0,visAim:1,step:0,phase:0,move:'',visCrouch:false};const normal=peerPose(peer);hitImpulse(peer,[group(8,35)],'gun',0,null,V(1,0,0));stepReaction(peer);const flinched=peerPose(peer)");
assert(r("len(sub(flinched.weaponPos,normal.weaponPos))>.01&&len(sub(flinched.nodes[9],normal.nodes[9]))>.025"));
r("const oldPos=V(player.x,player.y,player.z),oldPitch=player.pitch,oldYaw=player.yaw;hitImpulse(player,[group(0,24)],'gun',0,null,V(1,0,0));stepReaction(player);drawWeapon();");
assert(r("len(hitViewOffset())>.005&&player.pitch===oldPitch&&player.yaw===oldYaw&&len(sub(V(player.x,player.y,player.z),oldPos))===0"));
r("healPlayer()");assert(r("player.reaction===null"));
r("target.reaction=null;target.body.hp=3;applyShot(target,[group(0,12)],null,0);");
assert(r("target.dead&&target.reaction===null"));
console.log("Passed regional direction, spring recovery, strength scaling, sustained-fire bounds, feet anchors, weapon grip, local controls and lethal ragdoll transition.");
