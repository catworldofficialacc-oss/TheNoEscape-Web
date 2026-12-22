/* The No Escape — Admin panel, replay recording, encounter spawns */
let adminOn=false;
const adm={style:{display:"none"}};
function alogAdd(){}
function setRecBtn(){
  const b=$("recBtn");if(b){b.textContent="Rec: "+(recording?"ON":"OFF");b.style.background=recording?"#173d2b":"";b.style.color=recording?"#9ff":""}
  const c=$("recCamBtn");if(c)c.textContent="Replay cam: "+(replayCamFree?"FREE":"FIRST");
  syncReplayUI();
}
function toggleRecording(){
  if(recording){recording=false;setRecBtn();alogAdd("Recording stopped ("+recFrames.length+" frames)");return}
  if(replay)stopReplay();
  recFrames=[];recRooms=new Map();recAccum=0;
  recRoom=room;recRoomKey="s"+room+"_0";recRooms.set(recRoomKey,snapshotRoom());
  recording=true;captureFrame();setRecBtn();say("Recording started.",1.6);alogAdd("Recording started");
}
function tneCamSnapshot(){
  const p=camera.position,q=camera.quaternion;
  return {p:[+p.x.toFixed(4),+p.y.toFixed(4),+p.z.toFixed(4)],q:[+q.x.toFixed(5),+q.y.toFixed(5),+q.z.toFixed(5),+q.w.toFixed(5)],fov:+camera.fov.toFixed(2)};
}
function tneCaptureCine(){
  if(typeof intro!=="undefined"&&intro&&intro.on){
    if(intro.kind==="library")return {kind:"library50",t:intro.t||0,cam:tneCamSnapshot(),s1:!!intro.s1,s2:!!intro.s2,s3:!!intro.s3,s4:!!intro.s4};
    if(intro.onScene)return {kind:"room100Intro",t:intro.t||0,cam:tneCamSnapshot(),s1:!!intro.s1,s2:!!intro.s2,s3:!!intro.s3};
  }
  if(typeof caveEnding!=="undefined"&&caveEnding)return {kind:"room100Ending",phase:cavePhase||"",t:cavePhase==="custom"?(custT||0):(endT||0),landT:landT||0,cam:tneCamSnapshot()};
  return null;
}
function recordReplayTick(dt){
  if(!recording)return;
  recAccum+=dt;
  if(recAccum>=.05){recAccum=0;captureFrame()}
}
const _tneIntroTick=introTick;
introTick=function(dt){const r=_tneIntroTick(dt);recordReplayTick(dt);return r};
function tneReplayHud(show){
  for(const id of ["stats","slotbar","msg","hint"]){const e=$(id);if(e)e.style.display=show?"":"none"}
}
function tneClearReplayCine(){
  if(replayCineKind==="room100Intro"&&typeof setIntroScene==="function")setIntroScene(false);
  if(replayCineKind)intro={on:false,t:0};
  if(replayCineKind==="library50")tneReplayHud(true);
  replayCineKind="";caveEnding=false;cavePhase="";
}
function captureFrame(){
  if(room!==recRoom){recRoom=room;recRoomKey="s"+room+"_"+recFrames.length;recRooms.set(recRoomKey,snapshotRoom())}
  const it=items.map(o=>({type:o.type,x:o.x,y:o.y,level:o.level||0,open:!!o.open,taken:!!o.taken,loot:o.loot||null,amount:o.amount||0}));
  recFrames.push({t:clock,room,snapKey:recRoomKey,
    p:{x:player.x,y:player.y,yaw:player.yaw,pitch:player.pitch,level:player.level||0,floorH:player.floorH,moving,hidden:hidden?{x:hidden.x,y:hidden.y,level:hidden.level||0}:null},
    rush:{state:rush.state,t:rush.t,x:rush.x,y:rush.y,d:rush.d},amb:{state:amb.state,t:amb.t,x:amb.x,y:amb.y,d:amb.d,dir:amb.dir,passes:amb.passes,total:amb.total},
    crats:crats.map(c=>({x:c.x,y:c.y,level:c.level||0,ph:c.ph,lag:c.lag==null?5:c.lag,idx:c.idx||0})),
    trail:trail.slice(-14).map(p=>({x:p.x,y:p.y,level:p.level||0,t:p.t==null?0:p.t})),
    items:it,darkRoom,locked,keyCount,keysNeed,flashOn,flashCharge,held,hasCross,crossOn:cross.on,crossT:cross.t,postRush,cine:tneCaptureCine()});
  if(recFrames.length>6000){recording=false;setRecBtn();say("Recording full.",2)}
}
function toggleReplayCam(){
  replayCamFree=!replayCamFree;
  if(replay&&replayCamFree){
    const fx=Math.cos(player.yaw),fz=Math.sin(player.yaw);
    freePos.set(player.x-fx*2.4,2.5+player.floorH,player.y-fz*2.4);freeYaw=player.yaw;freePitch=-.25;
  }
  setRecBtn();
}
function startReplay(){
  if(!recFrames.length){say("Nothing recorded.",2);return}
  if(recording){recording=false;setRecBtn()}
  if(replay)stopReplay();
  liveBeforeReplay=serializeState();
  if(recFrames.some(f=>f.cine&&f.cine.cam))replayCamFree=false;
  replay=true;replayT=recFrames[0].t;replayIdx=0;replaySnapKey="";replayCineKind="";
  replayPaused=false;replayIn=replayStart();replayOut=replayEnd();
  whoopStop();ambStop();crStop();stepSnd(false);fx=[];
  if(replayCamFree){
    const fx=Math.cos(player.yaw),fz=Math.sin(player.yaw);
    freePos.set(player.x-fx*2.4,2.5+player.floorH,player.y-fz*2.4);freeYaw=player.yaw;freePitch=-.25;
  }
  applyReplayFrame(recFrames[0]);
  setRecBtn();syncReplayUI();
  say("Replay: "+(replayCamFree?"free cam":"first person")+". P pauses.",2);
}
function stopReplay(){
  if(!replay)return;
  replay=false;replayPaused=false;replayCine=null;
  tneClearReplayCine();
  if(camera.fov!==74){camera.fov=74;camera.updateProjectionMatrix()}
  whoopStop();ambStop();crStop();stepSnd(false);
  const s=liveBeforeReplay;liveBeforeReplay=null;
  if(s)applyState(s);
  syncReplayUI();
  say("Replay ended.",1.5);
}
function applyReplayFrame(f){
  room=f.room;
  if(f.snapKey!==replaySnapKey){
    replaySnapKey=f.snapKey;
    const s=recRooms.get(f.snapKey);if(s)restoreRoom(s);
  }
  clock=f.t;darkRoom=f.darkRoom;keysNeed=f.keysNeed>0?1:0;locked=keysNeed>0;keyCount=Math.min(Math.max(0,f.keyCount||0),keysNeed);
  flashOn=f.flashOn;flashCharge=f.flashCharge;held=f.held;hasCross=f.hasCross;postRush=f.postRush;
  cross.on=f.crossOn;cross.t=f.crossT||0;
  const cine=f.cine||null;
  if(replayCineKind&&(!cine||cine.kind!==replayCineKind))tneClearReplayCine();
  replayCine=cine;
  if(cine){
    replayCineKind=cine.kind||"";
    if(cine.kind==="room100Intro"){
      intro={on:true,onScene:true,t:cine.t||0,s1:!!cine.s1,s2:!!cine.s2,s3:!!cine.s3};
      if(typeof setIntroScene==="function")setIntroScene(true);
      tneReplayHud(false);
    }else if(cine.kind==="library50"){
      intro={on:true,onScene:true,kind:"library",t:cine.t||0,s1:!!cine.s1,s2:!!cine.s2,s3:!!cine.s3,s4:!!cine.s4};
      tneReplayHud(false);
    }else if(cine.kind==="room100Ending"){
      caveEnding=true;cavePhase=cine.phase||"";endT=cine.t||0;landT=cine.landT||0;custT=cine.t||0;
      intro={on:false,t:0};tneReplayHud(true);
    }
  }
  if(!replayCine&&camera.fov!==74){camera.fov=74;camera.updateProjectionMatrix()}
  Object.assign(player,f.p);moving=!!f.p.moving;hidden=f.p.hidden?{...f.p.hidden}:null;
  rush={...rush,...f.rush};amb={...amb,...f.amb};
  crats=f.crats.map(c=>({...c,lag:clamp(c.lag==null?5:c.lag,0,120),idx:c.idx||0,born:clock-5}));trail=f.trail.map(p=>({...p,t:p.t==null?0:p.t}));
  for(const o of items){
    const si=f.items.find(q=>q.type===o.type&&Math.abs(q.x-o.x)<.02&&Math.abs(q.y-o.y)<.02&&(q.level||0)===(o.level||0));
    if(o.view)o.view.visible=!!si;
    if(si){
      o.open=si.open;o.taken=si.taken;o.loot=si.loot;o.a=si.open?1:0;
      if(o.lootView)o.lootView.visible=!!(o.loot&&!o.taken);
      if(o.slide)o.slide.position.z=o.a*.35;
    }
  }
}
function replayStart(){return recFrames.length?recFrames[0].t:0}
function replayEnd(){return recFrames.length?recFrames[recFrames.length-1].t:0}
function replayIndexAt(t){
  let lo=0,hi=recFrames.length-1;
  while(lo<hi){const mid=(lo+hi)>>1;if(recFrames[mid+1].t<=t)lo=mid+1;else hi=mid}
  return lo;
}
function syncReplayUI(){
  const seek=$("replaySeek"),time=$("replayTime"),play=$("replayPlayBtn"),loop=$("replayLoopBtn");
  if(!seek||!time)return;
  const a=replayStart(),b=replayEnd(),d=Math.max(.001,b-a);
  seek.value=Math.round(clamp((replayT-a)/d,0,1)*1000);
  time.textContent=replayT.toFixed(2)+" / "+b.toFixed(2)+"s"+(replayLoop?"  A "+replayIn.toFixed(2)+"–"+replayOut.toFixed(2):"");
  if(play)play.textContent=replayPaused?"▶ Play":"❚❚ Pause";
  const st=$("replayStatus");
  if(st)st.textContent=replay?(replayPaused?"Playback paused. Drag the slider to scrub.":"Playing. Drag the slider to scrub; P pauses.")+(replayLoop?" Looping A–B.":""):(recFrames.length?"Recording ready — "+recFrames.length+" frames. Press Play recording.":"No recording yet — press REC during gameplay.");
  if(loop){
    loop.textContent="Loop: "+(replayLoop?"ON":"OFF");
    loop.style.background=replayLoop?"#173d2b":"";loop.style.color=replayLoop?"#9ff":"";
  }
}
function seekReplay(t){
  if(!replay||!recFrames.length)return;
  replayT=clamp(t,replayStart(),replayEnd());
  replayIdx=replayIndexAt(replayT);
  applyReplayFrame(recFrames[replayIdx]);syncReplayUI();
}
function seekReplayPct(v){
  if(!replay)return;
  seekReplay(replayStart()+(Number(v)/1000)*(replayEnd()-replayStart()));
}
function toggleReplayPause(){
  if(!replay){startReplay();return}
  replayPaused=!replayPaused;syncReplayUI();
  say(replayPaused?"Replay paused.":"Replay playing.",.9);
}
function toggleReplayLoop(){
  replayLoop=!replayLoop;
  if(replayLoop){
    replayIn=clamp(replayIn,replayStart(),replayEnd());replayOut=clamp(replayOut,replayStart(),replayEnd());
    if(replayOut<=replayIn+.05){replayIn=replayStart();replayOut=replayEnd()}
  }
  syncReplayUI();
}
function setReplayIn(){replayIn=replayT;if(replayOut<=replayIn+.05)replayOut=replayEnd();replayLoop=true;syncReplayUI()}
function setReplayOut(){replayOut=replayT;if(replayOut<=replayIn+.05)replayIn=replayStart();replayLoop=true;syncReplayUI()}
function updateReplay(dt){
  if(!recFrames.length){stopReplay();return}
  if(replayPaused){syncReplayUI();return}
  replayT+=dt;
  if(replayLoop&&replayOut>replayIn&&replayT>=replayOut){
    replayT=replayIn;replayIdx=replayIndexAt(replayT);applyReplayFrame(recFrames[replayIdx]);
  }else{
    if(replayT>replayEnd())replayT=replayEnd();
    replayIdx=replayIndexAt(replayT);applyReplayFrame(recFrames[replayIdx]);
    if(replayT>=replayEnd())replayPaused=true;
  }
  syncReplayUI();
}
addEventListener("keydown",e=>{
  if(!replay||e.repeat||e.target&&/INPUT|TEXTAREA/.test(e.target.tagName))return;
  if(e.key==="p"||e.key==="P"){toggleReplayPause();e.preventDefault()}
});
function spawnRush(instant){
  if(dead||!started)return;
  rushRuns=Math.max(1,Math.floor(+(($("n1")||{}).value))||1);
  whoopPlay();
  if(instant){rush.state="go";rush.d=0;rush.dir=1;rush.y=entryY;rush.x=-3;breakBackDoor()}
  else{rush.state="warn";rush.t=3.4;rumblePlay(3.4);say("The ground rumbles… HIDE!",3.4)}
}
function spawnAmbush(){if(dead||!started)return;ambRuns=Math.max(1,Math.floor(+(($("n2")||{}).value))||1);amb={state:"warn",t:3,x:-3,y:entryY,d:0,dir:1,passes:0,total:irand(2,4)};ambPlay();rumblePlay(3);say("The ground rumbles… HIDE!",3)}
function killAmbush(){amb.state="done";ambStop()}
function killRush(){rush.state="done";whoopStop()}
function adminTick(){}
/* .replays export — a The No Escape-only replay file format. */
const REPLAYS_MAGIC="TNE-REPLAYS-1\n";
function replayFileStamp(d=new Date()){
  const p=n=>String(n).padStart(2,"0");
  return ""+d.getFullYear()+p(d.getMonth()+1)+p(d.getDate())+"_"+p(d.getHours())+p(d.getMinutes())+p(d.getSeconds());
}
function saveReplayFile(){
  if(!recFrames.length){say("Nothing to save yet — record first",2);return}
  const rooms={};recRooms.forEach((v,k)=>{rooms[k]=v});
  const payload={format:"TNE-REPLAYS/1",app:"The No Escape",created:new Date().toISOString(),duration:Math.max(0,replayEnd()-replayStart()),frames:recFrames,rooms};
  const text=REPLAYS_MAGIC+JSON.stringify(payload);
  const name=replayFileStamp()+".replays";
  const blob=new Blob([text],{type:"application/octet-stream"});
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  const s=$("replayStatus");if(s)s.textContent="Saved "+name+" — open replay-tne.html to play it.";
  say("Saved "+name,2);
}
$("startBtn").onclick=()=>{AC.resume();openMenu(true)};
nextRush=irand(110,114);nextAmb=irand(110,114);pickaxes=0;generate();scheduleEncounters();say("");
