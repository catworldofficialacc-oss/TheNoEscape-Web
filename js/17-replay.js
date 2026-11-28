/* The No Escape — Replay recording, encounter spawns */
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
  recRoomKey="s"+room+"_0";recRooms.set(recRoomKey,snapshotRoom());
  recording=true;captureFrame();setRecBtn();say("Recording started.",1.6);alogAdd("Recording started");
}
function captureFrame(){
  const it=items.map(o=>({type:o.type,x:o.x,y:o.y,level:o.level||0,open:!!o.open,taken:!!o.taken,loot:o.loot||null,amount:o.amount||0}));
  recFrames.push({t:clock,room,snapKey:recRoomKey,
    p:{x:player.x,y:player.y,yaw:player.yaw,pitch:player.pitch,level:player.level||0,floorH:player.floorH,moving,hidden:hidden?{x:hidden.x,y:hidden.y,level:hidden.level||0}:null},
    rush:{state:rush.state,t:rush.t,x:rush.x},amb:{state:amb.state,t:amb.t,x:amb.x,dir:amb.dir,passes:amb.passes,total:amb.total},
    crats:crats.map(c=>({x:c.x,y:c.y,level:c.level||0,ph:c.ph,lag:c.lag==null?5:c.lag,idx:c.idx||0})),
    trail:trail.slice(-14).map(p=>({x:p.x,y:p.y,level:p.level||0,t:p.t==null?0:p.t})),
    items:it,darkRoom,locked,keyCount,keysNeed,flashOn,flashCharge,held,hasCross,crossOn:cross.on,crossT:cross.t,postRush});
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
  replay=true;replayT=recFrames[0].t;replayIdx=0;replaySnapKey="";
  replayPaused=false;replayIn=replayStart();replayOut=replayEnd();
  whoopStop();ambStop();crStop();stepSnd(false);fx=[];
  if(replayCamFree){
    const fx=Math.cos(player.yaw),fz=Math.sin(player.yaw);
    freePos.set(player.x-fx*2.4,2.5+player.floorH,player.y-fz*2.4);freeYaw=player.yaw;freePitch=-.25;
  }
  applyReplayFrame(recFrames[0]);
  syncReplayUI();
  say("Replay: "+(replayCamFree?"free cam":"first person")+". P pauses.",2);
}
function stopReplay(){
  if(!replay)return;
  replay=false;replayPaused=false;whoopStop();ambStop();crStop();stepSnd(false);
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
  rushRuns=Math.max(1,rushRuns||1);
  whoopPlay();
  if(instant){rush.state="go";rush.x=-3}
  else{rush.state="warn";rush.t=3.4;say("The lights flicker… HIDE!",3.4)}
}
function spawnAmbush(){if(dead||!started)return;ambRuns=Math.max(1,ambRuns||1);amb={state:"warn",t:3,x:-3,dir:1,passes:0,total:irand(2,4)};ambPlay();say("Ambush is coming… HIDE!",3)}
function killAmbush(){amb.state="done";ambStop()}
function killRush(){rush.state="done";whoopStop()}
$("startBtn").onclick=()=>{AC.resume();openMenu(true)};
nextRush=irand(2,3);nextAmb=irand(3,5);generate();scheduleEncounters();say("");
