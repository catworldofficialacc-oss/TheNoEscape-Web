/* The No Escape — Elevator waiting lobby and the room-100 rocky cave ending */

let elevatorLobby=false,elevatorReady=false,elevatorVotes=new Set(),elevatorT=0,elevatorLaunched=false,elevatorKind="";
let jamSrc=null,jamGain=null,jamBuf=null;
caveEnding=false;cavePhase="";fallV=0;fallY=0;endT=0;landT=0;fallDust=[];room100Anim=null;custT=0;worldResetSent=false;
let fallMusicSrc=null,fallMusicGain=null,fallMusicBuf=null;
const BUILTIN_ROOM100_ANIM={
  duration:2.5,
  shots:[
    {t:0,player:{x:16.1,y:10.5,h:3.4,yaw:0,pose:0},cam:{x:14.302,y:6,z:10.684,lx:16.474,ly:4.4,lz:10.569,roll:0,fov:78,shake:0}},
    {t:1.1,player:{x:22.506,y:10.4,h:3.4,yaw:0,pose:0},cam:{x:14.302,y:6,z:10.684,lx:17.936,ly:4.4,lz:10.527,roll:0,fov:78,shake:0}},
    {t:1.4,player:{x:22.506,y:10.5,h:2.1,yaw:0,pose:0},cam:{x:19.556,y:6,z:10.369,lx:24,ly:4.4,lz:10.51,roll:0,fov:78,shake:0}},
    {t:1.7,player:{x:22.506,y:10.5,h:0.3,yaw:0,pose:0},cam:{x:24.8,y:6,z:10.6,lx:24,ly:4.4,lz:10.943,roll:0,fov:78,shake:0}},
    {t:2,player:{x:22.506,y:10.5,h:-2.8,yaw:0,pose:0},cam:{x:24.8,y:2.6,z:11.2,lx:24,ly:1.1,lz:11.027,roll:0,fov:78,shake:0}}
  ]
};
let socialLobby=false,danceT=0,dancers=[],circleIndex=-1,circleCountdown=[0,0,0],circleShown=[0,0,0],circleWait=[0,0,0],circleVotes=[new Set(),new Set(),new Set()];
const WORLD_CODES=Array.from({length:200},(_,i)=>"NOE"+String(i+1).padStart(3,"0"));
const SOCIAL_CIRCLES=[
  {x:14.3,y:7.5,r:1.35,label:"WORLD 1",color:0x59e6ff,css:"#59e6ff"},
  {x:18,y:7.5,r:1.35,label:"WORLD 2",color:0x9d7bff,css:"#9d7bff"},
  {x:21.7,y:7.5,r:1.35,label:"WORLD 3",color:0xff6ab5,css:"#ff6ab5"}
];
{
  const dl=$("worldCodes");
  if(dl)dl.innerHTML=WORLD_CODES.map(c=>'<option value="'+c+'"></option>').join("");
}

function makeElevatorJamBuffer(){
  const sr=22050,secs=24,n=sr*secs,buf=AC.createBuffer(1,n,sr),d=buf.getChannelData(0);
  const roots=[174.61,196,220,164.81],notes=[261.63,329.63,392,440,523.25,587.33];
  let seed=987654321;
  for(let i=0;i<n;i++){
    const t=i/sr,bar=Math.floor(t/2)%4,beat=t%1,root=roots[bar];
    const arp=notes[(Math.floor(t*4)+bar)%notes.length]*(bar===3?.5:1);
    let v=Math.sin(Math.PI*2*root*t)*.11+Math.sin(Math.PI*2*arp*t)*.075;
    v+=Math.sin(Math.PI*2*(root/2)*t)*.085;
    v+=Math.exp(-beat*14)*Math.sin(Math.PI*2*70*t)*.13;
    seed=(seed*1664525+1013904223)>>>0;
    v+=(seed/2147483648-1)*.022*(1-beat);
    const fade=Math.min(1,t/.5,(secs-t)/.5);
    d[i]=v*fade*.82;
  }
  return buf;
}
function startJamMusic(){
  if(jamSrc)return;
  const buf=jamBuf||(jamBuf=makeElevatorJamBuffer());
  jamSrc=AC.createBufferSource();jamGain=AC.createGain();jamGain.gain.value=0;
  jamSrc.buffer=buf;jamSrc.loop=true;jamSrc.connect(jamGain);jamGain.connect(masterGain);jamSrc.start();
  try{jamGain.gain.linearRampToValueAtTime(.85,AC.currentTime+.7)}catch(err){}
}
function stopJamMusic(){
  if(!jamSrc)return;
  const s=jamSrc,g=jamGain;jamSrc=null;jamGain=null;
  try{g.gain.cancelScheduledValues(AC.currentTime);g.gain.setValueAtTime(g.gain.value,AC.currentTime);g.gain.linearRampToValueAtTime(0,AC.currentTime+.35)}catch(err){}
  setTimeout(()=>{try{s.stop()}catch(err){}},400);
}

