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
  const a=client("A"),b=client("B");clients.push(a,b);
  a.elem("netCreate").onclick();await until(()=>a.run("online()"),"host");
  b.elem("netCode").value=a.run("net.room");b.elem("netJoin").onclick();await until(()=>b.run("online()"),"join");
  await until(()=>a.run("rtcAllDirect()")&&b.run("rtcAllDirect()"),"direct mode");
  a.run("play();player.x=1;netTick()");
  await until(()=>b.run("[...net.peers.values()][0].path==='direct'&&[...net.peers.values()][0].ready&&Math.abs([...net.peers.values()][0].goal[0]-1)<.02"),"direct state");
  a.run("setCrouch(true);netTick()");
  await until(()=>b.run("[...net.peers.values()][0].path==='direct'&&[...net.peers.values()][0].crouched"),"direct crouch");
  a.run("setCrouch(false);netTick()");
  await until(()=>b.run("[...net.peers.values()][0].crouched===false"),"direct stand");
  // New upper bound permits players jumping from elevated props.
  a.run("player.y=5.8;netTick()");
  await until(()=>b.run("Math.abs([...net.peers.values()][0].goal[1]-5.8)<.02"),"elevated direct state");
  // A stale relay snapshot cannot replace the direct position.
  b.run("const remote=[...net.peers.values()][0];const oldState={...remote,x:0};netSnapshot([oldState],net.clock.lastServer+1);");
  assert(b.run("[...net.peers.values()][0].goal[0]===1"));
  await until(()=>a.run("[...rtc.links.values()][0].ping!==null")&&b.run("[...rtc.links.values()][0].ping!==null"),"direct ping");
  a.run("player.y=1.65;netTick()");
  // Mixed room: old/opted-out client receives relay updates and has no direct link.
  const c=client("C","yard",false);clients.push(c);c.elem("netCode").value=a.run("net.room");c.elem("netJoin").onclick();
  await until(()=>c.run("online()")&&a.run("net.peers.size===2&&!rtcAllDirect()&&rtcLabel().startsWith('MIXED')"),"mixed fallback");
  assert(c.run("rtc.links.size===0"));
  a.run("player.x=1.25;netTick()");
  await until(()=>c.run("[...net.peers.values()].some(p=>p.name==='A'&&p.goal[0]===1.25)"),"relay to opt-out");
  c.leave();
  await until(()=>a.run("rtcAllDirect()"),"direct after third leaves");
  a.run("[...rtc.links.values()][0].channel.close()");
  await until(()=>a.run("rtcLabel()==='RELAY'")&&b.run("rtcLabel()==='RELAY'"),"channel closure");
  a.run("player.x=1.5;netTick()");
  await until(()=>b.run("[...net.peers.values()][0].path==='relay'&&Math.abs([...net.peers.values()][0].goal[0]-1.5)<.02"),"relay resumes");
  a.leave();await until(()=>b.run("net.peers.size===0&&rtc.links.size===0"),"peer cleanup");
  console.log("Passed real WebSocket signaling between two independent clients with mocked data channels, direct-state precedence, direct ping, mixed room, opt-out, relay fallback, and cleanup.");
 }finally{for(const c of clients)if(c.run("net.phase!=='offline'"))c.leave()}
})().catch(e=>{console.error(e);process.exitCode=1});
