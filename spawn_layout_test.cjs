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


const mapData=JSON.parse(require('child_process').execFileSync('python',['-c','import json;from server import MAPS;print(json.dumps(MAPS))'],{encoding:'utf8'}));
for(const [map,data] of Object.entries(mapData)){
 const c=client("Spawn validation",map);
 for(const p of data.spawns){
  assert(c.run(`(()=>{const [x,y,z,yaw]=${JSON.stringify(p)};return !playerCollision(x,z,y)&&Math.abs(groundHeight(x,z)+EYE_HEIGHT-y)<.001&&[[-.35,0],[.35,0],[0,-.35],[0,.35]].every(([dx,dz])=>!playerCollision(x+dx,z+dz,y))})()`),map+" invalid spawn "+p);
 }
 console.log(map+": all "+data.spawns.length+" spawn pads match walkable geometry with clearance.");
}