function makeDramaticFallBuffer(){
  const sr=22050,secs=6.4,n=Math.floor(sr*secs),buf=AC.createBuffer(1,n,sr),d=buf.getChannelData(0);
  const notes=[220,261.63,329.63,392,440,523.25,659.25,783.99],pad=[110,164.81,220];
  let seed=13579,phase=0;
  for(let i=0;i<n;i++){
    const t=i/sr,rise=Math.min(1,t/2.6);
    phase+=Math.PI*2*(42+86*rise*rise)/sr;
    const env=Math.min(1,t/.55,(secs-t)/.8);
    let v=Math.sin(phase)*.26+Math.sin(phase*.5)*.12;
    for(let k=0;k<pad.length;k++)v+=Math.sin(Math.PI*2*pad[k]*(1+.006*Math.sin(t*(.7+k)))*t)*.075*env;
    const step=Math.floor(t*12),beat=t*12-step;
    v+=Math.sin(Math.PI*2*notes[(step+(step>>2))%notes.length]*t)*.065*Math.exp(-beat*7)*Math.min(1,t/.35);
    const kb=t%.5;
    v+=Math.exp(-kb*16)*Math.sin(Math.PI*2*(68-26*Math.min(1,kb*3))*t)*.22;
    seed=(seed*1664525+1013904223)>>>0;
    const noise=seed/2147483648-1;
    v+=noise*.05*rise;
    const ht=t-2.35;
    if(ht>=0&&ht<.9){
      const he=Math.exp(-ht*5.5);
      v+=Math.sin(Math.PI*2*(58-34*Math.min(1,ht*2))*ht)*.5*he+noise*.28*he;
    }
    v*=Math.min(1,t/.25,(secs-t)/.7);
    d[i]=Math.tanh(v*1.4)*.92;
  }
  return buf;
}
function startDramaticMusic(){
  if(fallMusicSrc)return;
  if(AC.state==="suspended")try{AC.resume()}catch(err){}
  const buf=fallMusicBuf||(fallMusicBuf=makeDramaticFallBuffer());
  fallMusicSrc=AC.createBufferSource();fallMusicGain=AC.createGain();fallMusicGain.gain.value=0;
  fallMusicSrc.buffer=buf;fallMusicSrc.connect(fallMusicGain);fallMusicGain.connect(masterGain);fallMusicSrc.start();
  try{fallMusicGain.gain.linearRampToValueAtTime(1,AC.currentTime+.3)}catch(err){}
}
function stopDramaticMusic(fade){
  if(!fallMusicSrc)return;
  const s=fallMusicSrc,g=fallMusicGain;fallMusicSrc=null;fallMusicGain=null;
  const f=fade||.8;
  try{g.gain.cancelScheduledValues(AC.currentTime);g.gain.setValueAtTime(g.gain.value,AC.currentTime);g.gain.linearRampToValueAtTime(0,AC.currentTime+f)}catch(err){}
  setTimeout(()=>{try{s.stop()}catch(err){}},(f+.1)*1000);
}
function endingImpact(){
  if(AC.state==="suspended")try{AC.resume()}catch(err){}
  const now=AC.currentTime,n=Math.floor(AC.sampleRate*.62),buf=AC.createBuffer(1,n,AC.sampleRate),d=buf.getChannelData(0);
  for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.exp(-i/AC.sampleRate*7);
  const src=AC.createBufferSource();src.buffer=buf;
  const lp=AC.createBiquadFilter();lp.type="lowpass";
  lp.frequency.setValueAtTime(1800,now);lp.frequency.exponentialRampToValueAtTime(120,now+.5);
  const g=AC.createGain();g.gain.setValueAtTime(.5,now);g.gain.exponentialRampToValueAtTime(.0001,now+.6);
  src.connect(lp);lp.connect(g);g.connect(masterGain);src.start(now);src.stop(now+.62);
  const o=AC.createOscillator(),og=AC.createGain();o.type="sine";
  o.frequency.setValueAtTime(110,now);o.frequency.exponentialRampToValueAtTime(32,now+.55);
  og.gain.setValueAtTime(.0001,now);og.gain.exponentialRampToValueAtTime(.7,now+.02);og.gain.exponentialRampToValueAtTime(.0001,now+.7);
  o.connect(og);og.connect(masterGain);o.start(now);o.stop(now+.75);
}

function elevatorPeers(){
  return [...peers].filter(([id,p])=>id!==myID&&(!p.d||p.d.lobby!==false));
}
function liveWorldPeers(){
  return [...peers].filter(([id,p])=>id!==myID&&p.d&&!p.d.dead&&(p.d.lobby||p.d.social||p.d.room===room));
}
function activePlayerCount(){return 1+liveWorldPeers().length}
function openElevatorLobby(mode){
  try{if(typeof r100StopMusic==="function")r100StopMusic()}catch(err){}
  elevatorLobby=true;elevatorKind="elevator";socialLobby=false;elevatorReady=false;elevatorVotes=new Set();elevatorT=0;elevatorLaunched=false;
  started=false;dead=false;intro.on=false;paused=false;menuOn=false;
  $("start").style.display="none";$("menuOv").style.display="none";$("dead").style.display="none";
  const ov=$("elevatorOv");ov.style.display="flex";ov.classList.remove("closing");
  startJamMusic();updateElevatorUI();
}
function leaveElevator(){
  stopJamMusic();elevatorLobby=false;elevatorReady=false;elevatorKind="";
  const ov=$("elevatorOv");ov.style.display="none";ov.classList.remove("closing");
  if(multiplayer)stopMultiplayer();
  showMain();say("",0);
}
function toggleElevatorReady(){
  if(!elevatorLobby)return;
  elevatorReady=!elevatorReady;
  if(elevatorReady)elevatorVotes.add(myID);else elevatorVotes.delete(myID);
  if(multiplayer)mpSend({type:"ready",ready:elevatorReady});
  updateElevatorUI();checkElevatorStart();
}
function voteElevatorStart(){
  if(!elevatorLobby||elevatorT<30)return;
  elevatorVotes.add(myID);
  if(multiplayer)mpSend({type:"vote",from:myID});
  updateElevatorUI();checkElevatorStart();
}
function updateElevatorUI(){
  if(!elevatorLobby||!$("elevSlots"))return;
  const list=elevatorPeers(),total=Math.min(4,list.length+1);
  let html='<div class="elevSlot'+(elevatorReady?' ready':'')+'">YOU — '+censorText(myName)+(elevatorReady?' ✓ ready':'')+'</div>';
  for(let i=0;i<list.length&&i<3;i++){
    const [id,p]=list[i],d=p.d||{},ready=!!d.ready;
    if(ready)elevatorVotes.add(id);
    html+='<div class="elevSlot'+(ready?' ready':'')+'">'+censorText(d.name||id.slice(0,4))+(ready?' ✓ ready':' — waiting')+'</div>';
  }
  for(let i=list.length+1;i<4;i++)html+='<div class="elevSlot">OPEN SLOT — waiting</div>';
  $("elevSlots").innerHTML=html;
  const need=Math.ceil(total/2);
  $("elevTimer").textContent=elevatorT<30
    ?("Vote unlocks in "+Math.ceil(30-elevatorT)+"s")
    :("Vote to start — "+elevatorVotes.size+"/"+need+" votes");
  $("elevReadyBtn").textContent=elevatorReady?"READY ✓":"READY";
  $("elevVoteBtn").style.display=elevatorT>=30?"inline-block":"none";
}
function checkElevatorStart(){
  if(!elevatorLobby||elevatorLaunched)return;
  const list=elevatorPeers();
  const allReady=list.every(([id,p])=>id===myID?elevatorReady:!!(p.d&&p.d.ready));
  if(allReady&&(elevatorReady||list.length)){elevatorLaunch(false);return}
  if(elevatorT>=30&&elevatorVotes.size>=Math.ceil((list.length+1)/2))elevatorLaunch(false);
}
function elevatorTick(dt){
  if(!elevatorLobby)return;
  elevatorT+=dt;
  for(const id of [...elevatorVotes])if(id!==myID&&!peers.has(id))elevatorVotes.delete(id);
  updateElevatorUI();checkElevatorStart();
}
function elevatorLaunch(synced){
  if(!elevatorLobby||elevatorLaunched)return;
  elevatorLaunched=true;
  if(!synced&&multiplayer)mpSend({type:"start",from:myID});
  elevatorLobby=false;stopJamMusic();
  const ov=$("elevatorOv");ov.classList.add("closing");
  setTimeout(()=>{ov.style.display="none";ov.classList.remove("closing");restart()},600);
}

function resetWorldToRoom1(){
  if(elevatorLobby||socialLobby)return;
  worldResetSent=false;introSeen=false;minRoom=1;roomCache=new Map();encounterDone=new Set();
  room=1;dead=false;hidden=null;restart();say("World reset to room 1.",3);
}
function playAgain(){
  if(multiplayer&&!worldResetSent){worldResetSent=true;mpSend({type:"worldreset",from:myID,room:1})}
  $("endOv").style.display="none";resetWorldToRoom1();
}

