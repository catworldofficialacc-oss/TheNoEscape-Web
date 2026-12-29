/* The No Escape - Achievements (simple local popups + persistence). */
(()=>{
  const defs = {
    rush_survive: {
      id:'rush_survive',
      name:'Running Through',
      desc:'You survived Rush',
      icon:'R',
      img:'assets/achievements/rush-running-through.png',
      cls:'rush'
    },
    ambush_survive: {
      id:'ambush_survive',
      name:'Rebounding Sun',
      desc:'You survived Ambush',
      icon:'A',
      img:'assets/achievements/ambush-rebounding-sun.png',
      cls:'ambush'
    },
    rush_crucify: {
      id:'rush_crucify',
      name:'Rush No More',
      desc:'You crucified Rush for the first time',
      icon:'R',
      img:'assets/achievements/rush-running-through.png',
      cls:'crucified'
    },
    ambush_crucify: {
      id:'ambush_crucify',
      name:'Ambush More like Amb-Gone',
      desc:'You crucified Ambush for the first time',
      icon:'A',
      img:'assets/achievements/ambush-rebounding-sun.png',
      cls:'crucified'
    },
    cratling_survive: {
      id:'cratling_survive',
      name:'That Cratling',
      desc:'You survived the Cratlings for the first time',
      icon:'C',
      img:'assets/achievements/that-cratling.png',
      cls:'rush'
    },
    cratling_crucify: {
      id:'cratling_crucify',
      name:'Thy Cratlings are Gone.',
      desc:'You crucified a Cratling for the first time',
      icon:'C',
      img:'assets/achievements/that-cratling.png',
      cls:'crucified'
    },
    library_win: {
      id:'library_win',
      name:'Libary Mirage',
      desc:'You escaped the Library for the first time',
      icon:'L',
      img:'assets/achievements/library-mirage.png',
      cls:'ambush'
    },
    secret_67: {
      id:'secret_67',
      name:'67',
      desc:'You found the 67 god',
      icon:'67',
      img:'assets/achievements/67.png',
      cls:'rush'
    },
    trolios_unlock: {
      id:'trolios_unlock',
      name:'Trolled Back',
      desc:'You survived the troll room',
      icon:'T',
      img:'assets/achievements/trolled-back.png',
      cls:'ambush'
    },
    floor1_clear: {
      id:'floor1_clear',
      name:'Down you go',
      desc:'You won the entire first floor for the first time',
      icon:'D',
      img:'assets/achievements/down-you-go.png',
      cls:'rush'
    },
    floor2_clear: {
      id:'floor2_clear',
      name:'Rocky Place',
      desc:'You escaped the second floor for the first time',
      icon:'R',
      img:'assets/achievements/rocky-place.png',
      cls:'horrid'
    },
    floor3_clear: {
      id:'floor3_clear',
      name:'The Place to the Outside',
      desc:'You escaped the third floor for the first time',
      icon:'T',
      img:'assets/achievements/place-to-the-outside.png',
      cls:'ambush'
    },
    code_locks: {
      id:'code_locks',
      name:'Code Locks',
      desc:'You solved the password in the locks for the first time',
      icon:'#',
      img:'assets/achievements/code-locks.png',
      cls:'ambush'
    },
    horrid_cave: {
      id:'horrid_cave',
      name:'Horrid Cave',
      desc:'You escaped the Horrid Cave for the first time',
      icon:'H',
      img:'assets/achievements/horrid-cave.png',
      cls:'horrid'
    },
    jurassic_win: {
      id:'jurassic_win',
      name:'The Outside',
      desc:'You escaped The Jurassic Escape for the first time',
      icon:'O',
      img:'assets/achievements/the-outside.png',
      cls:'ambush'
    },
    jurassic_giant_win: {
      id:'jurassic_giant_win',
      name:'Blind Giant Outrun',
      desc:'You outran the blind giant in The Jurassic Escape',
      icon:'B',
      img:'assets/achievements/blind-giant-survived.png',
      cls:'rush'
    },
    frank_survive: {
      id:'frank_survive',
      name:'Frankly Alive',
      desc:'You survived Frank\u2019s strike under a table',
      icon:'F',
      img:'assets/achievements/frank-survived.png',
      cls:'rush'
    },
    frank_crucify: {
      id:'frank_crucify',
      name:'Frankly Banished',
      desc:'You crucified Frank for the first time',
      icon:'F',
      img:'assets/achievements/frank-crucified.png',
      cls:'crucified'
    },
    blindgiant_survive: {
      id:'blindgiant_survive',
      name:'Blind Luck',
      desc:'You survived the blind giant in Room 150',
      icon:'B',
      img:'assets/achievements/blind-giant-survived.png',
      cls:'rush'
    },
    blindgiant_crucify: {
      id:'blindgiant_crucify',
      name:'Dead Scared',
      desc:'You tried to crucify the blind giant — it was terrified of being dead and panicked',
      icon:'B',
      img:'assets/achievements/blind-giant-panicked.png',
      cls:'horrid'
    },
    wait_what: {
      id:'wait_what',
      name:'Wait What?',
      desc:'You tried to crucify Darklight \u2014 Darklight is the crucifying magic, so it failed',
      icon:'?',
      img:'assets/achievements/wait-what.png',
      cls:'horrid'
    },
    burnt_place: {
      id:'burnt_place',
      name:'Burnt Place',
      desc:'You burned a service floor with the incinerator lever for the first time',
      icon:'B',
      cls:'horrid'
    },
    the_following: {
      id:'the_following',
      name:'The Following',
      desc:'You survived a floor from the Follower for the first time',
      icon:'F',
      cls:'ambush'
    },
    noescape_nightmare: {
      id:'noescape_nightmare',
      name:'The Nightmare Escape',
      desc:'You won The No Escape with every modifier at its hardest, including Chaos Mode',
      icon:'N',
      cls:'horrid'
    },
    noescape_chaos: {
      id:'noescape_chaos',
      name:'The Way to Hell',
      desc:'You won The No Escape in Chaos Mode',
      icon:'H',
      cls:'chaos'
    },
    under_chaos: {
      id:'under_chaos',
      name:'The Under Hell',
      desc:'You won The Underneath in Chaos Mode',
      icon:'H',
      cls:'chaos'
    },
    under_nightmare: {
      id:'under_nightmare',
      name:'Underneath Nightmares',
      desc:'You won The Underneath with every modifier at its hardest, including Chaos Mode',
      icon:'N',
      cls:'horrid'
    },
    stairs_chaos: {
      id:'stairs_chaos',
      name:'Stairwell to Hell',
      desc:'You won The Stairs in Chaos Mode',
      icon:'H',
      cls:'chaos'
    },
    stairs_nightmare: {
      id:'stairs_nightmare',
      name:'Stairs are Nightmares',
      desc:'You won The Stairs with every modifier at its hardest, including Chaos Mode',
      icon:'N',
      cls:'horrid'
    },
    jurassic_chaos: {
      id:'jurassic_chaos',
      name:'Jurassic Hell',
      desc:'You won The Jurassic Escape in Chaos Mode',
      icon:'H',
      cls:'chaos'
    },
    jurassic_nightmare: {
      id:'jurassic_nightmare',
      name:'Nightmares of Franks',
      desc:'You won The Jurassic Escape with every modifier at its hardest, including Chaos Mode',
      icon:'N',
      cls:'horrid'
    }
  };

  function getStore(){
    try{
      if(window.__tneAchievements && typeof window.__tneAchievements==='object') return window.__tneAchievements;
    }catch{}
    window.__tneAchievements = {};
    return window.__tneAchievements;
  }

  function isUnlocked(id){
    const s=getStore();
    return !!s[id];
  }

  function ensureWrap(){
    let w=document.getElementById('achieveWrap');
    if(!w){
      w=document.createElement('div');
      w.id='achieveWrap';
      document.body.appendChild(w);
    }
    return w;
  }

  function show(def, opts){
    const w=ensureWrap();
    const card=document.createElement('div');
    card.className='ach-card';
    const iconCls = (opts && opts.iconCls) ? opts.iconCls : (def.cls||'');
    const iconInner = def.img
      ? `<img class="ach-icon-img" src="${def.img}" alt="" draggable="false">`
      : (def.icon || '★');
    card.innerHTML = `
      <div class="ach-icon ${iconCls}" aria-hidden="true">${iconInner}</div>
      <div class="ach-text">
        <div class="ach-label">Achievement Unlocked</div>
        <div class="ach-name"></div>
        <div class="ach-desc"></div>
      </div>`;
    card.querySelector('.ach-name').textContent = (opts && opts.name) || def.name;
    card.querySelector('.ach-desc').textContent = (opts && opts.desc) || def.desc;
    w.appendChild(card);
    setTimeout(()=>{ try{ card.remove(); }catch{} }, 5000);
  }

  function persist(){
    try{ if(typeof saveMeta==='function') saveMeta(); }catch{}
  }

  /* ---------- cross-game achievement sync ----------
     Both games are served from 127.0.0.1 (just different ports). Cookies are
     shared across ports for the same host, so this little cookie carries the
     unlocked list between the two games even though localStorage is per-origin.
     Merging is deliberately silent: no achievement popups on entry. */
  const SHARED_COOKIE='tne_shared_achievements_v1';

  function readShared(){
    try{
      const m=document.cookie.match(new RegExp('(?:^|;\\s*)'+SHARED_COOKIE+'=([^;]*)'));
      if(!m) return null;
      const obj=JSON.parse(decodeURIComponent(m[1]));
      return obj&&typeof obj==='object'?obj:null;
    }catch(e){ return null; }
  }

  function slimStore(src){
    const out={};
    for(const [id,v] of Object.entries(src||{})){
      if(!defs[id]) continue;
      out[id]={unlockedAt:(v&&v.unlockedAt)||Date.now(),crucified:!!(v&&v.crucified)};
    }
    return out;
  }

  function writeShared(src){
    try{
      if(location.protocol==='file:') return;
      const merged={...(readShared()||{})};
      for(const [id,v] of Object.entries(slimStore(src||getStore()))){
        if(!merged[id]){ merged[id]=v; continue; }
        if(v.crucified) merged[id].crucified=true;
        if(v.unlockedAt&&(!merged[id].unlockedAt||v.unlockedAt<merged[id].unlockedAt)) merged[id].unlockedAt=v.unlockedAt;
      }
      document.cookie=SHARED_COOKIE+'='+encodeURIComponent(JSON.stringify(merged))+'; path=/; max-age=31536000; SameSite=Lax';
    }catch(e){}
  }

  // Pull in anything the other game already unlocked (no popups).
  function syncShared(){
    const remote=readShared();
    if(!remote) return false;
    const s=getStore();
    let changed=false;
    for(const [id,v] of Object.entries(remote)){
      if(!defs[id]) continue;
      if(!s[id]){
        s[id]={unlockedAt:(v&&v.unlockedAt)||Date.now(),crucified:!!(v&&v.crucified)};
        changed=true;
      }else if(v&&v.crucified&&!s[id].crucified){
        s[id].crucified=true;changed=true;
      }
    }
    if(changed) persist();
    return changed;
  }

  function unlock(id, opts){
    const def = defs[id];
    if(!def) return false;
    const s=getStore();
    if(s[id]) return false;
    s[id] = { unlockedAt: Date.now(), crucified: !!(opts&&opts.crucified) };
    show(def, opts);
    persist();
    writeShared(s);
    try{ syncShared(); }catch(e){}
    return true;
  }

  /* ---------- achievements browser (menu) ---------- */
  let achBackTo='title';

  function ensureAchOverlay(){
    let ov=document.getElementById('achOv');
    if(ov) return ov;
    ov=document.createElement('div');
    ov.id='achOv';ov.className='ov';
    ov.innerHTML=`
      <div class="card achOverlayCard">
        <h1>Achievements</h1>
        <div class="achSummary" id="achSummary"></div>
        <div class="achGrid" id="achGrid"></div>
        <button type="button" class="achBack" id="achBack">BACK</button>
      </div>`;
    ov.querySelector('#achBack').addEventListener('click',closeAchievements);
    ov.addEventListener('click',e=>{ if(e.target===ov) closeAchievements(); });
    document.body.appendChild(ov);
    return ov;
  }

  function renderAchOverlay(){
    const ov=ensureAchOverlay();
    const grid=ov.querySelector('#achGrid');
    const all=Object.values(defs),s=getStore();
    let count=0;
    grid.innerHTML='';
    for(const def of all){
      const rec=s[def.id];
      if(rec) count++;
      const item=document.createElement('div');
      item.className='achItem '+(rec?'unlocked':'locked');
      const icon=document.createElement('div');
      icon.className='achItemIcon '+(def.cls||'');
      if(def.img){
        const img=document.createElement('img');
        img.src=def.img;img.alt='';img.draggable=false;
        icon.appendChild(img);
      }else icon.textContent=def.icon||'*';
      const text=document.createElement('div');text.className='achItemText';
      const name=document.createElement('div');name.className='achItemName';name.textContent=def.name;
      const desc=document.createElement('div');desc.className='achItemDesc';desc.textContent=def.desc;
      text.appendChild(name);text.appendChild(desc);
      if(rec&&rec.unlockedAt){
        const when=document.createElement('div');when.className='achItemWhen';
        try{ when.textContent='UNLOCKED '+new Date(rec.unlockedAt).toLocaleDateString(); }
        catch(e){ when.textContent='UNLOCKED'; }
        text.appendChild(when);
      }
      const state=document.createElement('div');state.className='achItemState';
      state.textContent=rec?'UNLOCKED':'LOCKED';
      item.appendChild(icon);item.appendChild(text);item.appendChild(state);
      grid.appendChild(item);
    }
    ov.querySelector('#achSummary').textContent=count+' / '+all.length+' unlocked';
  }

  function openAchievements(from){
    const ov=ensureAchOverlay();
    achBackTo=from||((typeof menuOn!=='undefined'&&menuOn)?'menu':'title');
    try{ syncShared(); }catch(e){}
    renderAchOverlay();
    for(const id of ['start','menuOv','settingsOv','howOv','addonOv']){
      const el=document.getElementById(id);if(el)el.style.display='none';
    }
    ov.style.display='flex';
  }

  function closeAchievements(){
    const ov=document.getElementById('achOv');if(ov)ov.style.display='none';
    if(achBackTo==='menu'){
      const m=document.getElementById('menuOv');if(m)m.style.display='flex';
      try{
        if(typeof menuOn!=='undefined')menuOn=true;
        if(typeof paused!=='undefined')paused=true;
        if(typeof renderMenu==='function')renderMenu();
      }catch(e){}
    }else if(typeof showMain==='function'){
      try{ showMain(); }catch(e){}
    }else{
      const st=document.getElementById('start');if(st)st.style.display='flex';
    }
  }

  window.openAchievements=openAchievements;
  window.closeAchievements=closeAchievements;

  // Esc / Enter closes this overlay before the game menu handler sees the key.
  document.addEventListener('keydown',e=>{
    const ov=document.getElementById('achOv');
    if(!ov||ov.style.display!=='flex') return;
    if(e.key==='Escape'||e.key==='Enter'){
      e.preventDefault();e.stopImmediatePropagation();
      closeAchievements();
    }
  },true);

  // Silent refresh when the player tabs back into this game.
  addEventListener('focus',()=>{ try{ syncShared(); }catch(e){} });
  addEventListener('visibilitychange',()=>{ if(!document.hidden){ try{ syncShared(); }catch(e){} } });

  // public API
  window.Achievements = {
    defs,
    unlock,
    isUnlocked,
    getAll(){ return {...getStore()}; },
    open: openAchievements,
    close: closeAchievements,
    sync: syncShared,
    // used by save/load
    _setStore(obj){
      window.__tneAchievements = (obj && typeof obj==='object') ? {...obj} : {};
    },
    _getStore(){ return {...getStore()}; }
  };

  // restore from localStorage meta if already loaded into a global
  try{
    if(window.__achievementsLoaded && typeof window.__achievementsLoaded==='object'){
      window.Achievements._setStore(window.__achievementsLoaded);
    }
  }catch{}

  // Silent cross-game merge, then publish anything this game already earned.
  try{ syncShared(); writeShared(getStore()); }catch(e){}

  // --- Buddy unlocks (simple local progression) ---
  function getUnlockStore(){
    try{ if(window.__buddyUnlocks && typeof window.__buddyUnlocks==='object') return window.__buddyUnlocks; }catch{}
    window.__buddyUnlocks = { critling:false, blind:false, sixSeven:false, trolios:false };
    return window.__buddyUnlocks;
  }
  function saveUnlocks(){ try{ if(typeof saveMeta==='function') saveMeta(); }catch{} }
  function hasUnlock(key){ return !!getUnlockStore()[key]; }
  function grantUnlock(key, announceName, announceDesc){
    const s=getUnlockStore();
    if(s[key]) return false;
    s[key]=true;
    saveUnlocks();
    try{
      // small unlock toast via achievements popup style
      const wrap=document.getElementById('achieveWrap') || (function(){ const w=document.createElement('div'); w.id='achieveWrap'; document.body.appendChild(w); return w; })();
      const card=document.createElement('div'); card.className='ach-card';
      card.innerHTML = `<div class="ach-icon ambush" aria-hidden="true">★</div><div class="ach-text"><div class="ach-label">Buddy Unlocked</div><div class="ach-name"></div><div class="ach-desc"></div></div>`;
      card.querySelector('.ach-name').textContent = announceName || 'Buddy Unlocked';
      card.querySelector('.ach-desc').textContent = announceDesc || '';
      wrap.appendChild(card); setTimeout(()=>{ try{card.remove();}catch{} }, 5000);
    }catch{}
    return true;
  }
  function canUseCritlingVariant(v){
    const s=getUnlockStore();
    if(v==='blind') return !!s.blind;
    if(v==='67') return !!s.sixSeven;
    return !!s.critling; // default critling
  }
  function lockedMessage(v){
    if(v==='blind') return 'Locked: win the Library first to unlock Blind Critling.';
    if(v==='67') return 'Locked: find the secret 67 room (Room 67).';
    return 'Locked: crucify a Cratling first to unlock Critling.';
  }

  window.BuddyUnlocks = {
    hasUnlock,
    grantUnlock,
    canUseCritlingVariant,
    lockedMessage,
    canUseBuddyType(type){
      const s=getUnlockStore();
      if(type==='trolios') return !!s.trolios;
      if(type==='critling') return !!s.critling || !!s.blind || !!s.sixSeven;
      return true;
    },
    _getStore(){ return {...getUnlockStore()}; },
    _setStore(obj){ window.__buddyUnlocks = Object.assign({critling:false,blind:false,sixSeven:false,trolios:false}, obj||{}); }
  };

  try{
    if(window.__buddyUnlocksLoaded && typeof window.__buddyUnlocksLoaded==='object'){
      window.BuddyUnlocks._setStore(window.__buddyUnlocksLoaded);
    }
  }catch{}

  /* ---------- chaos / nightmare win achievements ---------- */
  function checkWinAchievements(chapterId){
    try{
      var modsApi = window.TNEMods;
      if(!modsApi || typeof modsApi.chaosActive !== 'function') return;
      var map = {
        noescape: ['noescape_chaos', 'noescape_nightmare'],
        under: ['under_chaos', 'under_nightmare'],
        stairs: ['stairs_chaos', 'stairs_nightmare'],
        jurassic: ['jurassic_chaos', 'jurassic_nightmare']
      };
      var ids = map[chapterId];
      if(!ids) return;
      if(modsApi.chaosActive()) unlock(ids[0]);
      if(typeof modsApi.nightmareActive === 'function' && modsApi.nightmareActive()) unlock(ids[1]);
    }catch(e){}
  }
  window.Achievements.checkChapterWin = checkWinAchievements;
  try{
    if(typeof window.markSeriesComplete === 'function' && !window.markSeriesComplete.__tneAchWrapped){
      var _tneOrigMark = window.markSeriesComplete;
      var _tneWrappedMark = function(id){
        var r = _tneOrigMark.apply(this, arguments);
        try{ checkWinAchievements(id); }catch(e){}
        return r;
      };
      _tneWrappedMark.__tneAchWrapped = true;
      window.markSeriesComplete = _tneWrappedMark;
    }
  }catch(e){}

})();
