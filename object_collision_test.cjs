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

// Yard hedge, planter and fountain are solid, not just terrain.
landed("yard",10.5,13.3,2.35);
walk(.025,0,50);approx(feet(),2.35,"hedge top");assert(run("player.x>11.5"));
walk(.025,0,150);fall();approx(feet(),0,"step off hedge");assert(run("player.x>14.7"));
landed("yard",8.5,6.7,.70);
walk(.025,0,20);approx(feet(),.70,"planter top");assert(run("player.x>8.9"));
landed("yard",3.7,0,.99);
walk(0,.025,12);approx(feet(),.99,"fountain rim top");

// Stairs remain step-able; the terrain rise is not a wall.
setup("yard",24,18.2,1.65);
walk(0,-.025,300);approx(feet(),2.4,"terrace stairs");assert(run("player.z<11"));
walk(0,.025,300);approx(feet(),0,"walk back down stairs");

// Range objects: crates, barrels, deck and layered colliders.
landed("range",-9,-9,1.5);
walk(.025,0,30);approx(feet(),1.5,"crate top");assert(run("player.x>-8.5"));
walk(.025,0,130);fall();approx(feet(),0,"walk off crate");assert(run("player.x>-7.3"));
landed("range",-15,-16,1.1475);
walk(.02,0,18);approx(feet(),1.1475,"barrel top");
walk(.025,0,45);fall();approx(feet(),0,"walk off barrel");
landed("range",13,-37.5,1.025);

// Nothing teleports to the top when walking against the sides.
setup("range",-11,-9,1.65);
walk(.025,0,100);approx(feet(),0,"crate side");assert(run("player.x<=-10.65"));
setup("yard",10.5,11.75,1.65);
walk(0,.025,100);approx(feet(),0,"hedge side");assert(run("player.z<12.32"));
setup("range",-16,-16,1.65);
walk(.025,0,100);approx(feet(),0,"barrel side");assert(run("player.x<=-15.69"));

// Jump from level ground onto the low crate and resume moving.
setup("range",-2,-30.60,1.65);
run("updateVertical(1/120,true);for(let i=0;i<120;i++){movePlayer(0,-3.85/120);updateVertical(1/120,false);if(i>40&&isGrounded())break}");
approx(feet(),.95,"jump onto low crate");assert(run("player.z<-30.74&&isGrounded()"));
walk(.025,0,18);approx(feet(),.95,"move after landing");
run("updateVertical(1/120,true)");assert(run("player.vy>0"),"can jump again from top");
fall();approx(feet(),.95,"land on same crate again");

// A large downward step should catch the top, not tunnel through it.
setup("range",-9,-9,4.5);
run("player.vy=-25;updateVertical(.08,false)");approx(feet(),1.5,"swept landing");

// Indoor ceiling clips jumping head, not feet; no floor snap from below.
setup("range",-9,-9,5.8);
run("player.vy=4.4;updateVertical(.05,false)");assert(run("player.y<=5.83&&player.vy===0"));
console.log("Passed walking, landing and jumping on hedges, planters, fountain, terrace stairs, crates, barrels and range counter; solid sides, ledge falls, no tunneling, and ceiling collision.");
