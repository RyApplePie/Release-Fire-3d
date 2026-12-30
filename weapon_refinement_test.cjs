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





const c=client("Weapon refinements","yard"),run=c.run;
run("play();current=ROCKET;inventory[ROCKET].ammo=0;reload()");
assert(run("ROCKET_SPLASH===92&&ROCKET_DIRECT===58&&ROCKET_RADIUS===5.2"));
assert(run("(()=>{const a=rocketReloadTrack(.48),b=rocketReloadTrack(.66),c=rocketReloadTrack(.759),d=rocketReloadTrack(.8);return a.round[0]===0&&a.round[1]===.06&&a.round[2]>.42&&b.round[2]<a.round[2]&&c.round[2]+.18<.43&&d.round===null&&c.hand[2]>=.51})()"),"aligned projectile fully enters rear tube and hand stays outside");
run("for(const phase of [.12,.3,.48,.6,.75,.9]){reloading=reloadTime*(1-phase);drawWeapon();drawThirdWeapon(localWeaponPose(),0)}");
run("current=BAT;reloading=swapping=0;action=0;meleeMove=null;guard=0;drawWeapon()");
assert(run("(()=>{const axis=norm(sub(transformWeapon(V(0,0,-.85)),transformWeapon(V(0,0,.2))));return axis[1]>.94&&axis[2]>.1&&wp[2]>-.8&&wp[0]>.25&&wp[1]>-.39})()"),"upright first-person bat");
assert(run("localWeaponPose().aimDir[1]>.94"),"upright third-person bat");
assert(run("batAxis(batTrack('batSwing',.38,.38))[1]<.5 && batAxis(batTrack('batSwing',1,.38))[1]>.94"),"swing and return");
run("const stain1=G[batStainMesh(1)],stain4=G[batStainMesh(4)]");
assert(run("stain4.n>stain1.n&&stain1.n>0&&Array.from(stain4.data).every(Number.isFinite)"));
assert(run("(()=>{for(let i=0;i<stain4.data.length;i+=6){const [x,y,z]=stain4.data.slice(i,i+3),r=Math.hypot(x,z);if(r<.0679||r>.0692||y<.327||y>.833)return false}return true})()"),"stain geometry follows barrel faces");
run("transferState(player).weapon[BAT]=.95;drawWeapon();drawThirdWeapon(localWeaponPose(),0)");
assert(run("(()=>{const center=V(0,1,0),origin=V(1,1,0),push=rocketEnemyPush(origin,center,V(-1,0,0));return push[0]<0&&push[1]===0&&len(push)<ROCKET_SELF_SIDE*.5&&ROCKET_SELF_UP===11.9})()"));
run("const noWall=boltPin({pos:V(0,9,0)},V(1,0,0));");
assert(run("noWall===null&&confirmedBoltPin(V(0,9,0),V(1,0,0),V(8,9,0))===null"),"cannot pin to air or an unconfirmed point");
run("const loose=receiveSpecial({kind:\"bolt\",origin:V(0,9,0),dir:V(1,0,0),pin:V(8,9,0),hits:[{}],attacker:\"test\",gid:7},false);const y0=loose.p[1];for(let i=0;i<60;i++)updateBoltVisual(loose,1/120);");
assert(run("!loose.anchored&&loose.p[1]<y0-1"),"unattached arrow falls");
run("const t=targets[0];t.body.hp=5;const head=t.nodes[3].slice();resolveProjectile({id:CROSSBOW,v:V(0,0,-65),gid:123},{target:t,seg:2,pos:head,normal:V(0,0,1)});const attached=stuckBolts.at(-1);");
assert(run("t.dead&&attached.attached?.s.style==='head'"),"lethal bolt linked to head chunk");
run("selectMap('range');const anchor=boltPin({pos:V(0,1.6,-35)},V(0,0,-1));");
assert(run("anchor!==null&&confirmedBoltPin(V(0,1.6,-35),V(0,0,-1),anchor)!==null"),"actual back wall anchor");
run("const wallBolt=boltVisual(anchor,V(0,0,-1),null,false);");
assert(run("wallBolt.anchored&&len(sub(wallBolt.p,anchor))<.01"),"world bolt remains anchored to real wall");
console.log("Rocket reload geometry, bat idle/swing stance, air rejection, physical falling bolt, head attachment and validated wall contact passed.");
