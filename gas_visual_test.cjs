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




const c=client("Gas performance","city"),r=c.run;
r("play();player.x=1;player.z=1;player.y=4.95;player.yaw=0;player.pitch=0;gasExposure=gasPhase=0;utilityZones=[]");
const before=c.draws();r("render()");const normal=c.draws()-before;
r("makeUtilityZone(GAS,V(1,3.355,1),123,'local',true,4);for(let i=0;i<9;i++)updateUtilities(1/120)");
assert(r("gasInside&&gasExposure>0"));
const insideBefore=c.draws();r("render()");const inside=c.draws()-insideBefore;
assert(inside<normal*.35,"inside gas skips occluded world");
assert(r("canvas.width===Math.round(innerWidth*.48)&&!canvas.style.filter"));
r("player.x=7;for(let i=0;i<12;i++)updateUtilities(1/120);render()");
assert(r("!gasInside&&gasExposure>0&&gasQuality&&canvas.width===Math.round(innerWidth*.48)&&!canvas.style.filter"));
r("for(let i=0;i<260;i++)updateUtilities(1/120);render()");
assert(r("gasExposure===0&&!gasQuality&&canvas.width===innerWidth"));
r("utilityZones=[];makeUtilityZone(GAS,V(0,3.355,-2),124,'local',true,4);makeUtilityZone(MEDICAL,V(5,3.355,2),125,'local',true,1);const med=utilityZones[1];const vertices=medicalParticleVertices(med)");
assert(r("vertices.length>0&&vertices.length<=24*8*3*6&&vertices.every(Number.isFinite)"));
assert(r("G.gasPuff.n<G.sphere.n*.34"));
r("const oldRay=raycast;let rayCalls=0;raycast=(...a)=>{rayCalls++;return oldRay(...a)};for(let i=0;i<100;i++)drawUtilities(V(5,5,4));raycast=oldRay");
assert(r("rayCalls===0"),"utility rendering does not scan the map by raycast");
console.log({normalDraws:normal,insideGasDraws:inside,medicalVertices:r("vertices.length/6"),gasMeshVertices:r("G.gasPuff.n"),fullSphereVertices:r("G.sphere.n")});
