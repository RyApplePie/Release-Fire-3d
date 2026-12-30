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
 let clients=[];
 try{
  const A=client('Alex','yard');clients.push(A);A.elem('netCreate').onclick();
  await until(()=>A.run("online()"),'create room');
  const room=A.run("net.room");
  assert(/^[A-Z2-9]{6}$/.test(room));assert(A.run("targets.length===0&&mapKey==='yard'&&player.z===16.5"));
  const B=client('Blair','range');clients.push(B);B.elem('netCode').value=room;B.elem('netJoin').onclick();
  await until(()=>B.run("online()")&&A.run("net.peers.size===1")&&B.run("net.peers.size===1"),'join room and roster');
  assert(B.run("mapKey==='yard'&&targets.length===0&&player.x===0&&player.z===-16.5"));
  assert.notEqual(A.run("net.id"),B.run("net.id"));
  assert(A.elem('mapChoice').disabled&&B.elem('reset').hidden);
  A.run("play()");B.run("play()");
  await until(()=>A.run("[...net.peers.values()][0].ready"),'both players enter');
  A.run("render()");assert(A.draws()>100&&A.run("net.tags.size===1"));
  const before=A.run("[...net.peers.values()][0].goal[2]");
  B.run("player.yaw=Math.PI;keys.KeyW=true");
  for(let i=0;i<20;i++){B.run("for(let j=0;j<4;j++)update(1/120)");await sleep(33)}
  B.run("keys={};switchSlot(1);swapping=0;cooldown=0");
  await until(()=>A.run("[...net.peers.values()][0].weapon===2"),'equipped weapon replicated');
  const after=A.run("[...net.peers.values()][0].goal[2]");
  assert(after>before+1,'movement replicated from real network');
  for(let i=0;i<15;i++){A.run("tickPeers(1/60)");await sleep(16)}
  assert(A.run("Math.abs([...net.peers.values()][0].pos[2]-[...net.peers.values()][0].goal[2])<.02"));
  A.run("render()");
  B.run("attackLock=false;fire()");await until(()=>A.run("[...net.peers.values()][0].shots>0"),'remote shot event');
  assert(A.run("player.body.hp===100"),'the deliberately missed shot causes no player damage');
  await until(()=>A.run("net.ping!==null"),'indicator round-trip time');
  const C=client('Casey','range');clients.push(C);C.elem('netCreate').onclick();
  await until(()=>C.run("online()"),'isolated second room');
  assert(C.run("mapKey==='range'&&net.peers.size===0"));
  assert.notEqual(C.run("net.room"),room);
  await sleep(150);assert(A.run("net.peers.size===1"));
  const D=client('Dana');clients.push(D);D.elem("netCode").value='ZZZZZZ';D.elem('netJoin').onclick();
  await until(()=>D.run("net.phase==='offline'"),'invalid room rejection');
  assert(/not found/i.test(D.elem('netStatus').textContent));
  // Invalid coordinate injection must not reach the other peer.
  const good=A.run("[...net.peers.values()][0].goal[0]");
  B.run('netSend({type:"state",seq:++net.seq,x:999,y:1.65,z:0,yaw:0,pitch:0,weapon:2,walk:0,aim:0,guard:0,move:"",phase:0,shots:0,ready:true,life:1})');
  await sleep(130);assert.equal(A.run("[...net.peers.values()][0].goal[0]"),good);
  B.leave();await until(()=>A.run("net.peers.size===0"),'disconnect propagation');
  assert(B.run("!online()&&targets.length===8&&menu"),'offline restored after leaving');
  A.leave();C.leave();await sleep(150);
  const health=await (await fetch('http://127.0.0.1:18765/health')).json();
  assert.equal(health.rooms,0,'empty rooms cleaned up');
  console.log("Passed real WebSocket connection between independent game clients, private room creation/join, map/spawn, roster, moving characters, interpolation, visible models, weapon changes, fire event, ping, isolated rooms, malformed state, invalid code, leave, offline restoration and cleanup.");
 }finally{for(const c of clients)if(c.run("net.phase!=='offline'"))c.leave()}
})().catch(e=>{console.error(e);process.exitCode=1});
