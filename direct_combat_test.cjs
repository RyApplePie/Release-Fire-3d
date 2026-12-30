const fs=require('fs'),vm=require('vm'),assert=require('assert');
const html=fs.readFileSync('Release_Fire_3D_v0.57.1.html','utf8'),code=html.split('<script>\n')[1].split('\n</script>')[0];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,description){
 let deadline=Date.now()+7500;
 while(Date.now()<deadline){if(fn())return;await sleep(30)}
 throw Error("Timed out: "+description);
}
function client(name,map='yard',direct=true){
 const elements={};let draws=0;
 const gl=new Proxy({getShaderParameter:()=>true,getProgramParameter:()=>true,drawArrays:()=>draws++},{get:(o,k)=>k in o?o[k]:(typeof k==="string"&&k.toUpperCase()===k?0:(...args)=>({}))});
 function elem(id){
  return elements[id]??={id,setAttribute(k,v){this[k]=v},style:{setProperty(){}},classList:{toggle(){}},checked:id==="effects",
   value:"1",getContext:()=>gl,addEventListener(){},focus(){},appendChild(){},firstElementChild:{style:{}}}
 }
 const ctx=vm.createContext({console,RTCPeerConnection:MockRTC,Math,Float32Array,Array,Map,Set,Number,Date,URL,WebSocket,setInterval,clearInterval,setTimeout,clearTimeout,performance:{now:()=>performance.now()},
  document:{getElementById:elem,addEventListener(){},createElement(){return {style:{},remove(){}}}},window:{addEventListener(){}},
  matchMedia:()=>({matches:false}),requestAnimationFrame(){},innerWidth:1280,innerHeight:720,devicePixelRatio:1});
 const run=s=>vm.runInContext(s,ctx);
 run(code);run("selectMap("+JSON.stringify(map)+")");elem('netDirect').checked=direct;elem('netName').value=name;elem('netServer').value='http://127.0.0.1:18765';
 return {run,elem,draws:()=>draws,leave:()=>run("netDisconnect()")};
}

