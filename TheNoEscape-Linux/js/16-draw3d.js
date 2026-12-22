/* The No Escape — Main 3D render pass */
let camHitchUntil=0;
function draw3D(dt=.016){
  const now=performance.now();
  const canHitch=movementLag&&(typeof moving!=="undefined"&&!!moving)&&!intro.on&&!dead&&!menuOn&&!paused&&!caveEnding&&!hidden&&!replay&&!freeCam;
  if(canHitch&&now>=camHitchUntil&&Math.random()<.05)camHitchUntil=now+40+Math.random()*60;
  if(movementLag&&now<camHitchUntil)return; // brief visual stop, like a tiny lag spike
  syncCrats();
  if(typeof syncLibrary==="function")syncLibrary(dt);
  updatePlayerAvatar();
  if(multiplayer)updateRemoteAvatars(dt);else updateAI(dt);
  const inIntro=!!(intro.on&&intro.onScene&&intro.kind!=="library");
  const sh=(rush.state==="go"||amb.state==="go")?.055:0;
  const bob=moving&&!crouching?Math.sin(clock*(keys.shift?15:10))*.035:0;
  const eye=crouching?1.02:1.62;
  if(replay){
    if(replayCamFree){camera.position.copy(freePos);camera.rotation.set(freePitch,-freeYaw-Math.PI/2,0,"YXZ")}
    else if(replayCine&&replayCine.cam){
      camera.position.fromArray(replayCine.cam.p);
      camera.quaternion.fromArray(replayCine.cam.q);
      if(camera.fov!==replayCine.cam.fov){camera.fov=replayCine.cam.fov;camera.updateProjectionMatrix()}
    }
    else{camera.position.set(player.x,1.62+player.floorH+bob,player.y);camera.rotation.set(player.pitch,-player.yaw-Math.PI/2,0,"YXZ")}
  }else if(freeCam){
    camera.position.copy(freePos);camera.rotation.set(freePitch,-freeYaw-Math.PI/2,0,"YXZ");
  }else if(window.r3Cutscene){
    // Camera is driven by R3STR1CT3D entrance cutscene animation.
  }else if(intro.kind==="library"&&intro.on){
    if(typeof libIntroCamera==="function")libIntroCamera();
    else{camera.position.set(player.x,5,CY+2);camera.lookAt(player.x,1,player.y)}
  }else if(caveEnding&&cavePhase==="custom"){
    if(typeof room100AnimCamera==="function")room100AnimCamera();
  }else if(caveEnding&&(cavePhase==="fall"||cavePhase==="land")){
    const t=endT,r=.55+Math.max(0,.8-t)*.85;
    camera.position.set(player.x+Math.sin(t*1.2)*r,player.floorH+2.3,player.y+Math.cos(t*1.2)*r);
    camera.lookAt(player.x,player.floorH+1,player.y);
    camera.rotateZ(Math.sin(t*5)*.14+(cavePhase==="land"?Math.sin(landT*28)*.08*Math.max(0,1-landT):0));
  }else if(inIntro){
    camera.position.set(0,2.8,7.5);camera.rotation.set(0,0,0,"YXZ");
  }else if(hidden){
    const zdir=hidden.y<hallY()?1:-1;
    const base=hidden.camYaw!=null?hidden.camYaw:(hidden.frontYaw!=null?hidden.frontYaw:(zdir>0?Math.PI:0));
    camera.position.set(hidden.x,(hidden.level?UPPER_H:0)+1.42,hidden.y+zdir*.28);
    camera.rotation.set(clamp(hideLookPitch,-HIDE_LOOK_PITCH,HIDE_LOOK_PITCH),base+clamp(hideLookYaw,-HIDE_LOOK_YAW,HIDE_LOOK_YAW),0,"YXZ");
  }else{
    camera.position.set(player.x+rand(-sh,sh),eye+player.floorH+bob,player.y+rand(-sh,sh));
    camera.rotation.set(player.pitch,-player.yaw-Math.PI/2,0,"YXZ");
  }

  let flick=(rush.state==="warn"||amb.state==="warn")?(Math.sin(clock*55)>0?1:.08):1;
  flashAnim=Math.max(0,flashAnim-dt*2.8);
  const kickRaw=flashAnim>0?Math.sin((1-flashAnim)*Math.PI):0;
  const kick=kickRaw*flashAnimDir,kickAbs=Math.abs(kick);
  const lit=flashOn&&flashCharge>0;
  const ramp=flashAnim>0?(flashAnimDir>0?clamp(1-flashAnim*.8,.2,1):clamp(flashAnim*.8,0,.8)):(lit?1:0);
  const lightLevel=lit?ramp:(flashAnimDir<0?ramp:0);
  const lbreak=Math.max(0,Math.min(1,+(window.u32Dark)||0));
  M.light.color.setHex(flick<1||postRush?0x35352f:(darkRoom?0x6a6658:0xdad7c0));
  if(lbreak>0)M.light.color.multiplyScalar(1-.85*lbreak);
  ambient.intensity=inIntro?.22:(darkRoom?.08:.13)*flick*(1-.88*lbreak);
  flashLight.position.copy(camera.position);
  flashLight.distance=inIntro?18:(darkRoom?6:11);
  const batt=flashCharge>0?flashCharge:0;
  const power=batt>0?Math.min(1,batt*3):0;
  flashLight.intensity=inIntro?1.4:((power?0.85*cfg.vis*(hidden?.15:1)*flick:0)*lightLevel);
  beam.intensity=inIntro?0:((power?9*cfg.vis*(hidden?.1:1)*flick:0)*lightLevel);
    // Ceiling fixtures: intact panels follow the room tone, broken ones stutter.
  for(const fd of fixtureData){
    if(!fd)continue;
    if(fd.dead){
      fd.on=0;
      if(fd.bulbMat&&fd.bulbMat.color)fd.bulbMat.color.setHex(0x14140f);
      continue;
    }
    if(!fd.broken){
      fd.on=1;
      if(fd.bulbMat&&fd.bulbMat.color)fd.bulbMat.color.copy(M.light.color);
      continue;
    }
    if(fd.flicker>0){
      fd.flicker=Math.max(0,fd.flicker-dt);
      const on=Math.sin((clock*55)+(fd.x*3+fd.y*7))>-0.1;
      fd.on=on?1:.05;
      if(fd.bulbMat&&fd.bulbMat.color)fd.bulbMat.color.setHex(on?0xdad7c0:0x2a2a24);
    }else{
      fd.on=1;
      if(fd.bulbMat&&fd.bulbMat.color)fd.bulbMat.color.setHex(0x9a9688);
      if((typeof clock!=='undefined'?clock:0)>=(fd.next||0)){
        fd.flicker=0.22+Math.random()*0.35;
        fd.next=(typeof clock!=='undefined'?clock:0)+4+Math.random()*2;
      }
    }
  }
const sorted=fixtureData.filter(l=>!l.dead).map(l=>({l,d:(l.x-player.x)**2+(l.y-player.y)**2+((l.level||0)===(player.level||0)?0:100)})).sort((a,b)=>a.d-b.d);
  for(let i=0;i<activeFixtureLights;i++){
    const l=fixtureLights[i],e=sorted[i];
    if(e&&!inIntro){l.position.set(e.l.x,(e.l.level?UPPER_H:0)+2.92,e.l.y);l.intensity=4*flick*(postRush?.3:1)*(darkRoom?.35:1)*((amb.state==="go"||amb.state==="pause")?.15:1)*(1-.9*lbreak)}
    else l.intensity=0;
  }
  for(let i=activeFixtureLights;i<fixtureLights.length;i++)fixtureLights[i].intensity=0;
  const darkFog=(COLS>60?.018:.04)-lightLevel*(COLS>60?.006:.012);
  const fog=inIntro?.012:(darkRoom?darkFog:.032)+(rush.state==="go"?.07:0)+(amb.state==="go"?.04:0)+crP*.018+lbreak*.055;
  scene.fog.density=fog;
  const darkOp=darkRoom&&!inIntro?(.35-.17*lightLevel):0;
  $("dark").style.opacity=Math.max(darkOp,lbreak*(.6-.3*lightLevel));
  const bg=inIntro?0x05070a:((rush.state==="go"||lbreak>.5)?0x000000:0x070809);
  scene.background.setHex(bg);scene.fog.color.setHex(bg);

  for(const d of roomDoors)if(d.view)d.view.rotation.y=d.s*d.o*1.45;
  for(const d of mainDoors)if(d.view)d.view.rotation.y=(d.front?-1:1)*d.o*1.45;
  if(inIntro&&intro.t>1.6&&introCore){
    const t=intro.t,pre=clamp((t-1.6)/5.3,0,1),blast=t>=6.9?clamp((t-6.9)/1.4,0,1):0;
    const fade=t>8.6?clamp((9.7-t)/1.1,0,1):1;
    introCore.visible=true;introCore.position.set(0,2.6,-5.2);
    introCore.userData.core.scale.setScalar(Math.max(.001,(.2+pre*.55+blast*7)*fade));
    introCore.userData.core.material.opacity=fade;
    for(let i=0;i<2;i++){
      const r=introCore.userData.rings[i];
      r.scale.setScalar((1+pre*(1.2+i*.6)+blast*(8+i*4))*fade);
      r.rotation.z=(i?1:-1)*(t*(i?1.8:2.4));
      r.material.opacity=(i?.7:.9)*fade;
    }
  }else if(introCore)introCore.visible=false;
  for(const o of items){
    const baseY=o.level?UPPER_H:0;
    if(o.type==="drawer"&&o.slide){
      o.a+=((o.open?1:0)-o.a)*.15;
      o.slide.position.z=o.a*.35;
    }
    if(o.type==="wardrobe"&&o.doors){
      o.doors[0].rotation.y+=((hidden===o?-.9:0)-o.doors[0].rotation.y)*.18;
      o.doors[1].rotation.y+=((hidden===o?.9:0)-o.doors[1].rotation.y)*.18;
    }
    if(o.type==="battery"&&o.body){
      const hi=near()===o;
      o.body.material=hi?M.batteryHi:M.battery;
      o.view.scale.setScalar(hi?1.12+Math.sin(clock*8)*.07:1);
      o.view.position.y=baseY+(hi?Math.sin(clock*8)*.03:0);
    }
    if(o.type==="key"&&o.parts){
      const hi=near()===o;
      for(const p of o.parts)p.material=hi?M.keyHi:M.key;
      o.view.scale.setScalar(hi?1.14+Math.sin(clock*9)*.07:1);
      o.view.position.y=baseY+(hi?Math.sin(clock*9)*.03:0);
    }
    if(o.type==="gold"&&o.parts){
      const hi=near()===o;
      for(const p of o.parts)p.material=hi?M.goldHi:M.gold;
      o.view.scale.setScalar(hi?1.15+Math.sin(clock*10)*.07:1);
      o.view.position.y=baseY+(hi?Math.sin(clock*10)*.03:0);
    }
    if((o.type==="libraryBook"||o.type==="libraryNote")&&o.view){
      const hi=near()===o;
      o.view.scale.setScalar(hi?1.16+Math.sin(clock*7)*.07:1);
      o.view.position.y=baseY+(hi?Math.sin(clock*7)*.03:0);
    }
  }
  if(inIntro){
    const t=intro.t,show=clamp((t-1.45)/.7,0,1),orbit=clamp((t-1.6)/5.3,0,1);
    const gone=t>=6.9,sc=show*(gone?Math.max(0,1-(t-6.9)/.35):1);
    const ang=t*3.4,rad=3.2*(1-orbit)+.18,cx=0,cy=2.6,cz=-4.9;
    rushView.visible=ambView.visible=sc>0;
    rushView.scale.setScalar(Math.max(.001,sc));ambView.scale.setScalar(Math.max(.001,sc));
    rushView.position.set(cx+Math.cos(ang)*rad,cy+Math.sin(ang)*rad,cz+Math.sin(t*7)*.12);
    ambView.position.set(cx-Math.cos(ang)*rad,cy-Math.sin(ang)*rad,cz-Math.sin(t*7)*.12);
    rushView.rotation.set(Math.sin(t*8)*.3,ang*.6,t*10);
    ambView.rotation.set(-Math.sin(t*7)*.3,-ang*.6,-t*9);
    rushLight.position.copy(rushView.position);rushLight.intensity=sc*5;
    ambLightFx.position.copy(ambView.position);ambLightFx.intensity=sc*5;
    for(let i=0;i<rushTrail.length;i++){
      const m=rushTrail[i];m.visible=sc>0&&!gone;
      if(m.visible){
        const la=ang-i*.22;
        m.position.set(cx+Math.cos(la)*rad,cy+Math.sin(la)*rad,cz-.08);
        m.rotation.set(0,0,la);m.material.opacity=(.5-i*.07)*sc;
      }
    }
  }else{
    const entH=room===100?(player.level?UPPER_H:0):0;
    const rp=pathPos(roomPath,+rush.d||0);
    rushView.visible=rush.state==="go";rushView.scale.setScalar(1);
    if(rushView.visible){rushView.position.set(rp.x,1+entH,rp.y);rushView.rotation.set(0,0,Math.sin(clock*9)*.05);rushLight.position.set(rp.x+Math.cos(rp.heading)*.5,2+entH,rp.y+Math.sin(rp.heading)*.5);rushLight.intensity=2.5}else rushLight.intensity=0;
    for(let i=0;i<rushTrail.length;i++){
      const tp=pathPos(roomPath,Math.max(0,(+rush.d||0)-1.2-i*1.2));
      rushTrail[i].visible=rushView.visible;rushTrail[i].rotation.set(0,Math.abs(Math.cos(tp.heading))>.5?Math.PI/2:0,0);rushTrail[i].material.opacity=.95-i*.16;
      if(rushView.visible)rushTrail[i].position.set(tp.x,1.7+entH,tp.y);
    }
    const ap=pathPos(roomPath,+amb.d||0);
    ambView.visible=amb.state==="go"||amb.state==="pause";ambView.scale.setScalar(1);
    if(ambView.visible){ambView.position.set(ap.x,1.1+entH,ap.y);ambView.rotation.y=Math.cos(ap.heading)>=0?0:Math.PI;ambView.rotation.x=Math.sin(clock*6)*.08;ambLightFx.position.set(ap.x,2+entH,ap.y);ambLightFx.intensity=2.8}else ambLightFx.intensity=0;
  }
  if(inIntro&&intro.s2){
    const age=intro.t-6.9;
    for(const c of introBurst){
      c.visible=age<3;
      if(c.visible){
        c.position.addScaledVector(c.userData.v,dt);
        c.userData.v.y-=dt*3.2;
        c.rotation.x+=c.userData.spin.x*dt;c.rotation.y+=c.userData.spin.y*dt;c.rotation.z+=c.userData.spin.z*dt;
        c.scale.setScalar(Math.max(.001,c.userData.base*clamp(1-(age-2.1)/.9,0,1)));
      }
    }
  }
  for(const v of cratViews){
    const age=clock-v.c.born;
    v.g.visible=age>0;
    v.g.position.set(v.c.x,(v.c.level?UPPER_H:0)+.82+Math.sin(v.c.ph*2)*.05,v.c.y);
    const want=Math.atan2(-(player.y-v.c.y),player.x-v.c.x);
    let diff=want-v.g.rotation.y;
    while(diff>Math.PI)diff-=Math.PI*2;
    while(diff<-Math.PI)diff+=Math.PI*2;
    const gaze=clamp(-diff*.22,-.1,.1);
    for(const p of v.pupils)p.position.z=p.baseZ+gaze;
    v.g.rotation.y+=diff*Math.min(1,dt*3.5);
    const s=clamp(age/2.5,.05,1);
    v.g.scale.setScalar(s*(.95+.05*Math.sin(clock*12+v.c.ph)));
    v.e.visible=crP>.01;
  }
  M.red.opacity=.12+.3*(crP/3);
  redLight.position.copy(camera.position);
  redLight.intensity=crP*.9+(cross.on?3.5*Math.sin(Math.PI*clamp(cross.t/cross.dur,0,1)):0);
  crossView.visible=!!(hasCross&&held==="cross"&&!dead&&!intro.on&&!caveEnding);
  flashView.visible=!!(held==="flash"&&!dead&&!intro.on&&!caveEnding);
  if(flashView.visible){
    flashView.position.set(.42+Math.sin(clock*7)*.004,1.2+bob*.65-kick*.04-(crouching?.41:0),.8+kick*.08);
    flashView.rotation.set(0,Math.PI,.1+bob*.7+kick*.25);
    flashLensMat.color.copy(flashLensOff).lerp(kickAbs>.55?flashLensFlash:flashLensOn,lightLevel);
    flashLens.scale.setScalar(1+kickAbs*.55);
    flashBeamOuter.visible=flashBeamCore.visible=lightLevel>.001;
    if(lightLevel>.001){
      flashBeamOuterMat.opacity=.22*lightLevel;
      flashBeamCoreMat.opacity=.42*lightLevel;
      flashBeamOuter.scale.set(1+kickAbs*.12,1,1+kickAbs*.12);
      flashBeamCore.scale.set(1+kickAbs*.2,1,1+kickAbs*.2);
    }
  }
  for(const f of fx)if(f.mesh){
    const a=(clock-f.b)/.9;
    f.mesh.position.set(f.x,1.4,f.y);
    f.mesh.scale.setScalar(f.r*(.6+3.5*a));
    f.mesh.material.opacity=.55*(1-a);
  }
  fx=fx.filter(f=>{
    const keep=clock-f.b<.9;
    if(!keep&&f.mesh){world.remove(f.mesh);f.mesh.geometry.dispose();f.mesh.material.dispose()}
    return keep;
  });
  $("red").style.opacity=clamp(crP/3*.8+(cross.on?.35:0),0,1);
  $("green").style.opacity=(amb.state==="go"||amb.state==="pause"||amb.state==="warn")?.9:0;
  $("cruc").style.opacity=crossView.visible?.85:0;
  $("hint").style.opacity=document.pointerLockElement===canvas?0:.7;
  if(typeof updateAddonBtn==="function")updateAddonBtn();
  renderer.render(scene,camera);
}

