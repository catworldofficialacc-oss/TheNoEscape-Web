/* The No Escape — YOUR MODS
 * The Libary: room 50, blind giant Cratling, silent crouch, shape/book code lock.
 * This file loads last, so it wraps the original functions without changing other rooms.
 */

const LIB_CORE_SHAPES=["circle","square","triangle"];
const LIB_SHAPE_NAMES={circle:"Circle",square:"Square",triangle:"Triangle",star:"Star",moon:"Moon"};
const LIB_HEARING_RANGE=11;
let libDarkSrc=null,libGiantLight=null,libMusicSrc=null,libMusicGain=null,libMusicBuf=null;
let r100Src=null,r100Gain=null,r100Buf=null;

function ensureGiantLight(){
  // The giant is self-lit; a red point light only painted glowing patches on the walls.
  if(libGiantLight){libGiantLight.visible=false;libGiantLight.intensity=0}
  return null;
}
function libGiantGlow(on){
  if(!giant.view)return;
  const active=room===50&&giant.active;
  const aura=giant.view.userData.aura,ring=giant.view.userData.ring;
  if(aura){aura.visible=!!on;aura.material.opacity=on?.42:0}
  if(ring){ring.visible=active||!!on;ring.material.opacity=on?.75:.35}
  for(const c of giant.view.children){
    const m=c.material;
    if(m&&m.emissive)m.emissive.setHex(on?0x2a1a18:active?0x16191f:0x000000);
  }
}

function libDarkStop(){
  if(!libDarkSrc)return;
  try{libDarkSrc.stop()}catch(err){}
  libDarkSrc=null;
}
function libIntroFovReset(){
  if(camera.fov!==74){camera.fov=74;camera.updateProjectionMatrix()}
}

// Two-minute suspense soundtrack: assets/sounds/library-suspense.wav, with a generated fallback.
function makeLibraryMusicBuffer(){
  const sr=22050,secs=120,n=sr*secs,buf=AC.createBuffer(1,n,sr),d=buf.getChannelData(0),TAU=Math.PI*2;
  let p55=0,p58=0,p110=0,p116=0,p311=0,p466=0,p932=0;
  const i55=TAU*55/sr,i58=TAU*58/sr,i110=TAU*110/sr,i116=TAU*116/sr,i311=TAU*311/sr,i466=TAU*466/sr,i932=TAU*932/sr;
  let seed=123456789,noise=0;
  for(let i=0;i<n;i++){
    const t=i/sr;
    seed=(seed*1664525+1013904223)>>>0;
    noise=noise*.992+((seed/2147483648)-1)*.008;
    const beat=(t%1.25)/1.25;
    const heart=Math.exp(-beat*13)+.55*Math.exp(-Math.pow((beat-.2)/.055,2));
    const swell=.5+.5*Math.sin(TAU*t/secs);
    const pulse=.5+.5*Math.sin(TAU*t/20);
    let v=Math.sin(p55)*.14+Math.sin(p58)*.11;
    v+=Math.sin(p110)*.055+Math.sin(p116)*.045;
    v+=(Math.sin(p311)*.022+Math.sin(p466)*.016)*(.35+.65*pulse);
    v+=noise*.55*(.25+.75*swell);
    v+=heart*.16*(.6+.4*Math.sin(p55));
    if((t>28&&t<34)||(t>68&&t<74)||(t>98&&t<104)){
      const st=t<34?28:t<74?68:98;
      v+=Math.sin(p932)*.028*Math.sin(Math.PI*(t-st)/6);
    }
    const fade=Math.min(1,t/1.5,(secs-t)/1.5);
    d[i]=v*fade*.95;
    p55+=i55;p58+=i58;p110+=i110;p116+=i116;p311+=i311;p466+=i466;p932+=i932;
  }
  return buf;
}
function libStartMusic(){
  if(room!==50||dead||menuOn||libMusicSrc)return;
  const buf=SFX.librarySuspense||(libMusicBuf||(libMusicBuf=makeLibraryMusicBuffer()));
  libMusicSrc=AC.createBufferSource();
  libMusicGain=AC.createGain();
  libMusicGain.gain.value=0;
  libMusicSrc.buffer=buf;
  libMusicSrc.loop=true;
  libMusicSrc.connect(libMusicGain);
  libMusicGain.connect(masterGain);
  libMusicSrc.start();
  libMusicGain.gain.linearRampToValueAtTime(.9,AC.currentTime+1);
}
function libStopMusic(){
  if(!libMusicSrc)return;
  const s=libMusicSrc,g=libMusicGain;
  libMusicSrc=null;libMusicGain=null;
  if(g){
    try{
      g.gain.cancelScheduledValues(AC.currentTime);
      g.gain.setValueAtTime(g.gain.value,AC.currentTime);
      g.gain.linearRampToValueAtTime(0,AC.currentTime+.35);
    }catch(err){}
  }
  setTimeout(function(){try{s.stop()}catch(err){}},400);
}
function libStopAllAudio(){
  libStopMusic();r100StopMusic();libDarkStop();stopDeathSound();whoopStop();ambStop();stepSnd(false);crStop();
}

