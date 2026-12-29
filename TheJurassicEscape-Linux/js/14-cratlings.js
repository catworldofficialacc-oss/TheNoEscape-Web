/* The No Escape — Cratling trails, chase logic, spawning, counts */
// Crouch-walk speed multiplier. Room 150 overrides this to speed you up near the giant.
function crouchSpeedMul(){return .48}
function updateFloor(dt){
  if(room!==100){player.level=0;player.floorH=0;player.vy=0;return}
  let ground=0;
  const onStairs=player.y>=STAIRS.y0&&player.y<=STAIRS.y1&&player.x>=STAIRS.x0-.15&&player.x<=STAIRS.x1+.15;
  if(onStairs){
    const t=clamp((player.x-STAIRS.x0)/(STAIRS.x1-STAIRS.x0),0,1);
    ground=UPPER_H*t;
    if(t>.985)player.level=1;else if(t<.015)player.level=0;
  }else{
    const onUpper=player.level===1||player.floorH>UPPER_H*.55;
    ground=onUpper?UPPER_H:0;
    if(ground===UPPER_H)player.level=1;
    else if(player.floorH<=.05)player.level=0;
  }
  if(player.floorH>ground+.01){
    player.vy=(player.vy||0)+28*dt;
    player.floorH=Math.max(ground,player.floorH-player.vy*dt);
    if(player.floorH<=ground+.01){player.floorH=ground;player.vy=0}
  }else if(player.floorH<ground-.01){
    player.vy=0;
    const step=8*dt;
    if(ground-player.floorH<=step)player.floorH=ground;
    else player.floorH+=step;
  }else{player.floorH=ground;player.vy=0}
}
function trailMaxIndex(level,lag){
  const ids=[];
  for(let i=0;i<trail.length;i++)if((trail[i].level||0)===(level||0))ids.push(i);
  return ids.length?ids[Math.max(0,ids.length-1-(lag==null?5:lag))]:0;
}
function cratlingTargets(){
  const t=[];
  if(!dead&&!hidden)t.push({x:player.x,y:player.y,level:player.level||0,moving:!!moving||!!(window.TNEMods&&TNEMods.get().cratStill)});
  if(aiPartnerOn&&ai&&ai.room===room&&!ai.hiding)t.push({x:ai.x,y:ai.y,level:ai.level||0,moving:!!ai.moving});
  if(multiplayer)for(const [id,p] of peers){
    const d=p.d;if(d&&d.room===room&&!d.dead&&!d.hidden)t.push({x:d.x,y:d.y,level:d.level||0,moving:!!d.moving});
  }
  return t;
}
function update(dt){
  if(replay){updateReplay(dt);if(replayCamFree)updateFreeCam(dt);stepSnd(false);return}
  clock+=dt;exitMsgT-=dt;updateFloor(dt);
  try{ window.SecretRooms && window.SecretRooms.tick && window.SecretRooms.tick(dt); }catch{}
  if(window.SecretRooms && window.SecretRooms.isActive && window.SecretRooms.isActive()){
    if(!started||dead){stepSnd(false);moving=false;return}
    if(msgT>0){msgT-=dt;if(msgT<=0){say("")}}
    if(hidden){ hidden=null; }
    // simple movement only in secret rooms
    let f=0,s=0;
    if(keys.w||keys.arrowup)f++; if(keys.s||keys.arrowdown)f--; if(keys.d||keys.arrowright)s++; if(keys.a||keys.arrowleft)s--;
    moving=!!(f||s);
    if(moving){
      stepSnd(!crouching,keys.shift&&!crouching);
      const l=Math.hypot(f,s);f/=l;s/=l;
      const sp=player.speed*(!crouching&&keys.shift?1.65:1)*(crouching?crouchSpeedMul():1);
      const mx=(Math.cos(player.yaw)*f-Math.sin(player.yaw)*s)*sp*dt;
      const mz=(Math.sin(player.yaw)*f+Math.cos(player.yaw)*s)*sp*dt;
      if(canMove(player.x+mx,player.y))player.x+=mx;
      if(canMove(player.x,player.y+mz))player.y+=mz;
    }else stepSnd(false);
    // keep camera/player state updated via normal systems outside? update continues to camera code later; so just return before normal room logic.
    // update secret troll visuals
    try{
      const st=window.__secretRoomState;
      if(st && st.active && st.kind==='troll' && st.built && st.troll){
        if(st.built.troll){ st.built.troll.position.set(st.troll.rush.x-2000,2.2,st.troll.rush.y-2000); st.built.troll.visible = !!st.troll.rush.alive; }
        // add second simple mesh for amb if missing
        if(!st.built.ambMesh){ const m=new THREE.Mesh(new THREE.SphereGeometry(0.9,14,12), new THREE.MeshBasicMaterial({color:0x88dd88})); m.position.y=1.0; st.built.group.add(m); st.built.ambMesh=m; }
        st.built.ambMesh.position.set(st.troll.amb.x-2000,1.0,st.troll.amb.y-2000); st.built.ambMesh.visible = !!st.troll.amb.alive;
      }
    }catch{}
    return;
  }
  for(const d of roomDoors){
    const nr=(d.level||0)===(player.level||0)&&Math.hypot(d.x-player.x,d.y-player.y)<2.1;
    const was=d.o;d.o+=((nr?1:0)-d.o)*Math.min(1,dt*9);
    if(was<.06&&d.o>=.06)doorCreak();
  }
  for(const d of mainDoors){
    if(d.front&&d.lock)d.lock.visible=locked;
    if(d.sealed){d.o=0;continue}
    if(d.state==="cleared"){d.o=1;continue}
    if(d.state==="broken"){d.o=0;continue}
    const open=!d.front||!locked;
    const nr=open&&(d.level||0)===(player.level||0)&&Math.hypot(d.x-player.x,d.y-player.y)<2.6;
    const was=d.o;d.o+=((nr?1:0)-d.o)*Math.min(1,dt*9);
    if(!open)d.o=0;else if(was<.06&&d.o>=.06)doorCreak();
  }
  if(freeCam){stepSnd(false);moving=false;updateFreeCam(dt);return}
  if(started&&!dead){
    if(hidden){
      if(keys.j)hideLookYaw=clamp(hideLookYaw+1.3*dt,-HIDE_LOOK_YAW,HIDE_LOOK_YAW);
      if(keys.l)hideLookYaw=clamp(hideLookYaw-1.3*dt,-HIDE_LOOK_YAW,HIDE_LOOK_YAW);
      if(keys.i)hideLookPitch=clamp(hideLookPitch+1.0*dt,-HIDE_LOOK_PITCH,HIDE_LOOK_PITCH);
      if(keys.k)hideLookPitch=clamp(hideLookPitch-1.0*dt,-HIDE_LOOK_PITCH,HIDE_LOOK_PITCH);
    }else{if(keys.j)player.yaw-=1.9*dt;if(keys.l)player.yaw+=1.9*dt}
  }
  if(!started||dead){stepSnd(false);moving=false;return}
  if(intro.on){introTick(dt);stepSnd(false);moving=false;return}
  if(msgT>0){msgT-=dt;if(msgT<=0){say("")}}
  if(msgT<=0){
    const n=hidden?{type:"hid"}:near();
    $("msg").style.display=n?"block":"none";
    if(n)$("msg").textContent=n.type==="lock"&&room===50?"E — Shape lock":({wardrobe:"E — Hide",drawer:"E — Search",libraryNote:"E — Read note",libraryBook:"E — Read book",lock:keyCount<keysNeed?"E — Locked ("+keyCount+"/"+keysNeed+")":"E — Unlock padlock",brokendoor:pickaxes>0?"E — Break through (pickaxe x"+pickaxes+")":"E — Smashed shut (need pickaxe)",fuselock:"E — Use fuse digitizer",exit:"E — Open door",hid:"E — Leave wardrobe"}[n.type]||"");
  }
  if(!hidden)updateBattery(dt);
  const walkLen=Math.max(1,pathLen(roomPath));
  if(typeof rush.d!=="number"||!isFinite(rush.d))rush.d=0;
  if(typeof rush.y!=="number")rush.y=entryY;
  if(typeof amb.d!=="number"||!isFinite(amb.d))amb.d=0;
  if(typeof amb.y!=="number")amb.y=entryY;
  if(amb.dir!==1&&amb.dir!==-1)amb.dir=1;
  const laneClear=(px,py)=>room===100||Math.abs(py-entryY)<2.6||(roomShape==="L"&&Math.abs(px-(COLS-2.5))<2.6);
  if(rush.state==="wait"){rush.t-=dt;if(rush.t<=0){const _rw=window.TNEMods&&TNEMods.get().rushFaster?2.2:3.4;rush.state="warn";rush.t=_rw;whoopPlay();rumblePlay(_rw);say("The ground rumbles… HIDE!",_rw)}}
  else if(rush.state==="warn"){rush.t-=dt;if(rush.t<=0){rush.state="go";rush.d=0;rush.dir=1;breakBackDoor()}}
  else if(rush.state==="go"){
    if(!cross.on&&!rush.banishing)rush.d+=cfg.rushSpd*(window.TNEMods&&TNEMods.get().rushFaster?1.35:1)*dt;
    const rp=pathPos(roomPath,rush.d);rush.x=rp.x;rush.y=rp.y;
    if(!cross.on&&!rush.banishing&&!hidden&&laneClear(player.x,player.y)&&Math.hypot(rp.x-player.x,rp.y-player.y)<1.05){
      if(holdCross({kind:"Rush",x:rp.x,y:rp.y,level:player.level||0,ref:rush})){whoopStop()}
      else die("rush");
    }
    if(rush.d>=walkLen){if(--rushRuns>0){rush.state="wait";const _rwt=rand(2.5,5)*(window.TNEMods&&TNEMods.get().rushFaster?.6:1);rush.t=_rwt;say("Rush is gone… was that all?",_rwt)}
      else{rush.state="done";setDark(true);say("Rush is gone… eyes open in the dark.",3); try{ window.Achievements&&window.Achievements.unlock&&window.Achievements.unlock('rush_survive'); }catch{} }}
  }
  if(amb.state==="wait"){amb.t-=dt;if(amb.t<=0){const _aw=window.TNEMods&&TNEMods.get().ambFaster?2:3;amb.state="warn";amb.t=_aw;ambPlay();rumblePlay(_aw);say("The ground rumbles… HIDE!",_aw)}}
  else if(amb.state==="warn"){amb.t-=dt;if(amb.t<=0){amb.state="go";amb.d=0;amb.dir=1;amb.passes=0}}
  else if(amb.state==="go"){
    if(!cross.on&&!amb.banishing)amb.d+=amb.dir*cfg.ambSpd*(window.TNEMods&&TNEMods.get().ambFaster?1.35:1)*dt;
    const ap=pathPos(roomPath,amb.d);amb.x=ap.x;amb.y=ap.y;
    if(!cross.on&&!amb.banishing&&!hidden&&laneClear(player.x,player.y)&&Math.hypot(ap.x-player.x,ap.y-player.y)<1.05){
      if(holdCross({kind:"Ambush",x:ap.x,y:ap.y,level:player.level||0,ref:amb})){ambStop()}
      else die("ambush");
    }
    if((amb.dir>0&&amb.d>=walkLen)||(amb.dir<0&&amb.d<=0)){
      amb.passes++;
      if(amb.passes>=amb.total){ambStop();
      if(--ambRuns>0){const _am=window.TNEMods?TNEMods.get():{};amb.state="wait";amb.t=rand(3,6)*(_am.ambFaster?.6:1);amb.total=_am.ambMore?irand(3,6):irand(2,4);amb.passes=0;say("The room is quiet…",2)}
      else{amb.state="done";say("The room is quiet… too quiet.",3); try{ window.Achievements&&window.Achievements.unlock&&window.Achievements.unlock('ambush_survive'); }catch{} if(!crats.length)spawnCrats(cratCount())}}
      else{amb.state="pause";amb.t=rand(1.3,2.6)*(window.TNEMods&&TNEMods.get().ambFaster?.6:1);amb.dir*=-1;amb.d=amb.dir>0?0:walkLen}
    }
  }else if(amb.state==="pause"){amb.t-=dt;if(amb.t<=0)amb.state="go";const ap=pathPos(roomPath,amb.d);amb.x=ap.x;amb.y=ap.y}
  let lt=trail[trail.length-1];
  if(!lt){trail.push({x:player.x,y:player.y,level:player.level||0,t:clock});lt=trail[trail.length-1]}
  else if(Math.hypot(player.x-lt.x,player.y-lt.y)>.25||lt.level!==player.level)trail.push({x:player.x,y:player.y,level:player.level,t:clock});
  if(trail.length>400){const cut=trail.length-400;trail.splice(0,cut);for(const c of crats)c.idx=Math.max(0,(c.idx||0)-cut)}
  const dm=Math.hypot(player.x-lpx,player.y-lpy);lpx=player.x;lpy=player.y;
  if(!cross.on){
    if(dm>0&&dm<1&&!hidden&&!dead){
      for(const c of crats){
        if(c.banishing)continue;
        const maxI=trailMaxIndex(c.level||0,c.lag==null?5:c.lag);
        const pd=Math.hypot(player.x-c.x,player.y-c.y);
        let step=dm*.5*cfg.cratSpd*Math.min(8,1+Math.max(0,pd-4)*.6);
        while(step>0&&c.idx<=maxI){
          const t=trail[c.idx];
          if((t.level||0)!==(c.level||0)){if(c.idx<maxI)c.idx++;else break;continue}
          const dx=t.x-c.x,dy=t.y-c.y,d=Math.hypot(dx,dy);
          if(d<=step){c.x=t.x;c.y=t.y;step-=d;if(c.idx<maxI)c.idx++;else break}
          else{c.x+=dx/d*step;c.y+=dy/d*step;step=0}
        }
        c.ph+=dm*3;
      }
    }else{
      const targets=cratlingTargets();
      const chasing=targets.some(t=>t.moving)||crats.some(c=>c.chaos);
      if(chasing)for(const c of crats){
        if(c.banishing)continue;
        let tgt=null,bd=Infinity;
        for(const t of targets){
          const d=Math.hypot(t.x-c.x,t.y-c.y)+(t.level!==(c.level||0)?4:0);
          if(d<bd){bd=d;tgt=t}
        }
        if(!tgt)continue;
        let step=cfg.cratSpd*dt*2.2*Math.min(8,1+Math.max(0,bd-4)*.6);
        const dx=tgt.x-c.x,dy=tgt.y-c.y,d=Math.hypot(dx,dy);
        if(d>1e-4){
          const s=Math.min(step,d);c.x+=dx/d*s;c.y+=dy/d*s;
        }
        c.ph+=dt*4;
      }
    }
  }
  if(cross.on){
    cross.t+=dt;
    if(cross.t>=cross.dur){
      cross.on=false;
      if(rush.state==="warn"||rush.state==="go"){rush.state="done";whoopStop()}
      if(amb.state==="warn"||amb.state==="go"||amb.state==="pause"){amb.state="done";ambStop()}
      crats=[];crP=0;crTouchT=0;say("The crucifix banished every entity!",3);
    }
  }
  let ctouch=false;
  if(!hidden&&!cross.on)for(const c of crats)if(!c.banishing&&(c.level||0)===(player.level||0)&&Math.hypot(c.x-player.x,c.y-player.y)<.62&&clock-c.born>1.8)ctouch=true;
  crTouchT=ctouch?crTouchT+dt:Math.max(0,crTouchT-dt*2);
  crP=Math.max(0,Math.min(3,crP+(ctouch?dt*3:-dt*1.2)));
  if(crTouchT>=.999){
    const nr=crats.filter(c=>!c.banishing&&(c.level||0)===(player.level||0)&&Math.hypot(c.x-player.x,c.y-player.y)<.9);
    if(holdCross(nr.map(c=>({kind:"Cratling",x:c.x,y:c.y,level:c.level||0,ref:c})))){crP=0;crTouchT=0}
    else die("cratling");
  }
  crUpdate();
  if(hidden){
    if(keys.w||keys.a||keys.s||keys.d||keys.arrowup||keys.arrowdown||keys.arrowleft||keys.arrowright){
      stepOutOfCloset();
    }else{stepSnd(false);moving=false;return}
  }
  let f=0,s=0;
  if(keys.w||keys.arrowup)f++;
  if(keys.s||keys.arrowdown)f--;
  if(keys.d||keys.arrowright)s++;
  if(keys.a||keys.arrowleft)s--;
  moving=!!(f||s);
  if(moving){
    stepSnd(!crouching,keys.shift&&!crouching);
    const l=Math.hypot(f,s);f/=l;s/=l;
    const sp=player.speed*(!crouching&&keys.shift?1.65:1)*(crouching?crouchSpeedMul():1);
    const mx=(Math.cos(player.yaw)*f-Math.sin(player.yaw)*s)*sp*dt;
    const mz=(Math.sin(player.yaw)*f+Math.cos(player.yaw)*s)*sp*dt;
    if(canMove(player.x+mx,player.y))player.x+=mx;
    if(canMove(player.x,player.y+mz))player.y+=mz;
  }else stepSnd(false);
  if(player.x>COLS-2.6&&Math.abs(player.y-frontY)<1.8&&!locked&&!roomCache.has(room+1))precacheNext();
  if(player.x>COLS+.35&&Math.abs(player.y-frontY)<1.2&&!locked)enterRoom(room+1,false);
  if(player.x<-.35&&Math.abs(player.y-entryY)<1.2&&player.level===0&&room-1>=minRoom&&!backDoorBlocked())enterRoom(room-1,true);
  // cave spike hazard
  if(!dead && !hidden && typeof spikeHazards!=='undefined' && Array.isArray(spikeHazards)){
    for(const s of spikeHazards){
      if(Math.hypot(player.x-s.x, player.y-s.y) < (s.r||0.35) + player.r*0.45){ die("spikes"); break; }
    }
  }
  if(player.x>COLS-2.3&&Math.abs(player.y-frontY)<1.6&&(room!==100||player.level===1)&&locked&&exitMsgT<=0){
    const lockMsg=room===50?"Shape lock. Read the note and the three shape books, then press E on the door.":(keyCount<keysNeed?"Locked. You have "+keyCount+"/"+keysNeed+" keys. Search the drawers.":"Press E on the door lock to unlock it.");
    say(lockMsg,2.5);exitMsgT=2.5;
  }
  if(room>1&&player.x<1.4&&Math.abs(player.y-entryY)<1.6&&room-1<minRoom&&exitMsgT<=0){say("That room is sealed off.");exitMsgT=2.5}
  if(recording)recordReplayTick(dt);
}

function spawnCrats(n){
  if(!darkRoom&&!(window.TNEMods&&TNEMods.get().cratBright))return;
  for(let i=0;i<n;i++)for(let t=0;t<300;t++){
    const x=irand(1,COLS-2),y=irand(1,ROWS-2),lv=room===100?(i%2):0;
    if(map[y][x]==="."&&(lv!==(player.level||0)||Math.hypot(x+.5-player.x,y+.5-player.y)>5)&&(lv!==0||!inStairs(x+.5,y+.5))){
      const lag=n===1?5:5+Math.round(i*(60/n));
      crats.push({x:x+.5,y:y+.5,level:lv,ph:rand(0,6),lag,idx:Math.max(0,trail.length-1-lag),born:clock+rand(0,1.2)});
      break;
    }
  }
}
function cratCount(){return Math.round(3+Math.min(1,Math.max(0,(room-101))/99)*17)}
