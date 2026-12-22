/* The No Escape — Performance guard, main loop */
let perfFrames=0,perfT=performance.now(),deathReturnT=0,lastDeathSec=-1;
function checkPerf(){
  perfFrames++;const now=performance.now();
  if(now-perfT<2000)return;
  const fps=perfFrames*1000/(now-perfT);perfFrames=0;perfT=now;
  if(fps<42&&!qualityReduced){
    qualityReduced=true;renderer.setPixelRatio(1);renderer.setSize(innerWidth,innerHeight);
    activeFixtureLights=Math.min(2,fixtureLights.length);say("Low graphics mode",2);
  }
}
function loop(t){
  window.__lastLoop=performance.now();
  const dt=Math.min((t-last)/1000,.05);last=t;
  if(multiplayer)updateMultiplayer(dt);
  if(!paused){
    update(dt);
    if(started&&!dead&&!intro.on&&activeSlot>0){
      autoSaveT+=dt;
      if(autoSaveT>=60){autoSaveT=0;saveSession(activeSlot)}
    }
  }
  if(dead&&deathReturnT>0){
    animateDeathGlyphs(dt);
    deathLineT+=dt;
    const target=Math.min(deathSeq.length-1,Math.floor(deathLineT/DEATH_LINE_DUR));
    if(target!==deathStep){deathStep=target;showDeathGlyphs()}
    deathReturnT-=dt;
    if(deathReturnT<=0){stopDeathGlyphs();stopDeathSound();quitToMenu()}
  }
  draw3D(paused?0:dt);drawIntro();adminTick();applyTouchUI();checkPerf();requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
addEventListener("visibilitychange",()=>{if(!document.hidden)last=performance.now()});