/* ---------- The Escape Series: completion + end prompt ----------
   Finishing the game records a completion both games and the series menu can
   read. The end screen offers CONTINUE (next chapter) or QUIT TO MENU (the
   series hub, falling back to this game's menu when the hub is not running). */
const SERIES_PROGRESS_KEY="tne_series_progress_v1";
let seriesEndMarked=false;

function readSeriesProgress(){
  let p={};
  try{p=JSON.parse(localStorage.getItem(SERIES_PROGRESS_KEY)||"{}")||{}}catch(e){}
  try{
    const m=document.cookie.match(/(?:^|;\s*)tne_series_progress_v1=([^;]*)/);
    if(m){const c=JSON.parse(decodeURIComponent(m[1]))||{};for(const k in c)if(!p[k])p[k]=c[k]}
  }catch(e){}
  return p;
}
function writeSeriesProgress(p){
  try{localStorage.setItem(SERIES_PROGRESS_KEY,JSON.stringify(p))}catch(e){}
  try{
    if(location.protocol!=="file:")
      document.cookie=SERIES_PROGRESS_KEY+"="+encodeURIComponent(JSON.stringify(p))+"; path=/; max-age=31536000; SameSite=Lax";
  }catch(e){}
}
function markSeriesComplete(id){
  const p=readSeriesProgress();
  if(p[id]&&p[id].completedAt)return;
  p[id]={completedAt:Date.now()};
  writeSeriesProgress(p);
}

function seriesProbe(url){
  if(location.protocol==="file:")return Promise.resolve(false);
  return fetch(url,{method:"HEAD",cache:"no-store"}).then(r=>r.ok).catch(()=>false);
}
// The hub may be running on a sibling port. Its icons are reachable cross-origin
// even when fetch is not, so use an image probe.
function seriesFindHub(cb){
  const ports=[8020,8021,8022,8023,8024,8025,8026,8027,8028,8029];
  let i=0;
  (function next(){
    if(i>=ports.length){cb(null);return}
    const base="http://127.0.0.1:"+ports[i++]+"/The%20Escape%20Series/";
    const img=new Image();
    let done=false;
    const finish=ok=>{
      if(done)return;
      done=true;img.onload=img.onerror=null;
      if(ok)cb(base);else next();
    };
    img.onload=()=>finish(true);
    img.onerror=()=>finish(false);
    img.src=base+"assets/series-mark.svg?probe="+Date.now();
    setTimeout(()=>finish(false),900);
  })();
}

