const fs=require('fs'),vm=require('vm'),assert=require('assert');
const html=fs.readFileSync('Release_Fire_3D_v0.50.html','utf8'),code=html.split('<script>\n')[1].split('\n</script>')[0];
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






const c=client("Furniture coverage","skyscraper"),run=c.run;
const json=s=>JSON.parse(run("JSON.stringify("+s+")"));
const programs=json("SKY_ROOM_PROGRAMS"),actual=json("skyFurniturePlaced");
let roomCount=0;
for(let f=0;f<3;f++)for(const room of Object.keys(programs[f])){
 const items=actual.filter(p=>p.floor===f&&p.room===room);
 assert(items.length>=2,"room empty or under-furnished "+[f,room]);roomCount++;
}
assert(actual.length>=110,"furniture count");
for(const type of ["reception","desk","security","sofa","file","server","printer","boardroom","executive","plant","kitchen","locker","bookcase","bistro"])assert(actual.some(p=>p.type===type),"missing "+type);
assert(actual.filter(p=>p.type==="desk"&&p.floor===1).length>=10,"office workstations");
assert(actual.filter(p=>p.type==="server").length>=3,"server room racks");
const outcome=json(`(()=>{let checked=0,blocked=[],windows=0;
 const cell=(r,c,y)=>({x:-SKY_X+(c+.5)*3.6,y,z:-SKY_Z+(r+.5)*3.6});
 const drop=(p,f)=>SKY_DROPS.some(([x,z,fl])=>fl===f&&Math.abs(p.x-x)<1.3&&Math.abs(p.z-z)<1.3);
 for(let f=0;f<3;f++){const plan=SKY_PLANS[f],y=f*SKY_H;
  for(let r=0;r<8;r++)for(let c=0;c<11;c++){
   const a=plan[r][c];if(a==="E")continue;const p=cell(r,c,y);
   if(drop(p,f))continue;
   if(playerCollision(p.x,p.z,y+EYE_HEIGHT,false))blocked.push(["cell center",f,r,c]);
   for(const [dr,dc,axis] of [[0,1,"V"],[1,0,"H"]]){
    const other=plan[r+dr]?.[c+dc];if(!other||other==="E")continue;const edge=axis+":"+r+":"+c;
    if(SKY_EXTRA_WALLS[f].has(edge)||a!==other&&!SKY_DOORS[f].has(edge))continue;
    const q=cell(r+dr,c+dc,y);if(drop(q,f))continue;
    if(!botWalkLine(p,q))blocked.push(["cell route",f,r,c,axis]);checked++;
   }
  }
  for(const b of skyPanes.filter(b=>Math.floor(b.c[1]/SKY_H)===f)){
   let x=b.c[0],z=b.c[2];if(Math.abs(x)>19.7)x-=Math.sign(x)*.8;else z-=Math.sign(z)*.8;
   if(playerCollision(x,z,y+EYE_HEIGHT,false))blocked.push(["window approach",f,b.pane]);windows++;
  }
 }
 return {checked,windows,blocked};
})()`);
console.log("Room coverage",roomCount,"rooms,",actual.length,"assemblies; route checks",outcome);
assert.equal(outcome.blocked.length,0,"blocked room route "+JSON.stringify(outcome.blocked));
let before=json("skyFurniturePlaced");run("selectMap('yard');selectMap('skyscraper')");assert.deepEqual(json("skyFurniturePlaced"),before,"deterministic furniture");
assert(run("staticBatches.length<140"),"static batches too numerous");
console.log("Furniture placement, room routes, window approaches, material batches and determinism passed.");

// Body-height cover is physical, not merely decorative. Test both directions
// on each added object's centerline and at lower, torso and eye heights.
const cover=json("skyCoverPlaced");
assert(cover.length>=20,"too little extra cover");
const coverRooms=json(`(()=>{const good=[],missing=[];
 for(let f=0;f<3;f++)for(const room of Object.keys(SKY_ROOM_PROGRAMS[f])){
  const y=f*SKY_H;
  const items=skyFurniturePlaced.filter(p=>p.floor===f&&p.room===room).concat(skyCoverPlaced.filter(p=>p.floor===f&&p.room===room));
  const found=items.some(p=>solids.some(b=>Math.abs(b.c[0]-p.x)<=p.rx+.02&&Math.abs(b.c[2]-p.z)<=p.rz+.02&&b.c[1]-b.s[1]/2<=y+.02&&b.c[1]+b.s[1]/2>=y+1.65&&Math.max(b.s[0],b.s[2])>=.47))||items.some(p=>p.type==="uppercupboard");
  (found?good:missing).push([f,room]);
 }
 return {good,missing};
})()`);
assert.equal(coverRooms.missing.length,0,"rooms without tall cover "+JSON.stringify(coverRooms.missing));
const hits=json(`(()=>{const missing=[];let rays=0;for(const p of skyCoverPlaced){
 const y=p.floor*SKY_H;
 for(const h of [.15,.95,1.65])for(const sign of [-1,1]){
  const depth=p.dx?p.rx:p.rz;
  const o=V(p.x+p.dx*sign*(depth+.08),y+h,p.z+p.dz*sign*(depth+.08));
  const dir=V(-p.dx*sign,0,-p.dz*sign);
  rays++;
  if(raycast(o,dir,true).dist>depth*2+.12)missing.push([p.floor,p.room,h,sign]);
 }
 }
 return {missing,rays};
})()`);
assert.equal(hits.missing.length,0,"cover not solid "+JSON.stringify(hits.missing));
console.log("Standing cover in",coverRooms.good.length,"rooms;",cover.length,"new assemblies;",hits.rays,"physical ray checks passed.");
