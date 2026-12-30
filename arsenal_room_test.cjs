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
const a=client("Arsenal A","range"),b=client("Arsenal B","range");clients.push(a,b);
a.elem("netCreate").onclick();await until(()=>a.run("online()"),"host");
b.elem("netCode").value=a.run("net.room");b.elem("netJoin").onclick();await until(()=>b.run("online()")&&a.run("net.peers.size===1"),"join");
a.run("play()");b.run("play()");
for(let i=0;i<31;i++){b.run("player.z=Math.min(7.5,player.z+1.5);netTick()");await sleep(175)}
for(let i=0;i<3;i++){b.run("player.x=Math.min(2.2,player.x+.8);netTick()");await sleep(160)}
await sleep(450);a.run("tickPeers(.1)");b.run("tickPeers(.1)");
// Set validated spawn-relative launch and resolve contact on the peer's torso.
a.run("tickPeers(.1);current=FLAME;cooldown=0;swapping=0;const victim=pvpTargets()[0];const aimVec=norm(sub(victim.nodes[0],eye()));player.yaw=Math.atan2(aimVec[0],-aimVec[2]);player.pitch=Math.atan2(aimVec[1],Math.hypot(aimVec[0],aimVec[2]));launchOil()");
await until(()=>b.run("specialProjectiles.some(x=>x.id===FLAME)"),"remote oil projectile");
for(let i=0;i<180;i++){a.run("updateSpecial(1/120);updateArsenal(1/120)");b.run("updateSpecial(1/120);updateArsenal(1/120)");await sleep(9)}
await until(()=>b.run("arsenalZones.some(z=>z.id===FLAME)"),"remote oil zone");
await until(()=>b.run("player.body.hp<100&&pvpInfo(net.id).burnUntil>0&&pvpInfo(net.id).slowUntil>0"),"server oil burn and slow");
assert(b.run("player.body.hp<100&&pvpInfo(net.id).burnUntil>0&&pvpInfo(net.id).slowUntil>0"),"server-owned oil slow and burn");
// Test three separate network events, with a pause between each individual throw.
await sleep(750);a.run("current=STARS;cooldown=0;swapping=0;attackLock=false;player.pitch=.70;fire()");
await until(()=>b.run("starTrails.length===1"),"first remote star");
assert(a.run("inventory[STARS].stock===59"));
await sleep(170);a.run("updateArsenal(.16)");
await until(()=>b.run("starTrails.length===2"),"second remote star");
await sleep(170);a.run("updateArsenal(.16)");
await until(()=>b.run("starTrails.length===3"),"third remote star");
assert(a.run("inventory[STARS].stock===57"));
await sleep(550);a.run("current=SHOCK;cooldown=0;swapping=0;attackLock=false;player.pitch=-1.35;fire()");
await until(()=>b.run("specialProjectiles.some(x=>x.id===SHOCK)"),"remote shock grenade");
for(let i=0;i<45;i++){a.run("updateSpecial(1/120)");await sleep(9)}
await until(()=>b.run("blasts.some(v=>v.shock)"),"confirmed impact shock");
assert(a.run("!specialProjectiles.some(x=>x.id===SHOCK)"));
await until(()=>b.run("player.vy>=3.5&&pvpInfo(net.id).airUntil>0"),"enemy vertical launch");
console.log("Oil, staggered star burst, and immediate shock impact replicated through live websocket.");
}finally{for(const c of clients)c.leave()}})().catch(e=>{console.error(e);process.exitCode=1});
