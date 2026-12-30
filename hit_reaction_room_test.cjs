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
 const a=client("Attacker","range"),b=client("Victim","range");clients.push(a,b);
 a.elem("netCreate").onclick();await until(()=>a.run("online()"),"host");
 b.elem("netCode").value=a.run("net.room");b.elem("netJoin").onclick();await until(()=>b.run("online()")&&a.run("net.peers.size===1"),"join");
 a.run("play()");b.run("play()");await until(()=>a.run("[...net.peers.values()][0].ready")&&b.run("[...net.peers.values()][0].ready"),"ready");
 const shoot=(seg)=>a.run(`(()=>{let t=pvpTargets()[0],q=t.nodes[segments[${seg}].b];return pvpSend("gun",0,eye(),norm(sub(q,eye())),[{id:t.remoteId,life:t.life,groups:[{seg:${seg},pellets:1,left:0,pos:q}]}])})()`);
 await until(()=>b.run("protectionLeft()>0"),"spawn protection");
 shoot(8);await sleep(180);
 assert(a.run("!([...net.peers.values()][0].reaction)")&&b.run("!player.reaction&&player.body.hp===100"),"protected hits cannot trigger a flinch");
 await sleep(3100);
 shoot(8);await until(()=>b.run("player.body.hp<100&&!!player.reaction")&&a.run("!![...net.peers.values()][0].reaction"),"confirmed hit reaction on both clients");
 a.run("const remote=[...net.peers.values()][0],before=peerPose(remote).nodes.map(p=>p.slice());for(let i=0;i<9;i++)hitStep(remote,1/120);const after=peerPose(remote).nodes;");
 b.run("for(let i=0;i<9;i++)hitStep(player,1/120);");
 assert(a.run("len(sub(after[9],before[9]))>.02")&&b.run("len(hitViewOffset())>.005"),"third-person and first-person movement");
 assert(a.run("pvpTargets()[0].nodes.every((p,i)=>len(sub(p,after[i]))<.000001)"),"hitboxes follow rendered pose");
 a.run("for(let i=0;i<180;i++)hitStep(remote,1/120)");b.run("for(let i=0;i<180;i++)hitStep(player,1/120)");
 assert(a.run("!remote.reaction")&&b.run("!player.reaction"));
 console.log("Passed real room confirmed hit sync, spawn protection, regional flinch, shared rendered hitboxes and recovery.");
}finally{clients.forEach(c=>c.leave());}
})().catch(e=>{console.error(e);process.exitCode=1});
