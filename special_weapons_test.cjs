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




const c=client("Special weapons","yard"),run=c.run;
run("play();for(const id of [ROCKET,CROSSBOW,REVOLVER,BAT,KNIFE,MOLOTOV]){current=id;updateHUD();drawWeapon();drawThirdWeapon(localWeaponPose(),0)}");
assert(run("weapons.length===15 && slotOptions[0].includes(ROCKET) && slotOptions[3].includes(MOLOTOV)"));
run("current=ROCKET;player.x=0;player.z=16.5;player.y=1.65;player.pitch=-1.39;player.yaw=0;reloading=swapping=cooldown=0;attackLock=false;fire();for(let i=0;i<30;i++)updateSpecial(1/120)");
console.log(run("({hp:player.body.hp,vy:player.vy,blasts:blasts.length,projectiles:specialProjectiles.length})"));
assert(run("player.body.hp>55&&player.body.hp<100&&player.vy>6&&blasts.length===1"),"real rocket jump");
run("player.body.hp=5;inventory[ROCKET].ammo=1;attackLock=false;cooldown=0;fire();for(let i=0;i<30;i++)updateSpecial(1/120)");
assert(run("player.body.hp===0&&pvp.corpses.at(-1).gibbed"),"low health self gib");
run("restart();play();current=CROSSBOW;const target=targets[0];const point=mix(target.nodes[segments[7].a],target.nodes[segments[7].b],.5);const delta=sub(point,eye());player.yaw=Math.atan2(delta[0],-delta[2]);player.pitch=Math.atan2(delta[1],Math.hypot(delta[0],delta[2]));const aimHit=raycast(eye(),forward());console.log('bolt aim',aimHit.seg,aimHit.target===target);attackLock=false;fire();for(let i=0;i<150;i++)updateSpecial(1/120)");
console.log(run("({hp:target.body.hp,detached:[...target.detached],stuck:stuckBolts.length})"));
assert(run("target.detached.size>=2 && target.body.hp>0 && stuckBolts.length>0"));
run("const headTarget=targets[1];headTarget.body.hp=30;specialDamage(headTarget,[specialGroup(2,65,headTarget.nodes[3],V(0,0,-1))],CROSSBOW,'bolt',headTarget.nodes[3],V(0,0,-1),null,V(0,1,-1))");
assert(run("headTarget.dead&&headTarget.detached.has(2)&&chunks.some(c=>c.pin)"));
run("const fireTarget=targets[2];fireTarget.body.hp=10;specialDamage(fireTarget,[specialGroup(0,10,fireTarget.nodes[0],V(0,1,0))],MOLOTOV,'burn',fireTarget.nodes[0],V(0,1,0));");
assert(run("fireTarget.dead&&!!fireTarget.fireDeath"));
run("for(let i=0;i<120;i++)stepCorpse(fireTarget,1/120);");
assert(run("!fireTarget.fireDeath&&fireTarget.nodes.every(p=>p.every(Number.isFinite))"));
run("current=REVOLVER;flipTime=.8;drawWeapon();for(let i=0;i<100;i++)updateSpecial(1/120);");
assert(run("flipTime===0&&inventory[REVOLVER].ammo===6"));
run("current=BAT;");assert(run("meleePrimary()===\"batSwing\"&&meleeAlternate()===\"batHeavy\""));run("current=KNIFE;");assert(run("meleePrimary()===\"slash\"&&meleeAlternate()===\"stab\""));console.log("Special weapons passed.")
