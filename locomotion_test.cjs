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






const c=client("Locomotion test","range"),r=c.run;
r(`const make=()=>({angle:0,lookPitch:0,pos:V(0,1.65,0),weapon:0,visWalk:1,visAim:1,visGuard:0,visCrouch:false,step:0,phase:0,move:""});const advance=(a,dx,dz,dy=0,n=120,grounded=true)=>{for(let i=0;i<n;i++){a.pos=add(a.pos,V(dx/120,dy/120,dz/120));locoTick(a,1/120,a.pos,a.visCrouch,grounded)}};const sampleLocal=a=>locomotionPose(a,a.visCrouch,V(-1,0,0),V(0,0,-1),true).nodes;
const a=make();locoTick(a,0,a.pos,false,true);advance(a,0,-3.85);const walkState={...a.loco};const walkNodes=sampleLocal(a);
`);
assert(r("walkState.move>.99&&walkState.run<.05&&Math.abs(walkState.speed-3.85)<.01"));
r("const b=make();locoTick(b,0,b.pos,false,true);advance(b,0,-6.6);const sprintState={...b.loco};const sprintNodes=sampleLocal(b)");
assert(r("sprintState.run>.95&&sprintState.speed>6.5"));
r("const back=make();locoTick(back,0,back.pos,false,true);advance(back,0,3.85);back.loco.phase=a.loco.phase;const backNodes=sampleLocal(back)");
assert(r("(walkNodes[14][2]-.04)*(backNodes[14][2]-.04)<0"));
r("const strafe=make();locoTick(strafe,0,strafe.pos,false,true);advance(strafe,3.85,0);strafe.loco.phase=.10;const strafeNodes=sampleLocal(strafe)");
assert(r("Math.abs(strafeNodes[14][0]+.21)>.05&&strafeNodes[14][0]<-.075&&strafeNodes[15][0]>.075"));
r("const crouch=make();crouch.visCrouch=true;locoTick(crouch,0,crouch.pos,true,true);advance(crouch,0,-2.1);const crouchNodes=sampleLocal(crouch)");
assert(r("crouch.loco.run===0&&crouchNodes[3][1]<1.2&&crouchNodes[3][1]>.95"));
r("const jump=make();locoTick(jump,0,jump.pos,false,true);advance(jump,0,0,3,24,false);const airNodes=sampleLocal(jump)");
assert(r("jump.loco.air>.9&&airNodes[14][1]>.24&&airNodes[15][1]>.16"));
r("advance(jump,0,0,-4,24,false);advance(jump,0,0,0,10,true);const landingNodes=sampleLocal(jump)");
assert(r("jump.loco.land>.3&&landingNodes[0][1]<.93"));
r("advance(jump,0,0,0,100,true);advance(b,0,0,0,100,true);");
assert(r("jump.loco.air<.001&&jump.loco.land===0&&b.loco.move<.001&&b.loco.run<.001"));
r("const armed=make();locoTick(armed,0,armed.pos,false,true);advance(armed,0,-6.6);const weapon=peerPose(armed);");
assert(r("weapon.nodes.every(p=>p.every(Number.isFinite))&&len(sub(weapon.nodes[8],weapon.weaponPos))<.4"));
r("let min=Infinity,max=0,kneeDiff=0,ankleMin=Infinity,ankleMax=0;for(let i=0;i<120;i++){a.loco.phase=i/120;const n=sampleLocal(a);for(const [h,k,f] of [[10,12,14],[11,13,15]]){min=Math.min(min,len(sub(n[h],n[k])),len(sub(n[k],n[f])));max=Math.max(max,len(sub(n[h],n[k])),len(sub(n[k],n[f])));ankleMin=Math.min(ankleMin,n[f][1]);ankleMax=Math.max(ankleMax,n[f][1]);}kneeDiff=Math.max(kneeDiff,Math.abs(n[12][2]-n[13][2]))}");
assert(r("min>.34&&max<.48&&ankleMin>.117&&ankleMax>.23&&kneeDiff>.10"));
r("menu=false;keys={KeyW:true};for(let i=0;i<120;i++)update(1/120);");
assert(r("player.loco.move>.9&&player.loco.speed>3.7"));
r("keys={};for(let i=0;i<90;i++)update(1/120);");assert(r("player.loco.speed<.01&&player.loco.move<.001"));
r("restart()");assert(r("player.loco===null"));
r("$('moving').checked=true;menu=false;for(let i=0;i<80;i++)physics(1/120,i/120);");
assert(r("targets.some(t=>t.loco.move>.1)&&targets.every(t=>t.nodes.every(p=>p.every(Number.isFinite)))"));
console.log("Passed idle, directional walk, sprint, crouch, jump, landing, planted ankles, two-bone leg lengths, grip alignment, local motion/reset and practice locomotion.");