// Room 100: crazy fast remix of the library theme, from room100-suspense.wav.
function makeRoom100MusicBuffer(){
  const sr=22050,secs=60,n=sr*secs,buf=AC.createBuffer(1,n,sr),d=buf.getChannelData(0),TAU=Math.PI*2;
  let seed=987654321;
  for(let i=0;i<n;i++){
    const t=i/sr,beatLen=60/162,beat=(t%beatLen)/beatLen,bar=t%(beatLen*2);
    seed=(seed*1664525+1013904223)>>>0;
    const noise=seed/2147483648-1;
    const kick=Math.sin(TAU*(160*Math.exp(-beat*22)+45)*t)*Math.exp(-beat*18);
    const snare=noise*Math.exp(-bar*22)*(bar<.07?1:0);
    const hat=noise*Math.exp(-((t%beatLen)/(beatLen/2))*34);
    const bass=Math.sin(TAU*55*t)+.3*Math.sin(TAU*58.27*t);
    const arp=Math.sin(TAU*(311+83*(Math.floor(t*8)%5))*t);
    const dread=Math.sin(TAU*77.8*t)+.82*Math.sin(TAU*69.3*t)+.55*Math.sin(TAU*103.8*t);
    const heart=(t%(beatLen*4)<.24?Math.exp(-(t%(beatLen*4))*26)*Math.sin(TAU*58*t)*.7:0);
    const whisper=noise*(.5+.5*Math.sin(TAU*t/7))*Math.exp(-((t%(beatLen*8))/(beatLen*8))*4)*.16;
    d[i]=(kick*.44+snare*.16+hat*.07+bass*.11+arp*.05+dread*.08+heart*.28+whisper)*Math.min(1,t/.05,(secs-t)/.05);
  }
  return buf;
}
function r100StartMusic(){
  if(room!==100||dead||menuOn||paused||intro.on||preloading||caveEnding||r100Src)return;
  const buf=SFX.room100Music||(r100Buf||(r100Buf=makeRoom100MusicBuffer()));
  r100Src=AC.createBufferSource();r100Gain=AC.createGain();
  r100Gain.gain.value=0;r100Src.buffer=buf;r100Src.loop=true;
  r100Src.connect(r100Gain);r100Gain.connect(masterGain);r100Src.start();
  r100Gain.gain.linearRampToValueAtTime(.82,AC.currentTime+1.2);
}
function r100StopMusic(){
  if(!r100Src)return;
  const s=r100Src,g=r100Gain;r100Src=null;r100Gain=null;
  if(g){
    try{
      g.gain.cancelScheduledValues(AC.currentTime);
      g.gain.setValueAtTime(g.gain.value,AC.currentTime);
      g.gain.linearRampToValueAtTime(0,AC.currentTime+.4);
    }catch(err){}
  }
  setTimeout(function(){try{s.stop()}catch(err){}},450);
}
function r100SyncMusic(){
  if(room===100&&introSeen&&!intro.on&&!preloading&&!dead&&!menuOn&&!paused&&!caveEnding)r100StartMusic();
  else if(room!==100)r100StopMusic();
}

function libClone(v){return v?JSON.parse(JSON.stringify(v)):null}
function libName(s){return LIB_SHAPE_NAMES[s]||String(s||"")}
function libSolidProp(x,y){
  if(room!==50||!items)return false;
  return items.some(o=>o.type==="bookshelf"&&Math.abs(x-o.x)<1.1+.45&&Math.abs(y-o.y)<.32+.45);
}
function libEnsureLibraryShelves(){
  if(room!==50)return false;
  let changed=false;
  for(let x=4;x<=COLS-6;x+=4)for(const y of [8.15,12.85]){
    if(items.some(o=>o.type==="bookshelf"&&Math.abs(o.x-(x+.5))<.01&&Math.abs(o.y-y)<.01))continue;
    items.push({type:"bookshelf",x:x+.5,y,level:0});changed=true;
  }
  return changed;
}
function libClearOldHallways(){
  if(room!==50||!map)return false;
  let changed=false;
  if(!Array.isArray(roomDoors)||roomDoors.length){roomDoors=[];changed=true}
  for(let y=1;y<ROWS-1;y++){
    const row=map[y];
    if(Array.isArray(row)){
      for(let x=1;x<COLS-1;x++)if(row[x]!=="."){row[x]=".";changed=true}
    }else{
      const src=String(row||"");let out="";
      for(let x=0;x<COLS;x++)out+=(x>0&&x<COLS-1)?".":(src[x]||"#");
      if(out!==src){map[y]=out;changed=true}
    }
  }
  return changed;
}
function libSetupLibraryWorld(){
  let changed=false;
  if(libClearOldHallways())changed=true;
  if(libEnsureLibraryShelves())changed=true;
  if(changed){mainDoors=[];renderCurrent()}
  return changed;
}

function makeLibraryState(){
  const nums=shuffle([2,3,4,6,7,8,9]).slice(0,5);
  const order=shuffle(LIB_CORE_SHAPES.slice());
  return {
    active:true,
    order,
    books:[
      {shape:"circle",num:nums[0],read:false},
      {shape:"square",num:nums[1],read:false},
      {shape:"triangle",num:nums[2],read:false},
      {shape:"star",num:nums[3],read:false},
      {shape:"moon",num:nums[4],read:false}
    ],
    noteRead:false,
    solved:false,
    cutscene:false
  };
}
function libraryCode(){
  if(!library||!library.order)return "";
  return library.order.map(s=>{
    const b=(library.books||[]).find(x=>x.shape===s);
    return b?String(b.num):"";
  }).join("");
}

