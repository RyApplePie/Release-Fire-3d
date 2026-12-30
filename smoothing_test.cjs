const fs=require('fs'),vm=require('vm'),assert=require('assert');

const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,description){
 let deadline=Date.now()+7500;
 while(Date.now()<deadline){if(fn())return;await sleep(30)}
 throw Error("Timed out: "+description);
}
function client(name,map='yard',file='Release_Fire_3D_v0.57.1.html'){
 const code=fs.readFileSync(file,'utf8').split('<script>\n')[1].split('\n</script>')[0];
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

// Controlled comparison: constant 4m/s movement and the same network jitter pattern.
const make=(t,x,yaw=0,walk=1)=>({id:'remote',name:'Remote',x,y:1.65,z:0,yaw,pitch:0,weapon:0,walk,aim:0,guard:0,move:'',phase:0,shots:0,ready:true,t});
function simulate(A,hz,jitter){
 A.run('net.phase="connected";net.id="local";net.peers.clear();net.clock=newNetClock()');
 const speed=4,step=1000/hz,frame=1000/60,duration=8000;
 let packets=[],lastDelivery=0;
 for(let i=0;i<duration/step;i++){
  let t=i*step,delivery=Math.max(lastDelivery+1,t+31+jitter[i%jitter.length]);
  lastDelivery=delivery;packets.push({t,delivery,x:speed*t/1000});
 }
 let oi=0,prev=0,lag=[],err=[];
 for(let t=0;t<duration;t+=frame){
  while(oi<packets.length&&packets[oi].delivery<=t){
   let p=packets[oi++];A.run('netSnapshot('+JSON.stringify([make(p.t,p.x)])+','+p.t+','+p.delivery+')');
  }
  if(!oi)continue;
  A.run('tickPeers('+frame/1000+','+t+')');
  const pos=A.run('[...net.peers.values()][0].pos[0]');
  if(t>1000&&t<7000){lag.push(t-pos/speed*1000);err.push(Math.abs((pos-prev)/(frame/1000)-speed))}
  prev=pos;
 }
 const avg=a=>a.reduce((v,x)=>v+x,0)/a.length;
 return {delay:avg(lag),error:avg(err)};
}
const oldPath=fs.existsSync("Release_Fire_3D_v0.10.html")?"Release_Fire_3D_v0.10.html":"../rf-v10/Release_Fire_3D_v0.10.html";
const old=client("old","yard",oldPath),modern=client("new");
for(const [label,jitter] of [["stable",[0,2,1,4,2,0]],["variable",[0,15,5,27,2,12,30,6,17,0,23,9]]]){
 const a=simulate(old,30,jitter),b=simulate(modern,50,jitter);
 console.log(label+": v0.10 "+a.delay.toFixed(1)+"ms, error "+a.error.toFixed(3)+" m/s; v0.23 "+b.delay.toFixed(1)+"ms, error "+b.error.toFixed(3)+" m/s");
 assert(b.delay<a.delay-7,"reduces apparent movement delay");
 assert(b.error<.18,"movement stays smooth under jitter");
}
modern.run('net.peers.clear();net.clock=newNetClock()');
for(const p of [make(0,0,Math.PI-.1),make(40,.16,-Math.PI+.1)])modern.run('netSnapshot('+JSON.stringify([p])+','+p.t+','+(p.t+30)+')');
assert(modern.run('Math.abs(Math.abs(samplePeer([...net.peers.values()][0],20).yaw)-Math.PI)<.001'));
assert(modern.run('Math.abs(samplePeer([...net.peers.values()][0],10000).pos[0]-.32)<.001'),'40ms extrapolation cap');
const stop=make(80,.16,-Math.PI+.1,0);
modern.run('netSnapshot('+JSON.stringify([stop])+',80,110)');
assert(modern.run('Math.abs(samplePeer([...net.peers.values()][0],10000).pos[0]-.16)<.001'),'holds on stop');
assert(modern.run('net.phase="offline";play(); $("adaptiveGraphics").checked=true; for(let i=0;i<120;i++)adaptGraphics(1/30);graphics.scale<1'),'adaptive graphics lowers resolution under low fps');
assert(modern.run('$("adaptiveGraphics").checked=false;adaptGraphics(1/30);graphics.scale===1'),'manual graphics override restores full resolution');
assert(modern.run('sphereVisible(frustumPlanes(perspective(Math.PI/2,1,.035,100)),0,0,-5,1)&&!sphereVisible(frustumPlanes(perspective(Math.PI/2,1,.035,100)),0,0,10,1)'),'frustum culling');
console.log('Passed yaw wrapping, bounded extrapolation, stopping, adaptive graphics, and conservative frustum culling.');
