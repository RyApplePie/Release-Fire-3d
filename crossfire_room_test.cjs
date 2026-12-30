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
(async()=>{
 const A=client("Trench host","crossfire"),B=client("Joining player","yard");
 try{
  A.elem('netCreate').onclick();await until(()=>A.run("online()"),"create Crossfire");
  B.elem('netCode').value=A.run("net.room");B.elem('netJoin').onclick();
  await until(()=>B.run("online()")&&A.run("net.peers.size===1"),"join Crossfire");
  assert(A.run("mapKey==='crossfire'&&targets.length===0&&pvp.spawnPoints.length===8"));
  assert(B.run("mapKey==='crossfire'&&targets.length===0&&pvp.spawnPoints.length===8"));
  assert(A.elem('mapChoice').disabled&&B.elem('mapChoice').value==='crossfire');
  A.run("play()");B.run("play()");
  for(const [x,y,z] of [[-13,1.65,11],[0,3.75,11],[0,6.15,0]]){
   const start=JSON.parse(B.run("JSON.stringify([player.x,player.y,player.z])"));
   const steps=Math.max(1,Math.ceil(Math.hypot(x-start[0],z-start[2])/.65));
   for(let i=1;i<=steps;i++){
    const f=i/steps,p=start.map((n,j)=>n+([x,y,z][j]-n)*f);
    B.run(`[player.x,player.y,player.z]=${JSON.stringify(p)};player.vy=0;net.lastRelayTime=0;netTick()`);
    await sleep(35);
   }
   await until(()=>A.run(`(()=>{let p=[...net.peers.values()][0].goal;return Math.abs(p[0]-(${x}))<.01&&Math.abs(p[1]-(${y}))<.01&&Math.abs(p[2]-(${z}))<.01})()`),"replication at height "+y);
  }
  await until(()=>A.run("tickPeers(1/60);Math.abs([...net.peers.values()][0].pos[1]-6.15)<.01"),"interpolated roof pose");
  assert(A.run("raycast(V(0,6.32,2.8),V(0,0,-1)).seg===2"),"standing head hit");
  B.run("setCrouch(true);netTick()");
  await until(()=>A.run("tickPeers(1/60);[...net.peers.values()][0].visCrouch"),"relay crouch stance");
  assert(A.run("!raycast(V(0,6.32,2.8),V(0,0,-1)).target"),"standing-height shot misses crouched head");
  assert(A.run("raycast(V(0,5.67,2.8),V(0,0,-1)).seg===2"),"lowered head shot hits crouched player");
  B.run("setCrouch(false);netTick()");
  await until(()=>A.run("tickPeers(1/60);![...net.peers.values()][0].visCrouch"),"relay stand stance");
  B.leave();await until(()=>A.run("net.peers.size===0"),"leave");
  assert(B.run("mapKey==='crossfire'&&targets.length===8&&!online()"));
  console.log("Crossfire room creation, locked map, eight spawns, trench/bridge/roof replication, crouched/standing hitboxes and offline restoration passed.");
 }finally{A.leave();B.leave()}
})().catch(e=>{console.error(e);process.exitCode=1});
