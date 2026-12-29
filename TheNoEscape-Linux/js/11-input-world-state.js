/* The No Escape — Input, loot generation, room transitions, state snapshots */
function requestLock(){try{const p=canvas.requestPointerLock&&canvas.requestPointerLock();if(p&&p.catch)p.catch(()=>{})}catch(err){}}
function isLocked(){return document.pointerLockElement===canvas}
document.addEventListener("pointerlockchange",()=>{
  document.body.classList.toggle("locked",isLocked());
  $("hint").textContent=hidden?"HIDING — click to look a bit • E or move to leave":isLocked()?"":(replay?(replayCamFree?"O — replay panel • click — look • space/c — up/down • shift — fast • P — play/pause":"O — replay panel • click — replay • P — play/pause • esc — menu"):(freeCam?"click — look • space/c — up/down • shift — fast":(typeof socialLobby!=="undefined"&&socialLobby?"click — look • WASD — move • circle — join":"click — flashlight + lock • esc — menu")));
});
canvas.addEventListener("click",()=>{
  if(hidden){if(document.pointerLockElement!==canvas)requestLock();return}
  if(replay||freeCam){if(document.pointerLockElement!==canvas)requestLock();return}
  if(typeof socialLobby!=="undefined"&&socialLobby&&!menuOn&&!dead){if(document.pointerLockElement!==canvas)requestLock();return}
  if(started&&!dead&&!intro.on&&!menuOn&&!paused){
    if(document.pointerLockElement!==canvas)requestLock();
    const buddyRaised = !!(window.CritlingBuddy&&window.CritlingBuddy.isRaised&&window.CritlingBuddy.isRaised());
    const buddyHeld = (typeof held!=="undefined" && held==="buddy");
    if(!buddyHeld) toggleFlash();
    // Buddy: left click turns around (faces forward/back). Right click does inspect (handled on contextmenu).
    if(buddyRaised || buddyHeld) { try{ window.CritlingBuddy && window.CritlingBuddy.turn && window.CritlingBuddy.turn(); }catch{} }
  }
});
function _buddyInspectIfActive(e){
  if(window.CritlingBuddy&&window.CritlingBuddy.isRaised&&window.CritlingBuddy.isRaised()&&started&&!dead&&!intro.on&&!menuOn&&!paused&&!replay&&!freeCam){
    if(e) e.preventDefault();
    window.CritlingBuddy.inspect();
    return true;
  }
  return false;
}
addEventListener("contextmenu",e=>{ _buddyInspectIfActive(e); });
addEventListener("mousedown",e=>{ if(e.button===2) _buddyInspectIfActive(e); });
addEventListener("mousemove",e=>{
  if(replay){
    if(!replayCamFree)return;
    if(document.pointerLockElement!==canvas&&e.target!==canvas)return;
    freeYaw+=e.movementX*.0023;
    freePitch=clamp(freePitch-e.movementY*.0023,-1.5,1.5);
    return;
  }
  if(freeCam){
    if(document.pointerLockElement!==canvas&&e.target!==canvas)return;
    freeYaw+=e.movementX*.0023;
    freePitch=clamp(freePitch-e.movementY*.0023,-1.5,1.5);
    return;
  }
  if(hidden){
    if(document.pointerLockElement!==canvas&&e.target!==canvas)return;
    hideLookYaw=clamp(hideLookYaw-e.movementX*.0011,-HIDE_LOOK_YAW,HIDE_LOOK_YAW);
    hideLookPitch=clamp(hideLookPitch-e.movementY*.0011,-HIDE_LOOK_PITCH,HIDE_LOOK_PITCH);
    return;
  }
  if(typeof socialLobby!=="undefined"&&socialLobby&&!menuOn&&!dead){
    if(document.pointerLockElement!==canvas&&e.target!==canvas)return;
    player.yaw+=e.movementX*.0023;
    player.pitch=clamp(player.pitch-e.movementY*.0023,-1.25,1.25);
    return;
  }
  if(!started||dead||intro.on||menuOn||paused||window.r3Cutscene)return;
  if(document.pointerLockElement!==canvas&&e.target!==canvas)return;
  player.yaw+=e.movementX*.0023;
  player.pitch=clamp(player.pitch-e.movementY*.0023,-1.25,1.25);
});

