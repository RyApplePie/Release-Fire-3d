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




const c=client("Grenade validation","range"),run=c.run;
function setup(x=0,z=2){
 run(`selectMap("range");player.x=15;player.y=1.65;player.z=8;healPlayer();resetTargets();`);
 run(`targets=targets.slice(0,1);targets[0].x=targets[0].atX=${x};targets[0].z=${z};targets[0].nodes=standing(targets[0],0);targets[0].old=targets[0].nodes.map(p=>p.slice());chunks=[];particles=[];blasts=[];`);
}
setup();
assert(run('blastGroups(targets[0].nodes,targets[0].detached,V(0,.075,2)).reduce((s,g)=>s+g.damage,0)>100'));
run('explodeGrenade(V(0,.075,2))');
assert(run('targets[0].dead&&targets[0].gibbed&&targets[0].detached.size===13&&chunks.length===13&&chunks.every(c=>c.bleed>0)'));
assert(run('chunks.some(c=>c.n[0][0]-c.o[0][0]>.02)&&chunks.some(c=>c.n[0][0]-c.o[0][0]<-.02)&&chunks.some(c=>c.n[0][2]-c.o[0][2]>.02)&&chunks.some(c=>c.n[0][2]-c.o[0][2]<-.02)'));
assert(run('blasts[0].radius===GRENADE_RADIUS&&GRENADE_RADIUS===8'));
run('physics(1/120,0)');
assert(run('chunks.every(c=>c.bleed>0&&c.bleed<3.5)'));
setup();run('explodeGrenade(V(4,.075,2))');assert(run('!targets[0].dead&&targets[0].body.hp<100'));
setup();run('targets[0].body.hp=40;targets[0].hp=40;explodeGrenade(V(4,.075,2))');assert(run('targets[0].dead&&!targets[0].gibbed'));
setup();assert(run('blastGroups(targets[0].nodes,targets[0].detached,V(7.5,.075,2)).length>0'));
assert(run('blastGroups(targets[0].nodes,targets[0].detached,V(9,.075,2)).length===0'));
setup();run('prop(V(2,1.5,2),V(.4,3,4),"#555",0,true)');assert(run('blastGroups(targets[0].nodes,targets[0].detached,V(4,.075,2)).length===0'));
setup();run('targets=[];player.x=0;player.z=2;explodeGrenade(V(0,.075,2))');assert(run('player.body.hp===0&&pvp.deathCamera.corpse.gibbed&&chunks.length===13'));
console.log("Grenade blast falloff, edge, cover, direct-hit lethality, distant regular death, radial dismemberment, continuing blood and self-death passed.");
