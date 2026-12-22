/* The Underneath — Interaction, closet exit, free camera, floor changes */
function near(){
  let best=null,bd=Infinity,lv=player.level||0;
  for(const o of items){
    if(o.type==="drawer"&&o.taken)continue;
    if((o.level||0)!==lv)continue;
    const d=Math.hypot(o.x-player.x,o.y-player.y);
    const range=o.type==="room100Cabinet"?2.8:(o.type==="room100Book"||o.type==="room100Panel")?2.2:1.25;
    if(d<range&&d<bd){bd=d;best=o}
  }
  for(const d of mainDoors){
    if((d.level||0)!==lv)continue;
    const isLock=d.front&&locked;
    const isBroken=!d.front&&d.state==="broken";
    if(!isLock&&!isBroken)continue;
    const dist=Math.hypot(d.x-player.x,d.y-player.y);
    if(dist<1.9&&dist<bd){bd=dist;best=isLock?{type:"lock",x:d.x,y:d.y,door:d}:{type:"brokendoor",x:d.x,y:d.y,door:d}}
  }
  return best;
}
function stepOutOfCloset(msg="You step out."){
  const o=hidden;if(!o)return;
  hidden=null;player.yaw=hideYaw;player.pitch=hidePitch;hideLookYaw=hideLookPitch=0;
  const zdir=o.y<hallY()?1:-1;
  const spots=[[o.x,o.y+zdir*1.05],[o.x+.85,o.y+zdir*.9],[o.x-.85,o.y+zdir*.9],[o.x,o.y-zdir*1.05]];
  for(const [x,y] of spots)if(canMove(x,y)){player.x=x;player.y=y;break}
  say(msg,1.2);requestLock();
}
function interact(){
  if(dead)return;
  // Ending cave: interact with Room 200 rocky metal door.
  if(typeof caveEnding!=='undefined' && caveEnding && typeof cavePhase!=='undefined' && cavePhase==='cave' && typeof caveDoor!=='undefined' && caveDoor && !caveDoor.open){
    const dx = player.x - caveDoor.x;
    const dz = player.y - caveDoor.z;
    if(Math.hypot(dx,dz) < 2.2){
      caveDoor.open = true;
      try{ if(typeof clickSnd==='function') clickSnd(true); }catch{}
      say("Room 200...", 2.5);
      return;
    }
  }
  if(hidden){stepOutOfCloset();return}
  const n=near();if(!n)return;
  if(n.type==="brokendoor"){
    if(pickaxes<=0){say("The door is smashed shut. Search drawers for a pickaxe.",2.6);return}
    if(clearBackDoor(n.door)){
      pickaxes--;
      say("You hack through the smashed door with a pickaxe. The way back is open.",3);
    }
    hud();return
  }
  if(n.type==="lock"){
    if(keyCount<keysNeed){say("The padlock needs "+keyCount+"/"+keysNeed+" keys.",2);return}
    locked=false;if(n.door&&n.door.lock)n.door.lock.visible=false;
    drawLabel();hud();roomCache.set(room,snapshotRoom());exitMsgT=0;
    say("The padlock clicks open. Walk through.",2);return
  }
  if(n.type==="wardrobe"){
    hideYaw=player.yaw;hidePitch=player.pitch;
    hidden=n;player.x=n.x;player.y=n.y;hidden.level=n.level||0;
    hidden.frontYaw=n.y<hallY()?Math.PI:0;hidden.camYaw=hidden.frontYaw;player.yaw=hidden.frontYaw;player.pitch=0;hideLookYaw=hideLookPitch=0;
    doorCreak();
    say("Hiding — look a little. Press E or move to leave",2.4);document.exitPointerLock&&document.exitPointerLock();
  }
  else if(n.type==="battery"){
    items=items.filter(o=>o!==n);world.remove(n.view);refillFlash();
  }
  else if(n.type==="key"){
    keyCount++;items=items.filter(o=>o!==n);world.remove(n.view);say("Key found! "+keyCount+"/"+keysNeed+" — use it on the door padlock.");hud();
  }
  else if(n.type==="gold"){
    const amt=n.amount||irand(3,12);addGold(amt);items=items.filter(o=>o!==n);world.remove(n.view);say("Found "+amt+" gold");
  }
  else if(n.type==="drawer"){
    if(!n.open){n.open=true;say("Opened. Press E again to take what's inside.");hud();return}
    if(n.taken){say("Empty.",1.2);return}
    n.taken=true;
    if(n.lootView)n.lootView.visible=false;
    if(n.loot==="gold"){const g=irand(3,25);addGold(g);say("Found "+g+" gold")}
    else if(n.loot==="battery"){refillFlash()}
    else if(n.loot==="cross"){hasCross=true;say("CRUCIFIX found! Select slot 2 to hold it — it triggers automatically when an attacker is about to strike.",4.5);hud()}
    else if(n.loot==="key"){keyCount++;say("Key found! "+keyCount+"/"+keysNeed+" — use it on the door padlock.")}
    else if(n.loot==="pickaxe"){pickaxes++;say("Pickaxe found! Press E on a smashed door to break through.",3)}
    else say("Empty.",1.2);
    hud();
  }else if(n.type==="exit"){
    if(locked&&keyCount<keysNeed)say("It’s locked. Search the drawers for a key.");
    else{room++;generate()}
  }
}
function solid(x,y){const ix=Math.floor(x),iy=Math.floor(y);return ix<0||iy<0||ix>=COLS||iy>=ROWS||map[iy][ix]==="#"}
function canMove(nx,ny){
  // Ending cave hallway (rocky cave to Room 200 door)
  if(typeof caveEnding!=='undefined' && caveEnding && typeof cavePhase!=='undefined' && (cavePhase==='cave' || cavePhase==='door_opened')){
    const r=player.r;
    const hallW=4.2, hallL=34;
    // stop at door once opened
    if(typeof cavePhase!=='undefined' && cavePhase==='door_opened') return false;
    // keep inside rocky hallway; allow near door
    return (nx-r) >= -hallW/2+0.45 && (nx+r) <= hallW/2-0.45 && (ny-r) >= -hallL+1.8 && (ny+r) <= 2.2;
  }
  // Secret rooms use far-away coordinates and their own bounds.
  if(window.SecretRooms && window.SecretRooms.isActive && window.SecretRooms.isActive()){
    const r=player.r;
    const k = window.SecretRooms.getKind ? window.SecretRooms.getKind() : null;
    if(k==='hall67'){
      return (nx-r)>=1500+0.35 && (nx+r)<=1500+2.65 && (ny-r)>=1500+0.35 && (ny+r)<=1500+15.75;
    }
    const base = k==='troll' ? 2000 : 1000;
    return (nx-r)>=base+1.2 && (nx+r)<=base+20.8 && (ny-r)>=base+1.2 && (ny+r)<=base+20.8;
  }
  if(noclip)return nx>=0&&nx<=COLS&&ny>=0&&ny<=ROWS;
  const r=player.r;
  if(Math.abs(ny-frontY)<1.35){
    if(nx>COLS-1-r&&!locked)return true;
  }
  if(Math.abs(ny-entryY)<1.35){
    if(nx<1+r&&room-1>=minRoom&&!backDoorBlocked())return true;
  }
  return !solid(nx-r,ny-r)&&!solid(nx+r,ny-r)&&!solid(nx-r,ny+r)&&!solid(nx+r,ny+r)
}
function updateFreeCam(dt){
  const sp=(keys.shift?12:5)*dt;
  let f=0,r=0,u=0;
  if(keys.w||keys.arrowup)f++;
  if(keys.s||keys.arrowdown)f--;
  if(keys.d||keys.arrowright)r++;
  if(keys.a||keys.arrowleft)r--;
  if(keys[" "])u++;
  if(keys.c||keys.q||keys.control)u--;
  const l=Math.hypot(f,r);
  if(l){f/=l;r/=l}
  freePos.x+=(Math.cos(freeYaw)*f-Math.sin(freeYaw)*r)*sp;
  freePos.z+=(Math.sin(freeYaw)*f+Math.cos(freeYaw)*r)*sp;
  freePos.y=clamp(freePos.y+u*sp,-2,14);
  freePos.x=clamp(freePos.x,-10,COLS+10);
  freePos.z=clamp(freePos.z,-10,ROWS+10);
}
