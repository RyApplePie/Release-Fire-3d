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



const c=client("Heavy weapon validation","range"),run=c.run;
assert(run("slotOptions[0].includes(7)&&slotOptions[0].includes(8)"));
run("chooseWeapon(SNIPER);play();swapping=cooldown=0;aimHeld=true;syncScope()");
assert(run("current===SNIPER&&scopeState.active&&scopeCharge()<.1"));
run("scopeState.localStart=performance.now()-1500");
assert(run("scopeCharge()>.48&&scopeCharge()<.55"));
run("scopeState.localStart=performance.now()-3100;heavyWeaponHUD()");
assert(run("scopeCharge()===1"));assert(c.elem('scopeChargeLabel').textContent.includes('FULL'));
run("aimHeld=false;syncScope();aimHeld=true;syncScope()");
assert(run("scopeCharge()<.1"),"unscoping resets charge");
run("scopeState.localStart=performance.now()-3100;const t=targets[0];const q=t.nodes[3],d=sub(q,eye());player.yaw=Math.atan2(d[0],-d[2]);player.pitch=Math.atan2(d[1],Math.hypot(d[0],d[2]));const originalRandom=Math.random;Math.random=()=>.5;fire();Math.random=originalRandom;");
assert(run("t.dead&&inventory[SNIPER].ammo===4&&scopeCharge()<.1"),"actual scoped sniper headshot kills and clears charge");
assert(run("resolveShot(t,[{seg:0,pellets:1,damage:55}],null,SNIPER,1).total===80&&!resolveShot(t,[{seg:0,pellets:1,damage:55}],null,SNIPER,1).charged"));
assert(run("resolveShot(t,[{seg:14,pellets:1,damage:46.75}],null,SNIPER,1).total===68"));
assert(run("resolveShot(t,[{seg:2,pellets:1,damage:85.25}],null,SNIPER,.999).total<100"));
run("aimHeld=false;syncScope();render();pause();chooseWeapon(MINIGUN);play();swapping=cooldown=0;player.pitch=.9;fireHeld=true;attackLock=false;const initialShots=totalShots;const initialSpread=miniSpread();for(let i=0;i<60;i++)update(1/120);const firstShots=totalShots-initialShots;const midSpread=miniSpread();for(let i=0;i<180;i++)update(1/120);const preFull=miniSpool;for(let i=0;i<60;i++)update(1/120);const spunShots=totalShots;for(let i=0;i<60;i++)update(1/120);const lastShots=totalShots-spunShots;");
const rates=run("({firstShots,lastShots,miniSpool,rate:miniRate(),rounds:inventory[MINIGUN].ammo,initialSpread,midSpread,finalSpread:miniSpread(),preFull})");
console.log(rates);
assert(rates.firstShots>=3&&rates.firstShots<=7&&rates.lastShots>=11&&rates.rate===24,"minigun ramps to 24 rounds per second");
assert(rates.initialSpread>rates.midSpread&&rates.midSpread>rates.finalSpread&&Math.abs(rates.finalSpread-.055)<.0001&&rates.preFull<1,"accuracy improves throughout slower ramp");
run("fireHeld=false;update(1/120)"); // removed below

assert(run("miniSpool===0&&!canAim()&&weapons[MINIGUN].spread>weapons[1].spread&&weapons[MINIGUN].damage<weapons[3].damage"));
run("render();player.x=0;player.z=7.5;player.y=1.65;player.yaw=0;keys.KeyW=true;for(let i=0;i<120;i++)update(1/120);const heavyDistance=7.5-player.z;pause();chooseWeapon(0);play();swapping=0;player.x=0;player.z=7.5;player.y=1.65;player.yaw=0;keys.KeyW=true;for(let i=0;i<120;i++)update(1/120);const normalDistance=7.5-player.z;");
assert(run("heavyDistance/normalDistance>.60&&heavyDistance/normalDistance<.64"),"minigun movement penalty");
console.log("Passed offline scope charge/reset, actual charged shot, both weapon models, minigun fire-rate ramp and movement penalty.");
