/* The Escape Series — chapter select.
 * Reads the shared series progress (cookie + localStorage, same host across
 * ports), renders every unlocked chapter and launches the chosen game.
 * The next chapter is hidden until the previous one is finished.
 */
(function(){
  'use strict';

  const PROGRESS_KEY='tne_series_progress_v1';
  const MUTE_KEY='tne_series_muted';

  const GAMES=[
    {
      id:'noescape', chapter:1,
      title:'The No Escape', tag:'The Rooms',
      img:'../TheNoEscape-Linux/assets/loading/Chapter1Thumbnail.jpg',
      href:'../TheNoEscape-Linux/Start.html',
      always:true
    },
    {
      id:'under', chapter:2,
      title:'The Underneath', tag:'The Caves',
      img:'../TheUnderEscape-Linux/assets/loading/Chapter2Thumbnail.jpg',
      href:'../TheUnderEscape-Linux/Start.html',
      always:false
    },
    {
      id:'stairs', chapter:3,
      title:'The Stairs', tag:'The Stairwell',
      img:'../TheStairs-Linux/assets/loading/Chapter3Thumbnail.jpg',
      href:'../TheStairs-Linux/Start.html',
      always:false
    },
    {
      id:'jurassic', chapter:4,
      title:'The Jurassic Escape', tag:'The Jungle',
      img:'../TheJurassicEscape-Linux/assets/loading/Chapter4Thumbnail.svg',
      href:'../TheJurassicEscape-Linux/Start.html',
      always:false
    }
  ];

  const params=new URLSearchParams(location.search);
  const PREVIEW=params.get('all')==='1'||params.get('chapters')==='all';
  const LOCKED_REQ=(params.get('locked')||'').toLowerCase();
  const DENIED_MSG='Sorry bub, you have to actually finish the previous chapter.';

  const $=id=>document.getElementById(id);
  const splash=$('catSplash'), series=$('series'), row=$('chapterRow');
  const lockHint=$('lockHint'), chapterCount=$('chapterCount');
  const exitOv=$('exitOv'), exitText=$('exitText');

  let seriesReady=false, exitOpen=false, launching=false, selected=0;
  let cards=[];
  let lastSignature='';

  /* ---------------- series progress (shared) ---------------- */
  function parseCookie(name){
    try{
      const m=document.cookie.match(new RegExp('(?:^|;\\s*)'+name+'=([^;]*)'));
      return m?JSON.parse(decodeURIComponent(m[1])):null;
    }catch(e){ return null; }
  }
  function readProgress(){
    let p={};
    try{
      const raw=localStorage.getItem(PROGRESS_KEY);
      if(raw)p=JSON.parse(raw)||{};
    }catch(e){}
    const c=parseCookie(PROGRESS_KEY);
    if(c&&typeof c==='object'){
      for(const k of Object.keys(c)){
        if(!p[k]||(!p[k].completedAt&&c[k]&&c[k].completedAt)) p[k]=c[k];
      }
    }
    // Keep both stores in sync so clears survive a cleared cookie or storage.
    try{
      const merged=JSON.stringify(p);
      if(localStorage.getItem(PROGRESS_KEY)!==merged)localStorage.setItem(PROGRESS_KEY,merged);
      if(location.protocol!=='file:'&&p&&Object.keys(p).length){
        document.cookie=PROGRESS_KEY+'='+encodeURIComponent(merged)+'; path=/; max-age=31536000; SameSite=Lax';
      }
    }catch(e){}
    return p;
  }
  function beats(p,g){ return !!(p&&p[g.id]&&p[g.id].completedAt); }

  /* ---------------- chapter cards ---------------- */
  function isUnlocked(g,p){
    if(g.always)return true;
    if(g.id==='under')return beats(p,GAMES[0])||beats(p,g);
    if(g.id==='stairs')return beats(p,GAMES[1])||beats(p,g);
    if(g.id==='jurassic')return beats(p,GAMES[2])||beats(p,g);
    return !!g.always;
  }
  function prevGame(g){
    const i=GAMES.findIndex(x=>x.id===g.id);
    return i>0?GAMES[i-1]:null;
  }

  function badgeFor(g,p){
    if(beats(p,g))return '<span class="newBadge cleared">Cleared</span>';
    if(!isUnlocked(g,p))return '<span class="newBadge lockedBadge">Locked</span>';
    if(g.id==='under'&&beats(p,GAMES[0]))return '<span class="newBadge">New</span>';
    if(g.id==='stairs'&&beats(p,GAMES[1]))return '<span class="newBadge">New</span>';
    if(g.id==='jurassic'&&beats(p,GAMES[2]))return '<span class="newBadge">New</span>';
    return '';
  }

  function signature(p){
    return GAMES.map(g=>g.id+(isUnlocked(g,p)?'1':'0')+(beats(p,g)?'1':'0')).join('|');
  }

  function build(){
    const p=readProgress();
    lastSignature=signature(p);
    lockHint.classList.remove('denied');
    const list=GAMES;
    row.innerHTML='';
    cards=[];
    selected=0;

    list.forEach((g,i)=>{
      const unlocked=isUnlocked(g,p);
      const prev=prevGame(g);
      const btn=document.createElement('button');
      btn.type='button';
      btn.className='chCard';
      btn.dataset.id=g.id;
      btn.dataset.locked=unlocked?'0':'1';
      btn.style.animationDelay=(i*70)+'ms';
      btn.setAttribute('aria-label','Chapter '+g.chapter+', '+g.title+(unlocked?'. Launch.':'. Locked — finish '+(prev?prev.title:'the previous chapter')+' first.'));
      btn.setAttribute('aria-disabled',unlocked?'false':'true');
      btn.innerHTML=
        '<span class="shot" style="background-image:url(\''+g.img+'\')"></span>'+
        '<span class="shade"></span><span class="edge"></span>'+
        '<span class="chNum">Chapter <b>'+g.chapter+'</b></span>'+
        badgeFor(g,p)+
        '<span class="chMeta"><span class="chName">'+g.title+'</span>'+
        '<span class="chTag">'+g.tag+'</span></span>'+
        '<span class="chPlay">'+(unlocked?'Enter '+g.title:'Locked')+'</span>';
      btn.addEventListener('mouseenter',()=>select(btn,false));
      btn.addEventListener('focus',()=>select(btn,false));
      btn.addEventListener('click',()=>launch(g,p));
      row.appendChild(btn);
      cards.push(btn);
    });

    select(cards[0],false);

    // Chapter counter + unlock hint.
    const completed=list.filter(g=>beats(p,g)).length;
    chapterCount.textContent='Chapters '+list.length+' / '+GAMES.length+(completed?' // '+completed+' Cleared':'');
    const firstLocked=list.find(g=>!isUnlocked(g,p));
    if(PREVIEW&&firstLocked){
      lockHint.innerHTML='Preview mode &mdash; locked cards stay locked until the previous chapter is cleared';
    }else if(firstLocked){
      const prev=prevGame(firstLocked);
      lockHint.innerHTML='Chapter '+firstLocked.chapter+' locked &mdash; finish <b>'+(prev?prev.title:'the previous chapter')+'</b> to unlock it';
    }else if(completed>=list.length){
      lockHint.innerHTML='Series complete &mdash; <span class="ok">thank you for playing</span>';
    }else{
      const nextUncleared=list.find(g=>!beats(p,g));
      lockHint.innerHTML='Chapter '+((nextUncleared&&nextUncleared.chapter)||1)+' ready &mdash; <span class="ok">clears are saved automatically</span>';
    }
    const requested=list.find(g=>g.id===LOCKED_REQ);
    if(requested&&!isUnlocked(requested,p)){
      lockHint.textContent=DENIED_MSG;
      lockHint.classList.add('denied');
    }
    if(location.protocol==='file:'){
      lockHint.innerHTML+=' &nbsp;/&nbsp; opened from disk &mdash; use the series shortcut for the full game';
    }
  }

  function select(card,withSound){
    if(!card)return;
    const idx=cards.indexOf(card);
    if(idx<0)return;
    if(withSound&&idx!==selected)tick();
    selected=idx;
    for(const c of cards)c.classList.toggle('isSel',c===card);
  }

  function focusCard(card){
    if(!card)return;
    select(card,true);
    try{ card.focus({preventScroll:true}); }catch(e){ card.focus(); }
  }

  /* ---------------- launch ---------------- */
  function launch(g,p){
    if(launching)return;
    const prog=p||readProgress();
    if(!isUnlocked(g,prog)){
      lockHint.textContent=DENIED_MSG;
      lockHint.classList.add('denied');
      tick();
      return;
    }
    launching=true;
    fadeMusic(.35);
    series.style.transition='opacity .32s ease';
    series.style.opacity='0';
    document.body.style.cursor='progress';
    setTimeout(()=>{ location.href=g.href; },330);
  }

  /* ---------------- splash ---------------- */
  let splashDone=false;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SPLASH_MS=reduced?900:3000;

  function skipSplash(){
    if(splashDone)return;
    splashDone=true;
    splash.classList.add('isOut');
    setTimeout(()=>{ splash.style.display='none'; },820);
    showSeries();
  }
  function showSeries(){
    if(seriesReady)return;
    seriesReady=true;
    series.classList.add('isReady');
    const first=cards[0];
    if(first)setTimeout(()=>{ try{first.focus({preventScroll:true})}catch(e){first.focus()} },120);
  }
  splash.addEventListener('pointerdown',skipSplash);
  splash.addEventListener('keydown',skipSplash);
  setTimeout(skipSplash,SPLASH_MS);
  if(LOCKED_REQ) setTimeout(skipSplash,60);

  /* ---------------- music (menu theme: TESTheme.wav) ---------------- */
  let AC=null,master=null,musicGain=null,musicSrc=null,themeBuf=null,themePromise=null;
  let muted=false;
  try{ muted=localStorage.getItem(MUTE_KEY)==='1'; }catch(e){}

  // The Escape Series Theme — start the download before the first tap.
  const themeRawPromise=fetch('assets/sounds/tes-theme.wav?v=1')
    .then(r=>{ if(!r.ok)throw new Error('tes-theme '+r.status); return r.arrayBuffer(); })
    .catch(()=>null);

  function initAudio(){
    if(AC){
      if(AC.state==='suspended'){ try{AC.resume()}catch(e){} }
      if(!muted)startMusic();
      return;
    }
    try{ AC=new (window.AudioContext||window.webkitAudioContext)(); }catch(e){ AC=null; return; }
    master=AC.createGain();
    master.gain.value=muted?0:.85;
    master.connect(AC.destination);
    musicGain=AC.createGain();
    musicGain.gain.value=0;
    musicGain.connect(master);
    if(!muted)startMusic();
    updateSoundBtn();
  }

  function loadTheme(){
    if(themeBuf)return Promise.resolve(themeBuf);
    if(!AC)return Promise.resolve(null);
    if(!themePromise){
      themePromise=themeRawPromise.then(ab=>{
        if(!ab)return null;
        return new Promise((res,rej)=>{ try{ AC.decodeAudioData(ab,res,rej); }catch(e){ rej(e); } });
      }).then(buf=>{ if(buf)themeBuf=buf; return buf; }).catch(()=>null);
    }
    return themePromise;
  }

  function startMusic(){
    if(!AC||muted||musicSrc)return;
    if(AC.state==='suspended'){ try{AC.resume()}catch(e){} }
    if(!themeBuf){
      loadTheme().then(buf=>{ if(buf&&!muted&&!musicSrc)startMusic(); });
      return;
    }
    const s=AC.createBufferSource();
    s.buffer=themeBuf;
    s.loop=true;
    s.connect(musicGain);
    s.start();
    const now=AC.currentTime;
    musicGain.gain.cancelScheduledValues(now);
    musicGain.gain.setValueAtTime(.0001,now);
    musicGain.gain.linearRampToValueAtTime(.55,now+1.8);
    musicSrc=s;
  }

  function fadeMusic(sec){
    if(!AC||!master)return;
    const now=AC.currentTime;
    try{
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(master.gain.value,now);
      master.gain.linearRampToValueAtTime(0,now+sec);
    }catch(e){}
  }

  function tick(){
    if(!AC||muted||AC.state!=='running')return;
    const t=AC.currentTime;
    const o=AC.createOscillator(),g=AC.createGain();
    o.type='triangle';
    o.frequency.setValueAtTime(920,t);
    o.frequency.exponentialRampToValueAtTime(560,t+.06);
    g.gain.setValueAtTime(.0001,t);
    g.gain.exponentialRampToValueAtTime(.045,t+.006);
    g.gain.exponentialRampToValueAtTime(.0001,t+.085);
    o.connect(g);g.connect(master);
    o.start(t);o.stop(t+.1);
  }

  const soundBtn=$('soundBtn');
  function updateSoundBtn(){
    soundBtn.textContent='Sound: '+(muted?'Off':'On');
    soundBtn.setAttribute('aria-pressed',muted?'false':'true');
  }
  soundBtn.addEventListener('click',()=>{
    muted=!muted;
    try{ localStorage.setItem(MUTE_KEY,muted?'1':'0'); }catch(e){}
    if(AC){
      const now=AC.currentTime;
      try{
        master.gain.cancelScheduledValues(now);
        master.gain.setValueAtTime(master.gain.value,now);
        master.gain.linearRampToValueAtTime(muted?0:.85,now+.25);
      }catch(e){}
    }
    if(!muted)initAudio();
    updateSoundBtn();
    if(!muted&&seriesReady)tick();
  });
  updateSoundBtn();
  if(!muted)initAudio();

  window.addEventListener('pointerdown',initAudio,{passive:true});
  window.addEventListener('keydown',initAudio);
  window.addEventListener('pagehide',()=>fadeMusic(.25));

  /* ---------------- exit ---------------- */
  function openExit(){
    if(exitOpen)return;
    exitOpen=true;
    exitOv.classList.add('show');
    $('exitBack').focus();
  }
  function closeExit(){
    if(!exitOpen)return;
    exitOpen=false;
    exitOv.classList.remove('show');
    if(cards[selected])focusCard(cards[selected]);
  }
  $('exitBtn').addEventListener('click',openExit);
  $('exitBack').addEventListener('click',closeExit);
  $('exitClose').addEventListener('click',()=>{
    try{ window.close(); }catch(e){}
    setTimeout(()=>{
      exitText.textContent='Your browser blocked the automatic close — close this tab or window now.';
    },280);
  });

  /* ---------------- keyboard ---------------- */
  document.addEventListener('keydown',e=>{
    if(exitOpen){
      if(e.key==='Escape'||e.key==='Enter'){ e.preventDefault(); closeExit(); }
      return;
    }
    if(!seriesReady||!cards.length)return;
    const active=cards.indexOf(document.activeElement);
    if(e.key==='ArrowRight'||e.key==='ArrowDown'){
      e.preventDefault();
      focusCard(cards[(Math.max(0,active)+1)%cards.length]);
    }else if(e.key==='ArrowLeft'||e.key==='ArrowUp'){
      e.preventDefault();
      focusCard(cards[(active<0?0:active-1+cards.length)%cards.length]);
    }else if(e.key==='Escape'){
      e.preventDefault();
      openExit();
    }
  });

  /* ---------------- refresh when progress changes elsewhere ---------------- */
  function refreshIfChanged(){
    if(launching||exitOpen)return;
    if(signature(readProgress())===lastSignature)return;
    const keep=cards[selected]?cards[selected].dataset.id:null;
    build();
    const next=cards.find(c=>c.dataset.id===keep)||cards[0];
    if(next&&seriesReady)focusCard(next);
  }
  window.addEventListener('pageshow',e=>{
    if(!e.persisted)return;
    build();
    if(cards[selected])focusCard(cards[selected]);
  });
  window.addEventListener('focus',refreshIfChanged);
  window.addEventListener('storage',e=>{ if(!e.key||e.key===PROGRESS_KEY)refreshIfChanged(); });
  document.addEventListener('visibilitychange',()=>{
    if(document.visibilityState==='visible')refreshIfChanged();
  });

  build();

  // Small hook for debugging / previewing the menu.
  window.__escapeSeries={
    get audio(){return AC?AC.state:null},
    get musicPlaying(){return !!musicSrc},
    get muted(){return muted},
    get themeLoaded(){return !!themeBuf},
    get themeDuration(){return themeBuf?+themeBuf.duration.toFixed(2):0},
    readProgress:readProgress,
    rebuild:build
  };
})();
