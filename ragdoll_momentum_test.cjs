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



const c=client("Ragdoll physics");
const run=c.run;
const out=run(`(()=>{
 const dt=1/120,velocity=(p,o)=>mul(sub(p,o),1/dt),avg=a=>a.reduce((s,p)=>add(s,p),V()).map(x=>x/a.length);
 selectMap("yard");
 const chunk={n:[V(-12,12,-7),V(-12,12.35,-7)],o:[V(-12-5*dt,12,-7),V(-12-5*dt,12.35,-7)],d:.35,s:{r:.1},life:25};
 const airStart=avg(chunk.n);
 for(let i=0;i<120;i++)stepLimb(chunk,dt);
 const airVelocity=avg(chunk.n.map((p,i)=>velocity(p,chunk.o[i])));
 const airDX=avg(chunk.n)[0]-airStart[0];
 // A body launched high enough to remain in flight after the previous 4 s freeze.
 const high={nodes:poseBase.map(q=>add(q,V(-14,32,-6))),old:poseBase.map(q=>add(q,V(-14-2*dt,32-25*dt,-6))),life:18,dead:true,detached:new Set()};
 net.phase="connected";pvp.corpses=[high];
 for(let i=0;i<490;i++)pvpPhysics(dt);
 const before=avg(high.nodes);
 for(let i=0;i<30;i++)pvpPhysics(dt);
 const after=avg(high.nodes);
 net.phase="offline";pvp.corpses=[];
 // Yard terrace tops and hedge tops now act as solid supports rather than
 // stopping only against the abstract terrain floor.
 const hedge={n:[V(10.3,4.5,13.3),V(10.65,4.5,13.3)],o:[V(10.3,4.5,13.3),V(10.65,4.5,13.3)],d:.35,s:{r:.1}};
 for(let i=0;i<720;i++)stepLimb(hedge,dt);
 const hedgeY=Math.min(...hedge.n.map(p=>p[1]));
 // Landing on a crate and remaining on it with no falling through.
 selectMap("range");
 const crate={n:[V(-9.1,2.4,-9),V(-8.75,2.4,-9)],o:[V(-9.1,2.4,-9),V(-8.75,2.4,-9)],d:.35,s:{r:.1},life:25};
 for(let i=0;i<720;i++)stepLimb(crate,dt);
 const crateY=Math.min(...crate.n.map(p=>p[1]));
 const crateSpeed=Math.max(...crate.n.map((p,i)=>len(velocity(p,crate.o[i]))));
 // Fast horizontal impact with a range crate should be blocked, not pass through.
 const hit={n:[V(-10.7,.6,-9),V(-10.7,.95,-9)],o:[V(-11.45,.6,-9),V(-11.45,.95,-9)],d:.35,s:{r:.1},life:25};
 stepLimb(hit,dt);
 const hitVX=avg(hit.n.map((p,i)=>velocity(p,hit.o[i])))[0];
 // Natural friction stops a moving limb upon contact with the floor.
 const floor={n:[V(0,.1,5),V(.35,.1,5)],o:[V(-3*dt,.1,5),V(.35-3*dt,.1,5)],d:.35,s:{r:.1},life:25};
 for(let i=0;i<720;i++)stepLimb(floor,dt);
 const floorSpeed=Math.max(...floor.n.map((p,i)=>len(velocity(p,floor.o[i]))));
 const floorSleep=floor.sleeping;
 // A later impulse wakes a sleeping limb.
 floor.o[0][0]-=.06;floor.o[1][0]-=.06;
 stepLimb(floor,dt);
 const wake=!floor.sleeping&&Math.abs(velocity(floor.n[0],floor.o[0])[0])>.5;
 // A full body dropped with lateral velocity settles naturally.
 const body={nodes:poseBase.map(q=>add(q,V(0,1.8,4))),old:poseBase.map(q=>add(q,V(-3*dt,1.8,4))),dead:true,detached:new Set()};
 const bodyStart=avg(body.nodes);
 for(let i=0;i<120;i++)stepCorpse(body,dt);
 const ragDX=avg(body.nodes)[0]-bodyStart[0];
 for(let i=0;i<1080;i++)stepCorpse(body,dt);
 const ragSpeed=Math.max(...body.nodes.map((p,i)=>len(velocity(p,body.old[i]))));
 const ragSleep=body.sleeping;
 return {hedgeY,airVelocity,airDX,flyAfter4:after[0]-before[0],flyHeight:after[1],crateY,crateSpeed,crateSleep:crate.sleeping,hitVX,hitX:avg(hit.n)[0],floorSpeed,floorSleep,wake,ragDX,ragSpeed,ragSleep,bodyHeight:avg(body.nodes)[1],ragRestTime:body.restTime}
})()`);
console.log(JSON.stringify(out,null,2));
assert(out.airDX>4.7&&out.airVelocity[0]>4.6,"limb preserves horizontal velocity in flight");
assert(out.airVelocity[1]<-9,"gravity acts throughout flight");
assert(out.flyAfter4>.35&&out.flyHeight>10,"online body moves after four seconds when still airborne");
assert(out.hedgeY>=2.449&&out.hedgeY<2.46,"hedge top catches limb");
assert(out.crateY>=1.599&&out.crateY<1.65&&out.crateSpeed<.12,"crate top catches limb");
assert(out.hitX<-10.49&&out.hitVX<.5,"fast side collision blocks limb");
assert(out.floorSpeed<.12&&out.floorSleep&&out.wake,"floor friction stops body, later impulse wakes it");
assert(out.ragDX>1.5&&out.ragSpeed<.15&&out.ragSleep&&out.bodyHeight<.65,"full body retains momentum and settles");
console.log("Passed sustained airborne momentum, gravity, online continued simulation, swept side impacts, object landing, frictional rest, and wake-on-impact.");
