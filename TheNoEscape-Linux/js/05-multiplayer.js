/* The No Escape — LAN WebSocket presence, peers, ghosts, multiplayer state */
function mpState(){
  return{room,x:player.x,y:player.y,yaw:player.yaw,floorH:player.floorH,level:player.level||0,moving:!!moving,sprint:!!keys.shift,crouching:!!crouching,hidden:!!hidden,dead:!!dead,gender:avatarGender,flashOn:!!(flashOn&&flashCharge>0),held,hasCross:!!hasCross,name:myName,seq:++mpSeq,follow:mpFollowRoom,focus:!!document.hasFocus(),active:(document.activeElement&&document.activeElement.id)||"",paused:!!paused,menuOn:!!menuOn,started:!!started,pointerLocked:!!isLocked(),locked:!!locked,keyCount,keysNeed,lobby:!!elevatorLobby,lobbyKind:elevatorLobby?(socialLobby?"social":"elevator"):"",social:!!socialLobby,ready:!!elevatorReady,circle:circleIndex>=0,circleIndex:circleIndex,danger:(rush.state==="warn"||rush.state==="go"||amb.state==="warn"||amb.state==="go"||amb.state==="pause"||crats.length>0),buddy:(window.CritlingBuddy&&window.CritlingBuddy.getNetState?window.CritlingBuddy.getNetState():null)};
}
function mpSend(msg){
  if(!multiplayer&&msg.type!=="bye")return;
  const m={...msg,from:myID,name:myName,stamp:Date.now(),mid:++mpMsgSeq};
  const wire=JSON.stringify(m);
  try{
    if(onlineMode){
      if(mqttClient&&mqttClient.connected)mqttClient.publish(mqttTopic(mqttRoom),wire,{qos:0});
      return;
    }
    if(ws&&ws.readyState===1)ws.send(wire);
    else if(mpChannel)mpChannel.postMessage(m);
    else localStorage.setItem(MP_KEY,wire);
  }catch(err){}
}
function dropPeerGhosts(p){
  if(!p.ghosts)return;
  for(const g of p.ghosts.values())if(g.parts)scene.remove(g.parts.g);
  p.ghosts.clear();
}
function addPeerGhost(p,d){
  if(!p.ghosts||typeof d.room!=="number"||d.room<1||d.room>100)return;
  const old=p.ghosts.get(d.room);if(old&&old.parts)scene.remove(old.parts.g);
  p.ghosts.set(d.room,{d:{...d,room:d.room},parts:null,animT:0});
  while(p.ghosts.size>6){const k=p.ghosts.keys().next().value,g=p.ghosts.get(k);if(g.parts)scene.remove(g.parts.g);p.ghosts.delete(k)}
}
function setPeerGhost(p,d){
  if(!p.ghosts||typeof d.room!=="number"||d.room<1||d.room>100)return;
  const g=p.ghosts.get(d.room);
  if(g){g.d={...d,room:d.room};return}
  p.ghosts.set(d.room,{d:{...d,room:d.room},parts:null,animT:0});
  while(p.ghosts.size>6){const k=p.ghosts.keys().next().value,q=p.ghosts.get(k);if(q.parts)scene.remove(q.parts.g);p.ghosts.delete(k)}
}
function mpRemove(id){
  const p=peers.get(id);if(!p)return;
  dropPeerGhosts(p);scene.remove(p.parts.g);peers.delete(id);hud();
}
function mpUpsert(m){
  if(!m||typeof m.x!=="number"||typeof m.y!=="number")return;
  let p=peers.get(m.from);
  if(!p){
    p={id:m.from,parts:buildRemoteAvatar(m.name||m.from),d:m,rx:m.x,ry:m.y,rf:m.floorH||0,ryaw:m.yaw||0,animT:0,last:0,ghosts:new Map()};
    peers.set(m.from,p);hud();
  }
  if(typeof p.d.room==="number"&&typeof m.room==="number"&&p.d.room!==m.room)addPeerGhost(p,p.d);
  if(typeof m.room==="number"&&m.room===room&&p.ghosts.has(m.room)){
    const g=p.ghosts.get(m.room);if(g.parts)scene.remove(g.parts.g);p.ghosts.delete(m.room);
  }
  p.d=m;p.last=Date.now();
  if(typeof m.room==="number"&&Math.abs(m.room-room)===1)setPeerGhost(p,m);
  if(p.parts.gender!==m.gender)setRemoteGender(p.parts,m.gender||"male");
}
function maybeFollowRoom(m){
  // Room changes are manual only — never teleport to another player's room.
}
function mpHandle(m){
  if(!multiplayer||!m||m.from===myID)return;
  const mk=m.from+"|"+(m.mid||m.stamp||"");
  if(seenMP.has(mk))return;
  seenMP.add(mk);if(seenMP.size>200)seenMP.clear();
  if(m.type==="bye"||m.type==="quit"){mpRemove(m.from);return}
  if(m.type==="wake"){
    if(menuOn)closeMenu(true);
    try{$("chatIn").blur()}catch(err){}
    paused=false;menuOn=false;$("menuOv").style.display="none";
    try{canvas.focus&&canvas.focus()}catch(err){}
    say("Input reset — try WASD.",2);return;
  }
  if(m.type==="hint"){if(typeof m.text==="string"){chatAdd("[buddy] "+m.text);say(m.text,3)}return}
  if(m.type==="chat"){if(typeof m.text==="string")chatAdd((m.name||m.from)+": "+m.text);return}
  if(m.type==="death"){
    const who=m.name||m.from,why=m.why||"something";
    if(m.room===room)for(let i=0;i<5;i++)fxAdd((m.x||player.x)+rand(-.8,.8),(m.y||player.y)+rand(-.8,.8),.7+i*.15,m.level||0);
    chatAdd(who+" died — "+why);say(who+" died — "+why,3);return;
  }
  if(m.type==="fuse_boom"){
    if(typeof closeFuseLock==="function")closeFuseLock(true);
    if(m.room===room)for(let i=0;i<22;i++)fxAdd((m.x||player.x)+rand(-1.2,1.2),(m.y||player.y)+rand(-1.2,1.2),.8+i*.08,m.level||0);
    if(!dead)die(m.why==="overheat"?"overheat":"fuse");
    chatAdd("The fuse panel detonated — everyone in the world died.");
    return;
  }
  if(m.type==="banish"){
    if(m.room===room&&typeof m.x==="number"&&typeof m.y==="number"&&typeof startBanish==="function"){
      startBanish({kind:m.kind||"Entity",x:m.x,y:m.y,level:m.level||0,label:m.label,remote:true});
      chatAdd((m.name||"A player")+" crucified "+(m.kind||"an entity"));
    }
    return;
  }
  if(m.type==="trolios_shot"){
    if(m.targetId && typeof myID!=='undefined' && m.targetId===myID){
      chatAdd((m.fromName||m.name||"Someone")+" sent Trolios after you!");
      try{ say("Trolios is coming for you!",1.4); }catch{}
    } else {
      chatAdd((m.fromName||m.name||"Someone")+" launched Trolios.");
    }
    return;
  }
  if(m.type==="trolios_hit"){
    if(m.targetId && typeof myID!=='undefined' && m.targetId===myID){
      chatAdd("Trolios got you! YOU ARE TROLLED XD");
      try{ window.CritlingBuddy && window.CritlingBuddy.handleNetMessage && window.CritlingBuddy.handleNetMessage(m); }catch{}
    } else {
      chatAdd((m.fromName||m.name||"Trolios")+" trolled a player.");
    }
    return;
  }
  if(m.type==="roomsnap"){
    if(!m.follow&&typeof m.room==="number"&&m.snap&&m.snap.map){
      mpRoomSnaps.set(m.room,m.snap);
      if(mpFollowRoom&&m.room===room&&!dead&&!paused&&!menuOn&&!hidden){restoreRoom(m.snap);roomCache.set(m.room,m.snap)}
    }
    return;
  }
  if(m.type==="hello"){
    mpUpsert(m);maybeFollowRoom(m);mpSend({type:"hi",...mpState()});
    if(!mpFollowRoom)mpSend({type:"roomsnap",room,follow:false,snap:snapshotRoom(true)});
    return;
  }
  if(m.type==="hi"){
    mpUpsert(m);maybeFollowRoom(m);
    if(!mpFollowRoom)mpSend({type:"roomsnap",room,follow:false,snap:snapshotRoom(true)});
    return;
  }
  if(m.type==="state"){mpUpsert(m);maybeFollowRoom(m)}
}
function mqttTopic(code){return "thenoescape/v1/"+code+"/mp"}
function onlineRoomCode(){
  const el=$("worldCodeIn")||$("onlineRoomIn");
  const q=new URLSearchParams(location.search).get("room");
  const code=String(q||(el&&el.value)||"NOE001").replace(/[^A-Za-z0-9_-]/g,"").slice(0,32)||"NOE001";
  if(el)el.value=code;
  return code;
}
function initOnline(code){
  if(typeof mqtt==="undefined"){say("Online library failed to load.",3);chatAdd("Online library failed to load.");return false}
  mqttRoom=code;
  const topic=mqttTopic(code);
  try{
    mqttClient=mqtt.connect(MQTT_BROKER,{clientId:"noe_"+myID,clean:true,keepalive:30,reconnectPeriod:2000,connectTimeout:10000});
    mqttClient.on("connect",()=>{
      mqttClient.subscribe(topic,{qos:0});
      mpSend({type:"hello",...mpState()});
      chatAdd("Online world room: "+code+" — share this code.");
      say("Online room "+code+" connected.",3);
    });
    mqttClient.on("message",(t,payload)=>{if(t!==topic)return;try{mpHandle(JSON.parse(payload.toString()))}catch(err){}});
    mqttClient.on("reconnect",()=>chatAdd("Online connection lost — reconnecting…"));
    mqttClient.on("error",err=>{chatAdd("Online error: "+((err&&err.message)||err));say("Online connection error.",3)});
  }catch(err){chatAdd("Online failed: "+err.message);say("Online failed to start.",3);return false}
  return true;
}
function startOnline(){
  const code=onlineRoomCode();
  if(aiPartnerOn)stopAI();
  AC.resume();multiplayer=true;onlineMode=true;mpSeq=0;mpSendT=0;
  for(const id of [...peers.keys()])mpRemove(id);
  activeSlot=1;autoSaveT=0;openSocialLobby();
  $("mpChat").style.display="block";
  chatAdd("Joining online room "+code+" as "+myName+". Press T to chat.");
  say("Online lobby — room "+code+". Walk into the glowing circle to join a world.",4);
  initOnline(code);
}
function initMP(){
  if(mpChannel&&ws)return;
  if(!ws){
    try{
      const proto=location.protocol==="https:"?"wss":"ws";
      ws=new WebSocket(proto+"://"+(location.hostname||"localhost")+":8001");
      ws.onmessage=e=>{try{mpHandle(JSON.parse(e.data))}catch(err){}};
      ws.onopen=()=>mpSend({type:"hello",...mpState()});
      ws.onclose=()=>{ws=null};
    }catch(err){ws=null}
  }
  if(!mpChannel){
    try{if("BroadcastChannel" in window){mpChannel=new BroadcastChannel(MP_KEY);mpChannel.onmessage=e=>mpHandle(e.data)}}catch(err){}
  }
  if(!mpChannel&&!ws)addEventListener("storage",e=>{if(e.key===MP_KEY&&e.newValue){try{mpHandle(JSON.parse(e.newValue))}catch(err){}}});
  if(!mpUnloadAdded){addEventListener("beforeunload",()=>{if(multiplayer)mpSend({type:"bye"})});mpUnloadAdded=true}
  mpSend({type:"hello",...mpState()});
}
function startMultiplayer(){
  if(aiPartnerOn)stopAI();
  AC.resume();multiplayer=true;mpSeq=0;mpSendT=0;
  for(const id of [...peers.keys()])mpRemove(id);
  activeSlot=1;autoSaveT=0;openElevatorLobby("lan");initMP();
  $("mpChat").style.display="block";chatAdd("Connected as "+myName+". Press T to chat.");
  say("Elevator lobby — waiting for everyone.",4);
}
function stopMultiplayer(){
  if(!multiplayer)return;
  mpSend({type:"bye"});
  for(const id of [...peers.keys()])mpRemove(id);
  try{if(mpChannel)mpChannel.close()}catch(err){}
  try{if(mqttClient)mqttClient.end(true)}catch(err){}
  mpChannel=null;mqttClient=null;onlineMode=false;mqttRoom="";multiplayer=false;$("mpChat").style.display="none";say("Multiplayer left.",2);
}
function updateMultiplayer(dt){
  if(!multiplayer)return;
  mpSendT+=dt;
  if(mpSendT>=.05){mpSendT=0;mpSend({type:"state",...mpState()})}
  const now=Date.now();
  for(const [id,p] of peers)if(now-p.last>30000)mpRemove(id);
}
function updateRemoteAvatars(dt){
  for(const [id,p] of peers){
    const d=p.d;
    const vis=multiplayer&&room===d.room&&!d.dead&&!d.hidden;
    p.parts.g.visible=vis;
    if(vis){
      const k=Math.min(1,dt*12);
      p.rx+=(d.x-p.rx)*k;p.ry+=(d.y-p.ry)*k;p.rf+=((d.floorH||0)-p.rf)*k;
      p.ryaw=lerpAngle(p.ryaw,d.yaw||0,k);
      const duck=!!d.crouching;
      p.parts.g.scale.set(1,duck?.86:1,1);
      p.parts.g.position.set(p.rx,p.rf-(duck?.08:0),p.ry);
      p.parts.g.rotation.y=Math.PI/2-p.ryaw;
      p.animT+=dt*(d.sprint?15:10);
      const sw=(d.moving?Math.sin(p.animT)*.28:0)*(duck?.55:1);
      poseAvatarArms(p.parts.arms,p.parts.hands,duck,sw);
      p.parts.legs[0].rotation.x=duck ? .52+sw*.5 : -sw*.6;p.parts.legs[1].rotation.x=duck ? -.52+sw*.5 : sw*.6;
      p.parts.torso.rotation.x=duck?.12:0;p.parts.head.position.y=duck?-.05:0;
      p.parts.head.visible=true;p.parts.flash.visible=!!d.flashOn;p.parts.flash.position.y=duck?-.25:0;
      p.parts.rbeam.visible=!!d.flashOn;p.parts.rlight.intensity=d.flashOn?1.2:0;
      if(p.parts.buddy && p.parts.buddy.userData && p.parts.buddy.userData.apply){ p.parts.buddy.userData.apply(d.buddy||null); }
    }
    for(const [gr,g] of p.ghosts||[]){
    const gd=g.d,rel=gr-room,adj=Math.abs(rel)===1;
    const gvis=multiplayer&&(adj||(rel===0&&p.d.room!==gr))&&!gd.dead&&!gd.hidden;
    if(!g.parts){if(!gvis)continue;g.parts=buildRemoteAvatar(gd.name||p.id);setRemoteGender(g.parts,gd.gender||"male")}
    g.parts.g.visible=gvis;
    if(!gvis)continue;
    const gk=Math.min(1,dt*10);
    const gduck=!!gd.crouching;
    g.parts.g.scale.set(1,gduck?.86:1,1);
    g.parts.g.position.set(gd.x+(adj?rel*(COLS-1):0),(gd.floorH||0)-(gduck?.08:0),gd.y);
    g.parts.g.rotation.y=Math.PI/2-(gd.yaw||0);
    g.animT+=dt*(gd.sprint?15:10);
    const sw=(gd.moving?Math.sin(g.animT)*.28:0)*(gduck?.55:1);
    poseAvatarArms(g.parts.arms,g.parts.hands,gduck,sw);
    g.parts.legs[0].rotation.x=gduck ? .52+sw*.5 : -sw*.6;g.parts.legs[1].rotation.x=gduck ? -.52+sw*.5 : sw*.6;
    g.parts.torso.rotation.x=gduck?.12:0;g.parts.head.position.y=gduck?-.05:0;
    g.parts.head.visible=true;g.parts.flash.visible=!!gd.flashOn;g.parts.flash.position.y=gduck?-.25:0;
    g.parts.rbeam.visible=!!gd.flashOn;g.parts.rlight.intensity=gd.flashOn?1.2:0;
    if(g.parts.buddy && g.parts.buddy.userData && g.parts.buddy.userData.apply){ g.parts.buddy.userData.apply(gd.buddy||null); }
    }
  }
}