function resetGiant(){
  libStopAllAudio();
  giant.active=false;giant.x=0;giant.y=0;giant.mode="patrol";giant.target=null;
  giant.waypoints=[];giant.waypoint=0;giant.repathT=0;giant.heardT=0;giant.age=0;giant.grace=0;giant.dx=1;giant.dy=0;
  giant.panicT=0;giant.panicGrace=0;giant.target=null;
  if(giant.view)giant.view.visible=false;
}
function ensureGiantView(){
  if(giant.view){
    if(giant.view.parent!==world)world.add(giant.view);
    return giant.view;
  }
  const g=new THREE.Group();
  const skin=new THREE.MeshBasicMaterial({color:0x000000,fog:false});
  const dark=new THREE.MeshBasicMaterial({color:0x000000,fog:false});
  const eye=new THREE.MeshBasicMaterial({color:0xffffff,fog:false});
  const bandage=new THREE.MeshBasicMaterial({color:0xe8dcc0,fog:false});
  const auraMat=new THREE.MeshBasicMaterial({color:0xff2a18,transparent:true,opacity:.30,depthWrite:false,side:THREE.BackSide,fog:false});
  const eyeGlowMat=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.35,depthWrite:false,fog:false});
  const ringMat=new THREE.MeshBasicMaterial({color:0xff3a20,transparent:true,opacity:.5,depthWrite:false,fog:false});
  // Giant cratling: huge round cat head, oversized ears, burning white eyes.
  sph(skin,0,1.08,0,1,g).scale.set(1.15,1,.98);
  for(const z of [-.68,.68]){
    const ear=new THREE.Mesh(coneG,skin);
    ear.scale.set(2.3,1.9,2.3);ear.position.set(-.05,1.9,z);ear.rotation.x=z>0?.3:-.3;g.add(ear);
  }
  for(const z of [-.46,.46]){
    const halo=sph(eyeGlowMat,.98,1.14,z,.38,g);halo.renderOrder=2;
    const eyeball=sph(eye,.98,1.14,z,.27,g);eyeball.renderOrder=3;
    const pupil=box(dark,1.2,1.14,z,.04,.3,.075,g);pupil.renderOrder=4;
  }
  const aura=sph(auraMat,0,1.02,0,1.35,g);aura.visible=false;aura.renderOrder=-1;g.userData.aura=aura;
  const ring=new THREE.Mesh(new THREE.TorusGeometry(1.05,.06,6,32),ringMat);
  ring.rotation.x=-Math.PI/2;ring.position.y=.07;ring.renderOrder=2;ring.visible=false;g.add(ring);g.userData.ring=ring;
  const wrap=box(bandage,.8,1.65,0,.07,.18,1.25,g);wrap.renderOrder=3;
  // Heavy little body so it still reads as a giant, not a normal cratling.
  sph(skin,-.17,.42,0,1,g).scale.set(.9,.78,.8);
  for(const z of [-.48,.48])box(skin,-.12,.15,z,.56,.44,.46,g);
  // Thin rim shell keeps the pure-black Cratling silhouette readable in the dark.
  const rimMat=new THREE.MeshBasicMaterial({color:0x9aa1ad,side:THREE.BackSide,transparent:true,opacity:.78,depthWrite:false,fog:false});
  for(const m of g.children.filter(c=>c.isMesh&&c.material===skin).slice()){
    const rim=new THREE.Mesh(m.geometry,rimMat);
    rim.position.copy(m.position);rim.rotation.copy(m.rotation);
    rim.scale.copy(m.scale).multiplyScalar(1.075);rim.renderOrder=1;g.add(rim);
  }
  g.scale.setScalar(1.55);g.visible=false;world.add(g);
  giant.view=g;return g;
}
function spawnGiant(quiet=false){
  if(room!==50||dead||intro.on||preloading)return;
  resetGiant();
  giant.active=true;
  giant.x=player.x<COLS/2?COLS-4:2;
  giant.y=CY+.5;
  giant.mode="patrol";giant.dx=Math.sign(player.x-giant.x)||-1;giant.dy=0;giant.repathT=0;
  giant.grace=3;
  ensureGiantView().visible=true;
  libStartMusic();
  if(!quiet)say("A blind giant Cratling waits at the far end. Ctrl crouches silently — never touch it.",5);
}
function buildGiantWaypoints(){
  giant.waypoints = [
    {x:15.43,y:10.54},
    {x:10.51,y:10.09},
    {x:4.53,y:9.94},
    {x:2.41,y:8.24},
    {x:3.18,y:6.57},
    {x:13.98,y:6.39},
    {x:15.31,y:8.61},
    {x:9.46,y:10.62},
    {x:4.11,y:10.47},
    {x:2.56,y:12.29},
    {x:2.78,y:14.47},
    {x:6.51,y:14.39},
    {x:14.48,y:14.42},
    {x:14.36,y:11.04},
    {x:3.08,y:10.82}
  ];
  giant.waypoint = 0;
  giant.repathT = 1e9;
}
function moveGiant(tx,ty,speed,dt){
  const dx=tx-giant.x,dy=ty-giant.y,d=Math.hypot(dx,dy);
  if(d<.0001)return;
  giant.dx=dx/d;giant.dy=dy/d;
  const step=Math.min(speed*dt,d),nx=giant.x+giant.dx*step,ny=giant.y+giant.dy*step;
  const gx=nx+Math.sign(giant.dx)*.45,gy=ny+Math.sign(giant.dy)*.45;
  if(!solid(gx,giant.y)&&!libSolidProp(gx,giant.y))giant.x=nx;
  if(!solid(giant.x,gy)&&!libSolidProp(giant.x,gy))giant.y=ny;
}
function updateGiant(dt){
  if(!giant.active||dead||intro.on||menuOn||paused||libLockOpen||replay||freeCam)return;
  const px=player.x,py=player.y;
  if((giant.panicT||0)>0){
    // During the panic the giant bolts away; it only kills if the player
    // still touches it once the panic grace has run out.
    if(Math.hypot(px-giant.x,py-giant.y)<1.05&&(giant.panicGrace||0)<=0)die("blindgiant");
    // Scared of being dead (failed crucifix attempt): bolt in a random direction.
    giant.mode="panic";
    giant.panicT=Math.max(0,(giant.panicT||0)-dt);
    giant.panicGrace=Math.max(0,(giant.panicGrace||0)-dt);
    if(!giant.target||Math.hypot(giant.target.x-giant.x,giant.target.y-giant.y)<1.0){
      if(giant.panicT>0.35){
        const away=Math.atan2(py,giant.y)+rand(-1.35,1.35);
        giant.dx=Math.cos(away);giant.dy=Math.sin(away);
        giant.target={x:clamp(giant.x+Math.cos(away)*rand(16,30),1.6,COLS-2.6),y:clamp(giant.y+Math.sin(away)*rand(16,30),CY-1.6,CY+1.6)};
      }
    }
    if(giant.target)moveGiant(giant.target.x,giant.target.y,8.2,dt);
    if(giant.panicT<=0){giant.mode="patrol";giant.target=null;giant.waypoints=[];giant.repathT=0;giant.heardT=0;}
    return;
  }
  giant.age+=dt;
  giant.grace=Math.max(0,(giant.grace||0)-dt);
  const guarded=giant.grace>0;
  const _gh=(window.TNEMods&&TNEMods.get().giantHear)||0;
  const _hr=LIB_HEARING_RANGE*(_gh>0?1.8:1);
  const _gd=Math.hypot(px-giant.x,py-giant.y);
  const noisy=!!moving&&!crouching&&!hidden;
  const _soft=_gh>0&&!!moving&&!hidden&&crouching&&_gd<_hr*.45;
  const was=giant.mode;
  if(guarded){
    giant.mode="patrol";giant.target=null;giant.heardT=0;
  }else if(_gh>=0&&(noisy||_soft)&&_gd<_hr){
    giant.mode="chase";giant.target={x:px,y:py};giant.heardT=4.5;giant.repathT=0;
  }else if(giant.mode==="chase"){
    if(_gh>=0&&(noisy||_soft)){giant.target={x:px,y:py};giant.heardT=4.5}
    else giant.heardT-=dt;
    if(giant.heardT<=0){giant.mode="patrol";giant.target=null;giant.waypoints=[];giant.repathT=0}
  }
  if(!guarded&&was!=="chase"&&giant.mode==="chase")say("It heard you!",2);

  let tx,ty,sp;
  if(giant.mode==="chase"&&giant.target){
    tx=giant.target.x;ty=giant.target.y;sp=4.2;
    if(!noisy&&Math.hypot(tx-giant.x,ty-giant.y)<.6){
      giant.target={x:clamp(tx+rand(-1.6,1.6),1.6,COLS-2.6),y:clamp(ty+rand(-1.4,1.4),CY-1.6,CY+1.6)};
    }
  }else{
    giant.repathT-=dt;
    if(!giant.waypoints.length||giant.repathT<=0)buildGiantWaypoints();
    const wp=giant.waypoints[giant.waypoint%giant.waypoints.length];
    tx=wp.x;ty=wp.y;sp=1.55;
    if(Math.hypot(tx-giant.x,ty-giant.y)<.55){
      giant.waypoint++;
      if(giant.waypoint>=giant.waypoints.length)giant.waypoints=[];
    }
  }
  moveGiant(tx,ty,sp,dt);
  if(!guarded&&Math.hypot(px-giant.x,py-giant.y)<1.05){
    if(typeof heldCrossReady==="function"&&heldCrossReady()&&typeof consumeHeldCross==="function"&&consumeHeldCross()){
      // The blind giant cannot be crucified: the attempt fails and it panics.
      giant.mode="panic";
      giant.panicT=rand(6.5,9);
      giant.panicGrace=rand(0.5,1.5);
      giant.target=null;
      const away=Math.atan2(py-giant.y,px-giant.x)+rand(-1.35,1.35);
      giant.dx=Math.cos(away);giant.dy=Math.sin(away);
      giant.target={x:clamp(giant.x+Math.cos(away)*rand(16,30),1.6,COLS-2.6),y:clamp(giant.y+Math.sin(away)*rand(16,30),CY-1.6,CY+1.6)};
      say("The blind giant cannot be crucified! Terrified of being dead, it panics and charges off in a random direction!",5.5);
      try{window.Achievements&&window.Achievements.unlock&&window.Achievements.unlock('blindgiant_crucify')}catch(e){}
    }else die("blindgiant");
  }
}
function syncLibrary(dt){
  if(dead){libStopMusic();libDarkStop();stopDeathSound()}
  const cinematic=!!(intro.kind==="library"&&intro.on);
  const show=room===50&&giant.active&&!dead&&(!intro.on||cinematic)&&!menuOn&&!replay&&!freeCam&&!libLockOpen;
  if(!show){
    if(giant.view)giant.view.visible=false;
    if(libGiantLight)libGiantLight.visible=false;
    libGiantGlow(false);
    return;
  }
  const g=ensureGiantView();g.visible=true;
  g.position.set(giant.x,0,giant.y);
  libGiantGlow(cinematic);
  if(libGiantLight)libGiantLight.visible=false;
  if(cinematic&&intro.t>=5&&intro.t<8)g.rotation.y+=dt*20;
  else{
    const want=Math.atan2(-giant.dy,giant.dx);
    let diff=want-g.rotation.y;
    while(diff>Math.PI)diff-=Math.PI*2;
    while(diff<-Math.PI)diff+=Math.PI*2;
    g.rotation.y+=diff*Math.min(1,dt*5);
  }
  const rage=cinematic&&intro.t<8?Math.sin(clock*11)*.06:0;
  g.scale.setScalar(1.55*(1+rage+.02*Math.sin(clock*4)));
}

