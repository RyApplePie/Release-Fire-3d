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






const c=client('Arsenal'),run=c.run;
const categories=[[[0,8,18],[1,19],[7,20],[9,10,21]],[[2,3,22,23],[11,15]],[[4,13,24],[12,5,25]],[[6,14,26],[16,17,27]]];
assert.deepStrictEqual(JSON.parse(run('JSON.stringify(loadoutCategories.map(s=>s.map(c=>c[1])))')),categories);
for(let slot=0;slot<4;slot++){
 c.elem('loadoutTab'+slot).onclick();
 for(let i=0;i<4;i++){assert.strictEqual(c.elem('loadoutSlot'+i).hidden,i!==slot);assert.strictEqual(c.elem('loadoutTab'+i)['aria-selected'],String(i===slot))}
 for(const id of categories[slot].flat()){
  c.elem('choose'+id).onclick();
  assert(run('loadout['+slot+']==='+id+'&&loadoutPreviewId==='+id));
  assert.strictEqual(c.elem('choose'+id)['aria-pressed'],'true');
  assert(run('previewParts.length>0&&previewRadius>0&&Number.isFinite(previewRadius)&&previewParts.every(p=>p.c.concat(p.s).every(Number.isFinite))'));
 }
}
// Empty inventory and active combat effects must not affect preview or mutate simulation.
run('inventory.forEach(i=>i.ammo=0);action=.35;guard=.8;reloading=.4;flash=.06;flipTime=.7;vmAnim.rotor=2;transferState(player).weapon[BAT]=.95');
const state='JSON.stringify([current,inventory,action,guard,reloading,flash,flipTime,vmAnim.rotor,wp,wa,wr,wroll,ws])';
const prev=run(state);
assert(run('weapons.every((w,id)=>{let p=captureLoadoutModel(id);return p.length>0 && p.every(q=>q.c.concat(q.s).every(Number.isFinite)) && ((id===4||id===24)||p.every(q=>![hand,sleeve,"#c5a07e"].includes(q.col)))})'));
assert.equal(run(state),prev);
assert(run('captureLoadoutModel(BAT).every(p=>!String(p.mesh).startsWith("batStain"))'));
assert(run('captureLoadoutModel(CROSSBOW).some(p=>p.col==="#b39a6f")'));
assert.equal(c.elem('weaponPreviewTitle').textContent,'SHOCKWAVE GRENADE');
assert.equal(c.elem('weaponPreviewCategory').textContent,'UTILITY');
assert(run('loadout.every((id,slot)=>weapons[id].slot===slot)'));
console.log('28 actual clean 3D models, correct categories, independent equipped slots, tab selection, and unchanged inventory/combat state passed.');
