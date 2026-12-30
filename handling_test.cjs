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






const c=client("Handling test","range"),r=c.run;
r(`const actor={angle:0,lookPitch:0,pos:V(0,1.65,0),weapon:0,visWalk:0,visAim:0,visGuard:0,visCrouch:false,phase:0,move:"",shotAge:99};const idle=peerPose(actor);const at=(patch)=>peerPose({...actor,...patch});`);
assert(r("at({visAim:1}).weaponPos[1]>idle.weaponPos[1]+.15"));
assert(r("at({shotAge:0}).weaponPos[2]>idle.weaponPos[2]+.05&&at({shotAge:0}).aimDir[1]>idle.aimDir[1]"));
assert(r("len(sub(at({shotAge:1}).weaponPos,idle.weaponPos))<.001"));
assert(r("at({visReload:.40}).handling.magHeld&&len(sub(at({visReload:.40}).nodes[8],idle.nodes[8]))>.24"));
assert(r("at({weapon:1,shotAge:.23}).handling.cycle>.8&&at({weapon:SNIPER,shotAge:.35}).handling.cycle>.8"));
assert(r("at({weapon:2,oldWeapon:0,visSwap:.25}).weaponId===0&&at({weapon:2,oldWeapon:0,visSwap:.75}).weaponId===2"));
assert(r("at({weapon:2,oldWeapon:0,visSwap:.5}).weaponPos[1]<idle.weaponPos[1]-.25"));
assert(r("len(sub(at({weapon:4,move:'jab',phase:.62}).nodes[9],at({weapon:4}).nodes[9]))>.3"));
assert(r("len(sub(at({weapon:5,move:'swing',phase:.5}).aimDir,at({weapon:5}).aimDir))>.5"));
assert(r("at({weapon:4,move:'kick',phase:.51}).nodes[15][1]>at({weapon:4}).nodes[15][1]+.35"));
assert(r("characterPart({col:red},'purple').col===PLAYER_COLORS.purple[0]&&characterPart({col:redDark},'teal').col===PLAYER_COLORS.teal[1]&&characterPart({col:skin},'gold').headband===PLAYER_COLORS.gold[2]"));
r("for(let w=0;w<weapons.length;w++)for(const q of [0,.15,.4,.7,.95]){const p=at({weapon:w,visReload:q,shotAge:q});if(!p.nodes.every(n=>n.every(Number.isFinite)))throw Error('Non-finite pose');drawThirdWeapon(p,.01)}");
console.log("Passed third-person handling: ADS, shot recoil, reload hand/magazine, pump/bolt, swap, melee, colour palette and all weapon draws.");