// ===== ROOM 50 INTRO CUTSCENE =====
function libStomp(x,y){
  giant.x=x;giant.y=y;giant.dx=Math.sign(player.x-x)||-1;giant.dy=0;
  boom();
  for(let i=0;i<7;i++)fxAdd(x+rand(-1.1,1.1),y+rand(-1.1,1.1),rand(.45,1.15));
}
function startLibraryIntro(){
  if(room!==50||dead||intro.on||preloading||!library)return false;
  library.cutscene=true;
  started=true;paused=false;menuOn=false;dead=false;
  crouching=false;moving=false;stepSnd(false);
  whoopStop();ambStop();libDarkStop();crats=[];
  rush={state:"done",t:1e9,x:-3};amb={state:"done",t:1e9,x:-3,dir:1,passes:0,total:0};
  intro={on:true,onScene:true,kind:"library",t:0,s1:false,s2:false,s3:false,s4:false,dl:false,dlStop:false,dlFrom:null};
  player.x=2.5;player.y=CY+.5;player.yaw=0;player.pitch=0;
  giant.active=true;giant.mode="cutscene";giant.x=COLS-4;giant.y=CY+.5;giant.dx=-1;giant.dy=0;
  giant.target=null;giant.waypoints=[];giant.heardT=0;giant.grace=0;
  ensureGiantView().visible=true;
  libStartMusic();
  say("");
  for(const id of ["stats","slotbar","msg","hint"]){const el=$(id);if(el)el.style.display="none"}
  $("intro").style.display="block";$("intro").style.transform="";
  roomCache.set(room,snapshotRoom());
  return true;
}
function maybeStartLibraryIntro(){
  if(room!==50||preloading||dead||intro.on||!library||library.cutscene)return false;
  return startLibraryIntro();
}
function libSyncGiant(){
  if(room!==50)return;
  if(intro.on&&intro.kind==="library"){
    giant.active=true;giant.mode="cutscene";giant.x=COLS-4;giant.y=CY+.5;
    giant.target=null;giant.waypoints=[];giant.heardT=0;giant.grace=0;
    ensureGiantView().visible=true;libStartMusic();return;
  }
  if(!preloading&&!maybeStartLibraryIntro())spawnGiant(true);
}
function libIntroTick(dt){
  if(!intro.on||intro.kind!=="library")return;
  intro.t+=dt;
  const t=intro.t;
  if(!intro.s1&&t>=.2){intro.s1=true;boom()}
  if(!intro.s2&&t>=2.2){intro.s2=true;libStomp(COLS-5,CY+.5)}
  if(!intro.s3&&t>=3.5){intro.s3=true;libStomp(11,CY+1.1)}
  if(!intro.s4&&t>=4.8){intro.s4=true;libStomp(6,CY-1.1)}
  if(t>=5.1&&t<8.2){
    const k=clamp((t-5.1)/3.1,0,1);
    giant.mode="cutscene";
    giant.x=clamp(player.x+1+(1-k)*9,3,COLS-3);
    giant.y=CY+.5+Math.sin(t*5)*1.1;
    giant.dx=-1;giant.dy=0;
  }
  if(t>=8.2){
    if(!intro.dl){
      intro.dl=true;
      intro.dlFrom={x:giant.x,y:giant.y};
      libDarkStop();
      if(SFX.darklight)try{libDarkSrc=startSrc(SFX.darklight,.65,false)}catch(err){libDarkSrc=null}
    }
    if(intro.dlFrom){
      const k=clamp((t-8.2)/1.5,0,1),ease=1-Math.pow(1-k,3);
      giant.mode="cutscene";
      giant.x=intro.dlFrom.x+(COLS-4-intro.dlFrom.x)*ease;
      giant.y=intro.dlFrom.y+(CY+.5-intro.dlFrom.y)*ease;
      giant.dx=1;giant.dy=0;
      if(k<1&&Math.random()<.35)fxAdd(giant.x+rand(-.5,.5),giant.y+rand(-.5,.5),rand(.25,.6));
    }
    if(t>=10.5&&!intro.dlStop){intro.dlStop=true;libDarkStop()}
  }
  if(t>=11.5)endLibraryIntro();
}
const LIB_CUTSCENE_CAM=[
  {t:0,cam:{x:7.87,y:2.85,z:10.93},look:{x:12.7,y:1.6,z:10.5},fov:78,shake:1},
  {t:2,cam:{x:11.59,y:2.85,z:12.91},look:{x:14,y:1.6,z:10.5},fov:78,shake:1},
  {t:5,cam:{x:18.17,y:2.85,z:12.65},look:{x:13,y:1.6,z:10.5},fov:78,shake:0.8},
  {t:6,cam:{x:-0.02,y:2.85,z:11.74},look:{x:15.5,y:1.6,z:10.5},fov:78,shake:0.25},
  {t:7,cam:{x:8.38,y:2.85,z:8.7},look:{x:8.42,y:1.6,z:17.59},fov:78,shake:1},
  {t:7.5,cam:{x:6.57,y:2.85,z:10.72},look:{x:14.11,y:1.6,z:10.38},fov:78,shake:0},
  {t:8,cam:{x:8.92,y:2.85,z:11.98},look:{x:8.6,y:1.6,z:8.06},fov:78,shake:2.3},
  {t:10,cam:{x:17.25,y:2.85,z:10.81},look:{x:1.79,y:1.6,z:11.5},fov:78,shake:3.1}
];
function libIntroCamera(){
  const shots=LIB_CUTSCENE_CAM,t=intro.t;
  if(!shots.length)return;
  let a=shots[0],b=shots[shots.length-1],k=0;
  if(t<=shots[0].t){a=b=shots[0]}
  else if(t>=shots[shots.length-1].t){a=b=shots[shots.length-1]}
  else for(let i=0;i<shots.length-1;i++){
    if(t>=shots[i].t&&t<=shots[i+1].t){a=shots[i];b=shots[i+1];k=(t-a.t)/((b.t-a.t)||1);break}
  }
  const e=k*k*(3-2*k),L=(x,y,z)=>x+(y-x)*z;
  const cx=L(a.cam.x,b.cam.x,e),cy=L(a.cam.y,b.cam.y,e),cz=L(a.cam.z,b.cam.z,e);
  const lx=L(a.look.x,b.look.x,e),ly=L(a.look.y,b.look.y,e),lz=L(a.look.z,b.look.z,e);
  const fov=Math.round(L(a.fov,b.fov,e)),shake=L(a.shake,b.shake,e);
  if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
  const rr=v=>rand(-v,v)*shake;
  camera.position.set(cx+rr(.1),cy+rr(.08),cz+rr(.1));
  camera.lookAt(lx+rr(.12),ly+rr(.1),lz+rr(.12));
}
function libDrawIntro(){
  if(intro.kind!=="library"){_libDrawIntro();return}
  const el=$("intro"),on=intro.on,t=intro.t;
  el.style.display=on?"block":"none";
  if(!on){el.style.transform="";for(const id of ["stats","slotbar","hint"]){const e=$(id);if(e)e.style.display=""}return}
  const a=Math.min(clamp(t/1.1,0,1),clamp((11.5-t)/.8,0,1));
  const shake=t<5?.9:t<8.2?.45:.15;
  el.style.transform="translate("+rand(-1,1)*shake*7+"px,"+rand(-1,1)*shake*7+"px)";
  el.style.background="rgba(0,0,0,"+(1-a)*.92+")";
  let title,sub;
  if(t<2){title="THE LIBARY";sub="THE BLIND GIANT IS ANGRY"}
  else if(t<5.1){title="IT STOMPS THE SHELVES";sub="THE WHOLE LIBRARY SHAKES"}
  else if(t<8.2){title="IT SPINS — IT HUNTS";sub="STAY SILENT"}
  else{title="DARKLIGHT";sub="IT IS PUSHED TO THE FAR END."}
  $("introMain").textContent=title;$("introSub").textContent=sub;
  $("introMain").style.opacity=a;$("introSub").style.opacity=a;$("introFlash").style.opacity=0;
}
function endLibraryIntro(){
  libIntroFovReset();libDarkStop();
  intro.on=false;intro.onScene=false;delete intro.kind;intro.t=0;
  const el=$("intro");el.style.display="none";el.style.transform="";
  for(const id of ["stats","slotbar","hint"]){const e=$(id);if(e)e.style.display=""}
  dead=false;crouching=true;moving=false;stepSnd(false);
  player.x=2.5;player.y=CY+.5;player.yaw=0;player.pitch=0;
  giant.active=true;giant.mode="patrol";giant.x=COLS-4;giant.y=CY+.5;giant.dx=-1;giant.dy=0;
  giant.target=null;giant.waypoints=[];giant.repathT=0;giant.heardT=0;giant.grace=3;
  ensureGiantView().visible=true;
  libStartMusic();
  rush={state:"done",t:1e9,x:-3};amb={state:"done",t:1e9,x:-3,dir:1,passes:0,total:0};
  whoopStop();ambStop();libDarkStop();crats=[];
  roomCache.set(room,snapshotRoom());hud();
  say("You start crouched. The blind giant waits at the far end.",4);
}

