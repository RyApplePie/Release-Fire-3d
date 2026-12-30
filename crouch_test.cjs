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



const c=client("Collision validation");
const run=c.run;
const setup=(map,x,z,y)=>run(`selectMap("${map}");player.x=${x};player.z=${z};player.y=${y};player.vy=0;player.body=newBody()`);
const fall=(frames=180)=>run(`for(let i=0;i<${frames};i++)updateVertical(1/120,false)`);
const walk=(dx,dz,frames)=>run(`for(let i=0;i<${frames};i++){movePlayer(${dx},${dz});updateVertical(1/120,false)}`);
const feet=()=>run("player.y-EYE_HEIGHT");
const approx=(v,w,label)=>assert(Math.abs(v-w)<.004,label+": expected "+w+" got "+v);
const landed=(map,x,z,top)=>{setup(map,x,z,top+1.65+.65);fall();approx(feet(),top,map+" landing");assert(run("isGrounded()&&!playerCollision(player.x,player.z,player.y)"),"standing on solid surface without overlap")};

// Standing and crouching keep the same supported feet position, but change eye and physical clearance.
setup("range",0,7.5,1.65);
run("menu=false;keys={};crouchToggle=false;update(1/120)");
const ty=run("eye()[1]"),poseY=run("localCombatPose()[3][1]");
run("keys.ControlLeft=true;update(1/120)");assert(run("player.crouched&&isGrounded()&&!$('stance').hidden"));approx(run("eye()[1]"),ty-.65,"crouched camera");approx(run("localCombatPose()[3][1]"),poseY-.65,"head hitbox drop");approx(run("localCombatPose()[14][1]"),.12,"feet remain on ground");
run("updateVertical(1/120,true)");assert(run("player.vy===0"),"crouch prevents jumping");
run("keys={};update(1/120)");assert(run("!player.crouched&&$('stance').hidden"),"release Ctrl stands");
run("crouchToggle=true;updateCrouch()");assert(run("player.crouched"));
run("$('tcrouch').onclick()");assert(run("!player.crouched"),"touch toggles");
run("keys={KeyW:true};for(let i=0;i<60;i++)update(1/120)");let standingDistance=7.5-run("player.z");
setup("range",0,7.5,1.65);run("menu=false;keys={ControlLeft:true,ShiftLeft:true,KeyW:true};for(let i=0;i<60;i++)update(1/120)");
let crouchDistance=7.5-run("player.z");approx(crouchDistance/standingDistance,.55,"movement speed even with sprint");
// Crouch can pass beneath a lower solid roof; you cannot stand up inside it.
setup("range",0,7.5,1.65);
run("prop(V(0,1.65,5.5),V(2,.25,2),'#666',0,true);buildPlayerCollisionGrid()");
walk(0,-.025,100);assert(run("player.z>6.7"),"standing blocked");
run("setCrouch(true)");walk(0,-.025,100);assert(run("player.z<5&&player.crouched"),"crouch under roof");
assert(run("!setCrouch(false)&&player.crouched"),"cannot stand into ceiling");
walk(0,-.025,100);assert(run("setCrouch(false)&&!player.crouched"),"stands when clear");
setup("crossfire",4.65,7.5,3.75);
run("setCrouch(true)");assert(run("raycast(eye(),V(0,0,-1),true).dist<1.5"),"sandbag blocks crouched muzzle sightline");
run("setCrouch(false)");assert(run("raycast(eye(),V(0,0,-1),true).dist>2"),"standing can see over bags");
assert(run("raycast(V(6.65,3.75,5),V(0,0,-1),true).dist<1.0"),"new tall bunker wall stops shots");
run("setCrouch(true);restart()");assert(run("!player.crouched&&!crouchToggle&&$('stance').hidden"),"reset clears crouch");
console.log("Crouch camera, bent stance/head hitbox, feet support, speed, jump, ceiling safety, cover, touch and reset passed.");