function drawerLoot(){return Math.random()<.55?"gold":null}
function keySourceCount(){
  return items.filter(o=>!o.taken&&(o.type==="key"||(o.type==="drawer"&&o.loot==="key"))).length;
}
function ensureRequiredKeys(){
  if(room===50||keysNeed<=keyCount)return;
  let need=keysNeed-keyCount-keySourceCount();
  if(need<=0)return;
  const spare=shuffle(items.filter(o=>o.type==="drawer"&&!o.taken&&o.loot!=="key"&&o.loot!=="cross")).slice(0,need);
  for(const d of spare){d.loot="key";need--}
  for(let i=0;need>0&&i<40;i++){
    const lv=room===100?i%2:0,x=8.5+i*.7,y=lv?3.5:entryY+1.5;
    if(solid(x,y)||items.some(z=>(z.level||0)===lv&&Math.hypot(z.x-x,z.y-y)<.5))continue;
    items.push({type:"key",x,y,level:lv});need--;
  }
}
function carveRect(x0,x1,y0,y1){
  const ax=Math.floor(x0),bx=Math.floor(x1),ay=Math.floor(y0),by=Math.floor(y1);
  x0=Math.max(1,Math.min(ax,bx));x1=Math.min(COLS-2,Math.max(ax,bx));
  y0=Math.max(1,Math.min(ay,by));y1=Math.min(ROWS-2,Math.max(ay,by));
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)map[y][x]=".";
}
function pickRoomShape(){
  if(room===50||room===100||room===1)return "I";
  const r=Math.random();
  return r<.25?"I":r<.5?"L":r<.75?"T":"+";
}
function carveShape(){
  const hy=Math.floor(entryY);
  const straight=()=>{
    roomShape="I";frontY=entryY;
    roomPath=[{x:-4,y:entryY},{x:COLS+4,y:entryY}];
    carveRect(1,COLS-2,hy-2,hy+2);
  };
  branchSpots=[];
  if(roomShape==="L"){
    let by=null;
    for(const d of shuffle([-1,1])){
      const cand=clamp(entryY+d*5,4.5,ROWS-4.5);
      if(Math.abs(cand-entryY)>=3){by=cand;break}
    }
    if(by==null){straight();return}
    frontY=by;
    const fy=Math.floor(frontY),cx0=COLS-6,cx1=COLS-2;
    carveRect(1,COLS-2,hy-2,hy+2);
    carveRect(cx0,cx1,Math.min(hy,fy),Math.max(hy,fy));
    carveRect(cx0,COLS-2,fy-2,fy+2);
    roomPath=[{x:-4,y:entryY},{x:COLS-2.5,y:entryY},{x:COLS-2.5,y:frontY},{x:COLS+4,y:frontY}];
  }else if(roomShape==="T"||roomShape==="+"){
    const cx=Math.floor(COLS/2);
    carveRect(1,COLS-2,hy-2,hy+2);
    if(roomShape==="+"){
      carveRect(cx-2,cx+2,1,ROWS-2);
      carveRect(cx-3,cx+3,1,4);
      carveRect(cx-3,cx+3,ROWS-5,ROWS-2);
      branchSpots=[{x:cx+.5,y:2.5,dir:-1},{x:cx+.5,y:ROWS-2.5,dir:1}];
    }else{
      const up=hy-3,down=ROWS-4-hy;
      const dir=up===down?(Math.random()<.5?-1:1):(up>down?-1:1);
      const endY=dir<0?3:ROWS-4;
      carveRect(cx-2,cx+2,Math.min(hy,endY),Math.max(hy,endY));
      carveRect(cx-3,cx+3,endY-1,endY+1);
      branchSpots=[{x:cx+.5,y:endY+.5,dir}];
    }
    frontY=entryY;
    roomPath=[{x:-4,y:entryY},{x:COLS+4,y:entryY}];
  }else straight();
}
function generate(entry){
  setRoomDims();
  map=Array.from({length:ROWS},()=>Array(COLS).fill("#"));
  if(room===100||room===50){
    // Rooms 50 and 100 keep their hand-built layouts. Their west door follows
    // the previous room so the seam stays aligned, while their east door stays
    // on the centre line so the room after them resets to a straight hallway.
    entryY=(typeof entry==="number"&&isFinite(entry))?clamp(entry,4.5,ROWS-4.5):CY+.5;
    frontY=CY+.5;roomShape="I";branchSpots=[];
    roomPath=[{x:-4,y:entryY},{x:COLS-2.5,y:entryY},{x:COLS-2.5,y:frontY},{x:COLS+4,y:frontY}];
    for(let x=1;x<COLS-1;x++)for(let y=1;y<ROWS-1;y++)map[y][x]=".";
  }else{
    entryY=(typeof entry==="number"&&isFinite(entry))?clamp(entry,4.5,ROWS-4.5):CY+.5;
    roomShape=pickRoomShape();
    carveShape();
  }
  whoopStop();ambStop();items=[];lights=[];doors=[];roomDoors=[];mainDoors=[];fx=[];postRush=false;hidden=null;keyCount=0;
  const hy=Math.floor(entryY);
  const slots=(room===100||room===50)?[]:shuffle([3,7,11,15,19]).slice(0,irand(3,4));
  const drawers=[];
  for(const rx of slots){
    const fits=s=>hy+s*3>=1&&hy+s*3<=ROWS-2&&hy+s*6>=1&&hy+s*6<=ROWS-2;
    let s=Math.random()<.5?-1:1;
    if(!fits(s))s=-s;
    if(!fits(s))continue;
    carveRect(rx-1,rx+1,hy+s*3,hy+s*3);
    carveRect(rx-2,rx+2,hy+s*4,hy+s*6);
    roomDoors.push({x:rx+1,y:hy+s*3+.5,s,o:0});
    for(const dx of [-1,1]){
      if(Math.random()<.8){const d={type:"drawer",x:rx+dx+.5,y:hy+s*6+.5,open:false,loot:drawerLoot()};items.push(d);drawers.push(d)}
    }
    if(Math.random()<.6)items.push({type:"wardrobe",x:rx+(Math.random()<.5?-2:2)+.5,y:hy+s*5+.5});
    lights.push({x:rx+.5,y:hy+s*5+.5});
  }
  for(const b of branchSpots){
    const d={type:"drawer",x:b.x,y:b.y,open:false,loot:drawerLoot()};
    items.push(d);drawers.push(d);
    lights.push({x:b.x,y:b.y});
    if(Math.random()<.5)items.push({type:"gold",x:b.x+(Math.random()<.5?-.65:.65),y:b.y,amount:irand(4,16),level:0});
  }
  if(!drawers.length&&room!==100&&room!==50){const d={type:"drawer",x:6.5,y:entryY+1.5,open:false,loot:null};items.push(d);drawers.push(d)}
  if(room===100){
    for(const [x,y] of [[4,2],[15,3],[4,16],[15,16]])items.push({type:"wardrobe",x:x+.5,y:y+.5,level:0});
    for(const [x,y] of [[8,3],[15,5],[8,16],[15,14]])items.push({type:"wardrobe",x:x+.5,y:y+.5,level:1});
  }else if(room!==50)for(let i=0;i<2;i++){
    const x=irand(3,COLS-4);
    if(slots.some(r=>Math.abs(r-x)<=1))continue;
    items.push({type:"wardrobe",x:x+.5,y:Math.random()<.5?entryY-2:entryY+2});
  }
  const lockThisRoom=room!==100&&room>1&&Math.random()<.6;
  keysNeed=lockThisRoom?1:0;
  locked=lockThisRoom;keyCount=0;
  if(room===100){
    for(let gy=2;gy<ROWS-2;gy+=3)for(let gx=2;gx<COLS-2;gx+=3){
      const x=gx+.5,y=gy+.5;
      if(inStairs(x,y))continue;
      if(items.some(o=>(o.level||0)===0&&Math.abs(o.x-x)<.9&&Math.abs(o.y-y)<.9))continue;
      if(Math.random()<.55){const d={type:"drawer",x,y,level:0,open:false,loot:drawerLoot()};items.push(d);drawers.push(d)}
    }
    for(let gy=3;gy<ROWS-2;gy+=4)for(let gx=3;gx<COLS-2;gx+=4){
      const x=gx+.5,y=gy+.5;
      if(items.some(o=>(o.level||0)===1&&Math.abs(o.x-x)<.9&&Math.abs(o.y-y)<.9))continue;
      if(Math.random()<.6){const d={type:"drawer",x,y,level:1,open:false,loot:drawerLoot()};items.push(d);drawers.push(d)}
    }
  }
  for(let g=0;drawers.length<keysNeed+2&&g<500;g++){
    const level=room===100?(g%2):0;
    const x=irand(3,COLS-4)+.5,y=level?irand(2,ROWS-3)+.5:(Math.random()<.5?entryY-2:entryY+2);
    if(inStairs(x,y))continue;
    if(items.some(o=>(o.level||0)===level&&Math.abs(o.x-x)<1&&Math.abs(o.y-y)<1))continue;
    const d={type:"drawer",x,y,level,open:false,loot:drawerLoot()};items.push(d);drawers.push(d);
  }
  // crucifix is common: one at the start of every room, behind the player.
  // Assign it before keys so it can never overwrite a key drawer.
  const startD=items.find(d=>d.type==="drawer"&&Math.abs(d.x-3.5)<.8&&Math.abs(d.y-(entryY+2))<.8);
  if(startD)startD.loot="cross";
  else{const d={type:"drawer",x:3.5,y:entryY+2,level:0,open:false,loot:"cross"};items.push(d);drawers.push(d)}
  const keyPool=shuffle(drawers.filter(d=>d.loot!=="cross"&&(room!==100||(d.level||0)===0)));
  if(keysNeed>0&&keyPool.length)keyPool[0].loot="key";
  for(const d of drawers)if(!d.loot&&Math.random()<.3)d.loot="battery";
  if(room===100){for(let y=3;y<ROWS-2;y+=5)for(let x=3;x<COLS-2;x+=5){lights.push({x:x+.5,y:y+.5,level:0});lights.push({x:x+.5,y:y+.5,level:1})}}
  else{
    for(let x=2;x<COLS-2;x+=3)lights.push({x:x+.5,y:entryY});
    if(roomShape==="L")lights.push({x:COLS-3,y:frontY});
  }
  player.x=2.5;player.y=entryY;player.yaw=0;player.pitch=0;player.level=0;player.floorH=0;
  const nearSpots=shuffle(items.filter(o=>o.type==="drawer"||o.type==="wardrobe")).slice(0,3);
  for(const o of nearSpots)for(let t=0;t<14;t++){
    const x=o.x+(Math.random()<.5?-.7:.7),y=o.y+(Math.random()<.5?-.7:.7);
    if(solid(x,y)||items.some(z=>Math.abs(z.x-x)<.55&&Math.abs(z.y-y)<.55))continue;
    items.push({type:"battery",x,y,level:o.level||0});break;
  }
  if(!items.some(o=>o.type==="battery")&&!solid(6.5,entryY-1.5))items.push({type:"battery",x:6.5,y:entryY-1.5});
  if(keysNeed>0&&!items.some(o=>(o.type==="drawer"&&o.loot==="key")||o.type==="key")){
    const keySpots=shuffle(items.filter(o=>o.type==="drawer"||o.type==="wardrobe")).slice(0,1);
    for(const o of keySpots)for(let t=0;t<14;t++){
      const x=o.x+(Math.random()<.5?-.65:.65),y=o.y+(Math.random()<.5?-.65:.65);
      if(solid(x,y)||items.some(z=>Math.abs(z.x-x)<.5&&Math.abs(z.y-y)<.5))continue;
      items.push({type:"key",x,y,level:o.level||0});break;
    }
    if(!items.some(o=>o.type==="key")&&!solid(8.5,entryY+1.5))items.push({type:"key",x:8.5,y:entryY+1.5});
  }
  // Guarantee every required key has a physical source (drawer loot or a loose pickup).
  ensureRequiredKeys();
  const goldSpots=shuffle(items.filter(o=>o.type==="drawer"||o.type==="wardrobe")).slice(0,irand(1,3));
  for(const o of goldSpots)for(let t=0;t<14;t++){
    const x=o.x+(Math.random()<.5?-.8:.8),y=o.y+(Math.random()<.5?-.8:.8);
    if(solid(x,y)||items.some(z=>Math.abs(z.x-x)<.5&&Math.abs(z.y-y)<.5))continue;
    items.push({type:"gold",x,y,amount:irand(3,15),level:o.level||0});break;
  }
  crP=0;crTouchT=0;crats=[];trail=[{x:player.x,y:player.y,level:0,t:clock}];lpx=player.x;lpy=player.y;
  setDark(room>=100||(room>1&&Math.random()<.25));
  rushRuns=0;ambRuns=0;
  rush={state:"wait",t:1e9,x:-3,y:entryY,d:0,dir:1};
  amb={state:"wait",t:1e9,x:-3,y:entryY,d:0,dir:1,passes:0,total:0};
  renderCurrent();
  if(room===100&&!introSeen&&!preloading){introSeen=true;startIntro()}
  hud();say((darkRoom?"It’s pitch dark in here… ":"")+(room===100?"Find the upper floor and reach the far end.":locked?"This door needs "+keysNeed+" key"+(keysNeed>1?"s":"")+". Find them, then press E on the padlock.":"Walk through the door at the far end."),3);
}
function scheduleEncounters(){
  if(encounterDone.has(room)){rush={state:"wait",t:1e9,x:-3,y:entryY,d:0,dir:1};amb={state:"wait",t:1e9,x:-3,y:entryY,d:0,dir:1,passes:0,total:0};return}
  encounterDone.add(room);
  let rt=1e9;
  const _m=(window.TNEMods&&TNEMods.get())||{};
  const dif=Math.min(1,(room-1)/99),rb0=1+Math.floor(dif*9),ab0=1+Math.floor(dif*4);
  const rb=_m.rushMore?Math.max(2,Math.round(rb0*1.6)+1):rb0,ab=_m.ambMore?Math.max(2,Math.round(ab0*1.6)+1):ab0;
  // Room 100 is the final puzzle/escape room — no Rush or Ambush encounters.
  const noRushAmbush=(room===100);
  let doRush=!noRushAmbush&&room>=nextRush;
  let doAmb=!noRushAmbush&&room>=nextAmb;
  // Rush and Ambush never share a room: if both are due, pick one and push the
  // other back a few rooms so encounters do not chain back-to-back.
  if(doRush&&doAmb){
    if(Math.random()<.5)doAmb=false;else doRush=false;
  }
  if(doRush){
    rt=.1;rushRuns=irand(Math.ceil(rb/2),rb);
    nextRush=room+(_m.rushMore?irand(2,4):irand(4,7));
    if(nextAmb<room+4)nextAmb=room+(_m.ambMore?irand(2,4):irand(4,7));
  }
  rush={state:"wait",t:rt,x:-3,y:entryY,d:0,dir:1};
  let at=1e9,tot=0;
  if(doAmb){
    at=rt>1e8?.1:(_m.ambFaster?rand(5,9):rand(8,14));tot=_m.ambMore?irand(3,6):irand(2,4);ambRuns=irand(Math.ceil(ab/2),ab);
    nextAmb=room+(_m.ambMore?irand(2,4):irand(4,7));
    if(nextRush<room+4)nextRush=room+(_m.rushMore?irand(2,4):irand(4,7));
  }
  amb={state:"wait",t:at,x:-3,y:entryY,d:0,dir:1,passes:0,total:tot};
}
function snapshotRoom(keepLoot=true){
  const ci=o=>{const c={...o};delete c.view;delete c.parts;delete c.body;delete c.doors;delete c.lootView;delete c.slide;if(!keepLoot||c.taken)delete c.loot;return c};
  return{map:map.map(r=>r.slice()),items:items.map(ci),lights:lights.map(o=>({...o})),doors:doors.map(o=>({...o})),roomDoors:roomDoors.map(o=>({...o})),keysNeed,locked,keyCount,darkRoom,cols:COLS,rows:ROWS,cy:CY,upper:UPPER_H,wallH:WALL_H,stairs:{...STAIRS},shape:roomShape,frontY,entryY,path:roomPath.map(p=>({...p})),branches:branchSpots.map(p=>({...p}))};
}
function restoreRoom(s){
  map=s.map.map(r=>r.slice());items=s.items.map(o=>({...o}));lights=s.lights.map(o=>({...o}));
  doors=s.doors.map(o=>({...o}));roomDoors=s.roomDoors.map(o=>({...o}));
  keysNeed=s.keysNeed>0?1:0;locked=keysNeed>0;keyCount=Math.min(Math.max(0,s.keyCount||0),keysNeed);darkRoom=s.darkRoom;
  COLS=s.cols||24;ROWS=s.rows||21;CY=s.cy||10;UPPER_H=s.upper||0;WALL_H=s.wallH||3.2;
  roomShape=s.shape||"I";
  entryY=s.entryY!=null?s.entryY:CY+.5;
  frontY=s.frontY!=null?s.frontY:entryY;
  roomPath=(s.path||[{x:-4,y:entryY},{x:COLS+4,y:entryY}]).map(p=>({...p}));
  branchSpots=(s.branches||[]).map(p=>({...p}));
  ensureRequiredKeys();
  crats=[];cratViews=[];rushTrail=[];fx=[];mainDoors=[];postRush=false;hidden=null;crP=0;crTouchT=0;
  rush={state:"wait",t:1e9,x:-3,y:entryY,d:0,dir:1};amb={state:"wait",t:1e9,x:-3,y:entryY,d:0,dir:1,passes:0,total:0};
  renderCurrent();hud();if(window.TNEMods&&TNEMods.get().cratBright&&!crats.length&&room!==100)spawnCrats(cratCount());
}
function precacheNext(){
  const n=room+1;if(n>100||roomCache.has(n))return;
  const currentRoom=room,cur=snapshotRoom(),pp={x:player.x,y:player.y,yaw:player.yaw,pitch:player.pitch,level:player.level,floorH:player.floorH},nextEntry=frontY;
  room=n;preloading=true;generate(nextEntry);preloading=false;roomCache.set(n,snapshotRoom());
  room=currentRoom;restoreRoom(cur);Object.assign(player,pp);
}
function enterRoom(n,fromBack){
  if(dead||intro.on||window.r3Cutscene)return;
  if(n<minRoom){say("That room is sealed off.",2);exitMsgT=2.5;return}
  const look={yaw:player.yaw,pitch:player.pitch},oldCols=COLS,nextEntry=frontY;
  const hadCratlings = (typeof crats!=='undefined' && Array.isArray(crats) && crats.some(c=>!c.banishing && !c.dead && !c.gone));
  const leavingRoom = room;
  whoopStop();ambStop();crStop();hidden=null;
  roomCache.set(room,snapshotRoom());
  room=n;
  if(roomCache.has(n))restoreRoom(roomCache.get(n));else generate(fromBack?undefined:nextEntry);
  minRoom=Math.max(minRoom,room-4);
  for(const k of [...roomCache.keys()])if(k<minRoom)roomCache.delete(k);
  if(hadCratlings && n>leavingRoom){ try{ window.Achievements&&window.Achievements.unlock&&window.Achievements.unlock('cratling_survive'); }catch{} }
  const sameSize=oldCols===COLS;
  if(fromBack)player.x=sameSize?(player.x<1?player.x+(COLS-1):COLS-2.8):COLS-2.8;
  else player.x=sameSize?(player.x>COLS-2?player.x-(COLS-1):1.5):1.5;
  player.y=fromBack?frontY:entryY;player.level=0;player.floorH=0;
  player.yaw=look.yaw;player.pitch=look.pitch;
  // Room 100 is precached, so generate() does not start the collapse intro on
  // normal progression. Start it on entry instead, but never twice.
  if(room===100&&!introSeen&&!intro.on&&!preloading){introSeen=true;startIntro()}
  exitMsgT=2.5;precacheNext();scheduleEncounters();
  if(recording){recRoomKey="s"+room+"_"+recFrames.length;recRooms.set(recRoomKey,snapshotRoom())}
  if(aiPartnerOn&&ai){
    const arrived=ai.room===n&&ai.saidDoor;
    ai.room=n;ai.x=1.7;ai.y=entryY;ai.level=0;ai.floorH=0;ai.hiding=null;ai.path=null;ai.pathGoal=null;ai.saidDoor=false;
    if(aiParts){aiParts.g.position.set(ai.x,ai.floorH,ai.y);aiParts.g.visible=true}
    if(arrived)aiSay("I made it through — I'm right here.");
  }
  if(multiplayer&&!mpFollowRoom)try{mpSend({type:"roomsnap",room,follow:false,snap:snapshotRoom(true)})}catch(err){}
}
function restart(){stopDeathGlyphs();stopDeathSound();introSeen=false;minRoom=1;roomCache.clear();encounterDone.clear();hasCross=false;cross.on=false;deathReturnT=0;room=1;gold=0;dead=false;started=true;paused=false;menuOn=false;nextRush=irand(2,3);nextAmb=irand(3,5);flashCharge=1;flashOn=true;flashAnim=0;flashAnimDir=1;lastBattTick=-1;held="flash";player.level=0;player.floorH=0;$("dead").style.display="none";$("menuOv").style.display="none";$("start").style.display="none";generate();scheduleEncounters();requestLock();if(aiWanted&&!aiPartnerOn)spawnAI()}