function setupLibraryRoom(quiet=false){
  library=makeLibraryState();
  crouching=false;
  items=[];lights=[];doors=[];roomDoors=[];mainDoors=[];
  items.push({type:"libraryNote",x:3.5,y:CY+1.45,level:0});
  const spots=shuffle([5.5,8.5,11.5,14.5,17.5].map((x,i)=>({x,y:CY+(i%2?1.3:-1.3)})));
  library.books.forEach((b,i)=>items.push({type:"libraryBook",shape:b.shape,num:b.num,read:false,x:spots[i].x,y:spots[i].y,level:0}));
  for(let x=3;x<COLS-2;x+=4)lights.push({x:x+.5,y:CY+.5});
  keysNeed=1;keyCount=0;locked=true;
  crats=[];rush={state:"done",t:1e9,x:-3};amb={state:"done",t:1e9,x:-3,dir:1,passes:0,total:0};
  crP=0;crTouchT=0;hidden=null;
  trail=[{x:player.x,y:player.y,level:0,t:clock}];lpx=player.x;lpy=player.y;
  setDark(false);
  libEnsureLibraryShelves();
  renderCurrent();drawLabel();hud();
  if(!quiet){spawnGiant(true);say("THE LIBARY — Ctrl toggles crouch. Silent when crouched. Read the note; touch means death.",5)}
}
function readLibraryNote(){
  if(!library)return;
  library.noteRead=true;clickSnd(true);
  say("Note: "+library.order.map(libName).join(" → ")+". Find those shape books.",5.5);
}
function readLibraryBook(o){
  if(!library)return;
  o.read=true;clickSnd(true);
  const useful=library.order.includes(o.shape);
  say("The "+libName(o.shape)+" book shows "+o.num+". "+(useful?"The note wants this shape.":"Not in the note."),4.5);
}

