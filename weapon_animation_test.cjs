const fs=require('fs'),vm=require('vm'),assert=require('assert');
const html=fs.readFileSync('Release_Fire_3D_v0.34.html','utf8'),code=html.split('<script>\n')[1].split('\n</script>')[0];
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






const c=client("Weapon animations","range"),run=c.run;
run("menu=false;targets=[];let calls25=[];const origDraw25=draw;draw=(mesh,c,s,col,kind=0,axes)=>{calls25.push({mesh,c,s,col,kind,axes});};");
function frame(id,phase=-1,age=99){
 return JSON.parse(run(`current=${id};swapping=0;aim=0;walk=0;vmAnim.weapon=current;vmAnim.age=${age};vmAnim.reloadAmmo=1;vmAnim.reloadStock=20;reloadTime=weapons[current].reload||1;reloading=${phase}<0?0:reloadTime*(1-(${phase}));calls25=[];drawWeapon();JSON.stringify(calls25)`))
}
for(const id of [0,1,2,3,7,8]){
 const idle=frame(id),reloading=frame(id,.35),fire=frame(id,-1,.02);
 assert(idle.length>10&&reloading.length>10&&fire.length>10);assert.notDeepEqual(idle,reloading);assert.notDeepEqual(idle,fire);
 for(const f of [idle,reloading,fire])assert(f.every(d=>d.c.every(Number.isFinite)&&d.s.every(Number.isFinite)&&d.s.every(n=>n>=0)));
}
for(const id of [4,5,6])assert(frame(id).length>5);
assert(run("current=1;vmAnim.weapon=1;vmAnim.age=.28;reloading=0;vmPose(1).pumpStroke>.9"));
assert(run("current=7;vmAnim.weapon=7;vmAnim.age=.45;vmPose(7).bolt>.9&&vmPose(7).boltHand>.9"));
assert(run("current=2;vmAnim.weapon=2;vmAnim.age=.02;vmPose(2).slide>.9"));
assert(run("current=0;reloading=0;switchWeapon(2);vmAnim.old===0&&swapping===.27"));
let out=JSON.parse(run("calls25=[];drawWeapon();JSON.stringify(calls25)"));
assert(out.length>frame(2).length,"outgoing rifle still drawn at start of switch");
run("current=0;reloading=0;swapping=cooldown=0;inventory[0].ammo=10;inventory[0].stock=60;reload();");
assert(run("reloadTime===weapons[0].reload&&inventory[0].ammo===10"));
run("for(let i=0;i<240;i++)update(1/120)");
assert(run("inventory[0].ammo===30&&inventory[0].stock===40&&reloading===0"));
run("current=0;swapping=cooldown=0;attackLock=false;fire();");
assert(run("vmAnim.age===0&&vmAnim.cases.length>0&&inventory[0].ammo===29"));
run("for(let i=0;i<60;i++)update(1/120)");
assert(run("vmAnim.cases.length===0"));
run("restart()");assert(run("vmAnim.age===99&&vmAnim.cases.length===0&&vmAnim.retire===0"));
console.log("All nine viewmodels render; individual reload, recoil, pump, slide, bolt, switch, case lifetime, original ammo/reload timing and reset passed.");
