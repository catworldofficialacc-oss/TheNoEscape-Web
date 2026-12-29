/* The Escape Series — shared Modifiers (per-session difficulty/environment options). */
(function(){
  'use strict';

  var KEY = 'tne_modifiers_v1';
  var SERIES_KEY = 'tne_series_progress_v1';
  var SERIES_IDS = ['noescape', 'under', 'stairs', 'jurassic'];
  var DEFAULTS = Object.freeze({
    rushFaster: false,
    rushMore: false,
    ambFaster: false,
    ambMore: false,
    cratBright: false,
    cratStill: false,
    darkHalls: 0,
    frankMode: 0,
    giantHear: 0,
    followerStairs: false,
    biggerMazes: false,
    chaosMode: false
  });

  var LABELS = {
    rushFaster: 'Rush faster',
    rushMore: 'Rush more often',
    ambFaster: 'Ambush faster',
    ambMore: 'Ambush more often',
    cratBright: 'Cratlings in bright rooms',
    cratStill: 'Cratlings move when still',
    followerStairs: 'Follower on the stairs',
    biggerMazes: 'Bigger mazes',
    chaosMode: 'Chaos mode'
  };
  function triLabel(v, neg, zero, pos){ return v < 0 ? neg : (v > 0 ? pos : zero); }

  var state = copy(DEFAULTS);
  var hooks = [];
  var panelStartMode = false;
  var domReady = false;
  var unlockCache = { t: -1, ok: false };
  var chaosTimer = 0;
  var chaosLastTs = 0;
  var chaosBlackoutT = 0;
  var chaosBlackoutPrev = 0;
  var chaosBlackoutLevel = 0.9;

  function parseCookie(name){
    try{
      var m = document.cookie.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]*)'));
      return m ? JSON.parse(decodeURIComponent(m[1])) : null;
    }catch(e){ return null; }
  }
  function progressUnlocked(){
    var p = {}, c = null;
    try{
      var raw = localStorage.getItem(SERIES_KEY);
      if(raw) p = JSON.parse(raw) || {};
    }catch(e){}
    c = parseCookie(SERIES_KEY);
    for(var i = 0; i < SERIES_IDS.length; i++){
      var id = SERIES_IDS[i];
      var a = p[id], b = (c && typeof c === 'object') ? c[id] : null;
      if(!(a && a.completedAt) && !(b && b.completedAt)) return false;
    }
    return true;
  }
  function isUnlocked(force){
    var now = Date.now();
    if(force || unlockCache.t < 0 || now - unlockCache.t > 500){
      unlockCache.t = now;
      unlockCache.ok = progressUnlocked();
    }
    return unlockCache.ok;
  }

  function copy(o){ return {
    rushFaster: !!o.rushFaster, rushMore: !!o.rushMore,
    ambFaster: !!o.ambFaster, ambMore: !!o.ambMore,
    cratBright: !!o.cratBright, cratStill: !!o.cratStill,
    darkHalls: tri(o.darkHalls), frankMode: tri(o.frankMode), giantHear: tri(o.giantHear),
    followerStairs: !!o.followerStairs, biggerMazes: !!o.biggerMazes,
    chaosMode: !!o.chaosMode
  }; }
  function tri(v){ v = Math.round(+v || 0); return v < 0 ? -1 : (v > 0 ? 1 : 0); }

  function load(){
    try{
      var raw = localStorage.getItem(KEY);
      if(!raw) return;
      var parsed = JSON.parse(raw);
      if(parsed && typeof parsed === 'object') state = copy(Object.assign({}, DEFAULTS, parsed));
    }catch(e){}
  }
  function persist(){
    try{ localStorage.setItem(KEY, JSON.stringify(state)); }catch(e){}
  }
  function notify(prev){
    for(var i = 0; i < hooks.length; i++){
      try{ hooks[i](copy(state), prev ? copy(prev) : null); }catch(e){}
    }
    refreshDom();
  }

  function get(){ return isUnlocked() ? copy(state) : copy(DEFAULTS); }
  function chaosActive(){
    try{ return !!get().chaosMode; }catch(e){ return false; }
  }
  function nightmareActive(){
    try{
      if(!isUnlocked()) return false;
      var m = state;
      return !!(m.chaosMode && m.rushFaster && m.rushMore &&
        m.ambFaster && m.ambMore && m.cratBright && m.cratStill &&
        m.darkHalls === 1 && m.frankMode === -1 && m.giantHear === 1 &&
        m.followerStairs && m.biggerMazes);
    }catch(e){ return false; }
  }
  function clearState(){
    state = copy(DEFAULTS);
    try{ localStorage.removeItem(KEY); }catch(e){}
  }
  function set(key, value){
    if(!(key in DEFAULTS)) return get();
    if(!isUnlocked(true)){ clearState(); refreshDom(); return get(); }
    var prev = copy(state);
    if(typeof DEFAULTS[key] === 'boolean') state[key] = !!value;
    else state[key] = tri(value);
    persist();
    notify(prev);
    return get();
  }
  function apply(obj){
    var prev = copy(state);
    if(!isUnlocked(true)){
      clearState();
      notify(prev);
      return copy(state);
    }
    var merged = Object.assign({}, DEFAULTS, (obj && typeof obj === 'object') ? obj : {});
    state = copy(merged);
    persist();
    notify(prev);
    return get();
  }
  function reset(){
    var prev = copy(state);
    state = copy(DEFAULTS);
    persist();
    notify(prev);
    return get();
  }
  function onChange(fn){ if(typeof fn === 'function') hooks.push(fn); }

  function activeList(mods){
    if(!isUnlocked()) return [];
    var m = mods || state, out = [];
    if(m.rushFaster) out.push(LABELS.rushFaster);
    if(m.rushMore) out.push(LABELS.rushMore);
    if(m.ambFaster) out.push(LABELS.ambFaster);
    if(m.ambMore) out.push(LABELS.ambMore);
    if(m.cratBright) out.push(LABELS.cratBright);
    if(m.cratStill) out.push(LABELS.cratStill);
    if(m.darkHalls < 0) out.push('Darklight: fewer hallways');
    if(m.darkHalls > 0) out.push('Darklight: more hallways');
    if(m.frankMode < 0) out.push('Frank: earlier');
    if(m.frankMode > 0) out.push('Frank: later');
    if(m.giantHear < 0) out.push('Blind Giant: deaf');
    if(m.giantHear > 0) out.push('Blind Giant: sharper hearing');
    if(m.followerStairs) out.push(LABELS.followerStairs);
    if(m.biggerMazes) out.push(LABELS.biggerMazes);
    if(m.chaosMode) out.push(LABELS.chaosMode);
    return out;
  }
  function summary(){
    var a = activeList();
    return a.length ? a.join(', ') : 'Default';
  }

  /* ---------- Chaos mode: random events every ~10 seconds ---------- */
  function chapterKey(){
    try{
      if(window.Jurassic && window.Jurassic.active) return 'jurassic';
      if(window.StairsChapter && typeof room === 'number' && window.StairsChapter.isRoom(room)) return 'stairs';
      if(window.UnderStairwell && window.UnderStairwell.active) return 'under';
      var p = String((location && location.pathname) || '').toLowerCase();
      if(p.indexOf('thejurassicescape') !== -1) return 'jurassic';
      if(p.indexOf('thestairs') !== -1) return 'stairs';
      if(p.indexOf('theunderescape') !== -1) return 'under';
    }catch(e){}
    return 'noescape';
  }
  function chaosGameActive(){
    try{
      if(typeof window.TNEChaosActive === 'function') return !!window.TNEChaosActive();
      if(typeof started === 'undefined' || !started) return false;
      if(typeof dead !== 'undefined' && dead) return false;
      if(typeof paused !== 'undefined' && paused) return false;
      if(typeof menuOn !== 'undefined' && menuOn) return false;
      if(typeof intro !== 'undefined' && intro && intro.on) return false;
      if(typeof preloading !== 'undefined' && preloading) return false;
      if(typeof replay !== 'undefined' && replay) return false;
      if(typeof caveEnding !== 'undefined' && caveEnding) return false;
      if(typeof window.r3Cutscene !== 'undefined' && window.r3Cutscene) return false;
      if(window.UnderStairwell && window.UnderStairwell.finished) return false;
      if(window.JurassicEnding && window.JurassicEnding.stage && window.JurassicEnding.stage !== 'idle') return false;
      if(window.SecretRooms && typeof window.SecretRooms.isActive === 'function' && window.SecretRooms.isActive()) return false;
      return true;
    }catch(e){ return false; }
  }
  function chaosSay(text, dur){
    try{ if(typeof say === 'function') say(text, dur || 2.6); }catch(e){}
  }
  function chaosRoomBlocked(){
    try{ return typeof room === 'number' && (room === 50 || room === 100 || room === 150); }catch(e){ return true; }
  }
  function chaosRush(){
    try{
      var ch = chapterKey();
      if(ch !== 'noescape' && ch !== 'under') return false;
      if(typeof rush === 'undefined' || typeof rush.state === 'undefined') return false;
      if(rush.state === 'warn' || rush.state === 'go') return false;
      if(chaosRoomBlocked()) return false;
      if(window.UnderStairwell && window.UnderStairwell.active) return false;
      if(typeof intro !== 'undefined' && intro && intro.on) return false;
      try{ if(typeof rushRuns !== 'undefined') rushRuns = 1; }catch(e){}
      rush.state = 'warn'; rush.t = 2.4;
      rush.x = -3; rush.y = (typeof entryY === 'number' ? entryY : rush.y); rush.d = 0; rush.dir = 1;
      try{ if(typeof whoopPlay === 'function') whoopPlay(); }catch(e){}
      chaosSay('CHAOS — RUSH! HIDE!', 2.4);
      return true;
    }catch(e){ return false; }
  }
  function chaosAmbush(){
    try{
      var ch = chapterKey();
      if(ch !== 'noescape' && ch !== 'under') return false;
      if(typeof amb === 'undefined' || typeof amb.state === 'undefined') return false;
      if(amb.state === 'warn' || amb.state === 'go' || amb.state === 'pause') return false;
      if(chaosRoomBlocked()) return false;
      if(window.UnderStairwell && window.UnderStairwell.active) return false;
      if(typeof intro !== 'undefined' && intro && intro.on) return false;
      try{ if(typeof ambRuns !== 'undefined') ambRuns = 1; }catch(e){}
      amb.state = 'warn'; amb.t = 2.4;
      amb.x = -3; amb.y = (typeof entryY === 'number' ? entryY : amb.y); amb.d = 0; amb.dir = 1;
      amb.passes = 0;
      amb.total = (typeof irand === 'function') ? irand(2, 3) : 2;
      try{ if(typeof ambPlay === 'function') ambPlay(); }catch(e){}
      chaosSay('CHAOS — AMBUSH! HIDE!', 2.4);
      return true;
    }catch(e){ return false; }
  }
  function chaosCratlings(){
    try{
      var ch = chapterKey();
      if(ch !== 'noescape' && ch !== 'under') return false;
      if(typeof crats === 'undefined' || typeof player === 'undefined' || typeof clock === 'undefined') return false;
      if(chaosRoomBlocked()) return false;
      if(window.UnderStairwell && window.UnderStairwell.active) return false;
      if(typeof intro !== 'undefined' && intro && intro.on) return false;
      var px = player.x, py = player.y, lvl = player.level || 0;
      var n = 3, added = 0;
      for(var i = 0; i < n; i++){
        for(var t = 0; t < 60; t++){
          var a = Math.random() * Math.PI * 2, d = 3.2 + Math.random() * 3.2;
          var x = px + Math.cos(a) * d, y = py + Math.sin(a) * d;
          var ok = true;
          if(x < 1.2 || y < 1.2) ok = false;
          if(ok && typeof COLS === 'number' && (x > COLS - 1.2 || (typeof ROWS === 'number' && y > ROWS - 1.2))) ok = false;
          if(ok && typeof map !== 'undefined' && map){
            var mx = Math.floor(x), my = Math.floor(y);
            if(!map[my] || map[my][mx] !== '.') ok = false;
          }
          if(ok && typeof solid === 'function'){
            try{ if(solid(x, y)) ok = false; }catch(e){}
          }
          if(!ok) continue;
          var lag = 1 + (i % 2);
          var tlen = (typeof trail !== 'undefined') ? trail.length : 0;
          crats.push({
            x: x, y: y, level: lvl, ph: Math.random() * 6,
            lag: lag,
            idx: Math.max(0, tlen - 1 - lag),
            born: clock + 0.25,
            chaos: true
          });
          added++;
          break;
        }
      }
      if(!added) return false;
      chaosSay('CHAOS — CRATLINGS ARE HUNTING YOU!', 2.6);
      return true;
    }catch(e){ return false; }
  }
  function chaosBlindGiant(){
    try{
      var ch = chapterKey();
      if(ch !== 'noescape' && ch !== 'under') return false;
      if(typeof giant === 'undefined' || typeof player === 'undefined') return false;
      if(typeof room !== 'number' || (room !== 50 && !(ch === 'under' && room === 150))) return false;
      if(!giant || !giant.active) return false;
      if(typeof dead !== 'undefined' && dead) return false;
      if(giant.mode === 'cutscene') return false;
      if(ch === 'under' && room === 150){
        if(typeof u150GiantBanished !== 'undefined' && u150GiantBanished) return false;
      }
      var px = player.x, py = player.y;
      var dx = -1, dy = 0, placed = false;
      for(var i = 0; i < 40; i++){
        var a = Math.random() * Math.PI * 2, d = 5.5 + Math.random() * 3.0;
        var x = px + Math.cos(a) * d, y = py + Math.sin(a) * d;
        var ok = true;
        if(typeof COLS === 'number' && (x < 2 || x > COLS - 2)) ok = false;
        if(ok && typeof ROWS === 'number' && (y < 2 || y > ROWS - 2)) ok = false;
        if(ok && typeof map !== 'undefined' && map){
          var mx = Math.floor(x), my = Math.floor(y);
          if(!map[my] || map[my][mx] === '#') ok = false;
        }
        if(ok && typeof solid === 'function'){ try{ if(solid(x, y)) ok = false; }catch(e){} }
        if(ok && typeof libSolidProp === 'function'){ try{ if(libSolidProp(x, y)) ok = false; }catch(e){} }
        if(!ok) continue;
        giant.x = x; giant.y = y; dx = -Math.cos(a); dy = -Math.sin(a); placed = true;
        break;
      }
      giant.mode = 'chase';
      giant.target = { x: px, y: py };
      giant.grace = 0;
      giant.heardT = 6;
      giant.repathT = 0;
      giant.waypoints = [];
      giant.waypoint = 0;
      giant.panicT = 0; giant.panicGrace = 0;
      giant.banishing = false;
      giant.dx = dx; giant.dy = dy;
      chaosSay('CHAOS — THE BLIND GIANT IS AWAKE! RUN!', 2.8);
      return true;
    }catch(e){ return false; }
  }
  function chaosBlackout(seconds, msg, level){
    try{
      if(chaosBlackoutT > 0) return false;
      chaosBlackoutPrev = (typeof window.u32Dark === 'number') ? window.u32Dark : 0;
      chaosBlackoutLevel = (typeof level === 'number') ? level : 0.9;
      chaosBlackoutT = seconds || 5;
      window.__tneChaosDark = 1;
      window.u32Dark = chaosBlackoutLevel;
      chaosSay(msg || 'CHAOS — THE LIGHTS DIE!', 2.2);
      return true;
    }catch(e){ return false; }
  }
  function chaosLightsOut(){
    try{
      var ch = chapterKey();
      if(ch === 'jurassic'){
        return chaosBlackout(5, 'CHAOS — THE JUNGLE GOES DARK!', 0.85);
      }
      if(ch !== 'noescape' && ch !== 'under') return false;
      if(window.UnderStairwell && window.UnderStairwell.active){
        return chaosBlackout(6, 'CHAOS — THE LIGHTS DIE!');
      }
      if(chaosRoomBlocked()) return false;
      if(typeof darkRoom !== 'undefined' && darkRoom) return false;
      if(typeof intro !== 'undefined' && intro && intro.on) return false;
      return chaosBlackout(6, 'CHAOS — THE LIGHTS DIE!');
    }catch(e){ return false; }
  }
  function chaosUnderStairs(){
    try{
      if(!(window.UnderStairwell && window.UnderStairwell.active)) return false;
      return chaosBlackout(6, 'CHAOS — THE LIGHTS DIE!');
    }catch(e){ return false; }
  }
  function chaosStairsHands(){
    try{
      if(chapterKey() !== 'stairs') return false;
      if(!window.FollowerEntity || typeof window.FollowerEntity.chaosAttack !== 'function') return false;
      if(!window.FollowerEntity.chaosAttack('hands')) return false;
      chaosSay("CHAOS — THE FOLLOWER'S HANDS CLOSE OVER YOUR FACE! LOOK AT IT!", 2.4);
      return true;
    }catch(e){ return false; }
  }
  function chaosStairsHunt(){
    try{
      if(chapterKey() !== 'stairs') return false;
      if(!window.FollowerEntity || typeof window.FollowerEntity.chaosAttack !== 'function') return false;
      if(!window.FollowerEntity.chaosAttack('hunt')) return false;
      chaosSay('CHAOS — THE FOLLOWER IS COMING FOR YOU!', 2.4);
      return true;
    }catch(e){ return false; }
  }
  function chaosStairsLights(){
    try{
      if(chapterKey() !== 'stairs') return false;
      return chaosBlackout(5, 'CHAOS — THE LIGHTS DIE!');
    }catch(e){ return false; }
  }
  function chaosJurassicFrank(){
    try{
      if(chapterKey() !== 'jurassic') return false;
      var J = window.Jurassic;
      if(!J || !J.active || J.done || J.caught) return false;
      if(!J.attack || J.attack.state !== 'cooldown') return false;
      if(J.giant && J.giant.pausesFrank) return false;
      if(typeof J.forceAttack !== 'function') return false;
      J.forceAttack();
      chaosSay('CHAOS — FRANK GROWLS! HIDE UNDER A TABLE!', 3.2);
      return true;
    }catch(e){ return false; }
  }
  function chaosJurassicGiant(){
    try{
      if(chapterKey() !== 'jurassic') return false;
      var J = window.Jurassic;
      if(!J || !J.active || J.done || J.caught) return false;
      if(typeof J.chaosGiant !== 'function') return false;
      if(!J.chaosGiant()) return false;
      chaosSay('CHAOS — THE BLIND GIANT APPEARS! RUN!', 2.8);
      return true;
    }catch(e){ return false; }
  }
  function chaosFallback(){
    var ch = chapterKey();
    if(ch === 'stairs') chaosSay('CHAOS — Something moves in the stairwell...', 2.4);
    else if(ch === 'jurassic') chaosSay('CHAOS — The jungle goes quiet...', 2.4);
    else chaosSay('CHAOS — The dark presses in...', 2.4);
    return true;
  }
  function fireChaosEvent(){
    var ch = chapterKey(), pool;
    if(ch === 'jurassic') pool = [chaosJurassicFrank, chaosJurassicGiant, chaosLightsOut];
    else if(ch === 'stairs') pool = [chaosStairsHands, chaosStairsHunt, chaosStairsLights];
    else if(ch === 'under'){
      if(window.UnderStairwell && window.UnderStairwell.active) pool = [chaosUnderStairs];
      else pool = [chaosRush, chaosAmbush, chaosCratlings, chaosBlindGiant, chaosLightsOut];
    }else{
      pool = [chaosRush, chaosAmbush, chaosCratlings, chaosBlindGiant, chaosLightsOut];
    }
    var a = pool.slice();
    for(var i = a.length - 1; i > 0; i--){
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    for(var k = 0; k < a.length; k++){
      try{ if(a[k]()) return true; }catch(e){}
    }
    try{ return chaosFallback(); }catch(e){ return false; }
  }
  function chaosLoop(ts){
    try{
      var dt = chaosLastTs ? Math.min(0.25, Math.max(0, (ts - chaosLastTs) / 1000)) : 0;
      chaosLastTs = ts;
      if(chaosBlackoutT > 0){
        chaosBlackoutT -= dt;
        if(chaosBlackoutT > 0){
          window.__tneChaosDark = 1;
          window.u32Dark = chaosBlackoutLevel;
        }else{
          chaosBlackoutT = 0;
          window.__tneChaosDark = 0;
          window.u32Dark = chaosBlackoutPrev || 0;
        }
      }
      if(isUnlocked() && state.chaosMode && !panelOpen() && chaosGameActive()){
        chaosTimer += dt;
        if(chaosTimer >= 10){
          chaosTimer = 0;
          fireChaosEvent();
        }
      }else{
        chaosTimer = 0;
      }
    }catch(e){}
    try{ requestAnimationFrame(chaosLoop); }catch(e){}
  }

  /* ---------- DOM / UI ---------- */
  function ensureDom(){
    if(domReady) return;
    domReady = true;
    try{
      var style = document.createElement('style');
      style.id = 'tneModsStyle';
      style.textContent =
        '#modsOv{z-index:30}' +
        '#modsOv .menuCard{width:min(720px,94vw);max-height:92vh;overflow:auto;text-align:left}' +
        '#modsOv h1{text-align:center}' +
        '#modsIntro{font-size:12px;line-height:1.45;opacity:.8;text-align:center;margin:2px 0 12px}' +
        '#modsRows{display:flex;flex-direction:column;gap:7px}' +
        '.modSection{font-size:11px;letter-spacing:.12em;text-transform:uppercase;opacity:.65;margin:8px 0 2px;border-bottom:1px solid rgba(255,255,255,.14);padding-bottom:4px}' +
        '.modRow{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:7px 9px;border:1px solid rgba(255,255,255,.12);border-radius:4px;background:rgba(255,255,255,.035);cursor:pointer}' +
        '.modRow:hover{background:rgba(255,255,255,.07)}' +
        '.modRow .modText{display:flex;flex-direction:column;gap:2px;min-width:0}' +
        '.modRow .modName{font-size:13px;font-weight:700}' +
        '.modRow .modHint{font-size:10px;line-height:1.35;opacity:.65}' +
        '.modRow input[type=checkbox]{width:18px;height:18px;accent-color:#7df3ff;flex:0 0 auto}' +
        '.modRow select{background:#10171c;color:#eaf6fb;border:1px solid rgba(255,255,255,.24);border-radius:3px;padding:5px 7px;font-size:12px;flex:0 0 auto}' +
        '#modsOv .menuActions{margin-top:14px}' +
        '#modsStartBtn{background:#7df3ff;color:#071014;border-color:#7df3ff;font-weight:700}' +
        '#modsStatus{font-size:11px;opacity:.75;text-align:center;margin-top:12px;min-height:16px}' +
        '.modRow.locked{opacity:.38;cursor:not-allowed;pointer-events:none}' +
        '#modsRows.locked{filter:grayscale(.6)}' +
        '#modsStatus.locked{color:#ffb3a8;opacity:1;font-weight:700}';
      document.head.appendChild(style);

      var ov = document.createElement('div');
      ov.id = 'modsOv';
      ov.className = 'ov';
      ov.style.display = 'none';
      ov.innerHTML =
        '<div class="card menuCard">' +
          '<h1>MODIFIERS</h1>' +
          '<div id="modsIntro">Adjust the entities and the world for this run. Modifiers are saved with your session and can be changed from the Sessions menu or before starting a new session.</div>' +
          '<div id="modsRows">' +
            '<div class="modSection">Encounters</div>' +
            modCheck('rushFaster', 'Rush arrives faster', 'Shorter warning, faster rush and shorter pause between passes.') +
            modCheck('rushMore', 'Rush arrives more times', 'More Rush rooms and more passes each time.') +
            modCheck('ambFaster', 'Ambush arrives faster', 'Shorter warning, faster ambush and shorter pauses.') +
            modCheck('ambMore', 'Ambush arrives more times', 'More Ambush rooms, more passes and longer ambush sweeps.') +
            modSelect('darkHalls', "Darklight's hallways", 'Fewer or more hallways in the final chase.', [['-1','Fewer hallways (12)'],['0','Normal (20)'],['1','More hallways (28)']]) +
            modSelect('frankMode', 'Frank arrives', 'Earlier or later attacks in The Jurassic Escape.', [['-1','Earlier'],['0','Normal'],['1','Later']]) +
            '<div class="modSection">Entities</div>' +
            modCheck('cratBright', 'Cratlings appear in bright rooms', 'Cratlings spawn even when the room is lit.') +
            modCheck('cratStill', 'Cratlings keep moving when you stand still', 'They keep chasing even if you do not move.') +
            modSelect('giantHear', 'Blind Giant hearing', 'Deaf, normal, or sharper hearing for the Blind Giant.', [['-1','Deaf (cannot hear)'],['0','Normal'],['1','Sharper hearing']]) +
            '<div class="modSection">World</div>' +
            modCheck('followerStairs', 'Follower follows from the stairs', 'The Follower also stalks stair flights, not only service-floor mazes.') +
            modCheck('biggerMazes', 'Bigger mazes', 'The Stairs service floors become larger, denser mazes.') +
            '<div class="modSection">Chaos</div>' +
            modCheck('chaosMode', 'Chaos mode', 'Every ~10 seconds a random event strikes: Rush, Ambush, Cratlings, the Blind Giant, the Follower, Frank and more.') +
          '</div>' +
          '<div id="modsStatus"></div>' +
          '<div class="menuActions">' +
            '<button id="modsStartBtn" onclick="TNEMods.startNewSession()">START NEW SESSION</button>' +
            '<button onclick="TNEMods.resetDefaults()">RESET DEFAULTS</button>' +
            '<button id="modsCloseBtn" onclick="TNEMods.closePanel()">CLOSE</button>' +
          '</div>' +
        '</div>';
      document.body.appendChild(ov);

      ov.addEventListener('change', function(e){
        var el = e.target;
        if(!el || !el.getAttribute) return;
        var key = el.getAttribute('data-mod');
        if(!key || !(key in DEFAULTS)) return;
        if(el.type === 'checkbox') set(key, el.checked);
        else set(key, parseInt(el.value, 10) || 0);
      });
      ov.addEventListener('click', function(e){
        var row = e.target && e.target.closest ? e.target.closest('.modRow') : null;
        if(row && e.target && e.target.tagName !== 'INPUT' && e.target.tagName !== 'SELECT' && e.target.tagName !== 'OPTION'){
          var inp = row.querySelector('input[type=checkbox]');
          if(inp){ inp.checked = !inp.checked; set(inp.getAttribute('data-mod'), inp.checked); }
        }
      });

      injectMenuControls();
    }catch(e){ console.warn('mods ui init', e); }
  }

  function modCheck(key, name, hint){
    return '<label class="modRow"><span class="modText"><span class="modName">' + name + '</span><span class="modHint">' + hint + '</span></span>' +
      '<input type="checkbox" data-mod="' + key + '"></label>';
  }
  function modSelect(key, name, hint, options){
    var html = '<label class="modRow"><span class="modText"><span class="modName">' + name + '</span><span class="modHint">' + hint + '</span></span>' +
      '<select data-mod="' + key + '">';
    for(var i = 0; i < options.length; i++){
      html += '<option value="' + options[i][0] + '">' + options[i][1] + '</option>';
    }
    return html + '</select></label>';
  }

  function injectMenuControls(){
    var menu = document.getElementById('menuOv');
    if(!menu) return;
    var actions = menu.querySelector('.menuActions');
    if(!actions) return;
    var buttons = actions.querySelectorAll('button');
    var newBtn = null;
    for(var i = 0; i < buttons.length; i++){
      var b = buttons[i];
      var oc = (b.getAttribute('onclick') || '').replace(/\s+/g, '');
      if(b.textContent.trim() === 'NEW' || oc.indexOf('newSession()') !== -1){ newBtn = b; break; }
    }
    if(newBtn){
      newBtn.setAttribute('onclick', 'TNEMods.openPanel(true)');
      newBtn.textContent = 'NEW';
    }
    if(!document.getElementById('modsBtn')){
      var mb = document.createElement('button');
      mb.id = 'modsBtn';
      mb.type = 'button';
      mb.setAttribute('onclick', 'TNEMods.openPanel(false)');
      mb.textContent = 'MODIFIERS';
      if(newBtn && newBtn.parentNode === actions) actions.insertBefore(mb, newBtn.nextSibling);
      else actions.insertBefore(mb, actions.firstChild);
    }
  }

  function refreshDom(){
    try{
      var locked = !isUnlocked(true);
      var shown = locked ? DEFAULTS : state;
      var rows = document.getElementById('modsRows');
      if(rows){
        rows.classList.toggle('locked', locked);
        var els = rows.querySelectorAll('[data-mod]');
        for(var i = 0; i < els.length; i++){
          var el = els[i], k = el.getAttribute('data-mod');
          if(el.type === 'checkbox') el.checked = !!shown[k];
          else el.value = String(shown[k]);
          el.disabled = locked;
          var row = el.closest ? el.closest('.modRow') : null;
          if(row) row.classList.toggle('locked', locked);
        }
      }
      var intro = document.getElementById('modsIntro');
      if(intro) intro.textContent = locked
        ? 'LOCKED — Clear all four chapters (The No Escape, The Underneath, The Stairs and The Jurassic Escape) to unlock Modifiers.'
        : 'Adjust the entities and the world for this run. Modifiers are saved with your session and can be changed from the Sessions menu or before starting a new session.';
      var st = document.getElementById('modsStatus');
      if(st){
        st.classList.toggle('locked', locked);
        st.textContent = locked ? 'Locked — clear the entire series to unlock Modifiers.' : 'Active: ' + summary();
      }
      updateMenuSummary();
    }catch(e){}
  }

  function updateMenuSummary(){
    var locked = !isUnlocked();
    var btn = document.getElementById('modsBtn');
    var n = locked ? 0 : activeList().length;
    if(btn) btn.textContent = locked ? 'MODIFIERS (LOCKED)' : (n ? 'MODIFIERS (' + n + ')' : 'MODIFIERS');
    var meta = document.getElementById('menuMeta');
    if(meta && meta.textContent){
      meta.textContent = meta.textContent.replace(/\s*\|\s*Modifiers:.*$/, '') + '  |  Modifiers: ' +
        (locked ? 'Locked (clear the series)' : summary());
    }
  }

  function openPanel(startAfter){
    ensureDom();
    var unlocked = isUnlocked(true);
    if(!unlocked && startAfter){ startNewSession(); return; }
    panelStartMode = !!startAfter && unlocked;
    refreshDom();
    var ov = document.getElementById('modsOv');
    if(ov) ov.style.display = 'flex';
    var sb = document.getElementById('modsStartBtn');
    if(sb) sb.style.display = panelStartMode ? '' : 'none';
    var cb = document.getElementById('modsCloseBtn');
    if(cb) cb.textContent = panelStartMode ? 'CANCEL' : 'CLOSE';
  }
  function closePanel(){
    var ov = document.getElementById('modsOv');
    if(ov) ov.style.display = 'none';
    panelStartMode = false;
  }
  function startNewSession(){
    isUnlocked(true);
    closePanel();
    var ov = document.getElementById('modsOv');
    if(ov) ov.style.display = 'none';
    if(typeof window.newSession === 'function') window.newSession();
  }
  function resetDefaults(){
    reset();
  }
  function panelOpen(){
    var ov = document.getElementById('modsOv');
    return !!(ov && ov.style.display !== 'none');
  }

  window.TNEMods = {
    DEFAULTS: DEFAULTS,
    get: get,
    set: set,
    apply: apply,
    reset: reset,
    onChange: onChange,
    activeList: activeList,
    summary: summary,
    renderSummary: updateMenuSummary,
    openPanel: openPanel,
    closePanel: closePanel,
    startNewSession: startNewSession,
    resetDefaults: resetDefaults,
    panelOpen: panelOpen,
    unlocked: function(){ return isUnlocked(true); },
    chaosActive: chaosActive,
    nightmareActive: nightmareActive,
    isChaos: chaosActive,
    isNightmare: nightmareActive,
    triggerChaos: fireChaosEvent,
    chaosStatus: function(){
      return { chapter: chapterKey(), active: chaosGameActive(), timer: chaosTimer, blackout: chaosBlackoutT };
    }
  };

  load();
  if(!isUnlocked(true)) clearState();
  ensureDom();
  refreshDom();

  /* Live toggle: re-evaluate cratling presence from the current darkness. */
  onChange(function(m, prev){
    if(!prev) return;
    if(prev.chaosMode && !m.chaosMode){
      chaosTimer = 0;
      if(chaosBlackoutT > 0){
        chaosBlackoutT = 0;
        try{ window.__tneChaosDark = 0; window.u32Dark = chaosBlackoutPrev || 0; }catch(e){}
      }
    }
    if(m.cratBright === prev.cratBright) return;
    try{
      if(typeof setDark === 'function' && typeof started !== 'undefined' && started && !(typeof dead !== 'undefined' && dead)){
        setDark(typeof darkRoom !== 'undefined' ? darkRoom : false);
      }
    }catch(e){}
  });

  addEventListener('keydown', function(e){
    if(!panelOpen()) return;
    var k = (e.key || '').toLowerCase();
    if(k === 'escape' || k === 'enter'){
      e.preventDefault();
      e.stopImmediatePropagation();
      closePanel();
    }
  }, true);

  try{ requestAnimationFrame(chaosLoop); }catch(e){}
})();