let libAttempt="",libPrevPaused=false;
function renderLibLock(){
  const el=$("libCodeShow");if(!el)return;
  el.textContent=[0,1,2].map(i=>libAttempt[i]||"_").join(" ");
}
function openLibraryLock(){
  if(libLockOpen||dead||!started||intro.on)return;
  libLockOpen=true;libPrevPaused=paused;paused=true;libAttempt="";
  for(const k in keys)keys[k]=false;
  const info=$("libLockInfo"),msg=$("libLockMsg");
  if(info)info.textContent=library&&library.noteRead?("Note order: "+library.order.map(libName).join(" → ")):"Read the note and the shape books first.";
  if(msg)msg.textContent="";
  renderLibLock();
  $("libLockOv").style.display="flex";
  document.exitPointerLock&&document.exitPointerLock();
}
function closeLibraryLock(quiet=false){
  if(!libLockOpen)return;
  libLockOpen=false;libAttempt="";
  $("libLockOv").style.display="none";
  paused=libPrevPaused;
  if(!quiet)requestLock();
}
function submitLibraryCode(){
  if(!libLockOpen||!library)return;
  if(libAttempt.length<3){$("libLockMsg").textContent="Enter three digits.";return}
  if(libAttempt!==libraryCode()){
    $("libLockMsg").textContent="Wrong order. Check the note.";
    libAttempt="";renderLibLock();clickSnd(false);return;
  }
  library.solved=true;locked=false;keyCount=keysNeed;
  for(const d of mainDoors)if(d.front&&d.lock)d.lock.visible=false;
  drawLabel();hud();roomCache.set(room,snapshotRoom());exitMsgT=0;
  closeLibraryLock(true);
  try{ window.Achievements&&window.Achievements.unlock&&window.Achievements.unlock('library_win'); window.BuddyUnlocks&&window.BuddyUnlocks.grantUnlock&&window.BuddyUnlocks.grantUnlock('blind','Blind Critling Buddy','Unlocked by escaping the Library.'); }catch{}
  say("The shape lock opens. Room 51 is unlocked.",3);
}
addEventListener("keydown",e=>{
  if(libLockOpen){
    e.preventDefault();e.stopPropagation();
    if(e.key==="Escape"){closeLibraryLock();return}
    if(e.key==="Enter"){submitLibraryCode();return}
    if(e.key==="Backspace"){libAttempt=libAttempt.slice(0,-1);renderLibLock();return}
    if(/^[0-9]$/.test(e.key)&&libAttempt.length<3){libAttempt+=e.key;renderLibLock();clickSnd(true)}
    return;
  }
  if(e.key!=="Control"||e.repeat||e.target.tagName==="INPUT")return;
  if(!started||dead||intro.on||menuOn||paused||freeCam||replay||hidden)return;
  e.preventDefault();
  crouching=!crouching;
  say(crouching?"Crouched — your footsteps are silent.":"Standing — your footsteps can be heard.",1.7);
  hud();
},true);