// The Underneath may also be running from its own launcher on a sibling port.
// Its loading art is a reliable cross-origin image probe.
function seriesFindUnder(cb){
  const ports=[8000,8010,8011,8012,8013];
  let i=0;
  (function next(){
    if(i>=ports.length){cb(null);return}
    const port=ports[i++];
    const img=new Image();
    let done=false;
    const finish=ok=>{
      if(done)return;
      done=true;img.onload=img.onerror=null;
      if(ok)cb("http://127.0.0.1:"+port+"/Start.html");else next();
    };
    img.onload=()=>finish(true);
    img.onerror=()=>finish(false);
    img.src="http://127.0.0.1:"+port+"/assets/loading/caves.jpg?probe="+Date.now();
    setTimeout(()=>finish(false),900);
  })();
}
function seriesAutoUrl(url){
  return url+(url.indexOf("?")>=0?"&":"?")+"autostart=1";
}
function seriesContinue(){
  const under="../TheUnderEscape-Linux/Start.html";
  seriesProbe(under).then(ok=>{
    if(ok){location.href=seriesAutoUrl(under);return}
    seriesFindHub(base=>{
      if(base){location.href=seriesAutoUrl(base.replace("/The%20Escape%20Series/","/TheUnderEscape-Linux/Start.html"));return}
      seriesFindUnder(url=>{
        if(url){location.href=seriesAutoUrl(url);return}
        const et=$("endText");
        if(et)et.textContent="The Underneath could not be reached. Open The Escape Series and choose Chapter 2.";
      });
    });
  });
}
function seriesQuitToMenu(){
  const hub="../The%20Escape%20Series/Start.html";
  seriesProbe(hub).then(ok=>{
    if(ok){location.href=hub;return}
    seriesFindHub(base=>{
      if(base){location.href=base+"Start.html";return}
      quitToMenu();
    });
  });
}
function checkWorldWipe(){
  if(!multiplayer||elevatorLobby||socialLobby||room===0||room===101)return;
  if(liveWorldPeers().length)return;
  if(!worldResetSent){worldResetSent=true;mpSend({type:"worldreset",from:myID,room, wipe:true})}
  resetWorldToRoom1();
}
function inEndHole(){
  return player.x>END_HOLE.x0+.35&&player.x<END_HOLE.x1-.35&&
         player.y>END_HOLE.y0+.35&&player.y<END_HOLE.y1-.35&&
         Math.abs(player.floorH-UPPER_H)<.7;
}
function loadRoom100Anim(){
  room100Anim=null;
  let v=null;
  try{const raw=localStorage.getItem("noe100Anim");if(raw)v=JSON.parse(raw)}catch(err){}
  if(!v||v.custom!==true||!Array.isArray(v.shots)||!v.shots.length)v=BUILTIN_ROOM100_ANIM;
  room100Anim={duration:Math.max(.5,+v.duration||4.2),shots:v.shots.slice().sort((a,b)=>(+a.t||0)-(+b.t||0))};
}
function room100AnimSample(t){
  if(!room100Anim)return null;
  const s=room100Anim.shots;
  if(t<=(+s[0].t||0))return s[0];
  if(t>=(+s[s.length-1].t||0))return s[s.length-1];
  for(let i=0;i<s.length-1;i++){
    const a=s[i],b=s[i+1],ta=+a.t||0,tb=+b.t||0;
    if(t>=ta&&t<=tb){
      const raw=(t-ta)/((tb-ta)||1),e=raw*raw*(3-2*raw);
      const L=(x,y,k)=>{
        const o={};
        for(const key of Object.keys(x||{})){
          if(x[key]&&typeof x[key]==="object")o[key]=L(x[key],y[key]||x[key],k);
          else o[key]=(+x[key]||0)+((+y[key]||0)-(+x[key]||0))*k;
        }
        return o;
      };
      return{t:t,player:L(a.player||{},b.player||{},e),cam:L(a.cam||{},b.cam||{},e)};
    }
  }
  return s[s.length-1];
}
function room100AnimCamera(){
  const s=room100AnimSample(custT);
  if(!s||!s.cam)return;
  const c=s.cam,sh=+c.shake||0,rr=v=>sh?rand(-v,v)*sh:0;
  const fov=Math.round(+c.fov||78);
  if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
  camera.position.set((+c.x||0)+rr(.1),(+c.y||0)+rr(.08),(+c.z||0)+rr(.1));
  camera.lookAt((+c.lx||0)+rr(.12),(+c.ly||0)+rr(.1),(+c.lz||0)+rr(.12));
  camera.rotateZ((+c.roll||0)+rr(.03));
}
function makeFallDust(){
  fallDust=[];
  const mat=new THREE.MeshBasicMaterial({color:0x8a8f99,fog:false});
  for(let i=0;i<34;i++){
    const m=new THREE.Mesh(new THREE.DodecahedronGeometry(rand(.05,.14),0),mat);
    m.position.set(player.x+rand(-1.1,1.1),(player.floorH||UPPER_H)-rand(0,2.5),player.y+rand(-1.1,1.1));
    world.add(m);
    fallDust.push({m:m,v:rand(2.2,4.6),rx:rand(-5,5),rz:rand(-4,4)});
  }
}
function startCaveEnding(synced){
  if(caveEnding)return;
  try{ window.Achievements&&window.Achievements.unlock&&window.Achievements.unlock('floor1_clear'); }catch{}
  loadRoom100Anim();
  const custom=!!room100Anim;
  caveEnding=true;cavePhase=custom?"custom":"fall";custT=0;fallV=0;fallY=player.floorH||UPPER_H;endT=0;landT=0;
  if(!custom)makeFallDust();
  if(!synced&&multiplayer)mpSend({type:"ending",from:myID});
  whoopStop();ambStop();crStop();stepSnd(false);
  try{if(typeof libStopMusic==="function")libStopMusic()}catch(err){}
  try{if(typeof r100StopMusic==="function")r100StopMusic()}catch(err){}
  startDramaticMusic();
  say("The floor gives way…",2.2);
}
let caveDoor=null,caveDoorOpen=0;
function buildRockyCave(){
  cavePhase="cave";endT=0;custT=0;fallDust=[];clearWorld();
  stopDramaticMusic(1.1);endingImpact();
  caveDoor=null;caveDoorOpen=0;
  const floorMat=new THREE.MeshBasicMaterial({color:0x2a2d33,fog:false});
  const rockMat=new THREE.MeshBasicMaterial({color:0x545861,fog:false});
  const darkMat=new THREE.MeshBasicMaterial({color:0x1f2228,fog:false});
  const wallMat=new THREE.MeshBasicMaterial({color:0x3a3f48,fog:false});
  // Rocky cave hallway (walk forward to Room 101)
  const hallW=4.2, hallL=34;
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(hallW+6, hallL+8), floorMat);
  floor.rotation.x=-Math.PI/2; floor.position.set(0,0, -hallL/2); world.add(floor);
  const ceil=new THREE.Mesh(new THREE.PlaneGeometry(hallW+6, hallL+8), darkMat);
  ceil.rotation.x=Math.PI/2; ceil.position.set(0,4.2, -hallL/2); world.add(ceil);
  // side walls / jagged rocks
  for(let z=1; z>-hallL-2; z-=1.2){
    for(const side of [-1,1]){
      const x = side*(hallW/2 + .25 + Math.random()*.35);
      const h = 2.2 + Math.random()*2.2;
      const w = .8 + Math.random()*1.2;
      const rock=new THREE.Mesh(new THREE.BoxGeometry(w, h, 1.1+Math.random()*1.1), Math.random()<.4?darkMat:wallMat);
      rock.position.set(x, h/2 - .05, z + (Math.random()-.5)*.4);
      rock.rotation.y = (Math.random()-.5)*.35;
      rock.rotation.z = side*(Math.random()*.12);
      world.add(rock);
      // pointy spikes
      if(Math.random()<.55){
        const spike=new THREE.Mesh(new THREE.ConeGeometry(.22+Math.random()*.35, .9+Math.random()*1.8, 5), darkMat);
        spike.position.set(x - side*(.1+Math.random()*.2), h + .2, z + (Math.random()-.5)*.5);
        spike.rotation.z = side*(.25+Math.random()*.35);
        spike.rotation.x = (Math.random()-.5)*.25;
        world.add(spike);
      }
      // ceiling stalactites
      if(Math.random()<.35){
        const hang=new THREE.Mesh(new THREE.ConeGeometry(.16+Math.random()*.25, 1.0+Math.random()*1.8, 5), darkMat);
        hang.position.set(side*(Math.random()*(hallW/2-.4)), 4.1, z + (Math.random()-.5)*.6);
        hang.rotation.x=Math.PI;
        world.add(hang);
      }
    }
    // floor rocks / rubble
    if(Math.random()<.7){
      const r=new THREE.Mesh(new THREE.DodecahedronGeometry(.18+Math.random()*.45,0), Math.random()<.5?darkMat:rockMat);
      r.position.set((Math.random()-.5)*(hallW-1.2), .08, z + (Math.random()-.5)*.7);
      r.rotation.set(Math.random()*2,Math.random()*2,Math.random()*2);
      r.scale.y=.5+Math.random()*1.2; world.add(r);
    }
  }
  // back cave wall behind spawn
  for(let i=0;i<10;i++){
    const b=new THREE.Mesh(new THREE.DodecahedronGeometry(.6+Math.random()*1.1,0), i%2?darkMat:rockMat);
    b.position.set((Math.random()-.5)*5, .8+Math.random()*2.2, 2.2 + Math.random()*1.2);
    b.scale.set(1+.6*Math.random(), .8+Math.random()*1.4, 1+Math.random());
    world.add(b);
  }
  // Rocky metal Room 101 door at end
  const doorZ = -hallL + 1.2;
  const frameMat = new THREE.MeshBasicMaterial({color:0x6a6f78,fog:false});
  const doorMat = new THREE.MeshBasicMaterial({color:0x59606a,fog:false});
  const metalDark = new THREE.MeshBasicMaterial({color:0x2d3138,fog:false});
  const trimMat = new THREE.MeshBasicMaterial({color:0x8a9099,fog:false});
  // frame
  const frameL=new THREE.Mesh(new THREE.BoxGeometry(.35,3.2,.45), frameMat); frameL.position.set(-1.25,1.6,doorZ); world.add(frameL);
  const frameR=new THREE.Mesh(new THREE.BoxGeometry(.35,3.2,.45), frameMat); frameR.position.set(1.25,1.6,doorZ); world.add(frameR);
  const frameT=new THREE.Mesh(new THREE.BoxGeometry(2.85,.35,.45), frameMat); frameT.position.set(0,3.05,doorZ); world.add(frameT);
  // rocky wall around door
  for(let i=0;i<18;i++){
    const rr=new THREE.Mesh(new THREE.DodecahedronGeometry(.35+Math.random()*.7,0), Math.random()<.4?darkMat:rockMat);
    const side = i<9?-1:1;
    rr.position.set(side*(1.8+Math.random()*1.8), .4+Math.random()*3.6, doorZ + (Math.random()-.5)*1.2);
    rr.scale.y=.7+Math.random()*1.4; world.add(rr);
  }
  // door leaf (pivot on left)
  const pivot=new THREE.Group(); pivot.position.set(-1.05,0,doorZ);
  const leaf=new THREE.Group(); leaf.position.set(1.05,0,0);
  const panel=new THREE.Mesh(new THREE.BoxGeometry(2.05,2.8,.16), doorMat); panel.position.set(0,1.45,0); leaf.add(panel);
  const plate=new THREE.Mesh(new THREE.BoxGeometry(1.2,.42,.05), metalDark); plate.position.set(0,2.18,.09); leaf.add(plate);
  const knob=new THREE.Mesh(new THREE.SphereGeometry(.07,10,10), trimMat); knob.position.set(.72,1.25,.12); leaf.add(knob);
  const bolt1=new THREE.Mesh(new THREE.BoxGeometry(.16,.5,.06), trimMat); bolt1.position.set(-.72,1.0,.1); leaf.add(bolt1);
  const bolt2=new THREE.Mesh(new THREE.BoxGeometry(.16,.5,.06), trimMat); bolt2.position.set(-.72,1.9,.1); leaf.add(bolt2);
  // rocky metal details
  for(let i=0;i<7;i++){
    const d=new THREE.Mesh(new THREE.DodecahedronGeometry(.09+Math.random()*.12,0), i%2?trimMat:metalDark);
    d.position.set(-.55+Math.random()*1.1, .35+Math.random()*2.1, .1); d.scale.z=.4; leaf.add(d);
  }
  pivot.add(leaf); world.add(pivot);
  // ROOM 101 label
  const c=document.createElement('canvas'); c.width=256; c.height=96;
  const g=c.getContext('2d');
  g.fillStyle='#1b1f26'; g.fillRect(0,0,256,96);
  g.strokeStyle='#8a9099'; g.lineWidth=8; g.strokeRect(6,6,244,84);
  g.fillStyle='#d7dbe2'; g.font='bold 44px monospace'; g.textAlign='center'; g.textBaseline='middle';
  g.fillText('ROOM 101',128,50);
  const tex=new THREE.CanvasTexture(c);
  const label=new THREE.Mesh(new THREE.PlaneGeometry(1.05,.4), new THREE.MeshBasicMaterial({map:tex,transparent:true,fog:false}));
  label.position.set(0,2.55,doorZ+.13); world.add(label);

  caveDoor={pivot:pivot,leaf:leaf,x:0,z:doorZ,open:false};

  const glow=new THREE.PointLight(0x8ea2b8,1.2,22); glow.position.set(0,3.2,-6); world.add(glow);
  const glow2=new THREE.PointLight(0x6f88aa,.9,18); glow2.position.set(0,2.6,-22); world.add(glow2);
  const glow3=new THREE.PointLight(0xa7b8cc,1.0,10); glow3.position.set(0,2.2,doorZ+2.5); world.add(glow3);

  player.x=0;player.y=-1.5;player.level=0;player.floorH=0;player.yaw=-Math.PI/2;player.pitch=0;moving=false;
  if(multiplayer&&!worldResetSent){worldResetSent=true;mpSend({type:"worldreset",from:myID,room:100,completed:true})}
  say("A rocky cave... there's a door ahead. Room 101.",4);
}
function endingTick(dt){
  endT+=dt;
  if(cavePhase==="custom"){
    custT+=dt;
    const s=room100AnimSample(custT),p=s&&s.player;
    if(p){
      if(p.x!=null)player.x=+p.x;
      if(p.y!=null)player.y=+p.y;
      if(p.h!=null)player.floorH=+p.h;
      if(p.yaw!=null)player.yaw=+p.yaw;
    }
    if(custT>=room100Anim.duration)buildRockyCave();
    return;
  }
  if(cavePhase==="fall"){
    fallV+=24*dt;fallY-=fallV*dt;player.floorH=fallY;player.yaw+=dt*.35;
    const camY=fallY+2.3;
    for(const d of fallDust){
      d.m.rotation.x+=d.rx*dt;d.m.rotation.z+=d.rz*dt;
      d.m.position.y+=d.v*dt;
      if(d.m.position.y>camY+1.2){
        d.m.position.set(player.x+rand(-1.1,1.1),fallY-rand(1.5,6),player.y+rand(-1.1,1.1));
      }
    }
    if(fallY<-10){fallY=-10;player.floorH=fallY;cavePhase="land";landT=0;endT=0}
  }else if(cavePhase==="land"){
    landT+=dt;
    player.floorH=-10+Math.sin(landT*24)*.09*Math.max(0,1-landT*2.2);
    player.yaw+=dt*.1;
    if(landT>.85)buildRockyCave();
  }else if(cavePhase==="cave"){
    // Player walks the rocky cave hallway to Room 101.
    player.floorH=Math.sin(endT*.45)*.02;
    if(!(typeof menuOn!=='undefined' && menuOn) && !(typeof paused!=='undefined' && paused) && !(typeof dead!=='undefined' && dead)){
      let f=0,s=0;
      if(keys.w||keys.arrowup)f++; if(keys.s||keys.arrowdown)f--; if(keys.d||keys.arrowright)s++; if(keys.a||keys.arrowleft)s--;
      moving=!!(f||s);
      if(moving){
        const l=Math.hypot(f,s);f/=l;s/=l;
        const sp=player.speed*(!(typeof crouching!=='undefined' && crouching)&&keys.shift?1.65:1)*((typeof crouching!=='undefined' && crouching)?.48:1);
        const mx=(Math.cos(player.yaw)*f-Math.sin(player.yaw)*s)*sp*dt;
        const mz=(Math.sin(player.yaw)*f+Math.cos(player.yaw)*s)*sp*dt;
        if(canMove(player.x+mx,player.y))player.x+=mx;
        if(canMove(player.x,player.y+mz))player.y+=mz;
        try{stepSnd(!(typeof crouching!=='undefined' && crouching),keys.shift&&!(typeof crouching!=='undefined' && crouching))}catch{}
      } else { try{stepSnd(false)}catch{} }
    } else { moving=false; try{stepSnd(false)}catch{} }
    if(caveDoor && caveDoor.open){
      caveDoorOpen = Math.min(1, caveDoorOpen + dt*1.8);
      if(caveDoor.pivot) caveDoor.pivot.rotation.y = -caveDoorOpen*1.35;
      // Once opened, stop (freeze in place) as requested.
      if(caveDoorOpen>=1){
        cavePhase="door_opened";
        endT=0;
        moving=false; try{stepSnd(false)}catch{}
        const ov=$("endOv"); if(ov) ov.style.display="flex";
        const et=$("endText"); if(et) et.textContent="You opened the door to Room 101...";
        if(!seriesEndMarked){seriesEndMarked=true;markSeriesComplete("noescape")}
      }
    }
  }else if(cavePhase==="door_opened"){
    // Stop/freeze at the opened Room 101 door.
    player.floorH=0;
    moving=false;
    try{stepSnd(false)}catch{}
  }
}

