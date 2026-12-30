const fs=require('fs'),vm=require('vm'),assert=require('assert');
const html=fs.readFileSync('Release_Fire_3D_v0.40.html','utf8'),code=html.split('<script>\n')[1].split('\n</script>')[0];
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



const c=client("Utility validation","range"),r=c.run;
r("play();current=SAWN;player.yaw=0;player.pitch=-1.2;player.y=4;player.vy=0;rocketDrift=V();fire()");
assert(r("inventory[SAWN].ammo===1&&player.vy>8.5&&player.vy<ROCKET_SELF_UP&&rocketDrift[2]>0"));
r("player.y=1.65;player.vy=0;rocketDrift=V();attackLock=false;cooldown=0;fire()");
assert(r("inventory[SAWN].ammo===0&&player.vy===0&&len(rocketDrift)===0"));
r("reload();for(const phase of [.12,.3,.5,.8,.97]){reloading=reloadTime*(1-phase);drawWeapon();drawThirdWeapon(localWeaponPose(),0)};finishReload()");
assert(r("inventory[SAWN].ammo===2&&sawnFalloff(3)===1&&sawnFalloff(20)<.3"));
r("player.body.hp=48;player.body.damage.leftArm=45;player.body.damage.rightLeg=100;player.body.detached.add('rightLeg');current=MEDICAL;reloading=0;cooldown=0;attackLock=false;player.pitch=-1.38;fire()");
r("for(let i=0;i<120;i++){updateSpecial(1/120);updateUtilities(1/120)}");
assert(r("utilityZones.some(z=>z.id===MEDICAL)&&inventory[MEDICAL].ammo===2&&player.body.hp>48&&player.body.damage.leftArm<45&&player.body.damage.rightLeg===100"));
r("utilityZones=[];current=GAS;attackLock=false;cooldown=0;fire();for(let i=0;i<140;i++){updateSpecial(1/120);updateUtilities(1/120)}");
assert(r("utilityZones.some(z=>z.id===GAS)&&inventory[GAS].ammo===2"));
r("const preGas=player.body.hp;for(let i=0;i<360;i++){updateSpecial(1/120);updateUtilities(1/120)}");
assert(r("player.body.hp<preGas&&gasExposure>0&&utilityRadius(utilityZones[0])===GAS_MAX&&gasBlocks(V(-5,1.5,7.5),V(5,1.5,7.5))"));
r("drawUtilities();render();player.x=14;for(let i=0;i<300;i++)updateUtilities(1/120);render()");
assert(r("gasExposure===0"));
r("for(let i=0;i<1000;i++)updateUtilities(1/120)");
assert(r("utilityZones.length===0"));
console.log("Sawn Off airborne-only impulse, two-shell reload, damage falloff, healing and detached limbs, delayed gas growth, damage, lingering exposure, occlusion and expiration passed.");
