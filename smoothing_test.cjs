const fs=require('fs'),vm=require('vm'),assert=require('assert');
const html=fs.readFileSync('Release_Fire_3D_v0.10.html','utf8'),code=html.split('<script>\n')[1].split('\n</script>')[0];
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

// Use the exact shipped client with synthetic jitter and TCP-ordered arrivals.
const A=client('Jitter test');
A.run('net.phase="connected"; net.id="local"; net.clock=newNetClock()');
const speed=4, step=1000/30, frame=1000/60, duration=8000;
const jitter=[0,15,5,27,2,12,30,6,17,0,23,9];
let packets=[],lastDelivery=0;
for(let i=0;i<duration/step;i++){
 let t=i*step,delivery=Math.max(lastDelivery+1,t+31+jitter[i%jitter.length]);
 lastDelivery=delivery;
 packets.push({t,delivery,x:speed*t/1000});
}
let oi=0,oldPos=0,oldGoal=0,oldPrev=0,newPrev=0,oldErrors=[],newErrors=[];
for(let t=0;t<duration;t+=frame){
 while(oi<packets.length&&packets[oi].delivery<=t){
  let p=packets[oi++];
  const peer={id:'remote',name:'Remote',x:p.x,y:1.65,z:0,yaw:0,pitch:0,weapon:0,walk:1,aim:0,guard:0,move:'',phase:0,shots:0,ready:true,t:p.t};
  A.run('netSnapshot('+JSON.stringify([peer])+','+p.t+','+p.delivery+')');
  oldGoal=p.x;
 }
 if(oi===0)continue;
 A.run('tickPeers('+frame/1000+','+t+')');
 const newPos=A.run('[...net.peers.values()][0].pos[0]');
 oldPos+=(oldGoal-oldPos)*(1-Math.exp(-frame/1000*15));
 if(t>1000&&t<7000){
  oldErrors.push(Math.abs((oldPos-oldPrev)/(frame/1000)-speed));
  newErrors.push(Math.abs((newPos-newPrev)/(frame/1000)-speed));
 }
 oldPrev=oldPos;newPrev=newPos;
}
const avg=a=>a.reduce((v,x)=>v+x,0)/a.length;
const old=avg(oldErrors),modern=avg(newErrors);
assert(modern<old*.6,'timestamped interpolation should reduce velocity variance under jitter');
console.log('Mean absolute apparent speed error: v0.9='+old.toFixed(3)+' m/s; v0.10='+modern.toFixed(3)+' m/s (synthetic jitter)');
A.run('net.peers.clear(); net.clock=newNetClock()');
const make=(t,x,yaw,walk=1)=>({id:'remote',name:'Remote',x,y:1.65,z:0,yaw,pitch:0,weapon:0,walk,aim:0,guard:0,move:'',phase:0,shots:0,ready:true,t});
for(const p of [make(0,0,Math.PI-.1),make(40,.16,-Math.PI+.1)])A.run('netSnapshot('+JSON.stringify([p])+','+p.t+','+(p.t+30)+')');
assert(A.run('Math.abs(Math.abs(samplePeer([...net.peers.values()][0],20).yaw)-Math.PI)<.001'),'yaw wraps along shortest path');
assert(A.run('Math.abs(samplePeer([...net.peers.values()][0],10000).pos[0]-.34)<.001'),'extrapolation capped at 45ms');
const stop=make(80,.16,-Math.PI+.1,0);
A.run('netSnapshot('+JSON.stringify([stop])+',80,110)');
assert(A.run('Math.abs(samplePeer([...net.peers.values()][0],10000).pos[0]-.16)<.001'),'holds on stop');
console.log('Passed shortest-path yaw, bounded extrapolation, and stopping.');