function addSocialDancer(kind,x,y,s){
  let g;
  if(kind==="crat"||kind==="giant"){
    const v=makeCratView({level:0});g=v.g;
    if(kind==="giant"){g.scale.setScalar((s||1)*2.1);v.e.visible=true;v.e.scale.setScalar(1.5)}
    else g.scale.setScalar(s||1);
  }else if(kind==="rush"){
    g=new THREE.Group();
    sph(M.cat,0,0,0,.78,g);
    for(const z of [-.19,.19]){
      sph(M.glowCyan,.66,.1,z,.12,g);
      sph(M.tealGlow,.66,.1,z,.26,g);
    }
    g.scale.setScalar(s||1);
  }else{
    g=new THREE.Group();
    const tex=new THREE.TextureLoader().load("assets/Ambush.png");tex.encoding=THREE.sRGBEncoding;
    const spr=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthWrite:false,fog:false}));
    spr.scale.set(3.2,3.2,1);g.add(spr);g.scale.setScalar(s||1);
  }
  if(!g.parent)world.add(g);
  g.position.set(x,0,y);
  dancers.push({kind:kind,g:g,x:x,y:y,phase:Math.random()*Math.PI*2,spin:(Math.random()<.5?-1:1)*(.4+Math.random()*.8)});
}
function makeCircleLabel(text,css,x,y){
  const c=document.createElement("canvas");c.width=256;c.height=64;
  const g=c.getContext("2d");g.fillStyle="rgba(0,0,0,.55)";g.fillRect(0,0,256,64);
  g.fillStyle=css;g.font="bold 32px monospace";g.textAlign="center";g.textBaseline="middle";g.fillText(text,128,34);
  const tex=new THREE.CanvasTexture(c);
  const spr=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthTest:false,fog:false}));
  spr.position.set(x,1.6,y);spr.scale.set(2.5,.62,1);world.add(spr);return spr;
}
function buildSocialWorld(){
  clearWorld();dancers=[];danceT=0;
  COLS=24;ROWS=14;CY=7;UPPER_H=0;WALL_H=5.4;
  map=Array.from({length:ROWS},()=>Array(COLS).fill("."));
  for(let y=0;y<ROWS;y++)map[y][11]="#";
  for(let y=CY-1;y<=CY+1;y++)map[y][11]=".";
  items=[];lights=[];doors=[];roomDoors=[];mainDoors=[];room=0;
  player.x=3.5;player.y=CY+.5;player.level=0;player.floorH=0;player.yaw=0;player.pitch=0;
  const floorMat=new THREE.MeshBasicMaterial({color:0x20242c,fog:false});
  const tileMat=new THREE.MeshBasicMaterial({color:0x2c3340,fog:false});
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(COLS,ROWS),floorMat);floor.rotation.x=-Math.PI/2;floor.position.set(COLS/2,0,ROWS/2);world.add(floor);
  for(let x=1;x<COLS-1;x+=2)for(let y=1;y<ROWS-1;y+=2){const tile=new THREE.Mesh(new THREE.PlaneGeometry(1.8,1.8),tileMat);tile.rotation.x=-Math.PI/2;tile.position.set(x+.5,.01,y+.5);world.add(tile)}
  for(let x=0;x<COLS;x++)for(const y of [0,ROWS-1]){const w=new THREE.Mesh(new THREE.BoxGeometry(1,WALL_H,1),tileMat);w.position.set(x+.5,WALL_H/2,y+.5);world.add(w)}
  for(let y=1;y<ROWS-1;y++)for(const x of [0,COLS-1]){const w=new THREE.Mesh(new THREE.BoxGeometry(1,WALL_H,1),tileMat);w.position.set(x+.5,WALL_H/2,y+.5);world.add(w)}
  const divider=new THREE.Mesh(new THREE.BoxGeometry(.3,WALL_H,ROWS-2),tileMat);divider.position.set(11,WALL_H/2,ROWS/2);world.add(divider);
  const arch=new THREE.Mesh(new THREE.BoxGeometry(.4,1.6,3.2),floorMat);arch.position.set(11,4.6,CY+.5);world.add(arch);
  for(const c of SOCIAL_CIRCLES){
    c.mat=new THREE.MeshBasicMaterial({color:c.color,fog:false});
    c.ring=new THREE.Mesh(new THREE.RingGeometry(c.r-.16,c.r,48),c.mat);
    c.ring.rotation.x=-Math.PI/2;c.ring.position.set(c.x,.04,c.y);world.add(c.ring);
    const pad=new THREE.Mesh(new THREE.CircleGeometry(c.r-.18,48),new THREE.MeshBasicMaterial({color:0x123c4a,fog:false}));
    pad.rotation.x=-Math.PI/2;pad.position.set(c.x,.03,c.y);world.add(pad);
    c.sprite=makeCircleLabel(c.label,c.css,c.x,c.y);
    const l=new THREE.PointLight(c.color,1.1,9);l.position.set(c.x,2.2,c.y);world.add(l);
  }
  addSocialDancer("crat",12.8,4.8,1);
  addSocialDancer("crat",16.1,10.4,1);
  addSocialDancer("giant",19.7,4.8,1);
  addSocialDancer("rush",13.4,10.6,1.25);
  addSocialDancer("amb",22.7,10.5,1);
  const glow=new THREE.PointLight(0x55ccff,1.5,24);glow.position.set(6,4,CY+.5);world.add(glow);
}
function openSocialLobby(){
  if(socialLobby)return;
  try{if(typeof libStopMusic==="function")libStopMusic()}catch(err){}
  try{if(typeof r100StopMusic==="function")r100StopMusic()}catch(err){}
  whoopStop();ambStop();crStop();stepSnd(false);startJamMusic();
  elevatorLobby=true;elevatorKind="social";socialLobby=true;elevatorReady=false;elevatorVotes=new Set();
  circleIndex=-1;circleCountdown=[0,0,0];circleShown=[0,0,0];circleWait=[0,0,0];circleVotes=[new Set(),new Set(),new Set()];
  started=false;dead=false;paused=false;menuOn=false;intro.on=false;
  $("start").style.display="none";$("menuOv").style.display="none";$("dead").style.display="none";
  $("endOv").style.display="none";$("elevatorOv").style.display="none";$("socialBar").style.display="block";
  buildSocialWorld();updateCircleUI();
  say("Lobby — the entities are frozen in a dance. Walk right into the glowing circle to join a world.",4);
  requestLock();
}
function leaveSocialLobby(){
  stopJamMusic();
  circleIndex=-1;if(multiplayer)mpSend({type:"circle",join:false,index:-1,from:myID});
  socialLobby=false;elevatorLobby=false;elevatorKind="";
  circleCountdown=[0,0,0];circleShown=[0,0,0];circleWait=[0,0,0];circleVotes=[new Set(),new Set(),new Set()];
  $("socialBar").style.display="none";$("circleCount").style.display="none";
  _elevatorQuit();
}
function moveSocialPlayer(dt){
  let f=0,s=0;
  if(keys.w||keys.arrowup)f=1;else if(keys.s||keys.arrowdown)f=-1;
  if(keys.d||keys.arrowright)s=1;else if(keys.a||keys.arrowleft)s=-1;
  if(!f&&!s){moving=false;stepSnd(false);return}
  const l=Math.hypot(f,s);f/=l;s/=l;
  const sp=player.speed*(keys.shift?1.5:1)*dt;
  const dx=(Math.cos(player.yaw)*f-Math.sin(player.yaw)*s)*sp;
  const dy=(Math.sin(player.yaw)*f+Math.cos(player.yaw)*s)*sp;
  if(canMove(player.x+dx,player.y))player.x+=dx;
  if(canMove(player.x,player.y+dy))player.y+=dy;
  moving=true;stepSnd(true,keys.shift?1.25:1);
}
function circlePeers(i){
  return [...peers].filter(([id,p])=>id!==myID&&p.d&&p.d.circle&&!p.d.dead&&(p.d.circleIndex==null?0:p.d.circleIndex)===i);
}
function circleTotal(i){return (circleIndex===i?1:0)+circlePeers(i).length}
function voteCircleStart(){
  if(!socialLobby||circleIndex<0)return;
  const i=circleIndex;
  if(circleWait[i]<30||circleCountdown[i]>0)return;
  circleVotes[i].add(myID);
  if(multiplayer)mpSend({type:"circleVote",index:i,from:myID});
  updateCircleUI();checkCircleVote(i);
}
function checkCircleVote(i){
  if(!socialLobby||i<0||circleCountdown[i]>0)return;
  const total=circleTotal(i);
  if(circleVotes[i].size>=Math.ceil(total/2)){
    circleCountdown[i]=5;circleShown[i]=5;
    if(multiplayer)mpSend({type:"countdown",t:5,index:i,from:myID});
  }
}
function currentSocialCircle(){
  for(let i=0;i<SOCIAL_CIRCLES.length;i++){
    const c=SOCIAL_CIRCLES[i];
    if(Math.hypot(player.x-c.x,player.y-c.y)<c.r)return i;
  }
  return -1;
}
function updateCircleUI(){
  const el=$("circleStatus"),cnt=$("circleCount");
  if(el){
    const counts=SOCIAL_CIRCLES.map((c,i)=>circleTotal(i)+"/4").join("  ");
    let tail=" — step into a glowing circle";
    if(circleIndex>=0){
      tail=" — in "+(circleIndex+1);
      if(circleCountdown[circleIndex]>0)tail+=" — starting";
      else if(circleWait[circleIndex]<30)tail+=" — vote in "+Math.ceil(30-circleWait[circleIndex])+"s";
      else tail+=" — VOTE READY";
    }
    el.textContent="Circles: "+counts+tail;
  }
  const vb=$("circleVoteBtn");
  if(vb){
    const voted=circleIndex>=0&&circleVotes[circleIndex].has(myID);
    const canVote=circleIndex>=0&&circleWait[circleIndex]>=30&&circleCountdown[circleIndex]<=0;
    vb.style.display=canVote?"inline-block":"none";
    vb.textContent=voted?"VOTED ✓":"VOTE START";
    vb.disabled=!!voted;
  }
  for(let i=0;i<SOCIAL_CIRCLES.length;i++){
    const c=SOCIAL_CIRCLES[i];
    if(c.mat)c.mat.color.setHex(i===circleIndex?0xffffff:c.color);
    if(c.sprite)c.sprite.material.opacity=i===circleIndex?1:.78;
  }
  if(cnt){
    let active=-1;
    for(let i=0;i<circleCountdown.length;i++)if(circleCountdown[i]>0){active=i;break}
    if(active>=0){cnt.style.display="block";cnt.textContent=String(Math.max(1,Math.ceil(circleCountdown[active])))}
    else if(SOCIAL_CIRCLES.some((c,i)=>circleTotal(i)>=4)){cnt.style.display="block";cnt.textContent="STARTING"}
    else cnt.style.display="none";
  }
}
function launchFromCircle(i){
  stopJamMusic();
  circleIndex=-1;circleCountdown=[0,0,0];circleShown=[0,0,0];circleWait=[0,0,0];circleVotes=[new Set(),new Set(),new Set()];
  socialLobby=false;elevatorLobby=false;elevatorKind="";
  $("socialBar").style.display="none";$("circleCount").style.display="none";
  restart();
}
function socialTick(dt){
  danceT+=dt;
  for(const d of dancers){
    d.g.position.y=Math.abs(Math.sin(danceT*2.4+d.phase))*.28;
    d.g.rotation.y=Math.sin(danceT*1.7+d.phase)*.55+d.spin*danceT*.25;
    d.g.rotation.z=Math.sin(danceT*3.1+d.phase)*.12;
  }
  moveSocialPlayer(dt);
  updateRemoteAvatars(dt);updatePlayerAvatar();
  const inCircle=currentSocialCircle();
  if(inCircle!==circleIndex){
    if(circleIndex>=0){circleVotes[circleIndex].delete(myID);circleWait[circleIndex]=0}
    circleIndex=inCircle;
    if(inCircle>=0){circleWait[inCircle]=0;circleVotes[inCircle].clear()}
    if(multiplayer)mpSend({type:"circle",join:inCircle>=0,index:inCircle,from:myID});
  }
  for(let i=0;i<SOCIAL_CIRCLES.length;i++){
    const total=circleTotal(i);
    if(total>0)circleWait[i]+=dt;
    else{circleWait[i]=0;circleVotes[i].clear()}
    const okIds=new Set(circlePeers(i).map(([id])=>id));
    if(circleIndex===i)okIds.add(myID);
    for(const id of [...circleVotes[i]])if(!okIds.has(id))circleVotes[i].delete(id);
    if(total>=4&&circleCountdown[i]<=0){circleCountdown[i]=5;circleShown[i]=5;if(multiplayer)mpSend({type:"countdown",t:5,index:i,from:myID})}
    if(total<4&&circleCountdown[i]>0&&circleVotes[i].size===0){circleCountdown[i]=0;circleShown[i]=0;if(multiplayer)mpSend({type:"countdown",t:0,index:i,from:myID})}
    if(circleCountdown[i]>0){
      circleCountdown[i]-=dt;
      const shown=Math.max(0,Math.ceil(circleCountdown[i]));
      if(shown>0&&shown!==circleShown[i]){circleShown[i]=shown;if(multiplayer)mpSend({type:"countdown",t:shown,index:i,from:myID})}
      if(circleCountdown[i]<=0){launchFromCircle(i);return}
    }
  }
  updateCircleUI();
}

