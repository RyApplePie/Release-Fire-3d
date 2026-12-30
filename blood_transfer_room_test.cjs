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


(async()=>{const clients=[];try{
 const a=client("Attacker","range"),b=client("Observer","range");clients.push(a,b);
 a.elem("netCreate").onclick();await until(()=>a.run("online()"),"create");
 b.elem("netCode").value=a.run("net.room");b.elem("netJoin").onclick();await until(()=>b.run("online()")&&a.run("net.peers.size===1"),"join");
 a.run("play()");b.run("play()");await until(()=>b.run("[...net.peers.values()][0].ready"),"ready");
 // Test confirmed cosmetic event through server's real reliable attack path. Move into range.
 const move=async(c,x,z)=>{const start=JSON.parse(c.run("JSON.stringify([player.x,player.y,player.z])"));const n=Math.max(1,Math.ceil(Math.hypot(x-start[0],z-start[2])/.5));for(let i=1;i<=n;i++){const p=start.map((v,j)=>v+([x,1.65,z][j]-v)*i/n);c.run("[player.x,player.y,player.z]="+JSON.stringify(p)+";net.lastRelayTime=0;netTick()");await sleep(40)}};
 await move(a,0,7.5);await move(b,0,6);await until(()=>a.run("tickPeers(1/60);Math.abs([...net.peers.values()][0].pos[2]-6)<.08")&&b.run("protectionLeft()===0"),"positions/protection");
 a.run("switchWeapon(5);swapping=0;player.yaw=0;net.lastRelayTime=0;netTick()");await sleep(180);
 a.run("const victim=pvpTargets()[0],q=mix(victim.nodes[0],victim.nodes[1],.6),d=norm(sub(q,eye()));pvpSend('melee',5,eye(),d,[{id:victim.remoteId,life:victim.life,center:false,groups:[{seg:0,pellets:1,left:0,pos:q}]}],{move:'swing'})");
 await until(()=>b.run("player.body.hp<100&&weaponBlood([...net.peers.values()][0],5)>0")&&a.run("weaponBlood(player,5)>0"),"confirmed melee transfer");
 assert(b.run("injuryLevel(player.body.damage.torso)>0&&player.marks.length>0"));
 b.run("const attacker=[...net.peers.values()][0],saved=attacker.transfer;applyPeerState(attacker,{...attacker,transfer:{bad:true},x:attacker.goal[0],y:attacker.goal[1],z:attacker.goal[2]},performance.now(),'direct')");
 assert(b.run("attacker.transfer===saved&&weaponBlood(attacker,5)>0"));
 console.log("Passed real two-client confirmed shovel blood, visible region damage, and local cosmetic state protection.");
 }finally{clients.forEach(c=>c.leave())}})().catch(e=>{console.error(e);process.exitCode=1});