// Mock only browser's RTC transport to exercise real client signaling through
// the aiohttp WebSocket server, state routing and fallback without browser binaries.
let next=0;const offers=new Map(),answers=new Map();
class MockChannel{
 constructor(){this.label="movement";this.readyState="connecting";this.bufferedAmount=0;this.mate=null}
 send(s){if(this.readyState!=="open")throw Error("closed");const mate=this.mate;setTimeout(()=>{if(mate.readyState==="open")mate.onmessage?.({data:s})},1)}
 close(){if(this.readyState==="closed")return;this.readyState="closed";this.onclose?.();if(this.mate)this.mate.close()}
}
class MockRTC{
 constructor(){this.iceGatheringState="complete";this.connectionState="new";this.id="mock"+ ++next}
 createDataChannel(){return this.channel=new MockChannel()}
 async createOffer(){offers.set(this.id,this);return {type:"offer",sdp:this.id}}
 async createAnswer(){answers.set(this.id,this);return {type:"answer",sdp:this.id}}
 async setLocalDescription(d){this.localDescription=d}
 async setRemoteDescription(d){
  if(d.type==="offer"){this.offer=offers.get(d.sdp);this.channel=new MockChannel();this.ondatachannel?.({channel:this.channel})}
  else{const other=answers.get(d.sdp);assert(other.offer===this);this.channel.mate=other.channel;other.channel.mate=this.channel;this.connectionState=other.connectionState="connected";this.channel.readyState=other.channel.readyState="open";this.channel.onopen?.();other.channel.onopen?.()}
 }
 close(){this.channel?.close();this.connectionState="closed"}
}
(async()=>{
 const clients=[];
 try{
  const a=client("Shooter","range"),b=client("Opponent","range");clients.push(a,b);
  a.elem("netCreate").onclick();await until(()=>a.run("online()"),"host");
  b.elem("netCode").value=a.run("net.room");b.elem("netJoin").onclick();await until(()=>b.run("online()")&&a.run("net.peers.size===1"),"join");
  await until(()=>a.run("rtcAllDirect()")&&b.run("rtcAllDirect()"),"direct movement");
  a.run("play()");b.run("play()");await until(()=>a.run("[...net.peers.values()][0].ready")&&b.run("[...net.peers.values()][0].ready"),"ready");
  await until(()=>b.run("protectionLeft()>0")&&a.run("protectionLeft()>0"),"initial shields");
  await sleep(3100);
  a.run("tickPeers(1/60);const opp=pvpTargets()[0];const q=mix(opp.nodes[0],opp.nodes[1],.5),d=sub(q,eye());player.yaw=Math.atan2(d[0],-d[2]);player.pitch=Math.atan2(d[1],Math.hypot(d[0],d[2]));aim=1;");
  assert(a.run("raycast(eye(),forward()).target?.remoteId===opp.remoteId"),"real rendered hitboxes and world line of sight");
  a.run("const originalRandom=Math.random;Math.random=()=>.5;fire();Math.random=originalRandom;");
  await until(()=>b.run("player.body.hp<100"),"actual gun shot transfers health damage");
  assert(a.run("pvpInfo(opp.remoteId).hp<100"));
  console.log("Actual rifle fire across real room: target health",b.run("player.body.hp"));
  // Directly exercise client attack messages using actual target pose and parts.
  const shoot=(seg,weapon=0,pellets=1,center=false)=>a.run(`(()=>{let target=pvpTargets()[0];if(!target)return;let q2=target.nodes[segments[${seg}].b];pvpSend("gun",${weapon},eye(),norm(sub(q2,eye())),[{id:target.remoteId,life:target.life,center:${center},groups:[{seg:${seg},pellets:${pellets},left:0,pos:q2}]}]);})()`);
  // Valid arm injury exceeds threshold and impairs reload/accuracy.
  for(let i=0;i<2;i++){await sleep(135);shoot(8)}
  await until(()=>b.run("bodyStats(player.body).reload>1&&bodyStats(player.body).spread>1"),"injury impairments");
  // Leg damage reduces movement.
  for(let i=0;i<2;i++){await sleep(135);shoot(14)}
  await until(()=>b.run("bodyStats(player.body).movement<1"),"leg injury");
  // Elimination and authoritative respawn.
  for(let i=0;i<7&&b.run("player.body.hp>0");i++){await sleep(140);shoot(2)}
  await until(()=>b.run("player.body.hp===0"),"death");
  assert(a.run("pvp.kills===1&&pvp.corpses.length===1"));
  assert(b.run("pvp.deaths===1&&!$('combatDown').hidden&&!!pvp.deathCamera"));
  assert(a.elem("boardKills").textContent.split("\n")[0]==="1");
  assert(b.elem("boardKills").textContent.split("\n")[0]==="1");
  assert(b.run("(()=>{const first=deathView().eye.slice();for(let i=0;i<30;i++)pvpPhysics(1/120);const second=deathView().eye;return len(sub(first,second))>.01&&second.every(Number.isFinite)})()"),"camera follows actual ragdoll");
  b.run("render()");
  await until(()=>b.run("pvp.life===2&&player.body.hp===100"),"automatic respawn");
  assert(b.run("pvp.deaths===1&&player.body.damage.leftArm===0&&$('combatDown').hidden"));
  assert(a.run("pvp.kills===1&&pvpInfo(opp.remoteId).life===2"));
  assert(b.run("pvp.deathCamera===null&&protectionLeft()>2000&&pvp.spawnPoints.some(p=>p[0]===player.x&&p[1]===player.y&&p[2]===player.z)"));
  assert(a.run("protectionLeft(opp.remoteId)>0"));
  shoot(2);await sleep(180);assert(b.run("player.body.hp===100"),"spawn shield blocks damage");
  b.run("pvpSend('gun',0,eye(),forward(),[])");await until(()=>b.run("protectionLeft()===0")&&a.run("protectionLeft(opp.remoteId)===0"),"firing drops protection");
  shoot(2);await until(()=>b.run("player.body.hp<100"),"damage resumes after attack");
  console.log("Passed replicated limb impairments, health, death, ragdolls, kill/death count, automatic respawn and reset.");
 }finally{for(const c of clients)if(c.run("net.phase!=='offline'"))c.leave()}
})().catch(e=>{console.error(e);process.exitCode=1});