const _elevatorMPHandle=mpHandle;
mpHandle=function(m){
  if(m.to&&m.to!==myID)return;
  if(m.type==="worldreset"){
    if(m.from&&m.from===myID)return;
    if(!elevatorLobby&&!socialLobby)resetWorldToRoom1();
    return;
  }
  if(m.type==="full"){
    if(socialLobby){
      say("That world is full — 4 players maximum.",4);
      if(circleIndex>=0){circleVotes[circleIndex].delete(myID);circleWait[circleIndex]=0}
      circleIndex=-1;if(multiplayer)mpSend({type:"circle",join:false,index:-1,from:myID});updateCircleUI();return;
    }
    if(elevatorLobby){say("That world is full — 4 players maximum. Leaving elevator.",4);leaveElevator()}
    return;
  }
  if(m.type==="start"&&elevatorLobby&&!socialLobby){if(!m.from||m.from!==myID)elevatorLaunch(true);return}
  if(m.type==="ending"&&!caveEnding){startCaveEnding(true);return}
  if(m.type==="circleVote"&&socialLobby){
    const idx=Number.isInteger(m.index)?Math.max(0,Math.min(2,m.index)):-1;
    if(idx>=0&&m.from){circleVotes[idx].add(m.from);checkCircleVote(idx);updateCircleUI()}
    return;
  }
  if(m.type==="circle"){
    const p=peers.get(m.from),idx=Number.isInteger(m.index)?m.index:-1;
    if(p)p.d={...(p.d||{}),circle:!!m.join,circleIndex:idx,social:true,lobby:true};
    if(socialLobby&&m.from){
      if(idx>=0&&m.join){circleWait[idx]=0;circleVotes[idx].clear()}
      else for(let i=0;i<circleVotes.length;i++)if(circleVotes[i].delete(m.from))circleWait[i]=0;
      updateCircleUI();
    }
    return;
  }
  if(m.type==="countdown"&&socialLobby){
    const t=Number(m.t)||0,idx=Number.isInteger(m.index)?Math.max(0,Math.min(2,m.index)):0;
    if(t<=0){circleCountdown[idx]=0;circleShown[idx]=0;updateCircleUI()}
    else{circleCountdown[idx]=Math.min(5,t);circleShown[idx]=Math.ceil(circleCountdown[idx]);updateCircleUI()}
    return;
  }
  if(elevatorLobby&&!socialLobby&&m.type==="vote"){if(m.from)elevatorVotes.add(m.from);updateElevatorUI();checkElevatorStart();return}
  if(elevatorLobby&&!socialLobby&&m.type==="ready"){
    const p=peers.get(m.from);if(p)p.d={...(p.d||{}),ready:!!m.ready,lobby:true};
    if(m.ready&&m.from)elevatorVotes.add(m.from);else if(m.from)elevatorVotes.delete(m.from);
    updateElevatorUI();checkElevatorStart();return;
  }
  const isNew=m.from&&m.from!==myID&&!peers.has(m.from);
  if(isNew&&(m.type==="hello"||m.type==="state")&&multiplayer&&
     (m.room===room||m.lobby||m.social)&&activePlayerCount()>=3){
    mpSend({type:"full",to:m.from});return;
  }
  if(isNew&&elevatorLobby&&!socialLobby)elevatorT=0;
  _elevatorMPHandle(m);
  if(m.type==="dead"){
    const p=peers.get(m.from);if(p)p.d={...(p.d||{}),dead:true};
    checkWorldWipe();return;
  }
  if(elevatorLobby&&!socialLobby)updateElevatorUI();
  if(socialLobby)updateCircleUI();
};

