const fs=require('fs'),vm=require('vm'),assert=require('assert');
const html=fs.readFileSync('Release_Fire_3D_v0.27.html','utf8'),code=html.split('<script>\n')[1].split('\n</script>')[0];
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






const c=client("Pickup map","range"),r=c.run;
const padMap={};
for(const map of ["range","yard","crossfire"]){
 r(`selectMap("${map}");botNav=botBuildNav()`);
 const pads=r(`(()=>{const start=botNearest(player.x,player.y-EYE_HEIGHT,player.z),seen=new Set([start.id]),queue=[start];for(let i=0;i<queue.length;i++)for(const n of botNeighbors(queue[i]))if(!seen.has(n.id)){seen.add(n.id);queue.push(n)}
 const possible=queue.filter(n=>BOT_PADS[mapKey].every(p=>Math.hypot(p[0]-n.x,p[2]-n.z)>3.3)&&!playerCollision(n.x+.28,n.z,n.y+EYE_HEIGHT,false)&&!playerCollision(n.x-.28,n.z,n.y+EYE_HEIGHT,false)&&!playerCollision(n.x,n.z+.28,n.y+EYE_HEIGHT,false)&&!playerCollision(n.x,n.z-.28,n.y+EYE_HEIGHT,false));
 const result=[];while(result.length<48&&possible.length){let best=possible[0],score=-1;for(const n of possible){const d=result.length?Math.min(...result.map(p=>Math.hypot(n.x-p[0],n.z-p[2],(n.y-p[1])*1.4))):Math.hypot(n.x-player.x,n.z-player.z);if(d>score){score=d;best=n}}result.push([quant(best.x),quant(best.y),quant(best.z)]);possible.splice(possible.indexOf(best),1)}return result})()`);
 padMap[map]=pads;console.log(map,pads.length);
}
fs.writeFileSync("power_pads.json",JSON.stringify(padMap));
