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







const c=client("Settings","range"),run=c.run;
run("play();menu=false;applyRules({damage:.5,gravity:.5,ammo:'ammo',powerups:false,injuries:false})");
assert(run("!powerPickups.length&&bodyStats({damage:{},eyes:{left:100,right:100},detached:new Set()}).movement===1"));
run("const t=targets[0];const group={seg:0,damage:14,pellets:1,eyeLeft:0,eyeRight:0,pos:t.nodes[0],dir:V(0,0,-1)};applyShot(t,[group],null,0)");
assert(run("Math.abs(t.body.hp-93)<.001"));
run("current=0;inventory[0].ammo=0;inventory[0].stock=0;reload();finishReload();reloading=0");
assert(run("inventory[0].ammo===weapons[0].mag&&inventory[0].stock===0"));
run("current=STARS;inventory[STARS].stock=0;cooldown=swapping=0;attackLock=false;fire();updateArsenal(.16);updateArsenal(.16)");
assert(run("inventory[STARS].stock===0&&starBurst===null"));
run("current=6;inventory[6].ammo=0;cooldown=swapping=0;attackLock=false;fire()");assert(run("grenades.length===0"));
run("applyRules({...matchRules,ammo:'all'});cooldown=0;attackLock=false;fire()");assert(run("grenades.length===1&&inventory[6].ammo===0"));
run("player.x=0;player.z=7.5;player.y=3.65;player.vy=0;updateVertical(.1,false)");assert(run("Math.abs(player.vy+.49)<.00001"));
run("applyRules({...matchRules,gravity:1.5,powerups:true,injuries:true});player.y=3.65;player.vy=0;updateVertical(.1,false)");assert(run("Math.abs(player.vy+1.47)<.00001&&powerPickups.length===3"));
run("selectMap('city')");assert(run("matchRules.damage===.5&&matchRules.ammo==='all'&&matchRules.gravity===1.5"));
console.log("Offline damage, gravity, both unlimited settings, injury toggle, powerups and map persistence passed");
(async()=>{const a=client("Host","range"),b=client("Guest","range"),clients=[a,b];try{
 a.elem("netCreate").onclick();await until(()=>a.run("online()"),"host");
 b.elem("netCode").value=a.run("net.room");b.elem("netJoin").onclick();await until(()=>b.run("online()")&&a.run("net.peers.size===1"),"guest");
 assert(a.run("net.host===net.id&&canConfigure()"));assert(b.run("net.host!==net.id&&!canConfigure()"));assert(b.elem("mapChoice").disabled);
 a.run("play()");b.run("play()");const room=a.run("net.room");
 b.run("netSend({type:'configure',map:'city'})");await sleep(200);assert(a.run("mapKey==='range'"));
 a.elem("ruledamage").value="2";a.elem("rulegravity").value=".75";a.elem("ruleammo").value="all";a.elem("rulepowerups").value="false";a.elem("ruleinjuries").value="false";a.elem("applyRules").onclick();
 await until(()=>b.run("matchRules.damage===2&&matchRules.gravity===.75&&matchRules.ammo==='all'&&!matchRules.powerups&&!matchRules.injuries&&!powerPickups.length"),"synced rules");
 a.elem("mapChoice").value="skyscraper";a.elem("mapChoice").onchange();
 await until(()=>a.run("mapKey==='skyscraper'&&net.epoch===1")&&b.run("mapKey==='skyscraper'&&net.epoch===1"),"map change");
 assert.equal(a.run("net.room"),room);assert.equal(b.run("net.room"),room);
 assert(a.run("pvp.life===2&&targets.length===0&&player.body.hp===100&&net.entered&&matchRules.damage===2"));
 assert(b.run("pvp.life===2&&player.body.hp===100&&net.entered&&skyPanes.some(p=>p.pane==='gn2')"));
 const late=client("Late","yard");clients.push(late);late.elem("netCode").value=room;late.elem("netJoin").onclick();await until(()=>late.run("online()"),"late join");
 assert(late.run("net.epoch===1&&mapKey==='skyscraper'&&matchRules.damage===2&&!matchRules.powerups"));
 a.leave();await until(()=>b.run("net.host===net.id&&canConfigure()"),"host transfer");
 b.elem("mapChoice").value="yard";b.elem("mapChoice").onchange();await until(()=>late.run("mapKey==='yard'&&net.epoch===2")&&b.run("mapKey==='yard'&&net.epoch===2"),"transferred host map change");
 console.log("Live room host permissions, rule replication, same-room map reset, late join and host transfer passed");
 }finally{clients.forEach(c=>c.leave())}})().catch(e=>{console.error(e);process.exitCode=1});
