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






(async()=>{const a=client("Bot host","range"),b=client("Peer","range");try{
 a.elem("offlineMode").value="bots";a.elem("botCount").value="3";a.elem("botDifficulty").value="normal";a.elem("offlineMode").onchange();
 assert(a.run("botMode()&&targets.length===3"));
 a.elem("netCreate").onclick();await until(()=>a.run("online()"),"host");
 assert(a.run("!botMode()&&targets.length===0"));assert(a.elem("offlineMode").disabled);
 b.elem("netCode").value=a.run("net.room");b.elem("netJoin").onclick();
 await until(()=>b.run("online()")&&a.run("net.peers.size===1"),"join");
 a.run("play()");b.run("play()");await until(()=>a.run("[...net.peers.values()][0].ready"),"peer ready");
 a.leave();await until(()=>a.run("!online()"),"leave");assert(a.run("botMode()&&targets.length===3"));assert(!a.elem("offlineMode").disabled);
 console.log("Bots stay offline; real multiplayer room and skirmish restoration passed.");
 }finally{a.leave();b.leave()}
})().catch(e=>{console.error(e);process.exitCode=1})
