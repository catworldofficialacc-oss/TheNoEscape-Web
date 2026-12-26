/* Shared boot screen for The No Escape / The Stairs.
   Real in-game captures drift and crossfade behind the boot UI, then
   "DONE LOADING" holds for 2 seconds before the menu is revealed. */
(function(){
  'use strict';
  const root=document.getElementById('loadScreen');
  if(!root)return;
  const shotsBox=document.getElementById('loadShots');
  if(!shotsBox){root.parentNode&&root.parentNode.removeChild(root);return;}
  const statusEl=document.getElementById('loadStatus');
  const pctEl=document.getElementById('loadPct');
  const fillEl=document.getElementById('loadBarFill');
  const sceneEl=document.getElementById('loadSceneLabel');
  const tagEl=document.getElementById('loadTagline');
  const reduceMotion=!!(matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);
  const splash=document.getElementById('studioSplash');
  let start=0;
  const minMs=reduceMotion?2000:(splash?3000:4400);
  const doneHoldMs=2000;
  const sceneMs=reduceMotion?4200:2100;
  let loaded=false, finishing=false, hidden=false, raf=0, progress=0;
  let sceneIndex=0, lastStatus=-1, nextSwitch=0;

  const scenes=[
    {id:'stairwell',src:'assets/loading/stairs-landing.jpg?v=1',label:'PREVIEW // THE STAIRWELL',tag:'THE DARK BELOW IS LISTENING'},
    {id:'maze',src:'assets/loading/stairs-maze.jpg?v=1',label:'PREVIEW // SERVICE FLOOR \u2014 THE MAZE',tag:'FIND THE GEARS. POWER THE LIFT.'}
  ];
  const statuses=[
    'Tuning the echo','Stilling the dust','Mapping the stairwell','Waking the top landing','Lighting the flashlight'
  ];

  const imgs=scenes.map(scene=>{
    const im=document.createElement('img');
    im.className='loadShot';
    im.dataset.scene=scene.id;
    im.alt='';
    im.decoding='async';
    im.draggable=false;
    im.addEventListener('error',()=>{im.style.display='none'});
    im.src=scene.src;
    shotsBox.appendChild(im);
    return im;
  });

  window.__loadingActive=true;
  addEventListener('keydown',block,true);
  addEventListener('pointerdown',block,true);
  addEventListener('wheel',block,{capture:true,passive:false});
  function block(e){
    if(!window.__loadingActive)return;
    e.preventDefault();
    if(e.stopImmediatePropagation)e.stopImmediatePropagation();
    else e.stopPropagation();
  }

  function setScene(i){
    sceneIndex=i;
    const s=scenes[i];
    if(sceneEl)sceneEl.textContent=s.label;
    if(tagEl)tagEl.textContent=s.tag;
    for(let n=0;n<imgs.length;n++)imgs[n].classList.toggle('isOn',n===i);
  }
  function beginBoot(){
    start=performance.now();
    setScene(Math.floor(Math.random()*scenes.length));
    if(document.readyState==='complete')loaded=true;else addEventListener('load',()=>{loaded=true},{once:true});
    setTimeout(()=>{loaded=true},6500);
    setTimeout(()=>{if(!finishing)finish()},13000);
    nextSwitch=start+1200;
    raf=requestAnimationFrame(tick);
  }

  function updateProgress(ts){
    const elapsed=ts-start;
    const trickle=Math.min(.94,(elapsed/minMs)*.9);
    const target=loaded?1:trickle;
    progress+=(target-progress)*.08;
    if(loaded&&elapsed>=minMs){finish();return}
    const pct=Math.min(99,Math.floor(progress*100));
    if(pctEl)pctEl.textContent=pct+'%';
    if(fillEl)fillEl.style.width=pct+'%';
    const si=Math.floor(elapsed/1450)%statuses.length;
    if(si!==lastStatus&&statusEl){
      lastStatus=si;
      statusEl.textContent=statuses[si];
    }
    if(!finishing&&scenes.length>1&&ts>=nextSwitch){
      nextSwitch=ts+sceneMs;
      setScene((sceneIndex+1)%scenes.length);
    }
  }

  function tick(ts){
    if(finishing){raf=0;return}
    updateProgress(ts);
    if(!finishing&&!hidden)raf=requestAnimationFrame(tick);
  }

  function finish(){
    if(finishing)return;
    finishing=true;
    progress=1;
    if(fillEl)fillEl.style.width='100%';
    if(pctEl)pctEl.textContent='100%';
    if(statusEl)statusEl.textContent='DONE LOADING';
    if(sceneEl)sceneEl.textContent='READY // THE STAIRWELL IS OPEN';
    if(tagEl)tagEl.textContent='KEEP CLIMBING';
    root.classList.add('isDone');
    setTimeout(()=>{
      root.classList.add('isGone');
      setTimeout(()=>{
        hidden=true;
        cancelAnimationFrame(raf);
        window.__loadingActive=false;
        if(root.parentNode)root.parentNode.removeChild(root);
        try{ window.dispatchEvent(new Event('tne-loading-done')); }catch(e){}
      },760);
    },doneHoldMs);
  }

  // Play the CAT Entertainment logo sting first, then boot beneath it.
  function runStudioSplash(){
    if(!splash){beginBoot();return}
    const holdMs=reduceMotion?1200:5000;
    let startedSplash=false;
    function startSplash(){
      if(startedSplash||!splash.parentNode)return;
      startedSplash=true;
      splash.classList.add('isLive'); // start animation at first paint, not during parse
      setTimeout(()=>{
        splash.classList.add('isOut');
        beginBoot();
        setTimeout(()=>{if(splash.parentNode)splash.parentNode.removeChild(splash)},reduceMotion?450:820);
      },holdMs);
    }
    // Two frames so the logo's big-to-small move begins on screen, never during
    // the synchronous game-script parse. The timeout is a background-tab fallback.
    requestAnimationFrame(()=>requestAnimationFrame(startSplash));
    setTimeout(startSplash,300);
  }
  runStudioSplash();
})();
