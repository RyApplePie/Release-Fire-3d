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
 const a=client("Runner","range"),b=client("Observer","range");clients.push(a,b);
 a.elem("netCreate").onclick();await until(()=>a.run("online()"),"host");
 b.elem("netCode").value=a.run("net.room");b.elem("netJoin").onclick();await until(()=>b.run("online()")&&a.run("net.peers.size===1"),"join");
 a.run("play()");b.run("play()");await until(()=>a.run("[...net.peers.values()][0].ready")&&b.run("[...net.peers.values()][0].ready"),"ready");
 b.run("const remote=[...net.peers.values()][0];");
 const step=async(n,commands)=>{a.run("keys="+JSON.stringify(commands));for(let i=0;i<n;i++){a.run("for(let j=0;j<3;j++)update(1/120)");await sleep(25);b.run("tickPeers(.025,performance.now())")}};
 await step(38,{KeyW:true,ShiftLeft:true});
 console.log("remote sprint",b.run("remote.loco.speed"),b.run("remote.loco.run"));
 assert(b.run("remote.loco.speed>4&&remote.loco.run>.35"),"network movement drives sprint");
 const moved=b.run("remote.loco.phase");
 await step(20,{KeyW:true,ShiftLeft:true});
 assert(b.run("remote.loco.phase")!==moved,"phase advances");
 await step(30,{});
 assert(b.run("remote.loco.speed<.15&&remote.loco.move<.10"),"returns to idle");
 // Observe crouching in motion, then a jump on an unobstructed part of the range.
 await step(25,{ControlLeft:true,KeyD:true});
 assert(b.run("remote.visCrouch&&remote.loco.run<.1&&peerPose(remote).nodes[3][1]<remote.pos[1]+.05"));
 await step(22,{});
 // Jump in place at the current valid location by using actual controller input.
 await step(17,{Space:true});const air=b.run("remote.loco.air");
 assert(air>.2,"remote observes airborne blend");
 await step(65,{});
 assert(b.run("remote.loco.air<.07&&remote.loco.grounded"),"remote lands and settles");
 assert(b.run("pvpTargets()[0].nodes.every((p,i)=>len(sub(p,peerPose(remote).nodes[i]))<.000001)"),"animation and hitboxes share pose");
 console.log("Passed two-client sprint, idle, crouch, jump, landing and matching hitboxes without protocol changes.");
}finally{clients.forEach(c=>c.leave());}
})().catch(e=>{console.error(e);process.exitCode=1});
