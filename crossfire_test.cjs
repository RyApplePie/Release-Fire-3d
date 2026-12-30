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



const c=client("Collision validation");
const run=c.run;
const setup=(map,x,z,y)=>run(`selectMap("${map}");player.x=${x};player.z=${z};player.y=${y};player.vy=0;player.body=newBody()`);
const fall=(frames=180)=>run(`for(let i=0;i<${frames};i++)updateVertical(1/120,false)`);
const walk=(dx,dz,frames)=>run(`for(let i=0;i<${frames};i++){movePlayer(${dx},${dz});updateVertical(1/120,false)}`);
const feet=()=>run("player.y-EYE_HEIGHT");
const approx=(v,w,label)=>assert(Math.abs(v-w)<.004,label+": expected "+w+" got "+v);
const landed=(map,x,z,top)=>{setup(map,x,z,top+1.65+.65);fall();approx(feet(),top,map+" landing");assert(run("isGrounded()&&!playerCollision(player.x,player.z,player.y)"),"standing on solid surface without overlap")};

// Check trench descent, bridge crossing and passage under the bridge.
setup("crossfire",-13,6,3.75);walk(0,.025,200);fall();approx(feet(),0,"descend into trench");assert(run("player.z>10"));
setup("crossfire",0,6,3.75);walk(0,.025,400);approx(feet(),2.1,"walk over bridge");assert(run("player.z>14.5"));
setup("crossfire",-2.8,11,1.65);walk(.025,0,230);approx(feet(),0,"walk beneath bridge");assert(run("player.x>2.7"));
setup("crossfire",26,11,1.65);walk(.025,0,280);approx(feet(),2.1,"trench end stairs");assert(run("player.x>32.5"));
setup("crossfire",5.4,9.15,1.65);walk(.025,0,270);approx(feet(),2.1,"inner bank stairs");walk(0,-.025,100);approx(feet(),2.1,"exit onto inner bank");assert(run("player.z<7"));
setup("crossfire",11.5,0,3.75);walk(-.025,0,340);approx(feet(),4.5,"bunker stairs and roof");assert(run("player.x<3.5&&!playerCollision(player.x,player.z,player.y)"));
walk(-.025,0,620);approx(feet(),2.1,"bunker opposite stairs");assert(run("player.x<-10"));
setup("crossfire",-20,2.5,3.0);fall();approx(feet(),1.35,"shell crater floor");walk(.025,0,150);approx(feet(),2.1,"walk out of shell crater");
// Every straight lane across the middle, both outer banks and the trenches is blocked at representative eye-height sightlines.
for(const z of [-20,-18,-16,-13,-12,-11,-10,-9,-5,-3,0,3,5,9,10,11,12,13,16,18,20]){
 const y=Math.abs(z)>8&&Math.abs(z)<14?1.65:3.75;
 assert(run(`raycast(V(-32.5,${y},${z}),V(1,0,0),true).dist<63`),"unbroken horizontal sightline at z="+z);
}
assert(run("dropletCollision(V(2.5,1,11),V(2.5,-.5,11)).point[1]===0"),"trench floor receives droplets");
assert(run("dropletCollision(V(0,3,11),V(0,1,11)).point[1]>2"),"bridge receives droplets");
assert(run("(()=>{let p=V(2.5,.01,11);collisionPoint(p,[],.12);return p[1]>=.12})()"),"ragdoll floor");
assert(run("(()=>{render();return staticBatches.length>0})()"),"draw map");
for(const [x,z] of JSON.parse(run("JSON.stringify(spots)"))){
 assert(run(`!playerCollision(${x},${z},groundHeight(${x},${z})+EYE_HEIGHT)`),"practice target in solid "+x+","+z);
}
console.log("Crossfire traversal, trench stairs, bridges, bunker roof, line-of-sight, blood surface and ragdoll tests passed.");
