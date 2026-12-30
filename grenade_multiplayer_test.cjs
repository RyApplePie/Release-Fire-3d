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
 const a=client("Grenadier","range"),b=client("Opponent","range");
 try{
  a.elem("netCreate").onclick();await until(()=>a.run("online()"),"host");
  b.elem("netCode").value=a.run("net.room");b.elem("netJoin").onclick();
  await until(()=>b.run("online()")&&a.run("net.peers.size===1"),"join");
  a.run("play()");b.run("play()");
  async function move(c,x,z){
   const start=JSON.parse(c.run("JSON.stringify([player.x,player.y,player.z])"));
   const steps=Math.max(1,Math.ceil(Math.hypot(x-start[0],z-start[2])/.55));
   for(let i=1;i<=steps;i++){
    const p=start.map((n,j)=>n+([x,1.65,z][j]-n)*i/steps);
    c.run(`[player.x,player.y,player.z]=${JSON.stringify(p)};player.vy=0;net.lastRelayTime=0;netTick()`);await sleep(35);
   }
  }
  await move(a,-10,7.5);await move(b,0,7.5);
  await until(()=>a.run("tickPeers(1/60);pvpTargets().length===1&&Math.abs([...net.peers.values()][0].pos[2]-7.5)<.05&&Math.abs([...net.peers.values()][0].pos[0])<.05")&&b.run("protectionLeft()===0"),"ready stationary opponent");
  a.run("const gid23=pvpSend('throw',6,eye(),V(1,0,0));");await sleep(2200);
  a.run("grenades.push({pos:V(0,.075,7.5),vel:V(),fuse:.001,rest:true,gid:gid23});updateGrenades(1/120)");
  await until(()=>b.run("player.body.hp===0&&pvp.deathCamera&&pvp.deathCamera.corpse.gibbed")&&a.run("pvp.kills===1"),"server-confirmed gib and kill");
  assert(a.run("chunks.length>=13")&&b.run("chunks.length>=13"));
  assert(b.run("blasts.some(b=>b.radius===8)"));
  await until(()=>b.run("player.body.hp===100&&protectionLeft()>0"),"respawn and immunity");
  console.log("Two real WebSocket clients: grenade fuse, server-confirmed lethal blast, synced gibs, kill score, visual radius and respawn passed.");
 }finally{a.leave();b.leave()}
})().catch(e=>{console.error(e);process.exitCode=1});
