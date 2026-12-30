const fs=require('fs'),vm=require('vm'),assert=require('assert');
const html=fs.readFileSync('Release_Fire_3D_v0.54.html','utf8'),code=html.split('<script>\n')[1].split('\n</script>')[0];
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






const c=client("Arsenal","range"),run=c.run;
run("play();selectMap('range');menu=false;current=STARS;swapping=cooldown=0;attackLock=false;fire()");
assert(run("inventory[STARS].stock===57&&inventory[STARS].ammo===0&&starTrails.length===3"));
run("reload()");assert(run("reloading===0"));
run("current=DUAL;cooldown=0;attackLock=false;fire()");assert(run("inventory[DUAL].ammo===22"));
run("current=FLAME;cooldown=0;attackLock=false;fire()");assert(run("inventory[FLAME].ammo===99&&flamePuffs.length>0"));
run("cooldown=0;launchOil()");assert(run("inventory[FLAME].ammo===81&&specialProjectiles.some(x=>x.id===FLAME)"));
run("const t=targets[0];const p=t.nodes[0].slice();resolveArsenalProjectile({id:FLAME,v:V(0,0,-10),gid:101,owner:'local'},{pos:p,normal:V(0,1,0),target:t,seg:0})");
assert(run("arenaSlow(t)<1&&arenaBurn(t)&&arsenalZones.some(z=>z.id===FLAME)&&t.body.hp<100"));
run("current=SAW;cooldown=0;attackLock=false;fire()");assert(run("specialProjectiles.some(x=>x.id===SAW)&&inventory[SAW].ammo===3"));
run("const oldTrace=projectileTrace;const a={id:SAW,v:V(8,0,0),p:V(0,2,0),life:2,age:.1,seen:new Set(),bounces:0,remote:false}; projectil eTrace=()=>({pos:V(.1,2,0),normal:V(-1,0,0)});stepArsenalProjectile(a,.03);projectileTrace=oldTrace".replace("projectil eTrace","projectileTrace"));
assert(run("a.v[0]<0&&a.bounces===1&&a.life>0"));
run("current=KNUCKLES;cooldown=0;swapping=0;action=0;guard=0;blockHeld=false;cancelMelee();rocketDrift=V();");
assert(run("meleeAttack('lunge')&&len(rocketDrift)>8 &&lungeReady>simTime"));
run("action=0;cooldown=0;cancelMelee()");assert(!run("meleeAttack('lunge')"));
run("current=HAMMER;action=0;cooldown=0;cancelMelee()");
assert(run("meleePrimary()==='hammerSwing'&&meleeAlternate()==='crush'&&meleeUtility()==='shove'&&meleeAttack('crush')&&actionTime>1.6"));
run("cancelMelee();action=0;current=0;player.body.hp=25;player.hp=25;const q=V(player.x,player.y-EYE_HEIGHT+.05,player.z);addArsenalZone(MINE,q,333,'local',false);const z=arsenalZones.at(-1);z.age=.9;z.tick=0;updateArsenal(.01)");
assert(run("player.body.hp<=0&&pvp.corpses.some(x=>x.gibbed)"));
run("restart();menu=false;rocketDrift=V();player.vy=0;shockPush(V(player.x,player.y-.8,player.z-.5),false)");
assert(run("len(rocketDrift)>10&&player.vy>5&&arenaAir(player)"));
console.log("New weapon fire, reserve-only burst, oil direct status, saw ricochet, lunge cooldown, crush wind-up, self-trigger mine gib, shock launch passed.");