const _libGenerate=generate;
const _libScheduleEncounters=scheduleEncounters;
const _libSnapshotRoom=snapshotRoom;
const _libRestoreRoom=restoreRoom;
const _libEnterRoom=enterRoom;
const _libSerializeState=serializeState;
const _libApplyState=applyState;
const _libRestart=restart;
const _libQuitToMenu=quitToMenu;
const _libUpdate=update;
const _libInteract=interact;
const _libCaptureFrame=captureFrame;
const _libApplyReplayFrame=applyReplayFrame;
const _libAdminTick=adminTick;
const _libDrawIntro=drawIntro;
const _libIntroEnd=introEnd;
const _libCanMove=canMove;
const _libDie=die;

function libDie(kind){
  _libDie(kind);
  r100StopMusic();
  if(kind==="blindgiant")libStopAllAudio();
}

function libGenerate(){
  _libGenerate.apply(this,arguments);
  if(room===50){libSetupLibraryWorld();setupLibraryRoom(!!preloading);libSyncGiant()}
  else{resetGiant();library=null;crouching=false;closeLibraryLock(true)}
  r100SyncMusic();
}
function libScheduleEncounters(){
  if(room===50){
    rush={state:"done",t:1e9,x:-3};amb={state:"done",t:1e9,x:-3,dir:1,passes:0,total:0};
    whoopStop();ambStop();return;
  }
  _libScheduleEncounters();
}
function libSnapshotRoom(keepLoot){
  const s=_libSnapshotRoom(keepLoot);
  s.library=room===50?libClone(library):null;
  return s;
}
function libRestoreRoom(s){
  if(s&&s.library)library=libClone(s.library);
  else if(room===50&&!library)library=makeLibraryState();
  _libRestoreRoom(s);
  if(room===50){libSetupLibraryWorld();if(!library)library=makeLibraryState();libSyncGiant()}
  else{resetGiant();crouching=false}
  r100SyncMusic();
}
function libEnterRoom(n,fromBack){
  if(n===50)roomCache.delete(50);
  _libEnterRoom(n,fromBack);
  if(room===50){libSetupLibraryWorld();if(!library)library=makeLibraryState();libSyncGiant()}
  else resetGiant();
  r100SyncMusic();
}
function libSerializeState(){
  const s=_libSerializeState();s.crouching=crouching;return s;
}
function libApplyState(s){
  _libApplyState(s);
  crouching=!!s.crouching;
  if(room===50){libSetupLibraryWorld();if(!library)library=makeLibraryState();libSyncGiant()}
  else resetGiant();
  r100SyncMusic();
  hud();
}
function libRestart(){
  closeLibraryLock(true);r100StopMusic();libDarkStop();libIntroFovReset();crouching=false;library=null;resetGiant();_libRestart();
}
function libQuitToMenu(){
  closeLibraryLock(true);r100StopMusic();libDarkStop();libIntroFovReset();crouching=false;resetGiant();_libQuitToMenu();
}
function libIntroEnd(){
  if(intro.kind==="library"){endLibraryIntro();return}
  _libIntroEnd();
  if(room===100)r100StartMusic();
}
function libCanMove(nx,ny){
  const ok=_libCanMove(nx,ny);
  if(!ok||room!==50||noclip||!items)return ok;
  const r=player.r||.28;
  for(const o of items){
    if(o.type!=="bookshelf")continue;
    if(Math.abs(nx-o.x)<1.1+r&&Math.abs(ny-o.y)<.32+r)return false;
  }
  return true;
}
function libUpdate(dt){
  if(intro.kind==="library"&&intro.on){libIntroTick(dt);moving=false;stepSnd(false);recordReplayTick(dt);return}
  _libUpdate(dt);
  if(room===50&&giant.active&&!paused&&!replay&&!libLockOpen)updateGiant(dt);
  if(room===100)r100SyncMusic();
}
function libInteract(){
  if(libLockOpen||dead)return;
  if(room===50){
    const n=near();
    if(n&&n.type==="libraryNote"){readLibraryNote();return}
    if(n&&n.type==="libraryBook"){readLibraryBook(n);return}
    if(n&&n.type==="lock"){openLibraryLock();return}
  }
  _libInteract();
}
function libCaptureFrame(){
  _libCaptureFrame();
  const f=recFrames[recFrames.length-1];if(!f)return;
  f.crouching=crouching;
  f.library=room===50?libClone(library):null;
  f.giant={active:giant.active,x:giant.x,y:giant.y,mode:giant.mode,target:libClone(giant.target),waypoints:libClone(giant.waypoints),waypoint:giant.waypoint,repathT:giant.repathT,heardT:giant.heardT,age:giant.age,dx:giant.dx,dy:giant.dy};
}
function libApplyReplayFrame(f){
  _libApplyReplayFrame(f);
  crouching=!!f.crouching;
  if(f.library)library=libClone(f.library);
  if(f.giant){Object.assign(giant,f.giant,{target:libClone(f.giant.target),waypoints:libClone(f.giant.waypoints)||[]})}
  if(giant.view)giant.view.visible=room===50&&giant.active;
}
function libAdminTick(){
  _libAdminTick();
  if(adm.style.display==="block"&&room===50){
    $("ast").innerHTML+="<br>Giant: "+giant.mode+(giant.active?"":" (off)")+"<br>Shape code: "+(library?libraryCode():"none");
  }
}

generate=libGenerate;
scheduleEncounters=libScheduleEncounters;
snapshotRoom=libSnapshotRoom;
restoreRoom=libRestoreRoom;
enterRoom=libEnterRoom;
serializeState=libSerializeState;
applyState=libApplyState;
restart=libRestart;
quitToMenu=libQuitToMenu;
update=libUpdate;
interact=libInteract;
captureFrame=libCaptureFrame;
applyReplayFrame=libApplyReplayFrame;
adminTick=libAdminTick;
drawIntro=libDrawIntro;
introEnd=libIntroEnd;
canMove=libCanMove;
die=libDie;