const _elevatorUpdate=update;
update=function(dt){
  if(elevatorLobby){if(socialLobby)socialTick(dt);else elevatorTick(dt);return}
  if(caveEnding){endingTick(dt);return}
  _elevatorUpdate(dt);
  // Room 100's exit is gated by the fuse puzzle when that script is present.
  if(room===100&&!locked&&player.level===1&&!hidden&&!dead&&!intro.on&&inEndHole()&&typeof openFuseLock!=="function")startCaveEnding(false);
};
const _tneEndingTick=endingTick;
endingTick=function(dt){const r=_tneEndingTick(dt);recordReplayTick(dt);return r};
const _elevatorCanMove=canMove;
canMove=function(x,y){
  if(caveEnding){
    // Allow walking only in rocky cave hallway before door is opened.
    if(typeof cavePhase!=='undefined' && cavePhase==='cave') return _elevatorCanMove(x,y);
    return false;
  }
  if(elevatorLobby&&!socialLobby)return false;
  return _elevatorCanMove(x,y)
};
const _elevatorRestart=restart;
restart=function(){
  try{if(typeof r100StopMusic==="function")r100StopMusic()}catch(err){}
  stopDramaticMusic(.35);
  caveEnding=false;cavePhase="";landT=0;custT=0;fallDust=[];worldResetSent=false;
  socialLobby=false;elevatorLobby=false;elevatorKind="";
  circleIndex=-1;circleCountdown=[0,0,0];circleShown=[0,0,0];circleWait=[0,0,0];circleVotes=[new Set(),new Set(),new Set()];dancers=[];
  $("endOv").style.display="none";$("socialBar").style.display="none";$("circleCount").style.display="none";
  _elevatorRestart();
};
const _elevatorDie=die;
die=function(){
  const r=_elevatorDie.apply(this,arguments);
  if(multiplayer&&room>0&&room<101){
    mpSend({type:"dead",from:myID,room:room});
    setTimeout(checkWorldWipe,1200);
  }
  return r;
};
const _elevatorQuit=quitToMenu;
quitToMenu=function(){
  try{if(typeof r100StopMusic==="function")r100StopMusic()}catch(err){}
  stopJamMusic();stopDramaticMusic(.35);caveEnding=false;
  if(multiplayer&&!socialLobby&&!elevatorLobby){openSocialLobby();return}
  if(socialLobby){leaveSocialLobby();return}
  elevatorLobby=false;elevatorKind="";
  $("elevatorOv").style.display="none";$("endOv").style.display="none";
  _elevatorQuit();
};
const _elevatorPlayAgain=typeof playAgain==="function"?playAgain:null;

/* ---------- The Escape Series hand-off: ?autostart=1 starts a new session ---------- */
(function(){
  let q=null;
  try{ q=new URLSearchParams(location.search); }catch(e){}
  if(!q || q.get('autostart')!=='1')return;
  // Consume the marker so refreshing later returns to the normal title menu.
  q.delete('autostart');
  try{
    const qs=q.toString();
    history.replaceState(null,'',location.pathname+(qs?'?'+qs:'')+location.hash);
  }catch(e){}
  let ran=false;
  function begin(){
    if(ran)return;
    ran=true;
    try{ if(typeof AC!=='undefined' && AC.state==='suspended') AC.resume(); }catch(e){}
    try{
      newSession();
    }catch(err){
      try{ console.error('[series] autostart failed',err); }catch(e){}
      try{ const st=document.getElementById('start'); if(st) st.style.display='flex'; }catch(e){}
    }
  }
  addEventListener('tne-loading-done', begin, {once:true});
  // Fallback if there is no loading screen or it already finished.
  if(!document.getElementById('loadScreen') || window.__loadingActive===false) setTimeout(begin,0);
})();
