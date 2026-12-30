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
const a=client("Utility A","range"),b=client("Utility B","range");clients.push(a,b);
a.elem("netCreate").onclick();await until(()=>a.run("online()"),"host");
b.elem("netCode").value=a.run("net.room");b.elem("netJoin").onclick();await until(()=>b.run("online()")&&a.run("net.peers.size===1"),"join");a.run("play()");b.run("play()");
a.run("player.yaw=Math.PI/2;player.pitch=0;netTick()");
for(let i=0;i<31;i++){b.run("player.z=Math.min(7.5,player.z+1.5);netTick()");await sleep(175)}
for(let i=0;i<3;i++){b.run("player.x=Math.min(2.2,player.x+.8);netTick()");await sleep(160)}
await sleep(450);
a.run("tickPeers(.1)");b.run("tickPeers(.1)");

a.run("tickPeers(.1);current=SAWN;const toward=sub(mix(pvpTargets()[0].nodes[0],pvpTargets()[0].nodes[1],.55),eye());player.yaw=Math.atan2(toward[0],-toward[2]);player.pitch=Math.atan2(toward[1],Math.hypot(toward[0],toward[2]));fire()");
await until(()=>b.run("player.body.hp<95&&player.body.hp>0"),"sawn off damage");const wounded=b.run("player.body.hp"),injured=b.run("player.body.damage.torso");
console.log("Sawn Off damage replicated",wounded);
await sleep(650);
a.run("current=MEDICAL;player.pitch=-1.38;cooldown=0;attackLock=false;fire()");
for(let i=0;i<210;i++){a.run("updateSpecial(1/120);updateUtilities(1/120);tickPeers(.008)");b.run("updateSpecial(1/120);updateUtilities(1/120);tickPeers(.008)");await sleep(9)}
await until(()=>b.run("player.body.hp")>wounded,"remote healing");
assert(b.run("utilityZones.some(z=>z.id===MEDICAL)&&player.body.damage.torso")<injured);
console.log("Medical station heals other player",b.run("player.body.hp"));
a.run("utilityZones=[]");b.run("utilityZones=[]"); // let gas operate alone in this test
a.run("current=GAS;player.pitch=-1.38;cooldown=0;attackLock=false;fire()");
const healed=b.run("player.body.hp");
for(let i=0;i<450;i++){a.run("updateSpecial(1/120);updateUtilities(1/120);tickPeers(.008)");b.run("updateSpecial(1/120);updateUtilities(1/120);tickPeers(.008)");await sleep(9)}
await until(()=>b.run("player.body.hp")<healed,"remote gas damage");
assert(b.run("gasExposure>0&&utilityZones.some(z=>z.id===GAS)"));
console.log("Gas cloud exposure and server damage replicated",b.run("player.body.hp"));
}finally{for(const c of clients)if(c.run("net.phase!=='offline'"))c.leave()}})().catch(e=>{console.error(e);process.exitCode=1});
