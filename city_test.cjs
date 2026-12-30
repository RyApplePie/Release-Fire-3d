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




const c=client("City validation","city"),run=c.run;
const k=.9,setup=(x,z,y)=>run(`player.x=${x*k};player.z=${z*k};player.y=${y};player.vy=0;player.body=newBody();resetCrouch()`);
const walk=(dx,dz,n)=>run(`for(let i=0;i<${n};i++){movePlayer(${dx*k},${dz*k});updateVertical(1/120,false)}`);
const fall=()=>run("for(let i=0;i<180;i++)updateVertical(1/120,false)");
const pos=()=>JSON.parse(run("JSON.stringify([player.x,player.y-EYE_HEIGHT,player.z])")).map((v,i)=>i===1?v:v/k);
function near(v,w,label){assert(Math.abs(v-w)<.015,label+": expected "+w+" got "+v)}
for(const [x,z] of [[-41,-27],[20,-27],[-27,7],[16,9]]){
 setup(x+.75,z+2.65,4.95);walk(.025,0,480);
 console.log("Upper stairs",x,z,pos());near(pos()[1],6.3,"upper floor");
 assert(run("!playerCollision(player.x,player.z,player.y)&&isGrounded()"));
 walk(-.025,0,480);fall();near(pos()[1],3.3,"lower floor");
}
setup(41.6,25,4.95);walk(-.025,0,500);fall();console.log("Main basement",pos());near(pos()[1],0,"main basement");
walk(0,.025,40);walk(-.025,0,2860);fall();console.log("Tunnel to annex",pos());near(pos()[1],3.3,"annex ascent");assert(pos()[0]<-40);
setup(-40.6,26,4.95);walk(.025,0,500);fall();near(pos()[1],0,"annex descent");walk(.025,0,2300);console.log("Tunnel to main",pos());assert(pos()[0]>27); 
// Enter from street and shoot through a second-floor window, jump to street.
setup(-25.5,-10,4.95);walk(0,-.025,180);assert(pos()[2]<-13,"apartment entry");
setup(-32.7,-13,7.95);assert(run("raycast(V(-29.43,7.95,-11.7),V(0,0,1),true).dist>5"),"open window");
run("updateVertical(1/120,true)");walk(0,.025,180);fall();console.log("window exit",pos());near(pos()[1],3.3,"window drops to street");assert(pos()[2]>-12);
for(const [x,y,z] of JSON.parse(run("JSON.stringify(POWER_PADS.city)"))){
 assert(run(`!playerCollision(${x},${z},${y}+EYE_HEIGHT,false)&&Math.abs(supportHeight(${x},${z},${y}+.02)-${y})<.01`),"invalid pickup "+[x,y,z]);
}
assert(run("dropletCollision(V(-4.5,2,23.4),V(-4.5,-.4,23.4)).point[1]===0"),"basement blood");
assert(run("dropletCollision(V(-4.5,4,23.4),V(-4.5,2,23.4)).point[1]>3.29"),"street blood");
assert(run("raycast(V(-4.5,1.65,23.4),V(0,1,0),true).dist<1.5"),"tunnel ceiling");
assert(run("(()=>{render();return staticBatches.some(b=>b.kind===14)&&staticBatches.some(b=>b.kind===16)})()"));
assert(run("(()=>{const v=cityRainVertices(V(-30,5,-16),3);if(!v.length)return false;for(let i=0;i<v.length;i+=6){const [x,y,z]=v.slice(i,i+3);if(y<3.3)return false;for(const [a,b,c,d,roof] of cityShelters)if(x>a&&x<b&&z>c&&z<d&&y<roof-.01)return false}return true})()"),"rain does not penetrate roof");
assert(run("maps.city.bounds.xmax===42.525&&maps.city.bounds.zmax===29.025"),"condensed bounds");
run("botNav=botBuildNav()");
for(const [a,b] of [[[-37,3.3,-18],[-27,6.3,-20]],[[-42.2,3.3,26],[-20,0,26]],[[-20,0,26],[25,0,26]],[[25,0,26],[42,3.3,25]]]){
 const r=run(`(()=>{const a=botNearest(...${JSON.stringify(a.map((v,i)=>i===1?v:v*k))}),b=botNearest(...${JSON.stringify(b.map((v,i)=>i===1?v:v*k))}),p=botPath(a,b);return {a:!!a,b:!!b,ok:!!b&&p.at(-1)===b,n:p.length}})()`);console.log("Bot route",a,b,r);assert(r.ok,"bot route");
}

assert(run(`decor.filter(p=>["#171e34","#202941","#ffd277","#80bce8"].includes(p.col)).every(p=>Math.abs(p.c[0])-p.s[0]/2>48.32*.9+2.0||Math.abs(p.c[2])-p.s[2]/2>33.32*.9+2.0)`),"all skyline towers and windows are clear of the arena");
assert(run(`playerCollision(31.5,13*.9,1.65,false) && !playerCollision(31.5,19.35,1.65,false) && !playerCollision(21.6,19.8,1.65,false)`),"removed basement space is solid, relocated pickup and main room are clear");
assert(run(`playerCollision(31.5,13*.9,1.65,false)&&!playerCollision(31.5,13*.9,4.95,false)`),"street-level main building remains playable");
const counts=JSON.parse(run(`JSON.stringify(cityShelters.map(([a,b,c,d])=>decor.filter(p=>p.col==="#edbd69"&&p.c[0]>=a-.2&&p.c[0]<=b+.2&&p.c[2]>=c-.2&&p.c[2]<=d+.2).length))`));
console.log("Visible playable-building window counts:",counts);
assert.deepStrictEqual(counts,[10,9,8,3,13],"each building retains approximately half its previous windows");

// Verify each authored facade/room opening has a clear approach prism, including wall end caps.
const plans=JSON.parse(run("JSON.stringify(cityInteriorPlans)"));
assert.strictEqual(plans.length,9);
for(const p of plans){
 assert(p.walls.length>=2,"rooms on floor "+p.building+"/"+p.floor);
 for(const o of p.openings)for(const w of p.walls){
  const a=o.rect,b=w,over=a[0]<b[1]-.001&&a[1]>b[0]+.001&&a[2]<b[3]-.001&&a[3]>b[2]+.001;
  assert(!over,"room wall intersects opening "+JSON.stringify({building:p.building,floor:p.floor,o,w}));
 }
 for(const o of p.openings)for(const f of p.furniture){
  const a=o.rect,b=f;assert(!(a[0]<b[1]-.001&&a[1]>b[0]+.001&&a[2]<b[3]-.001&&a[3]>b[2]+.001),"furniture intersects opening");
 }
}
console.log("Nine varied floor plans:",plans.reduce((n,p)=>n+p.walls.length,0),"wall segments,",plans.reduce((n,p)=>n+p.openings.length,0),"protected door/window approaches.");

console.log("City traversal, entrances, windows, tunnel, skyline clearance, reduced basement, power pads, surfaces and AI routes passed.");

