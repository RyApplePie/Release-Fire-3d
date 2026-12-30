const fs=require('fs'),vm=require('vm'),assert=require('assert');
const code=fs.readFileSync('Release_Fire_3D_v0.57.1.html','utf8').split('<script>\n')[1].split('\n</script>')[0];
const listeners={doc:{},win:{},canvas:{}},elements={};
const gl=new Proxy({getShaderParameter:()=>true,getProgramParameter:()=>true},{get:(o,k)=>k in o?o[k]:(typeof k==="string"&&k.toUpperCase()===k?0:(...args)=>({}))});
let focused=true,captures=0;
const doc={pointerLockElement:null,hidden:false,hasFocus:()=>focused,addEventListener:(k,f)=>listeners.doc[k]=f,getElementById:elem,exitPointerLock(){this.pointerLockElement=null;listeners.doc.pointerlockchange?.()}};
function elem(id){return elements[id]??={id,setAttribute(){},style:{setProperty(){}},classList:{toggle(){}},checked:id==="effects",value:"1",getContext:()=>gl,addEventListener(k,f){if(id==="game")listeners.canvas[k]=f},focus(){},requestPointerLock(){captures++;doc.pointerLockElement=this;listeners.doc.pointerlockchange?.()},appendChild(){},firstElementChild:{style:{}}}}
const ctx=vm.createContext({console,Math,Float32Array,Array,Map,Set,Number,Date,URL,WebSocket,setInterval,clearInterval,setTimeout,clearTimeout,performance,document:doc,window:{addEventListener:(k,f)=>listeners.win[k]=f},matchMedia:()=>({matches:false}),requestAnimationFrame(){},innerWidth:1280,innerHeight:720,devicePixelRatio:1});
const run=s=>vm.runInContext(s,ctx),sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 run(code);run('play();keys.KeyW=true;fireHeld=true;aimHeld=true;moveStick=V(.5,0,0)');
 assert(run('!menu&&wasLocked'));
 const kd=(code,repeat=false)=>listeners.doc.keydown({code,repeat,preventDefault(){}});
 const ku=code=>listeners.doc.keyup({code});
 kd("KeyC");assert(run("player.crouched&&crouchToggle"));
 kd("KeyC",true);assert(run("player.crouched"));ku("KeyC");
 kd("KeyC");assert(run("!player.crouched&&!crouchToggle"));ku("KeyC");
 kd("ControlLeft");run("updateCrouch()");assert(run("player.crouched"));
 ku("ControlLeft");run("updateCrouch()");assert(run("!player.crouched"));
 kd("KeyC");assert(run("player.crouched"));
 // Chromium-style unlock BEFORE window blur.
 doc.pointerLockElement=null;listeners.doc.pointerlockchange();
 focused=false;listeners.win.blur();
 await sleep(250);assert(run('!menu&&!fireHeld&&!aimHeld&&!keys.KeyW&&!player.crouched&&!crouchToggle&&len(moveStick)===0'));
 focused=true;listeners.win.focus();const ammo=run('inventory[current].ammo');
 listeners.canvas.mousedown({button:0,preventDefault(){}});
 assert(run('wasLocked&&!menu'));assert.equal(run('inventory[current].ammo'),ammo);assert(captures>=2);
 // Blur BEFORE unlock (including visibility change), then regain focus.
 focused=false;doc.hidden=true;listeners.doc.visibilitychange();
 doc.pointerLockElement=null;listeners.doc.pointerlockchange();
 await sleep(230);doc.hidden=false;focused=true;listeners.win.focus();
 assert(run('!menu&&recaptureRequired'));
 listeners.canvas.mousedown({button:0,preventDefault(){}});
 assert(run('wasLocked&&!menu'));
 // Focused unlock, as when browser consumes Escape, still opens the menu.
 doc.pointerLockElement=null;listeners.doc.pointerlockchange();await sleep(250);
 assert(run('menu'));
 // Explicit Escape while not locked opens the menu as before.
 run('play()');listeners.doc.keydown({code:"Escape"});assert(run('menu'));
 console.log("Passed alt-tab (both blur/unlock orderings), visibility change, cleared held inputs, no accidental shot on recapture, focused Escape and explicit Escape.");
})().catch(e=>{console.error(e);process.exitCode=1});
