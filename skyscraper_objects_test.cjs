const fs=require('fs'),vm=require('vm'),assert=require('assert');
const html=fs.readFileSync('Release_Fire_3D_v0.57.1.html','utf8'),code=html.split('<script>\n')[1].split('\n</script>')[0];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,description){
 let deadline=Date.now()+7500;
 while(Date.now()<deadline){if(fn())return;await sleep(30)}
 throw Error("Timed out: "+description);
}
function client(name,map='yard',script=code){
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
 run(script);run("selectMap("+JSON.stringify(map)+")");elem('netName').value=name;elem('netServer').value='http://127.0.0.1:18765';
 return {run,elem,draws:()=>draws,leave:()=>run("netDisconnect()")};
}






const c=client("Props","skyscraper"),run=c.run;
const json=s=>JSON.parse(run("JSON.stringify("+s+")"));
const manifest=JSON.parse(fs.readFileSync("sky_props.json"));
assert.deepEqual(json("[...skyProps.values()].map(({id,type,hp,c,s,lo,hi})=>({id,type,hp,c,s,lo,hi}))"),manifest.props,"server props match client");
const test=json(`(()=>{
 const light=[...skyProps.values()].find(p=>p.type==="light"&&p.c[1]<3.6&&Math.abs(p.c[0])<19);
 const {x,z,f}=skyLightFixtures.find(l=>l.id===light.id);
 const i=Math.floor((x-SKY_LIGHT_X)/SKY_LIGHT_W*256),j=Math.floor((z-SKY_LIGHT_Z)/SKY_LIGHT_D*256),k=skyLightIndex(f,i,j);
 const before=skyLightPixels[k+1],rayBefore=raycast(add(light.c,V(0,-1,0)),V(0,1,0),true).box?.skyOwner;
 skyLocalHit(light.id,light.hp,V(0,1,0));refreshSkyLighting();const after=skyLightPixels[k+1];
 const rayAfter=raycast(add(light.c,V(0,-1,0)),V(0,1,0),true).box?.skyOwner;
 const exting=[...skyProps.values()].find(p=>p.type==="extinguisher");
 const hp=player.body.hp;skyLocalHit(exting.id,25,V(1,0,0));const cloud=skyClouds.length;updateUtilities(.1);
 const furniture=[...skyProps.values()].find(p=>p.type==="furniture"&&p.boxes.length);
 const first=furniture.boxes[0];const wasActive=skyPropActive(first.skyOwner);skyLocalHit(furniture.id,furniture.hp+1,V(0,0,1));
 const remains=playerColumns(first.c[0],first.c[2]).some(b=>b.skyOwner===furniture.id);
 let chair,dir,move;
 for(const p of skyProps.values())if(p.type==="chair"){for(const d of [V(1,0,0),V(-1,0,0),V(0,0,1),V(0,0,-1)]){const st=skyChairMove(p,d,3);if(st&&len(sub(st.to,st.from))>.18){chair=p;dir=d;move=st;break}}if(chair)break}
 if(chair){skyLocalHit(chair.id,40,dir,3);const pose=skyChairPose(chair,skyClock()+1500);move={travel:len(sub(pose.pos,chair.c)),tip:pose.tip,active:skyPropActive(chair.id),dynamic:skyChairBoxes.length}}
 render();
 return {before,after,rayBefore,rayAfter,lightId:light.id,cloud,gasInside,hpSame:hp===player.body.hp,wasActive,remains,move,dead:skyPropStates[furniture.id].hp};
})()`);
console.log(test);
assert(test.before>test.after&&test.rayBefore===test.lightId&&test.rayAfter!==test.lightId,"light destruction");
assert(test.cloud===1&&!test.gasInside&&test.hpSame,"harmless powder");
assert(test.wasActive&&!test.remains&&test.dead===0,"cover destruction collision");
assert(test.move.travel>.18&&test.move.tip>1&&!test.move.active&&test.move.dynamic>0,"chair movement/tip");
console.log("All interactive prop tests passed.");
