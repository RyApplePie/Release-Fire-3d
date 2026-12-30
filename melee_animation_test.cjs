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







const c=client("Melee animations","range"),run=c.run;
run("menu=false;targets=[];let calls26=[];const origDraw26=draw;draw=(mesh,c,s,col,kind=0,axes)=>{calls26.push({mesh,c,s,col,kind,axes});};");
for(const [weapon,move,at] of [[4,"jab",.23],[4,"hook",.4],[5,"swing",.42],[5,"poke",.32],[4,"kick",.35],[5,"kick",.35]]){
 const views=[];
 for(const phase of [0,at*.5,at,at+(1-at)*.3,.95,1]){
  const result=JSON.parse(run(`current=${weapon};meleeMove="${move}";actionTime=1;action=1-${phase};guard=0;blockPulse=0;punchSide=1;calls26=[];drawWeapon();JSON.stringify(calls26)`));
  assert(result.length>10&&result.every(d=>d.c.every(Number.isFinite)&&d.s.every(Number.isFinite)&&d.axes?.every(a=>a.every(Number.isFinite))!==false),move+" finite geometry");
  views.push(result);
 }
 assert.notDeepEqual(views[0],views[2],move+" strike pose");
 assert.notDeepEqual(views[1],views[2],move+" distinct windup/contact");
 assert.deepEqual(views[0],views[5],move+" return to idle");
 run(`current=${weapon};cooldown=swapping=guard=action=0;attackLock=false;cancelMelee();let base26=0`.replace("let base26=0",""));
 assert(run(`meleeAttack("${move}")`));
 assert(run(`Math.abs(actionTime-meleeMoves["${move}"].duration)<1e-9`));
 const pending=run(`advanceMelee(actionTime*(${at}-.001));meleePending`);assert(pending,move+" not too early");
 assert(run("advanceMelee(actionTime*.002);!meleePending"),move+" same contact frame");
 assert(run("advanceMelee(actionTime);action===0&&meleeMove===null"),move+" finished");
}
for(const weapon of [4,5]){
 const guardPose=JSON.parse(run(`current=${weapon};meleeMove=null;action=0;guard=1;blockPulse=0;calls26=[];drawWeapon();JSON.stringify(calls26)`));
 const impact=JSON.parse(run("blockPulse=1;calls26=[];drawWeapon();JSON.stringify(calls26)"));
 assert.notDeepEqual(guardPose,impact,"block flinch");
 assert(impact.every(d=>d.c.every(Number.isFinite)&&d.s.every(Number.isFinite)));
}
run("current=4;guard=1;blockHeld=true;action=0;player.yaw=0;player.z=0;player.x=0;player.body=newBody();receiveMeleeStrike({atX:0,z:-1},13)");
assert(run("player.body.hp>96&&blockPulse===1"),"guard mechanics unchanged");
console.log("Jab, hook, swing, poke, both kicks, arm/shovel poses, guard impact, original strike frames and original block rules passed.");
