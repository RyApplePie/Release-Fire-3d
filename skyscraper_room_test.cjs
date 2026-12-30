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
 const A=client("Sky host","skyscraper"),B=client("Sky peer","yard");
 let C;
 async function move(c,x,y,z){
  const start=JSON.parse(c.run("JSON.stringify([player.x,player.y,player.z])")),n=Math.max(1,Math.ceil(Math.hypot(x-start[0],z-start[2])/.50));
  for(let i=1;i<=n;i++){
   const p=start.map((a,j)=>a+([x,y,z][j]-a)*i/n);
   c.run(`[player.x,player.y,player.z]=${JSON.stringify(p)};player.vy=0;net.lastRelayTime=0;netTick()`);await sleep(34);
  }
  await sleep(180)
 }
 async function tickFor(ms){
  const until=Date.now()+ms;
  while(Date.now()<until){for(const c of [A,B])c.run("skyTick(1/60);updateVertical(1/60,false)");await sleep(16)}
 }
 try{
  A.elem('netCreate').onclick();await until(()=>A.run("online()"),"create");
  B.elem('netCode').value=A.run("net.room");B.elem('netJoin').onclick();await until(()=>B.run("online()")&&A.run("net.peers.size===1"),"join");
  for(const c of [A,B]){assert(c.run("mapKey==='skyscraper'&&pvp.spawnPoints.length===9&&powerPickups.length===3"));c.run("play()")}
  const near=JSON.parse(B.run('JSON.stringify([...skyProps.values()].filter(p=>p.type==="light"&&p.c[1]<3.6&&p.c[0]>-19).sort((a,b)=>len(sub(a.c,eye()))-len(sub(b.c,eye())))[0])'));
  await move(B,near.c[0],1.65,near.c[2]);
  const lightKey=JSON.stringify(near.id),shot='pvpSend("gun",0,eye(),V(0,1,0),[],{objects:[['+lightKey+',1]]})';
  B.run(shot);await sleep(170);B.run(shot);
  await until(()=>A.run('skyPropStates['+lightKey+']?.hp===0')&&B.run('skyPropStates['+lightKey+']?.hp===0'),"light destruction sync");
  const ext=JSON.parse(B.run('JSON.stringify([...skyProps.values()].filter(p=>p.type==="extinguisher"&&p.c[1]<3.6).sort((a,b)=>len(sub(a.c,eye()))-len(sub(b.c,eye())))[0])'));
  await move(B,ext.c[0]+.6,1.65,ext.c[2]);
  const extKey=JSON.stringify(ext.id);
  B.run('pvpSend("gun",0,eye(),norm(sub('+JSON.stringify(ext.c)+',eye())),[],{objects:[['+extKey+',1]]})');
  await until(()=>A.run('skyPropStates['+extKey+']?.hp===0&&skyClouds.length>0'),"extinguisher sync");
  const ch=JSON.parse(B.run('JSON.stringify([...skyProps.values()].filter(p=>p.type==="chair"&&p.c[1]<3.6).sort((a,b)=>len(sub(a.c,eye()))-len(sub(b.c,eye())))[0])'));
  await move(B,ch.c[0]+.5,1.65,ch.c[2]);const chKey=JSON.stringify(ch.id);
  B.run('netSend({type:"skyPush",id:'+chKey+',dir:V(-1,0,0),life:pvp.life})');
  await until(()=>A.run('!!skyPropStates['+chKey+']?.from')&&B.run('!!skyPropStates['+chKey+']?.from'),"chair position sync");
  console.log("Prop destruction, powder and chair motion synchronized.");
  // Player at the second-floor call panel; elevator arrives from the first floor.
  await move(A,14.95,5.25,-1.8);A.run("skyInteract()");
  await until(()=>B.run("skyState.to===1"),"call replication");await tickFor(2700);
  assert(A.run("Math.abs(skyLiftY-3.6)<.03")&&B.run("Math.abs(skyLiftY-3.6)<.03"));
  await move(A,18,5.25,-1.8);A.run("skyInteract()");await until(()=>B.run("skyState.to===2"),"ride replication");await tickFor(2750);
  assert(A.run("Math.abs(player.y-8.85)<.05"),"local carried ride");
  // Fire a real accepted rocket at the external door on the first floor.
  await move(B,14.7,1.65,-1.8);
  B.run("globalThis.gid=pvpSend('launch',ROCKET,V(14.7,1.65,-1.8),V(1,0,0))");await sleep(150);
  B.run("pvpSend('rocket',ROCKET,V(16.15,1.17,-1.8),V(1,0,0),[],{gid:globalThis.gid})");
  await until(()=>A.run("skyState.doors.includes(0)")&&B.run("skyState.doors.includes(0)"),"breach sync");
  // Glass is removed from both clients following accepted gun impact.
  await move(B,0,1.65,13.4);B.run("pvpSend('gun',0,V(0,1.65,13.4),V(0,0,1),[],{panes:['g0']})");
  await until(()=>A.run("skyState.windows.includes('g0')"),"pane sync");
  C=client("Late join","yard");C.elem('netCode').value=A.run("net.room");C.elem('netJoin').onclick();await until(()=>C.run("online()"),"late join");assert(C.run("skyState.doors.includes(0)&&skyState.windows.includes('g0')&&skyState.to===2"));assert(C.run("skyPropStates["+lightKey+"]?.hp===0&&skyPropStates["+extKey+"]?.hp===0&&!!skyPropStates["+chKey+"]?.from"),"late join props");C.leave();C=null;
  // Step into the empty lower shaft and confirm server-owned elimination and respawn.
  await move(B,18,1.65,-1.8);await tickFor(2800);
  console.log("Shaft state",B.run("JSON.stringify({y:player.y,hp:player.body.hp,lift:skyLiftY,doors:skyState.doors})"));
  await until(()=>B.run("player.body.hp===0")&&A.run("[...pvp.byId.values()].some(c=>c.deaths===1)"),"shaft death");
  await until(()=>B.run("player.body.hp===100&&pvp.life===2"),"respawn");
  console.log("Two-client lift call/ride, window break, door breach, late join, shaft death and respawn passed.");
 }finally{A.leave();B.leave();if(C)C.leave()}
})().catch(e=>{console.error(e);process.exitCode=1});
