const fs=require('fs'),vm=require('vm'),assert=require('assert');
const html=fs.readFileSync('Release_Fire_3D_v0.48.html','utf8'),code=html.split('<script>\n')[1].split('\n</script>')[0];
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






const previous=fs.readFileSync(fs.existsSync("Release_Fire_3D_v0.47.html")?"Release_Fire_3D_v0.47.html":"../rf-v47/Release_Fire_3D_v0.47.html","utf8").split('<script>\n')[1].split('\n</script>')[0];
const before=client("Previous","skyscraper",previous),after=client("Textured","skyscraper"),run=after.run;
for(const map of ["skyscraper","city","crossfire","yard","range"]){
 for(const c of [before,after])c.run(`selectMap("${map}")`);
 for(const part of ["solids","roundSolids","walkZones"])assert.equal(before.run(`JSON.stringify(${part})`),after.run(`JSON.stringify(${part})`),map+" "+part+" collision geometry");
 if(map!=="skyscraper")assert.equal(before.run("JSON.stringify(decor)"),run("JSON.stringify(decor)"),"other map decor "+map);
}
for(const c of [before,after])c.run("selectMap('skyscraper')");
for(const [y,kind] of [[0,19],[3.6,20],[7.2,21]])assert(run(`decor.some(b=>b.kind===${kind}&&Math.abs(b.c[1]+b.s[1]/2-${y})<.001&&b.s[0]>3&&b.s[2]>3)`),"floor kind "+kind);
assert(run("decor.filter(b=>b.kind===22&&b.s[1]===.18&&b.c[0]<-19.8).length>=6"),"stone landings");
assert(run("decor.some(b=>b.kind===23)&&decor.some(b=>b.kind===24)&&decor.some(b=>b.kind===26)"),"paneling, paint, acoustic ceiling");
for(const t of [{y:0,door:0,open:false},{y:1.8,door:1,open:false},{y:7.2,door:0,open:true}]){
 const evalCode=`skyDynamicAt(${JSON.stringify(t)}).map(({col,kind,...b})=>b)`;
 assert.equal(before.run(`JSON.stringify(${evalCode})`),run(`JSON.stringify(${evalCode})`),"moving lift collision unchanged");
 assert(run(`skyDynamicAt(${JSON.stringify(t)}).filter(b=>b.kind===25).length>=3`),"wood cabin");
}
run("render()");
console.log("All five map collisions unchanged; assigned selected materials and tested moving lift geometry.");
