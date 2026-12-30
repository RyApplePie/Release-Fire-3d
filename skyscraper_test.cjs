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





const c=client("Sky validation","skyscraper"),run=c.run;
const r=s=>JSON.parse(run("JSON.stringify("+s+")"));
const set=(x,z,y)=>run(`player.x=${x};player.z=${z};player.y=${y}+EYE_HEIGHT;player.vy=0;menu=false;player.body=newBody();player.hp=100;resetCrouch()`);
const pos=()=>r("[player.x,player.y-EYE_HEIGHT,player.z]");
const step=(dx,dz,n)=>run(`for(let i=0;i<${n};i++){movePlayer(${dx},${dz});updateVertical(1/120,false)}`);
const near=(a,b,msg)=>assert(Math.abs(a-b)<.035,msg+" "+a+" vs "+b);
// Every marked tile edge must be open, and every other room boundary solid.
const layouts=r("SKY_PLANS"),marked=r("SKY_DOORS.map(s=>[...s])");
assert.deepStrictEqual(marked.map(a=>a.length),[18,16,19]);
const walls=r("SKY_EXTRA_WALLS.map(s=>[...s])");
assert.deepStrictEqual(walls,[[],[],["H:1:3","H:2:9","H:6:3","H:6:7"]]);
for(const [f,add,remove] of [[0, ["H:2:1", "H:6:0", "H:6:7"], []], [1, ["V:4:0", "V:4:1", "V:5:6", "V:6:1", "H:6:10", "V:7:7"], ["V:5:0", "H:6:9"]], [2, ["H:6:0", "V:7:3", "V:7:6", "V:7:7"], []]]){
 for(const edge of add)assert(marked[f].includes(edge),"missing new door "+edge);
 for(const edge of remove)assert(!marked[f].includes(edge),"removed door still open "+edge);
}
let checked=0;
for(let f=0;f<3;f++){
 const plan=layouts[f],allowed=new Set(marked[f]),solid=new Set(walls[f]),seen=new Set();
 for(let row=0;row<8;row++)for(let col=0;col<11;col++)for(const axis of ["V","H"]){
  const a=plan[row][col],b=axis==="V"?plan[row][col+1]:plan[row+1]?.[col];
  const edge=axis+":"+row+":"+col;
  if(!b||a===b&&!solid.has(edge)||a==="E"||b==="E")continue;
  const open=allowed.has(edge),x=-19.8+3.6*(col+(axis==="V"?1:.5)),z=-14.4+3.6*(row+(axis==="H"?1:.5)),y=f*3.6;
  assert.strictEqual(run(`playerCollision(${x},${z},${y}+EYE_HEIGHT,false)`),!open,`floor ${f+1} ${edge} ${a}/${b}`);
  if(open){
   seen.add(edge);
   // Check clear passage just inside each side of the opening, not merely at the wall center.
   for(const d of [-.45,.45])assert(run(`!playerCollision(${x+(axis==="V"?d:0)},${z+(axis==="H"?d:0)},${y}+EYE_HEIGHT,false)`),`blocked approach ${f} ${edge}`);
  }
  checked++;
 }
 assert.deepStrictEqual([...seen].sort(),[...allowed].sort(),"marked edge must be a true room boundary");
 // Walk the logical room/corridor graph. Every non-shaft tile must remain reachable.
 const visited=new Set(["3:1"]),queue=[[3,1]];
 while(queue.length){
  const [row,col]=queue.shift();
  for(const [dr,dc,axis] of [[0,1,"V"],[0,-1,"V"],[1,0,"H"],[-1,0,"H"]]){
   const nr=row+dr,nc=col+dc,other=plan[nr]?.[nc],key=nr+":"+nc;
   if(!other||other==="E"||visited.has(key))continue;
   const edge=axis+":"+Math.min(row,nr)+":"+Math.min(col,nc);
   if(solid.has(edge)||plan[row][col]!==other&&!allowed.has(edge))continue;
   visited.add(key);queue.push([nr,nc]);
  }
 }
 assert.strictEqual(visited.size,87,`all rooms reachable floor ${f+1}`);
}
console.log("Verified 53 marked doorways and",checked-53,"solid unmarked room borders; every room is connected.");
console.log("spawn",pos(),r("BOT_PADS.skyscraper"));
for(const [x,y,z] of r("BOT_PADS.skyscraper")){const q=run(`!playerCollision(${x},${z},${y},false)&&Math.abs(supportHeight(${x},${z},${y}-EYE_HEIGHT+.02)-(${y}-EYE_HEIGHT))<.02`);assert(q,"bad spawn "+[x,y,z])}
for(const [x,y,z] of r("POWER_PADS.skyscraper"))assert(run(`!playerCollision(${x},${z},${y}+EYE_HEIGHT,false)&&Math.abs(supportHeight(${x},${z},${y}+.02)-${y})<.02`),"bad pad "+[x,y,z]);
// The previous full-height partitions caused coplanar wall caps at the floor surface.
// Check every partition, including colored lintels, stays below the upper slab top.
const partitions=r("decor.filter(b=>b.mesh==='box'&&(Math.abs(b.s[0]-.19)<.001||Math.abs(b.s[2]-.19)<.001)&&b.s[1]>1&&Math.abs(b.c[0])<19.6&&Math.abs(b.c[2])<14.3).map(b=>({bottom:b.c[1]-b.s[1]/2,top:b.c[1]+b.s[1]/2}))");
assert(partitions.length>150,"partition inspection");
for(const b of partitions){const f=Math.floor((b.bottom+.001)/3.6);assert(Math.abs(b.top-(f*3.6+3.42))<.001,"partition top overlaps upper floor "+JSON.stringify(b))}
console.log("Verified",partitions.length,"interior wall caps stop at the underside of the next slab.");
// All inter-storey seam bands are now filled even where floor slabs have openings.
for(const y of [3.46,3.52,3.58,7.06,7.12,7.18,10.66,10.72,10.78]){
 for(const [o,d] of [
 [[21,y,-1.8],[-1,0,0]], // rear of the elevator shaft
 [[-32,y,-4],[1,0,0]], // stair annex west face
 [[-25,y,-8],[0,0,1]], // stair annex north face
 [[-25,y,4.5],[0,0,-1]], // stair annex south face
 [[0,y,-15.4],[0,0,1]], [[0,y,15.4],[0,0,-1]],
 [[18.3,y,-1.8],[0,0,-1]], [[18.3,y,-1.8],[0,0,1]], // shaft side walls
 [[15,y,-1.8],[1,0,0]], // shaft landing lintel
 ])assert(run(`raycast(${JSON.stringify(o)},${JSON.stringify(d)},true).dist<2`),"open seam "+JSON.stringify(o)+" "+JSON.stringify(d));
}
// Landings support two players side by side, with standing headroom throughout the turn.
for(const y of [0,3.6,7.2])for(const x of [-30.4,-29.0,-21.55,-20.3])for(const z of [-6.2,-5.1,-3.6,-2.1,-.5,.8,2.7]){
 assert(run(`!playerCollision(${x},${z},${y}+EYE_HEIGHT,false)&&Math.abs(supportHeight(${x},${z},${y}+.02)-${y})<.02`),"landing clearance "+[x,y,z]);
}
set(-21.2,-1.4,3.6);step(0,-.025,152);near(pos()[1],3.6,"second-floor turn");near(pos()[2],-5.2,"second-floor turn distance");
set(-29.6,-1.4,0);step(.025,0,368);console.log("stairs 1",pos());near(pos()[1],3.6,"stairs 1");
set(-20.2,-5.2,3.6);step(-.025,0,368);console.log("stairs 2",pos());near(pos()[1],7.2,"stairs 2");
set(18,-1.8,0);run("skyInteract()");assert(run("skyState.to===1"));run("for(let i=0;i<310;i++){simTime+=1/120;skyTick(1/120);updateVertical(1/120,false)}");console.log("lift ride",pos());near(pos()[1],3.6,"lift ride");
run("skyInteract();for(let i=0;i<310;i++){simTime+=1/120;skyTick(1/120);updateVertical(1/120,false)}");near(pos()[1],7.2,"lift ride 2");
run("skyInteract();for(let i=0;i<310;i++){simTime+=1/120;skyTick(1/120);updateVertical(1/120,false)}");near(pos()[1],3.6,"lift return");
run("skyInteract();for(let i=0;i<310;i++){simTime+=1/120;skyTick(1/120);updateVertical(1/120,false)}");near(pos()[1],0,"lift return2");
run("skyShatter(['g0','g1'])");assert(run("!skyDynamic.some(b=>b.pane==='g0')"));
set(0,15.3,0);run("for(let i=0;i<180;i++)skyLadder(1/120,true)");near(pos()[1],3.6,"ladder");
assert(run("skyPanes.some(b=>b.pane==='gn1')&&skyPanes.some(b=>b.pane==='gn2')"));
run("skyShatter(['gn1','gn2'])");assert(run("!skyDynamic.some(b=>b.pane==='gn1'||b.pane==='gn2')"));
assert(run("Math.abs(supportHeight(0,-15.4,3.61)-3.6)<.02"));
set(0,-15.3,3.6);run("for(let i=0;i<180;i++)skyLadder(1/120,true)");near(pos()[1],7.2,"north ladder");
set(0,-14.75,7.2);run("for(let i=0;i<12;i++)movePlayer(0,.065)");assert(run("player.z>-14.4"),"north landing enters third floor");
run("skyExplosion(V(16.2,4.77,-1.8))");assert(run("skyState.doors.includes(1)"));
set(8.1,-5.4,3.6);run("for(let i=0;i<155;i++)updateVertical(1/120,false)");console.log("drop",pos());near(pos()[1],0,"floor drop");
set(0,17.3,0);run("for(let i=0;i<140;i++){updateVertical(1/120,false);skyTick(1/120)}");assert(run("player.body.hp===0"),"fall hazard");
const checkImpact=label=>{
 assert(run("!pvp.deathCamera.corpse.gibbed"),label+" gibs prematurely");
 const q=r(`(()=>{let t=pvp.deathCamera.corpse,i=0;for(;i<780&&!t.gibbed;i++)stepCorpse(t,1/120);return {gib:t.gibbed,seconds:i/120,min:Math.min(...t.nodes.map(n=>n[1])),limbs:t.detached.size}})()`);
 console.log(label,q);assert(q.gib&&q.min< -71.5&&q.limbs>=8&&q.seconds<6.5,label+" street impact");
};
assert(run("supportHeight(0,17.3,-3)===SKY_STREET"),"street support");
checkImpact("Window fall");
run("render()");console.log("Skyscraper geometry, spawn/pickup pads, lift cycle, ladder, destructibility and drop passed.");
// A breached landing above the elevator lets the player drop on the roof.
run("skyState=skyInitial();skyLiftY=0;skyDynamic=skyDynamicAt(skyTiming(skyState,skyClock()));skyExplosion(V(16.2,4.77,-1.8))");
set(15,-1.8,3.6);step(.025,0,85);run("for(let i=0;i<110;i++)updateVertical(1/120,false)");console.log("roof landing",pos());
// x=17.125 is an edge of the hatch, so land on the rim rather than in the opening.
near(pos()[1],2.73,"roof rim");
step(.025,0,38);run("for(let i=0;i<100;i++)updateVertical(1/120,false)");console.log("hatch",pos());near(pos()[1],0,"roof hatch");
run("skyState={...skyState,from:1,to:1,dir:1};skyLiftY=3.6;skyDynamic=skyDynamicAt(skyTiming(skyState,skyClock()))");
set(16.72,-1.8,6.33);run("skyReceive({...skyState,from:1,to:2,start:skyClock()});for(let i=0;i<310&&player.body.hp>0;i++){simTime+=1/120;skyTick(1/120);updateVertical(1/120,false)}");assert(run("player.body.hp===0&&pvp.deathCamera.corpse.gibbed"),"roof crush");
run("skyState={...skyInitial(),from:2,to:2,doors:[0]};skyLiftY=7.2;skyDynamic=skyDynamicAt(skyTiming(skyState,skyClock()))");set(15,-1.8,0);step(.025,0,100);run("for(let i=0;i<200&&player.body.hp>0;i++){updateVertical(1/120,false);skyTick(1/120)}");assert(run("player.body.hp===0"),"shaft fall");
checkImpact("Elevator shaft fall");
set(-29.4,-5.2,0);step(.025,0,252);run("for(let i=0;i<180&&player.body.hp>0;i++){updateVertical(1/120,false);skyTick(1/120)}");assert(run("player.body.hp===0"),"broken staircase fall");checkImpact("Stairwell fall");
run("skyState=skyInitial();skyDynamic=skyDynamicAt(skyTiming(skyState,skyClock()));botNav=botBuildNav()");
for(const [a,b] of [[[-12.6,0,-1.8],[-9,3.6,-5.4]],[[-9,3.6,-5.4],[-9,7.2,-5.4]]]){
 const q=r(`(()=>{const a=botNearest(...${JSON.stringify(a)}),b=botNearest(...${JSON.stringify(b)}),p=botPath(a,b);return {a:!!a,b:!!b,ok:p.at(-1)===b,n:p.length}})()`);console.log("bot path",q);assert(q.ok,"bot stair path");
}
