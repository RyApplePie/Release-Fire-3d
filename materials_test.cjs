const fs=require('fs'),vm=require('vm'),assert=require('assert');
const html=fs.readFileSync('Release_Fire_3D_v0.57.1.html','utf8'),code=html.split('<script>\n')[1].split('\n</script>')[0];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,description){
 let deadline=Date.now()+7500;
 while(Date.now()<deadline){if(fn())return;await sleep(30)}
 throw Error("Timed out: "+description);
}
function client(name,map='yard',script=code){
 const elements={};let draws=0;const uploads=[];
 const gl=new Proxy({getShaderParameter:()=>true,getProgramParameter:()=>true,drawArrays:()=>draws++,texImage2D:(...a)=>uploads.push({w:a[3],h:a[4],bytes:Buffer.from(a[8])})},{get:(o,k)=>k in o?o[k]:(typeof k==="string"&&k.toUpperCase()===k?0:(...args)=>({}))});
 function elem(id){
  return elements[id]??={id,setAttribute(k,v){this[k]=v},style:{setProperty(){}},classList:{toggle(){}},checked:id==="effects",
   value:"1",getContext:()=>gl,addEventListener(){},focus(){},appendChild(){},firstElementChild:{style:{}}}
 }
 const ctx=vm.createContext({console,Math,Float32Array,Array,Map,Set,Number,Date,URL,WebSocket,setInterval,clearInterval,setTimeout,clearTimeout,performance:{now:()=>performance.now()},
  document:{getElementById:elem,addEventListener(){},createElement(){return {style:{},remove(){}}}},window:{addEventListener(){}},
  matchMedia:()=>({matches:false}),requestAnimationFrame(){},innerWidth:1280,innerHeight:720,devicePixelRatio:1});
 const run=s=>vm.runInContext(s,ctx);
 run(script);run("selectMap("+JSON.stringify(map)+")");elem('netName').value=name;elem('netServer').value='http://127.0.0.1:18765';
 return {run,elem,uploads,draws:()=>draws,leave:()=>run("netDisconnect()")};
}



const oldfile=fs.existsSync("Release_Fire_3D_v0.21.html")?"Release_Fire_3D_v0.21.html":"../rf-v21/Release_Fire_3D_v0.21.html";
const oldcode=fs.readFileSync(oldfile,'utf8').split('<script>\n')[1].split('\n</script>')[0];
const old=client("Old release","crossfire",oldcode),newer=client("New release","crossfire");
const run=newer.run;
assert.equal(newer.uploads.length,2);
for(const tex of newer.uploads){
 assert.equal(tex.w,256);assert.equal(tex.h,256);assert.equal(tex.bytes.length,256*256*4);
 let lo=255,hi=0,allAlpha=true;
 for(let i=0;i<tex.bytes.length;i+=4){lo=Math.min(lo,tex.bytes[i]);hi=Math.max(hi,tex.bytes[i]);if(tex.bytes[i+3]!==255)allAlpha=false}
 assert(hi-lo>50&&allAlpha,"textured material has real variation and opaque pixels");
}
assert(!newer.uploads[0].bytes.equals(newer.uploads[1].bytes),"different concrete/wood textures");
assert(Buffer.from(run('makeBattleTexture("concrete")')).equals(newer.uploads[0].bytes),"deterministic texture");
for(const map of ["crossfire","yard","range"]){
 old.run(`selectMap("${map}")`);run(`selectMap("${map}")`);
 for(const data of ["solids","walkZones","roundSolids"])assert.equal(old.run('JSON.stringify('+data+')'),run('JSON.stringify('+data+')'),map+" "+data+" unchanged");
 if(map==="crossfire"){
  let a=JSON.parse(old.run("JSON.stringify(decor)")),b=JSON.parse(run("JSON.stringify(decor)"));
  assert.equal(a.length,b.length);
  let count=0;
  for(let i=0;i<a.length;i++){
   const {kind:ak,...ax}=a[i],{kind:bk,...bx}=b[i];assert.deepEqual(ax,bx,"visual geometry unchanged");
   if(ak!==bk){assert([10,11,12].includes(bk),"new material assigned");count++}
   if(["#9c8c69","#a69570","#958460","#ae9c76"].includes(a[i].col))assert.equal(ak,bk,"sandbags unchanged");
  }
  assert(count>100,"all walls/revetments textured");
  assert(run('staticBatches.some(b=>b.kind===10)&&staticBatches.some(b=>b.kind===11)&&staticBatches.some(b=>b.kind===12)'));
  run("render()");
  console.log("Crossfire:",count,"surface material changes; geometry, collisions and sandbags exactly unchanged.");
 }else assert.equal(old.run("JSON.stringify(decor)"),run("JSON.stringify(decor)"),map+" materials unaffected");
}
assert.equal(newer.uploads.length,2,"textures uploaded only once across map changes");
console.log("Passed deterministic raster textures, separate materials, one-time upload, original maps and geometry isolation.");
