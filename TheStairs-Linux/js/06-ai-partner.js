/* The No Escape — Optional singleplayer AI partner */
let aiPartnerOn=false,aiParts=null,ai=null,aiApiKey="",aiWanted=false;
let aiProviderChoice="groq",aiModel="",aiBusy=false,aiHistory=[];
function showAIRows(on){
  for(const id of ["aiProviderRow","aiModelRow","aiKeyRow"]){const r=$(id);if(r)r.style.display=on?"flex":"none"}
}
function syncAIButtons(){
  const a=$("aiIn");if(a)a.checked=aiWanted||aiPartnerOn;
  showAIRows(!!(a&&a.checked));
}
if($("aiIn"))$("aiIn").addEventListener("change",()=>{
  showAIRows($("aiIn").checked);
  if($("aiIn").checked)$("aiKeyIn").focus();
});
function stopAI(){
  aiPartnerOn=false;aiWanted=false;aiApiKey="";aiHistory=[];aiBusy=false;if(aiParts){scene.remove(aiParts.g);aiParts=null}ai=null;syncAIButtons();
  if(!multiplayer)$("mpChat").style.display="none";
}
function spawnAI(){
  if(multiplayer){say("AI partner is singleplayer only",2);return false}
  if(!started)return false;
  if(!aiApiKey){say("AI key needed",2);return false}
  if(aiPartnerOn)return true;
  aiPartnerOn=true;aiParts=buildRemoteAvatar("AI PARTNER");setRemoteGender(aiParts,avatarGender);
  ai={x:player.x,y:player.y,yaw:player.yaw,floorH:player.floorH||0,level:player.level||0,room,moving:false,animT:0,hiding:null,path:null,pathGoal:null,pathT:0,saidDoor:true,wasBig:false,commands:[],active:null,cmdT:0,waitT:0};
  aiParts.g.position.set(ai.x,ai.floorH,ai.y);aiParts.flash.visible=false;aiParts.rbeam.visible=false;aiParts.rlight.intensity=0;
  syncAIButtons();say("AI partner spawned",2);
  $("mpChat").style.display="block";chatAdd("AI PARTNER joined. Press T to talk.");aiSay("I'm here. I'll collect keys, use doors, and hide from anything that hunts us.");
  return true;
}
function toggleAIPartner(){
  if(aiPartnerOn){stopAI();say("AI partner removed",2);return}
  spawnAI();
}
function aiBigDanger(){return rush.state==="warn"||rush.state==="go"||amb.state==="warn"||amb.state==="go"||amb.state==="pause"}
function aiDanger(){return aiBigDanger()||crats.length>0}
function aiHideNeed(){
  if(aiBigDanger())return true;
  if(!ai)return false;
  return crats.some(c=>(c.level||0)===(ai.level||0)&&Math.hypot(c.x-ai.x,c.y-ai.y)<4.5);
}
function aiPathTo(tx,ty){
  const sx=clamp(Math.floor(ai.x),0,COLS-1),sy=clamp(Math.floor(ai.y),0,ROWS-1);
  const gx=clamp(Math.floor(tx),0,COLS-1),gy=clamp(Math.floor(ty),0,ROWS-1);
  const q=[[sx,sy]],from=new Map([[sx+","+sy,null]]);
  for(let h=0;h<q.length;h++){
    const [x,y]=q[h];if(x===gx&&y===gy){const out=[];let k=x+","+y;while(k){const [px,py]=k.split(",").map(Number);out.push({x:px+.5,y:py+.5});k=from.get(k)}return out.reverse()}
    for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const nx=x+dx,ny=y+dy,k=nx+","+ny;
      if(nx<0||ny<0||nx>=COLS||ny>=ROWS||map[ny][nx]==="#"||from.has(k))continue;
      from.set(k,x+","+y);q.push([nx,ny]);
    }
  }
  return [];
}
function aiWalkTo(tx,ty,dt){
  if(!ai.pathGoal||Math.hypot(ai.pathGoal.x-tx,ai.pathGoal.y-ty)>.8||clock-ai.pathT>.7){
    ai.path=aiPathTo(tx,ty);ai.pathGoal={x:tx,y:ty};ai.pathT=clock;
  }
  while(ai.path&&ai.path.length&&Math.hypot(ai.path[0].x-ai.x,ai.path[0].y-ai.y)<.35)ai.path.shift();
  const wp=ai.path&&ai.path.length?ai.path[0]:{x:tx,y:ty};
  const dx=wp.x-ai.x,dy=wp.y-ai.y,d=Math.hypot(dx,dy);
  ai.moving=d>.12;
  if(ai.moving){
    const sp=3.15*dt,nx=ai.x+dx/d*sp,ny=ai.y+dy/d*sp;
    if(canMove(nx,ai.y))ai.x=nx;if(canMove(ai.x,ny))ai.y=ny;
    ai.yaw=Math.atan2(dy,dx);
  }
}
function aiLoot(o){
  if(!o)return;
  if(o.type==="key"){
    keyCount++;items=items.filter(v=>v!==o);world.remove(o.view);hud();
    aiSay("Key secured — "+keyCount+"/"+keysNeed+".");return
  }
  if(o.type==="gold"){
    const g=o.amount||irand(3,12);addGold(g);items=items.filter(v=>v!==o);if(o.view)world.remove(o.view);
    aiSay("Found "+g+" gold.");return
  }
  if(o.type==="battery"){
    items=items.filter(v=>v!==o);if(o.view)world.remove(o.view);refillFlash();aiSay("Battery found.");return
  }
  if(o.type==="drawer"){
    if(!o.open){o.open=true;hud();aiSay("Opening a drawer for keys.");return}
    if(o.taken)return;
    o.taken=true;if(o.lootView)o.lootView.visible=false;
    if(o.loot==="key"){keyCount++;aiSay("Key secured — "+keyCount+"/"+keysNeed+".")}
    else if(o.loot==="cross"){hasCross=true;aiSay("Crucifix found!");hud()}
    else if(o.loot==="battery"){refillFlash();aiSay("Battery found.")}
    else if(o.loot==="gold"){const g=irand(3,25);addGold(g);aiSay("Found "+g+" gold.")}
    else if(o.loot==="pickaxe"){pickaxes++;aiSay("Found a pickaxe.")}
    else aiSay("Empty drawer.");
    hud();return
  }
}
function aiClearCommands(){if(!ai)return;ai.commands.length=0;ai.active=null;ai.cmdT=0;ai.waitT=0;ai.path=null;ai.pathGoal=null}
function aiNormalizeAction(a){
  if(!a||typeof a!=="object")return null;
  const raw=String(a.type||a.action||a.do||"").toLowerCase().replace(/[\s-]+/g,"_");
  let kind=null;
  if(/^(goto|go_to|walk|walk_to|move|move_to)$/.test(raw))kind="walk";
  else if(/^(key|keys|grab_key|take_key|find_key)$/.test(raw))kind="key";
  else if(/^(drawer|search_drawer|open_drawer)$/.test(raw))kind="drawer";
  else if(/^(gold|battery|cross|loot)$/.test(raw))kind=/gold|battery|cross/.test(raw)?raw:"loot";
  else if(/^(hide|hide_in_wardrobe|wardrobe)$/.test(raw))kind="hide";
  else if(/^(leave_hide|unhide|leave_wardrobe)$/.test(raw))kind="leave_hide";
  else if(/^(unlock|open_door|open_padlock|padlock)$/.test(raw))kind="unlock";
  else if(/^(exit|next_room|go_next|through_door)$/.test(raw))kind="exit";
  else if(/^(follow|come|come_here)$/.test(raw))kind="follow";
  else if(/^(wait|pause)$/.test(raw))kind="wait";
  else if(/^(stop|halt)$/.test(raw))kind="stop";
  else if(/^(face|look)$/.test(raw))kind="face";
  if(!kind)return null;
  if(kind==="walk"){
    const x=Number(a.x),y=Number(a.y);if(!isFinite(x)||!isFinite(y))return null;
    return{kind,x:clamp(x,0,COLS-.2),y:clamp(y,0,ROWS-.2)}
  }
  if(kind==="wait")return{kind,t:clamp(Number(a.seconds||a.t||1),.1,5)};
  if(kind==="face")return{kind,yaw:Number(a.yaw)||0};
  return{kind}
}
function aiRunControl(actions,note){
  if(!aiPartnerOn||!ai||!Array.isArray(actions))return;
  const q=actions.slice(0,8).map(aiNormalizeAction).filter(Boolean);
  if(!q.length)return;
  for(const c of q)ai.commands.push(c);
  aiSay(note||"On it — moving now.");
}
function aiNearest(pred){
  if(!ai||!Array.isArray(items))return null;
  return items.filter(o=>o&&(o.level||0)===(ai.level||0)&&pred(o))
    .sort((a,b)=>Math.hypot(a.x-ai.x,a.y-ai.y)-Math.hypot(b.x-ai.x,b.y-ai.y))[0]||null
}
function aiCommandTarget(c){
  if(!ai)return null;
  if(c.kind==="key")return aiNearest(o=>o.type==="key"||(o.type==="drawer"&&o.loot==="key"&&!o.taken));
  if(c.kind==="drawer")return aiNearest(o=>o.type==="drawer"&&!o.taken);
  if(c.kind==="gold")return aiNearest(o=>o.type==="gold");
  if(c.kind==="battery")return aiNearest(o=>o.type==="battery");
  if(c.kind==="cross")return aiNearest(o=>o.type==="drawer"&&o.loot==="cross"&&!o.taken);
  if(c.kind==="loot")return aiNearest(o=>!o.taken);
  if(c.kind==="hide")return aiNearest(o=>o.type==="wardrobe");
  if(c.kind==="unlock"){
    if(locked&&keyCount<keysNeed)return null;
    return mainDoors.filter(d=>d.front&&(d.level||0)===(ai.level||0))
      .sort((a,b)=>Math.hypot(a.x-ai.x,a.y-ai.y)-Math.hypot(b.x-ai.x,b.y-ai.y))[0]||null
  }
  return null
}
function aiNextCommand(){
  if(!ai||!ai.commands.length)return null;
  ai.active=ai.commands.shift();ai.cmdT=0;ai.waitT=0;ai.path=null;ai.pathGoal=null;
  return ai.active
}
function aiFinishCommand(){if(ai){ai.active=null;ai.cmdT=0;ai.path=null;ai.pathGoal=null}}
function aiLeaveHide(){
  if(!ai||!ai.hiding)return;
  ai.hiding=null;ai.path=null;ai.moving=false;if(aiParts)aiParts.g.visible=true;
  aiSay("Coming out of hiding.");
}
function aiRunCommand(dt){
  if(!ai||!aiParts)return false;
  const c=ai.active||aiNextCommand();if(!c)return false;
  ai.cmdT+=dt;
  if(ai.cmdT>14){aiSay("I can't reach that from here.");aiFinishCommand();return false}
  if(c.kind==="stop"){ai.moving=false;aiFinishCommand();return false}
  if(c.kind==="wait"){ai.moving=false;ai.waitT=(ai.waitT||c.t)-dt;if(ai.waitT<=0)aiFinishCommand();return true}
  if(c.kind==="face"){ai.moving=false;ai.yaw=c.yaw;aiFinishCommand();return true}
  if(c.kind==="leave_hide"){aiLeaveHide();aiFinishCommand();return true}
  if(c.kind==="follow"){
    const p=aiTarget();aiWalkTo(p.x,p.y,dt);if(Math.hypot(p.x-ai.x,p.y-ai.y)<1.2)aiFinishCommand();return true
  }
  if(c.kind==="walk"){
    aiWalkTo(c.x,c.y,dt);if(Math.hypot(c.x-ai.x,c.y-ai.y)<.5)aiFinishCommand();return true
  }
  if(c.kind==="hide"){
    const w=aiCommandTarget(c);
    if(!w){aiSay("No wardrobe in this room.");aiFinishCommand();return false}
    if(Math.hypot(w.x-ai.x,w.y-ai.y)<1.1){
      ai.hiding=w;ai.x=w.x;ai.y=w.y;ai.moving=false;aiParts.g.visible=false;aiFinishCommand();
      aiSay("Hiding in the wardrobe.");return true
    }
    aiWalkTo(w.x,w.y,dt);return true
  }
  if(c.kind==="unlock"){
    if(locked&&keyCount<keysNeed){aiSay("Still need "+(keysNeed-keyCount)+" key(s).");aiFinishCommand();return false}
    const d=aiCommandTarget(c);
    if(!d){aiSay("No front door lock here.");aiFinishCommand();return false}
    if(Math.hypot(d.x-ai.x,d.y-ai.y)<1.8){
      locked=false;if(d.lock)d.lock.visible=false;drawLabel();hud();roomCache.set(room,snapshotRoom());exitMsgT=0;
      aiFinishCommand();aiSay("Padlock open — go through!");return true
    }
    aiWalkTo(d.x,d.y,dt);return true
  }
  if(c.kind==="exit"){
    if(locked&&keyCount<keysNeed){aiSay("The door is locked.");aiFinishCommand();return false}
    aiWalkTo(COLS-.5,frontY,dt);
    if(ai.x>COLS-1.6&&Math.abs(ai.y-frontY)<1.5){
      ai.room=room+1;ai.x=1.5;ai.y=frontY;ai.path=null;ai.pathGoal=null;ai.moving=false;aiParts.g.visible=false;aiFinishCommand();
      aiSay("I'm heading into room "+ai.room+". Meet me there!");return true
    }
    return true
  }
  const o=aiCommandTarget(c);
  if(!o){aiSay("I don't see that here.");aiFinishCommand();return false}
  if(Math.hypot(o.x-ai.x,o.y-ai.y)<1.25){aiLoot(o);aiFinishCommand();return true}
  aiWalkTo(o.x,o.y,dt);return true
}
function aiTarget(){
  const danger=aiHideNeed();
  if(danger&&!ai.hiding){
    const w=items.filter(o=>o.type==="wardrobe"&&(o.level||0)===(ai.level||0))
      .sort((a,b)=>Math.hypot(a.x-ai.x,a.y-ai.y)-Math.hypot(b.x-ai.x,b.y-ai.y))[0];
    if(w)return{kind:"hide",o:w,x:w.x,y:w.y};
  }
  if(locked&&keyCount>=keysNeed){
    const d=mainDoors.filter(d=>d.front&&(d.level||0)===(ai.level||0))
      .sort((a,b)=>Math.hypot(a.x-ai.x,a.y-ai.y)-Math.hypot(b.x-ai.x,b.y-ai.y))[0];
    if(d)return{kind:"lock",o:d,x:d.x,y:d.y};
  }
  if(keyCount<keysNeed){
    const k=items.filter(o=>(o.type==="key"||(o.type==="drawer"&&o.loot==="key"&&!o.taken))&&(o.level||0)===(ai.level||0))
      .sort((a,b)=>Math.hypot(a.x-ai.x,a.y-ai.y)-Math.hypot(b.x-ai.x,b.y-ai.y))[0];
    if(k)return{kind:"loot",o:k,x:k.x,y:k.y};
  }
  if(!locked&&room<100&&ai.room===room)return{kind:"exit",x:COLS-.5,y:frontY};
  const fx=Math.cos(player.yaw),fz=Math.sin(player.yaw),sx=Math.cos(player.yaw+Math.PI/2),sy=Math.sin(player.yaw+Math.PI/2);
  return{kind:"follow",x:player.x-fx*1.4+sx*1.1,y:player.y-fz*1.4+sy*1.1};
}
function aiApplyAvatar(dt){
  if(!ai||!aiParts)return;
  ai.floorH+=(player.floorH-ai.floorH)*Math.min(1,dt*8);
  ai.moving=!!ai.moving&&!ai.hiding;
  aiParts.g.visible=!ai.hiding&&ai.room===room;
  if(!aiParts.g.visible)return;
  aiParts.g.position.set(ai.x,ai.floorH,ai.y);
  aiParts.g.rotation.y=Math.PI/2-ai.yaw;
  ai.animT+=dt*(ai.moving?10:0);
  const sw=ai.moving?Math.sin(ai.animT)*.28:0;
  aiParts.arms[0].rotation.x=-1.37+sw;aiParts.arms[1].rotation.x=-1.37-sw;
  aiParts.legs[0].rotation.x=-sw*.6;aiParts.legs[1].rotation.x=sw*.6;
  aiParts.head.visible=true;aiParts.flash.visible=false;aiParts.rbeam.visible=false;aiParts.rlight.intensity=0;
}
function updateAI(dt){
  if(!aiPartnerOn||!aiParts||multiplayer||!started||dead||paused||menuOn)return;
  if(ai.room!==room){aiParts.g.visible=false;return}
  if(!canMove(ai.x,ai.y)){ai.x=player.x;ai.y=player.y;ai.floorH=player.floorH||0;ai.level=player.level||0;ai.path=null}
  const big=aiBigDanger();
  ai.wasBig=big;
  const nextKind=ai.active?ai.active.kind:(ai.commands.length?ai.commands[0].kind:null);
  if(ai.hiding){
    if(nextKind==="leave_hide"&&aiRunCommand(dt)){aiApplyAvatar(dt);return}
    ai.moving=false;aiParts.g.visible=false;return
  }
  if((ai.active||ai.commands.length)&&aiRunCommand(dt)){aiApplyAvatar(dt);return}
  if(ai.hiding&&!aiHideNeed()){
    ai.hiding=null;ai.path=null;
    aiSay(ai.wasBig&&!big?"Rush/Ambush is over — moving out.":"All clear — moving out.");
  }
  const t=aiTarget();
  if(t.kind==="hide"&&Math.hypot(t.x-ai.x,t.y-ai.y)<1.1){
    ai.hiding=t.o;ai.x=t.o.x;ai.y=t.o.y;ai.path=null;ai.moving=false;aiParts.g.visible=false;
    aiSay("Something's hunting us — I'm hiding!");return
  }
  if(t.kind==="lock"&&Math.hypot(t.x-ai.x,t.y-ai.y)<1.8){
    locked=false;if(t.o&&t.o.lock)t.o.lock.visible=false;drawLabel();hud();roomCache.set(room,snapshotRoom());exitMsgT=0;
    ai.path=null;aiSay("Padlock open — go through!");return
  }
  if(t.kind==="loot"&&Math.hypot(t.x-ai.x,t.y-ai.y)<1.25){aiLoot(t.o);ai.path=null;return}
  if(t.kind==="exit"&&ai.x>COLS-1.6&&Math.abs(ai.y-frontY)<1.5){
    ai.room=room+1;ai.x=1.5;ai.y=frontY;ai.path=null;ai.pathGoal=null;ai.moving=false;aiParts.g.visible=false;
    aiSay("I'm heading into room "+ai.room+". Meet me there!");return
  }
  aiWalkTo(t.x,t.y,dt);
  aiApplyAvatar(dt);
}
