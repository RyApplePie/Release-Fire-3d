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






const c=client("Gore test","range"),r=c.run;
const out=r(`(()=>{
 const nodes=poseBase.map(n=>add(n,V(0,0,4))),t={nodes,marks:[],detached:new Set(),body:newBody(),dead:false};
 const g={seg:0,damage:28,pellets:1,pos:add(nodes[1],V(.24,-.20,0)),dir:V(1,0,0)};
 goreHit(t,nodes,[g],"gun",0);
 const mark=t.marks[0],first=woundFrame(nodes,mark.seg,mark.axial,mark.u,mark.v);
 const shifted=nodes.map(n=>add(n,V(3,.5,-1))),after=woundFrame(shifted,mark.seg,mark.axial,mark.u,mark.v);
 const follows=len(sub(sub(after.point,first.point),V(3,.5,-1)))<1e-6;
 const initialParticles=particles.length,initialBleed=mark.bleed;
 for(let i=0;i<60;i++)bleedWounds(t,1/120,()=>nodes);
 const bleeding=mark.bleed<initialBleed&&particles.length>initialParticles;
 const bruise={nodes,marks:[],detached:new Set()};goreHit(bruise,nodes,[g],"melee",4);const melee=bruise.marks[0].bruise&&bruise.marks[0].bleed===0;
 const preserved=copyWounds(t.marks);t.marks[0].size=.09;const independent=preserved[0].size!==t.marks[0].size;
 clearStains();const poolBody={};
 for(let i=0;i<600;i++)poolStep(poolBody,1/120,V(0,.22,4),1);
 const pool=poolBody.gorePool,pooled=pool.r>.25&&decals.filter(x=>x.kind==="pool").length===1;
 const oldHandle=pool.handle;
 clearStains();const stale=addStain(V(0,0,4),V(0,1,0),.10,poolColor,null,true,{handle:oldHandle,kind:"pool"});
 const invalidated=stale.serial!==oldHandle.serial&&decals.length===1;
 stainDrop({r:.04,vel:V(4,-4,0)},{point:V(0,0,4),normal:V(0,1,0)});
 ballisticMark(V(0,0,4),V(0,1,0),false);
 const stainKinds=decals.some(x=>x.kind==="splat")&&decals.some(x=>x.kind==="bullet")&&decals.some(x=>x.kind==="impact-rim");
 const body={nodes,marks:preserved,detached:new Set([5]),body:newBody()};drawWounds(body);drawStumps(body);
 for(let i=0;i<50;i++)spray(V(0,1,4),V(1,0,0),60,true);
 const cap=particles.length===MAX_DROPLETS;renderBloodParticles();renderStains();
 $("effects").checked=false;const saved=particles.length;goreHit(t,nodes,[g],"gun",0);const toggled=particles.length===saved;$("effects").checked=true;
 resetTargets();const reset=particles.length===0&&decals.length===0;
 return {follows,bleeding,melee,independent,pooled,invalidated,stainKinds,cap,toggled,reset,poolR:pool.r};
})()`);
console.log(out);for(const key of Object.keys(out).filter(k=>k!=="poolR"))assert(out[key],key);
console.log("Passed pose-local wound marks, continuing bleeding, bruises, retained marks, expanding pooled blood, pooled slot reuse/reset, directional splats, bullet impact layers and particle caps.");
