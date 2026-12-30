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
 const clients=[];
 try{
  const a=client("Sniper","range"),b=client("Opponent","range");clients.push(a,b);
  a.run("chooseWeapon(SNIPER)");a.elem("netCreate").onclick();
  await until(()=>a.run("online()"),"host");
  b.elem("netCode").value=a.run("net.room");b.elem("netJoin").onclick();
  await until(()=>b.run("online()")&&a.run("net.peers.size===1"),"join");
  a.run("play();swapping=cooldown=0");b.run("play()");
  await until(()=>b.run("[...net.peers.values()][0].weapon===SNIPER&&[...net.peers.values()][0].ready")&&a.run("[...net.peers.values()][0].ready"),"sniper equipped on remote");
  a.run("aimHeld=true;syncScope()");
  await until(()=>a.run("scopeState.serverStart!==null"),"server acknowledged scope");
  await sleep(300);assert(a.run("scopeCharge()>0&&scopeCharge()<.3"));
  a.run("aimHeld=false;syncScope();aimHeld=true;syncScope()");
  await until(()=>a.run("scopeState.serverStart!==null"),"new scope acknowledged");
  assert(a.run("scopeCharge()<.2"));
  await until(()=>a.run("scopeCharge()===1")&&b.run("protectionLeft()===0"),"full charge and unprotected opponent");
  a.run("tickPeers(1/60);const opp=pvpTargets()[0];const q=mix(opp.nodes[0],opp.nodes[1],.10),d=sub(q,eye());player.yaw=Math.atan2(d[0],-d[2]);player.pitch=Math.atan2(d[1],Math.hypot(d[0],d[2]));const originalRandom=Math.random;Math.random=()=>.5;fire();Math.random=originalRandom;");
  await until(()=>b.run("player.body.hp===20")&&a.run("pvp.kills===0"),"fully charged torso shot is not lethal");
  assert(a.run("scopeCharge()<.25&&inventory[SNIPER].ammo===4"));
  await until(()=>a.run("scopeCharge()===1"),"recharged sniper");
  a.run("tickPeers(1/60);const head=opp.nodes[3],hd=sub(head,eye());player.yaw=Math.atan2(hd[0],-hd[2]);player.pitch=Math.atan2(hd[1],Math.hypot(hd[0],hd[2]));attackLock=false;cooldown=0;Math.random=()=>.5;fire();Math.random=originalRandom;");
  await until(()=>b.run("player.body.hp===0")&&a.run("pvp.kills===1"),"fully charged headshot across range");
  assert(a.run("scopeCharge()<.25&&inventory[SNIPER].ammo===3"));
  b.run("render()");a.run("aimHeld=false;syncScope();pause();chooseWeapon(MINIGUN);play();swapping=cooldown=0;");
  await until(()=>b.run("[...net.peers.values()][0].weapon===MINIGUN"),"minigun equipped on remote");
  b.run("render()");
  assert(b.draws()>0);
  await until(()=>b.run("pvp.life===2&&player.body.hp===100"),"respawn after sniper");
  await until(()=>b.run("protectionLeft()===0"),"shield expiry");
  // Real server validates minigun hit damage on a fresh opponent.
  a.run("tickPeers(1/60);const target=pvpTargets()[0];const point=target.nodes[0];pvpSend('gun',MINIGUN,eye(),norm(sub(point,eye())),[{id:target.remoteId,life:target.life,groups:[{seg:0,pellets:1,left:0,pos:point}]}])");
  await until(()=>b.run("player.body.hp<100"),"minigun damage");
  assert(b.run("player.body.hp===95"));
  // Sustained fire with real timing: game still connected, server receives shot state.
  a.run("player.pitch=1.35;fireHeld=true;attackLock=false;cooldown=0");
  const start=Date.now();
  for(let i=0;i<100;i++){a.run("for(let j=0;j<4;j++)update(1/120)");await sleep(Math.max(0,start+(i+1)*1000/30-Date.now()))}
  a.run("fireHeld=false");
  assert(a.run("online()&&inventory[MINIGUN].ammo<125")&&b.run("online()"),"high sustained fire does not trip server limit");
  console.log("Passed actual WebSocket room sniper charge/reset, long-range lethal hit, respawn, both remote weapon models, minigun damage and sustained high-rate fire.");
 }finally{for(const c of clients)if(c.run("net.phase!=='offline'"))c.leave()}
})().catch(e=>{console.error(e);process.exitCode=1});
