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


(async()=>{const clients=[];try{
const a=client("Rocket","range"),b=client("Bolt","range");clients.push(a,b);
a.elem("netCreate").onclick();await until(()=>a.run("online()"),"host");
b.elem("netCode").value=a.run("net.room");b.elem("netJoin").onclick();await until(()=>b.run("online()")&&a.run("net.peers.size===1"),"join");
a.run("play()");b.run("play()");
await sleep(3300);
a.run("tickPeers(.1);current=CROSSBOW;const trg=pvpTargets()[0];const d=sub(mix(trg.nodes[segments[7].a],trg.nodes[segments[7].b],.5),eye());player.yaw=Math.atan2(d[0],-d[2]);player.pitch=Math.atan2(d[1],Math.hypot(d[0],d[2]));attackLock=false;cooldown=0;fire()");
assert(a.run("specialProjectiles.length===1"));
await until(()=>b.run("specialProjectiles.some(p=>p.id===CROSSBOW)"),"remote bolt projectile");
for(let i=0;i<125;i++){a.run("updateSpecial(1/120)");b.run("updateSpecial(1/120)");await sleep(9)}
await until(()=>b.run("player.body.detached.has('leftArm')||player.body.detached.has('rightArm')"),"server-owned bolt detachment");
assert(b.run("player.body.hp===75"));console.log("Bolt hit and limb detachment replicated");
await sleep(500);
a.run("tickPeers(.1);const splashTarget=pvpTargets()[0];const splashOrigin=add(mix(splashTarget.nodes[0],splashTarget.nodes[1],.5),V(0,0,2.6));const splashToken=pvpSend('launch',ROCKET,eye(),norm(sub(splashOrigin,eye())),[])");
await sleep(2050);
a.run("pvpSend('rocket',ROCKET,splashOrigin,norm(sub(splashOrigin,eye())),specialClaims([[splashTarget,rocketGroups(splashTarget,splashOrigin,null,false)]]),{gid:splashToken,direct:null,directSeg:null})");
await until(()=>b.run("len(pvp.knock)>0"),"confirmed enemy knockback");
assert(b.run("len(pvp.knock)<4.01&&player.vy===0&&len(rocketDrift)===0&&player.body.hp>0"),"enemy gets weaker horizontal push, not rocket jump");
console.log("Enemy blast push confirmed",b.run("len(pvp.knock)"));
await sleep(1100);
a.run("current=ROCKET;player.pitch=-1.39;attackLock=false;cooldown=swapping=reloading=0;fire()");
for(let i=0;i<25;i++){a.run("updateSpecial(1/120)");b.run("updateSpecial(1/120)");await sleep(10)}
await until(()=>a.run("player.vy>10&&player.body.hp<100&&player.body.hp>55"),"rocket jump confirmed");
console.log("Rocket jump confirmed",a.run("player.body.hp"),a.run("player.vy"));
await sleep(1100);
// Actual rocket direct hit at same opponent; use visible torso ray.
a.run("current=ROCKET;inventory[ROCKET].ammo=1;tickPeers(.1);const d2=sub(mix(pvpTargets()[0].nodes[0],pvpTargets()[0].nodes[1],.5),eye());player.yaw=Math.atan2(d2[0],-d2[2]);player.pitch=Math.atan2(d2[1],Math.hypot(d2[0],d2[2]));attackLock=false;cooldown=0;fire()");
for(let i=0;i<265;i++){a.run("updateSpecial(1/120)");b.run("updateSpecial(1/120)");await sleep(9)}
await until(()=>b.run("player.body.hp===0"),"rocket kills");
assert(a.run("pvp.kills===1&&pvp.corpses.at(-1).gibbed"));assert(b.run("pvp.deathCamera.corpse.gibbed"));
console.log("Rocket direct kill and gib replicated");
await sleep(1200);
a.run("current=MOLOTOV;player.pitch=-1.39;attackLock=false;cooldown=swapping=reloading=0;fire()");
for(let i=0;i<720&&a.run("player.body.hp>0");i++){a.run("updateSpecial(1/120)");b.run("updateSpecial(1/120)");await sleep(8)}
await until(()=>a.run("player.body.hp===0"),"fire death");
await until(()=>a.run("!!pvp.deathCamera?.corpse.fireDeath")&&b.run("pvp.corpses.some(t=>t.fireDeath)"),"both clients receive fire death before assertion");
console.log("Actual Molotov fire zone, periodic damage, and fire death transition replicated");
}finally{for(const c of clients)if(c.run("net.phase!=='offline'"))c.leave()}})().catch(e=>{console.error(e);process.exitCode=1});
