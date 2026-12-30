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
 const a=client("Purple","range"),b=client("Gold","range");clients.push(a,b);
 a.elem("netColor").value="purple";b.elem("netColor").value="gold";
 a.elem("netCreate").onclick();await until(()=>a.run("online()"),"create");
 b.elem("netCode").value=a.run("net.room");b.elem("netJoin").onclick();await until(()=>b.run("online()")&&a.run("net.peers.size===1"),"join");
 assert(a.run("net.selfColor==='purple'&&[...net.peers.values()][0].color==='gold'"));
 assert(b.run("net.selfColor==='gold'&&[...net.peers.values()][0].color==='purple'"));
 assert(a.elem("netColor").disabled&&b.elem("netColor").disabled);
 a.run("play()");b.run("play()");await until(()=>b.run("[...net.peers.values()][0].ready"),"ready");
 b.run("const remote=[...net.peers.values()][0]");
 a.run("reloading=1;reloadTime=2;netTick()");
 await until(()=>b.run("remote.reload>.4"),"reload");
 for(let i=0;i<10;i++){await sleep(25);b.run("tickPeers(.025,performance.now())")}
 assert(b.run("peerPose(remote).handling.magHeld"));
 a.run("switchWeapon(2);swapping=.20;netTick()");
 await until(()=>b.run("remote.weapon===2&&remote.swap>0"),"switch");
 assert(b.run("remote.oldWeapon===0"));
 for(const id of [18,19,21,22]){
  a.run(`current=${id};swapping=0;reloadTime=weapons[current].reload;reloading=reloadTime*.65;netTick()`);
  await until(()=>b.run(`remote.weapon===${id}&&remote.reload>.3&&remote.reload<.4`),"weapon-specific reload "+id);
  for(let i=0;i<10;i++){await sleep(25);b.run("tickPeers(.025,performance.now())")}
  assert(b.run(`(()=>{const p=peerPose(remote),idle=peerPose({...remote,visReload:0,visSwap:0,swapAge:99});return p.weaponId===${id}&&p.handling.phase>.3&&len(sub(p.nodes[8],idle.nodes[8]))+len(sub(p.nodes[9],idle.nodes[9]))>.1})()`),"replicated reload pose "+id);
 }
 b.run("const trusted=remote.color;applyPeerState(remote,{...remote,color:'red',x:remote.goal[0],y:remote.goal[1],z:remote.goal[2]},performance.now(),'direct')");
 assert(b.run("remote.color===trusted"));
 b.run("const c=pvpInfo(remote.id),corpse=corpseFor(remote.id,c,V(0,0,1),.01);disconnect(corpse,2,V(0,0,1),.1)");
 assert(b.run("corpse.color==='purple'&&chunks.at(-1).s.headband===PLAYER_COLORS.purple[2]"));
 console.log("Passed two-client lobby colours, reload and swap sync, direct-state colour integrity, corpse and detached part colour.");
 }finally{clients.forEach(c=>c.leave())}})().catch(e=>{console.error(e);process.exitCode=1});
