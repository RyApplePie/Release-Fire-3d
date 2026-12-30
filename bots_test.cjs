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





const c=client("Bot test","range"),run=c.run;
assert(run("targets.length===8&&!botMode()"));
c.elem("offlineMode").value="bots";c.elem("botCount").value="3";c.elem("botDifficulty").value="normal";c.elem("offlineMode").onchange();
assert(run("botMode()&&targets.length===3&&targets.every(t=>t.bot&&!t.dead)"));
console.log("Navigation graph",run("botNav.nodes.length"));
assert(run("targets.every(t=>!playerCollision(t.x,t.z,t.floor+EYE_HEIGHT,false))"));
run("menu=false;botSpawnShield=0");
const before=run("JSON.stringify(targets.map(t=>[t.x,t.z]))");
let start=Date.now();run("for(let i=0;i<240;i++){botWorld(1/120);physics(1/120,i/120)}");
assert.notEqual(run("JSON.stringify(targets.map(t=>[t.x,t.z]))"),before);
console.log("2 seconds simulation in",Date.now()-start,"ms");
run("targets=targets.slice(0,1);player.x=0;player.z=4;player.y=1.65;targets[0]=botMake(1,[0,1.65,0,Math.PI]);botSpawnShield=0;targets[0].weapon=0;targets[0].visible=true;targets[0].seen=1;targets[0].think=20;");
run("for(let i=0;i<240;i++){botWorld(1/120);physics(1/120,i/120)}");
assert(run("player.body.hp<100"),"bot deals actual damage");
run("player.body=newBody();player.hp=100;prop(V(0,1.5,2),V(3,3,.5),'#555',0,true);buildPlayerCollisionGrid();targets[0].cooldown=0;botFire(targets[0])");
assert(run("player.body.hp===100"),"cover blocks bot fire");
run("selectMap('range');menu=false;targets[0].body.hp=0;die(targets[0],0,V(1,0,0),.1);targets[0].respawn=.01;botWorld(.02)");
assert(run("kills===1&&!targets[0].dead&&pvp.corpses.length===1"),"bot respawn and corpse");
run("player.body.hp=0;player.hp=0;botPlayerDown(targets[0],V(0,0,1));botWorld(3.01)");
assert(run("player.body.hp===100&&botDeaths===1&&botSpawnShield>0&&!pvp.deathCamera"),"player death and respawn");
for(const map of ["yard","crossfire"]){
 run(`selectMap("${map}");menu=false`);assert(run("targets.length===3&&botNav.map===mapKey"));
 let t=Date.now();run("for(let i=0;i<120;i++){botWorld(1/120);physics(1/120,i/120)}");
 assert(run("targets.every(t=>!playerCollision(t.x,t.z,t.floor+EYE_HEIGHT,false))"));
 console.log(map,"nav nodes",run("botNav.nodes.length"),"1 sec simulation",Date.now()-t,"ms");
}
assert(run("(()=>{const a=botNearest(11.5,2.1,0),b=botNearest(0,4.5,0),path=botPath(a,b);return path.at(-1)===b&&path.some(n=>n.y>4)})()"),"bunker roof route");
assert(run("(()=>{const a=botNearest(-13,2.1,6),b=botNearest(-13,0,11),path=botPath(a,b);return path.at(-1)===b&&path.some(n=>n.y===0)})()"),"trench descent route");
c.elem("offlineMode").value="practice";c.elem("offlineMode").onchange();
assert(run("!botMode()&&targets.length===8&&targets.every(t=>!t.bot)"));
console.log("Passed selectable skirmish, navigation, enemy fire, cover, death/respawn, practice restoration.");
