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





const c=client("Power test","range"),r=c.run;
assert(r("powerPickups.length===3"));
r("menu=false;powerGrant('rapid');inventory[0].ammo=3;reload()");
assert(r("Math.abs(reloadTime-weapons[0].reload*.5)<.001"));
r("reloading=0;powerGrant('shield');localPower.shield=5");
assert(r("absorbLocalShield(100)&&localPower.shield===0&&player.body.hp===100"));
r("powerGrant('speed')");assert(r("powerSpeed()"));
r("simTime+=16");assert(r("!powerSpeed()&&!powerRapid()"));
r("powerGrant('laser');startLaser()");assert(r("powerCharging()&&!localPower.laser"));
r("drawPowerWorld();drawLaserView();powerHUD()");
r("simTime+=1.49;powerTick()");assert(r("powerCharging()"));
r("simTime+=.02;powerTick();drawPowerWorld()");assert(r("!powerCharging()&&laserBeams.length===1"));
console.log("Passed pickup initialization, half reload duration, shield overflow, speed expiry, charge delay, HUD and laser rendering paths.");
