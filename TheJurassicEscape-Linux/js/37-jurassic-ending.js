/* The Jurassic Escape — final-crossing finale.
 * Reaching crossing 25 tears reality: the player glitches out of the jungle and
 * into a two-room complex that looks like The Stairs (switchback landings,
 * railings, a sealed stair door on the catwalk) — except there are no stairs.
 * Darklight manifests and locks the player, laughing that there is no escape.
 * Brightlight shoves him and the two gas beings argue ("Dont you know, IM
 * TOURTURING THIS BEING I CREATED" / "Why?!" / "Because its fun").
 * The player mashes free of the locks. Darklight starts chasing, Brightlight
 * blasts open the blocked path, and the player runs through twenty Stairs-style
 * hallways to a staircase, climbs into a big final room where 20 bombs appear,
 * throws all 20 at Darklight at once so he dissipates, goes downstairs and
 * enters the white door. In the all-white room Darklight reappears with his
 * final line — there is no escape.
 * Uses assets/sounds/run.wav for the escape chase and
 * assets/sounds/ending.wav looping forever in the white room.
 * Loaded after 36-jurassic.js. */
(function(){
  'use strict';

  const CROSSINGS = 25, ROOM_SIZE = 50, ROOM_H = 10, ROOM_SC = .82;
  const G = { glitch:2.4, arrive:3.0 };
  const DIA = { lock:3.45, push:6.1, pushHit:6.4 };
  const RUN_TIME = 160.0;
  const WHITE_CALM = 30.0, PANIC_DIST = 22, PANIC_TURN = 18;
  const WHITE_RETURN_DELAY = 1.15, WHITE_RETURN_HOLD = 4.4;
  const WHITE_RETURN_LINE = 'remember what i said there is no escape HAHAHHAHAHAHAHHAAAAAA.';
  const SPAWN = { x:25, z:17.5, yaw:-Math.PI/2 };
  const DK_HOME = { x:25, z:8.2 }, DK_PUSHED = { x:20.6, z:8.5 };
  const BR_HOME = { x:29.6, z:9.9 }, BR_ENTRY = { x:39.5, z:13.8 };
  const HALL_LEN = 25, HALL_W = 5, HALL_H = 6.2, HALL_Z = 37.5;
  const HALL_PATTERN = ['W','W','N','W','W','S'];
  const HALL_VEC = { W:{x:-1,z:0}, E:{x:1,z:0}, N:{x:0,z:-1}, S:{x:0,z:1} };
  let HALL_COUNT = 20, HALL_DIRS = [], HALL_PTS = [], HALL_SEGS = [];
  let HALL_END = null, HALL_END_X = 0, HALL_END_Z = 0, PATH_LEN = 0;
  const STUB_LEN = 18;
  const FAKE_DOOR_DIST = 4.6, TRAP_TIME = 4.9;
  // Every 4-way junction gets sealed on all four hallway mouths for 2 seconds
  // by Darklight; Brightlight then shatters the PATH BLOCKED walls.
  const JUNCTION_BLOCK_TIME = 2.0, JUNCTION_BLOCK_R = 2.05;
  let JUNCTION_BLOCK = [];
  // Every junction is a 4-way intersection. The wrong directions are full
  // false hallways ending at fake white doors; walk into a fake door and a red
  // cage traps the player in that hallway for Darklight to torture (bad ending).
  //  - turns: the straight-ahead "main" direction is fake, and the unused
  //    side direction is fake too, so only one side turn is the real route
  //  - straights: both side branches are fake, so keep going straight
  let HALL_STUBS = [];
  let HALL_RECTS = [], HALL_STUB_RECTS = [];
  const HALL_DOOR_RECT = { x0: -1, x1: 1.6, z0: HALL_Z - HALL_W / 2, z1: HALL_Z + HALL_W / 2 };
  // wall-mounted bomb pickups, one per selected hallway
  let BOMB_SPOTS = [];
  // Ending staircase / big room / white-door landing live in their own
  // detached space so the hallway grid stays compact and conflict-free.
  const ARENA_OX = -420, ARENA_OZ = 0;
  const ARENA_FLOOR_Y = 4.0;
  const ARENA_BOMB_COUNT = 20;
  const ARENA_DARK_Z = 8;
  function rectOfSegment(seg, extStart, extEnd){
    const x1 = seg.ax - seg.dx * extStart, z1 = seg.az - seg.dz * extStart;
    const x2 = seg.bx + seg.dx * extEnd, z2 = seg.bz + seg.dz * extEnd;
    const hw = HALL_W / 2;
    if(seg.dx !== 0) return { x0: Math.min(x1, x2), x1: Math.max(x1, x2), z0: seg.az - hw, z1: seg.az + hw };
    return { x0: seg.ax - hw, x1: seg.ax + hw, z0: Math.min(z1, z2), z1: Math.max(z1, z2) };
  }
  function pathPointAt(s){
    s = Math.max(0, Math.min(PATH_LEN, s));
    let i = Math.min(HALL_COUNT - 1, Math.floor(s / HALL_LEN));
    let t = s - i * HALL_LEN;
    if(s >= PATH_LEN){ i = HALL_COUNT - 1; t = HALL_LEN; }
    const g = HALL_SEGS[i];
    return { x: g.ax + g.dx * t, z: g.az + g.dz * t, seg: i, dx: g.dx, dz: g.dz, dir: g.dir };
  }
  function pathOf(x, z){
    let best = { s: 0, d2: Infinity, x: 0, z: HALL_Z, seg: 0, dx: -1, dz: 0 };
    for(let i = 0; i < HALL_COUNT; i++){
      const g = HALL_SEGS[i];
      const t = Math.max(0, Math.min(HALL_LEN, (x - g.ax) * g.dx + (z - g.az) * g.dz));
      const px = g.ax + g.dx * t, pz = g.az + g.dz * t;
      const d2 = (x - px) * (x - px) + (z - pz) * (z - pz);
      if(d2 < best.d2 - 1e-6) best = { s: i * HALL_LEN + t, d2: d2, x: px, z: pz, seg: i, dx: g.dx, dz: g.dz };
    }
    return best;
  }
  function inShrunkRect(r, x, z, pad){
    return x >= r.x0 + pad && x <= r.x1 - pad && z >= r.z0 + pad && z <= r.z1 - pad;
  }
  function inHallWalkable(x, z, pad){
    for(const r of HALL_RECTS) if(inShrunkRect(r, x, z, pad)) return true;
    for(const r of HALL_STUB_RECTS) if(inShrunkRect(r, x, z, pad)) return true;
    return inShrunkRect(HALL_DOOR_RECT, x, z, pad);
  }
  let BARRIER_S = 0, BARRIER_PT = null, BARRIER_X = 0, BARRIER_Z = 0;
  let DOOR_AT = { x: 0, z: 0 };
  const HALL_ACTOR_SC = .46;
  // Darklight is faster than the player's 5.2 sprint: bombs are the only way
  // to slow him down enough to survive the hallway chase.
  const CHASE_BASE = 6.2, CHASE_RAMP = .035, CHASE_MAX = 7.2;
  const BOMB_TAKE_DIST = 3.0, BOMB_SPEED = 16.5, BOMB_COOLDOWN = .38, BOMB_SLOW = 3.4, BOMB_KNOCKBACK = 4.5;
  function rebuildHallData(count){
    HALL_COUNT = Math.max(2, count | 0);
    HALL_DIRS = [];
    for(let i = 0; i < HALL_COUNT; i++) HALL_DIRS.push(HALL_PATTERN[i % HALL_PATTERN.length]);
    // The stairwell entrance is always at the end of a westward hallway.
    if(HALL_DIRS[HALL_COUNT - 1] !== 'W') HALL_DIRS[HALL_COUNT - 1] = 'W';
    HALL_PTS = [{ x:0, z:HALL_Z }];
    HALL_SEGS = [];
    for(let hi = 0; hi < HALL_COUNT; hi++){
      const d = HALL_VEC[HALL_DIRS[hi]], a = HALL_PTS[hi];
      const b = { x: a.x + d.x * HALL_LEN, z: a.z + d.z * HALL_LEN };
      HALL_PTS.push(b);
      HALL_SEGS.push({ i:hi, ax:a.x, az:a.z, bx:b.x, bz:b.z, dx:d.x, dz:d.z, dir:HALL_DIRS[hi] });
    }
    HALL_END = HALL_PTS[HALL_COUNT];
    HALL_END_X = HALL_END.x; HALL_END_Z = HALL_END.z;
    PATH_LEN = HALL_COUNT * HALL_LEN;
    JUNCTION_BLOCK = [];
    for(let j = 1; j < HALL_COUNT; j++) JUNCTION_BLOCK.push({ joint: j, used: false, active: false, broke: false, t: 0, breakT: 0, group: null, walls: [] });
    HALL_STUBS = [];
    const OPP = { W:'E', E:'W', N:'S', S:'N' };
    for(let j = 1; j < HALL_COUNT; j++){
      const p = HALL_PTS[j], din = HALL_DIRS[j - 1], dout = HALL_DIRS[j];
      let dirs;
      if(din === dout){
        const sideA = (din === 'W' || din === 'E') ? 'N' : 'W';
        dirs = [sideA, OPP[sideA]];
      }else{
        dirs = [din, OPP[dout]];
      }
      for(const dir of dirs){
        const dv = HALL_VEC[dir];
        HALL_STUBS.push({ joint:j, x:p.x, z:p.z, dir, dx:dv.x, dz:dv.z });
      }
    }
    HALL_RECTS = [];
    HALL_STUB_RECTS = [];
    for(let hi = 0; hi < HALL_COUNT; hi++){
      HALL_RECTS.push(rectOfSegment(HALL_SEGS[hi], hi > 0 ? HALL_W / 2 : 0, hi < HALL_COUNT - 1 ? HALL_W / 2 : 0));
    }
    for(const st of HALL_STUBS){
      const fx = st.x + st.dx * (HALL_W / 2), fz = st.z + st.dz * (HALL_W / 2);
      const ex = fx + st.dx * STUB_LEN, ez = fz + st.dz * STUB_LEN;
      const hw = HALL_W / 2;
      st.face = { x: fx, z: fz };
      st.end = { x: ex, z: ez };
      const rx0 = fx - st.dx * 1.0, rz0 = fz - st.dz * 1.0;
      st.rect = st.dx !== 0
        ? { x0: Math.min(rx0, ex), x1: Math.max(rx0, ex), z0: st.z - hw, z1: st.z + hw }
        : { x0: st.x - hw, x1: st.x + hw, z0: Math.min(rz0, ez), z1: Math.max(rz0, ez) };
      HALL_STUB_RECTS.push(st.rect);
    }
    BOMB_SPOTS = [];
    for(let seg = 0, side = 1; seg < HALL_COUNT - 1; seg += 2, side = -side){
      BOMB_SPOTS.push({ seg: seg, t: seg === 0 ? 8.0 : 7.5, side: side });
    }
    BARRIER_S = 4 * HALL_LEN + HALL_LEN / 2;
    BARRIER_PT = pathPointAt(BARRIER_S);
    BARRIER_X = BARRIER_PT.x; BARRIER_Z = BARRIER_PT.z;
    DOOR_AT = { x: HALL_END_X, z: HALL_END_Z };
  }
  rebuildHallData(20);
  function hallCountForMods(){
    const m = (window.TNEMods && TNEMods.get && TNEMods.get().darkHalls) || 0;
    return m < 0 ? 12 : (m > 0 ? 28 : 20);
  }
  function hallCountWord(n){
    return n === 12 ? 'twelve' : (n === 28 ? 'twenty-eight' : String(n));
  }
  const DLG = [
    { t:0.00, who:'DARKLIGHT', line:'Did you really think that you could escape this place, there is no escape', tone:'dark', dur:3.2 },
    { t:3.30, who:'DARKLIGHT', line:'HAHAHAHAHAHAHAHAHAA.', tone:'dark', dur:2.7 },
    { t:6.60, who:'BRIGHTLIGHT', line:'What are you doing.', tone:'bright', dur:2.1 },
    { t:8.80, who:'DARKLIGHT', line:'Dont you know, IM TOURTURING THIS BEING I CREATED', tone:'dark', dur:2.9 },
    { t:11.80, who:'BRIGHTLIGHT', line:'Why?!', tone:'bright', dur:1.4 },
    { t:13.25, who:'DARKLIGHT', line:'Because its fun', tone:'dark', dur:2.2 }
  ];
  const DIA_END = 15.5;

  let stage = 'idle', T = 0, totalT = 0, roomT = 0, dlgT = 0, runT = 0, caughtT = 0, whiteT = 0;
  let darkCrossTried = false, darkCrossT = 0;
  let A = {x:25, z:43, yaw:-Math.PI/2}, F = {x:0, z:-1}, R = {x:1, z:0};
  let cues = new Set();
  let lockHeld = false, lockProgress = 0, lockBroken = false, entryLocked = false, whiteOpen = false, whiteOpenK = 0;
  let whiteActive = false, cardReason = 'calm';
  let panicDist = 0, panicTurn = 0, lastYaw = 0;
  let caughtFrom = { x:0, z:0 };
  let shakeVal = 0, flashVal = 0, tintVal = 0, tintRGB = [255, 40, 80];
  let capT = 0, capHold = 0, promptText = '';
  let fovNow = 74, built = false, roomBuilt = false, whiteBuilt = false;
  let sceneRefs = null;
  let entryDoor = null, entrySeal = null;
  let whiteRoom = null, whiteBlob = null;
  // chase-through-the-hallways state
  let barrierGroup = null, barrierLight = null, barrierPieces = [], barrierSealMeshes = [];
  let barrierActive = true, barrierStarted = false, barrierBroken = false, barrierEventT = 0, barrierBurstT = 0;
  let chaseX = DK_PUSHED.x, chaseZ = DK_PUSHED.z, chaseSpeed = 0;
  let chaseMode = 'room', chaseS = 0, playerS = 0;
  let bombStunT = 0, bombSlowT = 0, bombHits = 0, chaseGraceT = 0;
  let hallReached = 0, hallIndex = 0;
  // wall-mounted bombs + thrown bomb projectiles
  let bombFxGroup = null, bombPickups = [], bombShots = [], bombsHeld = 0, bombThrowCd = 0, nearBomb = null;
  let bombHudEl = null;
  // fake-white-door trap: red cage + Darklight torture -> retry from the ending
  let trapStub = null, trapT = 0, trapFxT = 0, trapCage = null, trapBeams = [], trapCageMats = [], trapDoor = null;
  let trapOverlayShown = false, deadMode = 'caught';
  // ending staircase + big room + 20-bomb throw sequence
  let arenaPhase = 'climb', arenaT = 0, arenaNearBomb = false, arenaBombShowT = 0;
  let arenaBombsTaken = false, arenaThrown = 0, arenaHits = 0, arenaDarklightGone = false;
  let arenaDissipateT = 0, arenaDoorOpenK = 0;
  let arenaBombPickups = [], arenaShots = [], arenaWhiteDoor = null;
  // Darklight's return in the all-white room
  let whiteDarkShown = false;

  /* ------------------------------------------------------------- DOM */
  let fxEl = null, glitchEl = null, lockEl = null, flashEl = null, tintEl = null, deadEl = null;
  let capEl = null, capNameEl = null, capLineEl = null, promptEl = null;

  function ensureDom(){
    if(fxEl) return;
    fxEl = document.createElement('div');
    fxEl.id = 'jeFx';
    fxEl.setAttribute('aria-hidden', 'true');
    fxEl.innerHTML =
      '<div id="jeGlitch"></div>' +
      '<div id="jeTint"></div>' +
      '<div id="jeFlash"></div>' +
      '<div id="jeLock"></div>' +
      '<div class="jeBar jeBarTop"></div><div class="jeBar jeBarBot"></div>' +
      '<div id="jeCap"><div id="jeCapName"></div><div id="jeCapLine"></div></div>' +
      '<div id="jePrompt"></div>' +
      '<div id="jeBombs"></div>';
    document.body.appendChild(fxEl);
    glitchEl = document.getElementById('jeGlitch');
    tintEl = document.getElementById('jeTint');
    flashEl = document.getElementById('jeFlash');
    lockEl = document.getElementById('jeLock');
    capEl = document.getElementById('jeCap');
    capNameEl = document.getElementById('jeCapName');
    capLineEl = document.getElementById('jeCapLine');
    promptEl = document.getElementById('jePrompt');
    bombHudEl = document.getElementById('jeBombs');
    // Darklight caught the player: retry the escape run or quit to the menu.
    deadEl = document.createElement('div');
    deadEl.id = 'jeDead';
    deadEl.innerHTML =
      '<div class="jdCard">' +
        '<div class="jdTitle">DARKLIGHT CAUGHT YOU</div>' +
        '<div class="jdText">Darklight caught you before you reached the white door.</div>' +
        '<div class="jdActions"><button id="jeRetryBtn" type="button">TRY AGAIN</button><button id="jeQuitBtn" type="button">QUIT TO MENU</button></div>' +
      '</div>';
    document.body.appendChild(deadEl);
    const rb = document.getElementById('jeRetryBtn'), qb = document.getElementById('jeQuitBtn');
    if(rb) rb.addEventListener('click', function(){ if(deadMode === 'trap') retryTrap(); else retryRun(); });
    if(qb) qb.addEventListener('click', function(){
      try{ if(stage !== 'idle') resetFinale(); }catch(e){}
      try{ seriesQuitToMenu(); }catch(e){ try{ quitToMenu(); }catch(e2){} }
    });
  }

  function cap(name, line, tone, dur, sticky){
    ensureDom();
    capNameEl.textContent = name || '';
    capLineEl.textContent = line || '';
    capEl.className = 'show' + (tone ? ' jeTone' + tone.charAt(0).toUpperCase() + tone.slice(1) : '');
    capT = dur || 2.2;
    if(sticky) capHold = Math.max(capHold, sticky);
  }
  function clearCap(){
    if(capNameEl) capNameEl.textContent = '';
    if(capLineEl) capLineEl.textContent = '';
    if(capEl) capEl.className = '';
    capT = 0;
  }
  function setPrompt(t){
    if(promptText === t) return;
    promptText = t || '';
    if(!promptEl) return;
    promptEl.textContent = promptText;
    promptEl.style.display = promptText ? 'block' : 'none';
  }

  function updateDom(){
    if(!fxEl) return;
    if(stage === 'idle'){ fxEl.style.display = 'none'; return; }
    if(stage === 'card'){ fxEl.style.display = 'none'; return; }
    if(stage === 'trap' && trapOverlayShown){ fxEl.style.display = 'none'; return; }
    fxEl.style.display = 'block';
    let gOp = 0;
    if(stage === 'glitch') gOp = 0.55 + 0.35 * Math.abs(Math.sin(T * 11));
    else if(stage === 'arrive') gOp = Math.max(0, 0.5 - T * 0.55) * (0.5 + 0.5 * Math.abs(Math.sin(T * 17)));
    else if(stage === 'showdown' || stage === 'run' || stage === 'caught' || stage === 'trap'){
      gOp = Math.max(0, 0.06 + 0.1 * Math.sin(T * 30)) * (shakeVal > 0.45 ? 1 : 0.15);
    }
    if(glitchEl) glitchEl.style.opacity = gOp.toFixed(3);
    if(flashEl) flashEl.style.opacity = clamp(flashVal, 0, 1).toFixed(3);
    if(tintEl){
      const a = clamp(tintVal, 0, 1) * 0.55;
      tintEl.style.background = 'rgba(' + tintRGB[0] + ',' + tintRGB[1] + ',' + tintRGB[2] + ',' + a.toFixed(3) + ')';
    }
    if(lockEl){
      const locked = lockHeld && (stage === 'showdown' || stage === 'run');
      lockEl.style.opacity = locked ? (0.55 + 0.35 * lockProgress + 0.08 * Math.sin(T * 12)).toFixed(3) : '0';
    }
    const showCap = capT > 0 && (capNameEl.textContent || capLineEl.textContent);
    if(capEl) capEl.classList.toggle('show', !!showCap);
    if(bombHudEl){
      const showBombs = ((stage === 'run' || stage === 'showdown') && bombsHeld > 0) || (stage === 'arena' && bombsHeld > 0);
      bombHudEl.style.display = showBombs ? 'block' : 'none';
      if(showBombs){
        bombHudEl.textContent = stage === 'arena'
          ? 'BOMBS \u00d720 \u00b7 E / LEFT CLICK \u2014 THROW ALL AT ONCE'
          : 'BOMBS \u00d7' + bombsHeld + ' \u00b7 LEFT CLICK \u2014 THROW AT DARKLIGHT';
      }
    }
  }

  /* -------------------------------------------------- small 3D helpers */
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const unitCyl = new THREE.CylinderGeometry(.5, .5, 1, 14);
  const unitCyl6 = new THREE.CylinderGeometry(.5, .5, 1, 6);
  const unitCone = new THREE.ConeGeometry(.5, 1, 8);
  const unitSph = new THREE.SphereGeometry(.5, 14, 10);
  const unitIco = new THREE.IcosahedronGeometry(.5, 1);
  const unitOcta = new THREE.OctahedronGeometry(.5, 0);
  const unitRing = new THREE.RingGeometry(.44, .5, 40);
  const unitTorus = new THREE.TorusGeometry(.5, .07, 8, 40);
  const unitPlane = new THREE.PlaneGeometry(1, 1);

  function mk(geo, mat, x, y, z, sx, sy, sz, parent){
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x || 0, y || 0, z || 0);
    if(sx == null) sx = 1;
    m.scale.set(sx, sy == null ? sx : sy, sz == null ? sx : sz);
    (parent || fxGroup).add(m);
    return m;
  }
  function bx(parent, mat, x, y, z, w, h, d, rx, ry, rz){
    const m = mk(unitBox, mat, x, y, z, w, h, d, parent);
    if(rx) m.rotation.x = rx;
    if(ry) m.rotation.y = ry;
    if(rz) m.rotation.z = rz;
    return m;
  }
  function cyl(parent, mat, x, y, z, dia, len, rx, ry, rz, geo){
    const m = mk(geo || unitCyl, mat, x, y, z, dia, len, dia, parent);
    if(rx) m.rotation.x = rx;
    if(ry) m.rotation.y = ry;
    if(rz) m.rotation.z = rz;
    return m;
  }

  function canvasTex(w, h, draw){
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
    draw(x, w, h);
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    return t;
  }

  function glowTexture(){
    return canvasTex(128, 128, (x, n) => {
      const g = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(.3, 'rgba(255,255,255,.72)');
      g.addColorStop(.65, 'rgba(255,255,255,.22)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, n, n);
    });
  }
  function makeGlowSprite(color, scale, opacity){
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture(), color: color, transparent: true, opacity: opacity == null ? 1 : opacity,
      depthWrite: false, blending: THREE.AdditiveBlending, fog: false
    }));
    s.scale.set(scale, scale, 1);
    return s;
  }

  /* hazard stripe texture + concrete / floor textures for the final room */
  let hazardTex = null, floorTex = null, wallTex = null, portalTex = null;
  function ensureRoomTextures(){
    if(hazardTex) return;
    hazardTex = canvasTex(128, 128, (x, n) => {
      x.fillStyle = '#e1b022'; x.fillRect(0, 0, n, n);
      x.fillStyle = '#15171a';
      for(let i = -n; i < n * 2; i += 32){
        x.beginPath();
        x.moveTo(i, 0); x.lineTo(i + 16, 0); x.lineTo(i + 16 + n, n); x.lineTo(i + n, n);
        x.closePath(); x.fill();
      }
      x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 4; x.strokeRect(2, 2, n - 4, n - 4);
    });
    hazardTex.wrapS = hazardTex.wrapT = THREE.RepeatWrapping;
    floorTex = canvasTex(256, 256, (x, n) => {
      x.fillStyle = '#757a77'; x.fillRect(0, 0, n, n);
      for(let i = 0; i < 1400; i++){
        const v = 96 + Math.random() * 60 | 0;
        x.fillStyle = 'rgba(' + v + ',' + (v + 2) + ',' + v + ',' + (0.05 + Math.random() * 0.16) + ')';
        x.fillRect(Math.random() * n, Math.random() * n, 1 + Math.random() * 4, 1 + Math.random() * 4);
      }
      x.strokeStyle = 'rgba(20,22,24,.65)'; x.lineWidth = 3; x.strokeRect(1, 1, n - 2, n - 2);
      x.strokeStyle = 'rgba(20,22,24,.25)'; x.lineWidth = 1;
      x.beginPath(); x.moveTo(n / 2, 0); x.lineTo(n / 2, n); x.moveTo(0, n / 2); x.lineTo(n, n / 2); x.stroke();
      x.fillStyle = 'rgba(255,255,255,.045)';
      for(let i = 0; i < 8; i++) x.fillRect(Math.random() * n, Math.random() * n, 18 + Math.random() * 40, 2);
    });
    floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(10, 10);
    wallTex = canvasTex(128, 128, (x, n) => {
      x.fillStyle = '#7c807c'; x.fillRect(0, 0, n, n);
      for(let i = 0; i < 500; i++){
        const v = 104 + Math.random() * 52 | 0;
        x.fillStyle = 'rgba(' + v + ',' + (v + 2) + ',' + v + ',' + (0.05 + Math.random() * 0.14) + ')';
        x.fillRect(Math.random() * n, Math.random() * n, 2 + Math.random() * 8, 2 + Math.random() * 8);
      }
      x.strokeStyle = 'rgba(25,28,30,.55)'; x.lineWidth = 3; x.strokeRect(1, 1, n - 2, n - 2);
      x.fillStyle = 'rgba(15,17,19,.35)';
      x.fillRect(0, n - 14, n, 14);
    });
    wallTex.wrapS = wallTex.wrapT = THREE.RepeatWrapping;
    wallTex.repeat.set(1, 2);
    portalTex = canvasTex(128, 256, (x, w, h) => {
      const g = x.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, 'rgba(150,190,255,.0)');
      g.addColorStop(.12, 'rgba(190,220,255,.55)');
      g.addColorStop(.32, 'rgba(255,255,255,1)');
      g.addColorStop(.68, 'rgba(255,255,255,1)');
      g.addColorStop(.88, 'rgba(190,220,255,.55)');
      g.addColorStop(1, 'rgba(150,190,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      const v = x.createLinearGradient(0, 0, 0, h);
      v.addColorStop(0, 'rgba(255,255,255,0)');
      v.addColorStop(.1, 'rgba(255,255,255,.55)');
      v.addColorStop(.88, 'rgba(255,255,255,.75)');
      v.addColorStop(1, 'rgba(200,225,255,0)');
      x.globalCompositeOperation = 'destination-in';
      x.fillStyle = v; x.fillRect(0, 0, w, h);
    });
  }

  /* Finale overlay group (jungle fight + white door) and the final room. */
  const fxGroup = new THREE.Group();
  fxGroup.visible = false;
  scene.add(fxGroup);
  const fxRoom = new THREE.Group();
  fxRoom.visible = false;
  scene.add(fxRoom);
  const arenaRoom = new THREE.Group();
  arenaRoom.visible = false;
  scene.add(arenaRoom);

  /* ---------------------------------------------------------- giant actors */
  /* Darklight (red) and Brightlight (green) are not humanoid angels/devils:
   * they are colossal gas-form beings — billowing, glowing vapour clouds
   * with a bright core, floating eyes and wispy tendril plumes. */
  let darkRoot = null, brightRoot = null, darkModel = null, brightModel = null;
  let gasTex = null, sharpGlowTex = null;
  function sharpGlow(){
    if(!sharpGlowTex) sharpGlowTex = glowTexture();
    return sharpGlowTex;
  }
  function gasTexture(){
    if(gasTex) return gasTex;
    gasTex = canvasTex(160, 160, (x, n) => {
      const c = n / 2;
      let g = x.createRadialGradient(c, c, 0, c, c, n * .5);
      g.addColorStop(0, 'rgba(255,255,255,.5)');
      g.addColorStop(.45, 'rgba(255,255,255,.26)');
      g.addColorStop(.8, 'rgba(255,255,255,.06)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, n, n);
      // lumpy billows
      for(let i = 0; i < 30; i++){
        const a = i * 2.399, r = (.07 + .27 * ((i * .37) % 1)) * n;
        const px = c + Math.cos(a) * r, py = c + Math.sin(a) * r * .92;
        const rad = n * (.1 + .13 * ((i * .61) % 1));
        const gg = x.createRadialGradient(px, py, 0, px, py, rad);
        gg.addColorStop(0, 'rgba(255,255,255,' + (.22 + .16 * ((i * .23) % 1)).toFixed(3) + ')');
        gg.addColorStop(.6, 'rgba(255,255,255,.1)');
        gg.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = gg; x.beginPath(); x.arc(px, py, rad, 0, Math.PI * 2); x.fill();
      }
      // feather the edges so the sprite never shows a square
      x.globalCompositeOperation = 'destination-in';
      g = x.createRadialGradient(c, c, 0, c, c, n * .5);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(.62, 'rgba(0,0,0,.94)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, n, n);
    });
    gasTex.minFilter = THREE.LinearFilter;
    gasTex.magFilter = THREE.LinearFilter;
    return gasTex;
  }

  function buildGiant(kind){
    ensureRoomTextures();
    const dark = kind === 'dark';
    const root = new THREE.Group();
    const tex = gasTexture();
    const C = dark ? {
      deep: 0x5e0a12, body: 0xb8141a, hot: 0xff3a2a, core: 0xffd6c4, eye: 0xffe4d6, pupil: 0xff2a1c, ring: 0xff2a2a
    } : {
      deep: 0x16703c, body: 0x3dd47a, hot: 0x9affbf, core: 0xf4fff7, eye: 0xf4fff7, pupil: 0x6dff9a, ring: 0x86ffab
    };
    const ADD = THREE.AdditiveBlending, NRM = THREE.NormalBlending;
    const puffs = [], eyes = [];
    const CLOUD_SCALE = 1.28;
    const cloud = new THREE.Group();
    cloud.scale.setScalar(CLOUD_SCALE);
    root.add(cloud);

    function sp(parent, color, opacity, blending, x, y, z, w, h){
      const m = new THREE.SpriteMaterial({map: tex, color, transparent: true, opacity, depthWrite: false, blending, fog: false});
      const s = new THREE.Sprite(m);
      s.position.set(x, y, z);
      s.scale.set(w, h, 1);
      parent.add(s);
      return s;
    }
    // crisp glowing sprite (eyes, core, maw) on the round glow texture
    function gs(color, opacity, x, y, z, w, h){
      const m = new THREE.SpriteMaterial({map: sharpGlow(), color, transparent: true, opacity, depthWrite: false, blending: ADD, fog: false});
      const s = new THREE.Sprite(m);
      s.position.set(x, y, z); s.scale.set(w, h, 1);
      cloud.add(s);
      return s;
    }
    // one drifting billow belonging to the cloud
    function puff(parent, color, opacity, blending, x, y, z, w, h, o){
      const s = sp(parent, color, opacity, blending, x, y, z, w, h);
      o = o || {};
      s.userData = {
        x0: x, y0: y, z0: z, w0: w, h0: h, op0: opacity,
        phase: o.phase == null ? puffs.length * 1.37 + .6 : o.phase,
        ax: o.ax == null ? .16 : o.ax, ay: o.ay == null ? .14 : o.ay,
        fx: o.fx == null ? .55 + ((puffs.length * .37) % 1) * .5 : o.fx,
        fy: o.fy == null ? .5 + ((puffs.length * .53) % 1) * .4 : o.fy,
        fs: o.fs == null ? .5 + ((puffs.length * .29) % 1) * .5 : o.fs,
        sa: o.sa == null ? .07 + ((puffs.length * .41) % 1) * .06 : o.sa,
        fo: o.fo == null ? .7 + ((puffs.length * .61) % 1) * .5 : o.fo,
        rot0: o.rot0 || 0, rotAmp: o.rotAmp == null ? .35 : o.rotAmp,
        haze: !!o.haze
      };
      puffs.push(s);
      return s;
    }
    // wide, faint outer haze that swells with the aura
    function haze(color, opacity, x, y, z, w, h, o){
      o = o || {}; o.haze = true;
      o.ax = .24; o.ay = .18; o.fx = .26; o.fy = .3; o.fs = .22; o.sa = .07; o.fo = .45;
      return puff(cloud, color, opacity, ADD, x, y, z, w, h, o);
    }

    // --- outer haze
    haze(C.body, .09, 0, 3.8, -.55, 9.0, 8.4);
    haze(C.body, .07, -2.7, 3.3, -.3, 4.5, 4.2);
    haze(C.body, .07, 2.7, 4.2, -.3, 4.5, 4.2);

    // --- dense body of the cloud (normal blending gives it weight)
    const dense = [
      [0, 3.9, 0, 5.8, 5.4, .5], [-1.5, 3.6, .1, 4.2, 4.0, .46], [1.5, 3.8, .1, 4.2, 4.0, .46],
      [0, 2.4, .05, 4.4, 3.6, .44], [-.9, 5.0, 0, 3.4, 3.0, .4], [.9, 5.1, 0, 3.2, 2.9, .4],
      [0, 1.5, 0, 2.8, 3.0, .38], [.3, .5, 0, 1.8, 2.6, .3], [-.6, -.4, 0, 1.1, 2.2, .22]
    ];
    for(const [x, y, z, w, h, op] of dense) puff(cloud, C.deep, op, NRM, x, y, z, w, h, {ax: .12, ay: .12});

    // --- luminous body billows
    const mid = [
      [0, 3.8, .3, 5.0, 4.6, .3], [-2.0, 3.2, .2, 3.2, 3.0, .28], [2.1, 3.5, .2, 3.2, 3.0, .28],
      [-1.0, 5.3, .2, 2.6, 2.3, .26], [1.1, 5.4, .2, 2.5, 2.2, .26], [0, 2.0, .3, 3.0, 2.8, .26],
      [.5, -.8, .12, 1.05, 2.5, .24], [-.45, -1.3, .1, .8, 2.05, .2]
    ];
    for(const [x, y, z, w, h, op] of mid) puff(cloud, C.body, op, ADD, x, y, z, w, h);
    // billowing lobes around the silhouette
    for(let i = 0; i < 10; i++){
      const a = i * .628 + .3, rr = .82 + ((i * .37) % 1) * .26;
      puff(cloud, i % 2 ? C.body : C.deep, i % 2 ? .26 : .34, i % 2 ? ADD : NRM, Math.cos(a) * 2.35 * rr, 3.85 + Math.sin(a) * 2.05 * rr, -.05 + (i % 3) * .14, 2.0 + (i % 3) * .25, 1.8 + ((i * .53) % 1) * .5, {ax: .24, ay: .2, phase: 2 + i * 1.21});
    }

    // --- bright inner gas around the core
    for(const [x, y, z, w, h, op] of [[0, 3.7, .6, 3.4, 3.2, .24], [-.7, 3.9, .6, 2.2, 2.0, .18], [.7, 3.6, .6, 2.2, 2.0, .18]])
      puff(cloud, C.hot, op, ADD, x, y, z, w, h);

    // --- thin front mist
    for(const [x, y, z, w, h, op] of [[-1.6, 2.6, .8, 2.4, 2.2, .16], [1.7, 2.9, .8, 2.2, 2.0, .16], [.2, 5.6, .7, 2.3, 1.9, .14]])
      puff(cloud, C.hot, op, ADD, x, y, z, w, h, {ax: .22, ay: .16});

    // --- ragged vapour streaks: Darklight streams outwards and down, Brightlight rises
    if(dark){
      for(const [x, y, z, w, h, rot, col, op] of [
        [2.05, 2.15, .05, 1.15, 2.9, -.95, C.deep, .4], [-2.05, 2.15, .05, 1.15, 2.9, .95, C.deep, .4],
        [2.5, 4.55, .05, 1.0, 2.6, -1.2, C.body, .26], [-2.5, 4.55, .05, 1.0, 2.6, 1.2, C.body, .26],
        [.95, .55, .1, .95, 2.6, -.22, C.hot, .22], [-.85, .35, .1, .9, 2.4, .28, C.body, .26]
      ]) puff(cloud, col, op, (col === C.deep) ? NRM : ADD, x, y, z, w, h, {rot0: rot, rotAmp: .18, ax: .18, ay: .16});
    }else{
      for(const [x, y, z, w, h, rot, op] of [
        [-.95, 5.95, .15, 1.15, 2.7, .32, .24], [.95, 6.05, .15, 1.1, 2.6, -.32, .24],
        [0, 6.55, .1, 1.25, 2.6, 0, .2], [-.45, 5.6, .25, 1.0, 2.3, .14, .2], [.5, 5.7, .25, .95, 2.2, -.14, .2],
        [2.35, 2.6, .1, 1.0, 2.3, -1.05, .2], [-2.35, 2.6, .1, 1.0, 2.3, 1.05, .2]
      ]) puff(cloud, x > 0 || (x === 0 && y > 6.2) ? C.hot : C.body, op, ADD, x, y, z, w, h, {rot0: rot, rotAmp: .16, ax: .16, ay: .2});
    }

    // --- wispy tendril plumes (the "arms" of the gas being)
    function arm(side){
      const g = new THREE.Group();
      g.position.set(side * 1.25, 4.1, .28);
      cloud.add(g);
      const spec = [
        [0, -.3, 0, 2.2, 2.3, .5, NRM, C.deep],
        [side * .18, -1.05, .08, 1.9, 2.2, .4, ADD, C.body],
        [side * .32, -1.85, .14, 1.5, 2.0, .38, ADD, C.body],
        [side * .44, -2.6, .18, 1.05, 1.8, .34, ADD, C.hot],
        [side * .52, -3.25, .2, .7, 1.45, .3, ADD, C.hot]
      ];
      for(const [x, y, z, w, h, op, bl, col] of spec) puff(g, col, op, bl, x, y, z, w, h, {ax: .1, ay: .12, phase: puffs.length * 1.37 + .6});
      return g;
    }
    const armL = arm(-1), armR = arm(1);

    // --- glowing core
    const core = gs(C.hot, .62, 0, 3.35, 1.06, 2.2, 2.2);
    const core2 = gs(C.core, .85, 0, 3.35, 1.1, .9, .9);

    // --- floating eyes (no blocky head)
    const eyeY = 4.36, eyeZ = 1.16, eyeX = .5;
    for(const s of [-1, 1]){
      const rot0 = dark ? s * .26 : 0;
      if(!dark) puff(cloud, 0x04180d, .5, NRM, s * eyeX, eyeY, 1.08, 1.3, .82, {ax: .05, ay: .05, phase: 5 + s, rot0: -s * .16, rotAmp: .04});
      const outer = gs(dark ? C.hot : C.eye, dark ? .9 : .8, s * eyeX, eyeY, eyeZ, dark ? 1.05 : .84, dark ? .5 : .56);
      outer.material.rotation = rot0;
      const inner = gs(dark ? C.eye : C.core, 1, s * eyeX, eyeY, eyeZ + .02, dark ? .46 : .44, dark ? .24 : .3);
      inner.material.rotation = rot0;
      eyes.push({outer, inner, side: s, x0: s * eyeX, y0: eyeY, rot0, ow: dark ? 1.05 : .84, oh: dark ? .5 : .56, iw: dark ? .46 : .44, ih: dark ? .24 : .3});
    }
    // Darklight's ragged burning maw
    const maw = dark ? gs(C.hot, .55, 0, 3.88, 1.12, 1.15, .36) : null;

    // --- ground ring
    const ring = new THREE.Mesh(unitTorus, new THREE.MeshBasicMaterial({color: C.ring, transparent: true, opacity: .5, depthWrite: false, blending: ADD, fog: false}));
    ring.position.set(0, .1, 0); ring.rotation.x = Math.PI / 2; ring.scale.set(3.3, 3.3, 1.3);
    cloud.add(ring);

    // extras used by the fight (shield, charge orb, burst)
    let shield = null, orb = null, burst = null, beam = null;
    if(!dark){
      shield = sp(root, 0xa8ffc2, 0, ADD, 0, 3.8, 1.15, 3.6, 4.6);
      shield.visible = false;
      orb = sp(root, 0xb8ffd0, .8, ADD, 0, 3.72, .98, 1, 1);
      orb.visible = false;
    }else{
      beam = mk(unitCyl, new THREE.MeshBasicMaterial({color: 0xff2a22, transparent: true, opacity: .75, depthWrite: false, blending: ADD, fog: false}), 0, 0, 0, .3, 1, .3, fxGroup);
      beam.visible = false;
    }

    const light = new THREE.PointLight(dark ? 0xff2a1f : 0x8dffb0, 0, 36, 2);
    light.position.set(0, 3.7, 1.1);
    cloud.add(light);

    root.visible = false;
    root.userData = {kind, armL, armR, core, core2, eyes, maw, puffs, ring, light, shield, orb, burst, beam, cloudScale: CLOUD_SCALE};
    scene.add(root);
    return root;
  }

  function poseActor(root, p){
    const u = root.userData, dark = u.kind === 'dark';
    const t = totalT;
    const auraK = p.aura == null ? .1 : p.aura;
    const turbBase = dark ? .5 : .62;
    const turb = p.wingOp == null ? turbBase : p.wingOp;
    const spread = clamp((turb - turbBase) * 1.6, -.5, 1.2);
    u.armL.rotation.set(p.armLx || 0, 0, p.armLz == null ? -.14 : p.armLz);
    u.armR.rotation.set(p.armRx || 0, 0, p.armRz == null ? .14 : p.armRz);
    u.light.intensity = (p.light == null ? 2.4 : p.light) * .45;
    u.ring.visible = p.ring !== false;
    // every billow of gas churns, breathes and drifts
    for(const s of u.puffs){
      const d = s.userData, ph = d.phase;
      s.position.x = d.x0 + Math.sin(t * d.fx + ph) * d.ax * (1 + Math.max(0, spread)) + Math.sin(t * d.fx * 2.3 + ph * .7) * .05;
      s.position.y = d.y0 + Math.sin(t * d.fy + ph * 1.31) * d.ay + Math.sin(t * .63 + ph) * .1 - spread * .12;
      s.position.z = d.z0 + Math.cos(t * d.fx * .8 + ph) * .2;
      const sc = 1 + Math.sin(t * d.fs + ph * 2.1) * d.sa;
      s.scale.set(d.w0 * sc * (1 + spread * .3), d.h0 * sc * (1 + spread * .2), 1);
      const boil = .74 + .26 * Math.sin(t * d.fo + ph * 1.7);
      const gain = d.haze ? (dark ? .3 + auraK * 2.1 : .28 + auraK * 1.9) : (dark ? .5 + auraK * 1.7 : .55 + auraK * 1.35);
      s.material.opacity = clamp(d.op0 * boil * gain, 0, 1);
      s.material.rotation = d.rot0 + Math.sin(t * d.fx * .45 + ph) * d.rotAmp;
    }
    // eyes: float, blink, narrow when Darklight snarls / lunges
    const tilt = p.headX || 0, shift = p.headY || 0;
    const bp = Math.sin(t * 1.9 + (dark ? 4.1 : .6));
    const blink = bp > .972 ? .1 + .9 * clamp(1 - (bp - .972) / .028, 0, 1) : 1;
    const squint = clamp(1 - Math.max(0, tilt) * 1.5, .4, 1);
    for(const e of u.eyes){
      const ox = Math.sin(t * .9 + e.side * 1.3) * .03 + shift * .5;
      const oy = Math.sin(t * 1.3 + e.side * 1.7) * .05 + Math.sin(t * 2.4) * .03;
      e.outer.position.set(e.x0 + ox, e.y0 + oy + tilt * .3, 1.16);
      e.inner.position.set(e.x0 + ox, e.y0 + oy + tilt * .3, 1.18);
      e.outer.scale.set(e.ow * (1 + (1 - squint) * .25), e.oh * blink * squint, 1);
      e.inner.scale.set(e.iw * (1 + (1 - squint) * .25), e.ih * blink * squint, 1);
      const waver = Math.sin(t * 2.1 + e.side) * .04;
      e.outer.material.rotation = e.rot0 + waver;
      e.inner.material.rotation = e.rot0 + waver;
      e.outer.material.opacity = .72 + .18 * Math.sin(t * 6.3 + e.side * 2);
    }
    if(u.maw){
      const open = clamp(.3 + .7 * Math.abs(Math.sin(t * 2.6)) * (1 - Math.max(0, tilt) * 1.8), 0, 1);
      u.maw.scale.set(.9 + Math.sin(t * 2.6) * .12, .2 + open * .42, 1);
      u.maw.material.opacity = .3 + .32 * open;
    }
    // core + ring
    const lk = clamp(u.light.intensity / 6, 0, 1.5);
    const cp = 1 + Math.sin(t * 5.1) * .1 + lk * .16;
    u.core.scale.set(2.15 * cp, 2.15 * cp, 1);
    u.core2.scale.set(.92 * cp * (1 + Math.sin(t * 8.3) * .06), .92 * cp * (1 + Math.sin(t * 8.3) * .06), 1);
    u.core.material.opacity = clamp((dark ? .5 : .38) + .26 * lk + .08 * Math.sin(t * 7.3), 0, .92);
    u.core2.material.opacity = clamp((dark ? .78 : .7) + .16 * Math.sin(t * 9.1), 0, .96);
    u.ring.material.opacity = .32 + .14 * Math.sin(t * 2.4) + lk * .1;
  }
  function localOf(root, lx, ly, lz){
    const yaw = root.rotation.y, c = Math.cos(yaw), s = Math.sin(yaw), sc = root.scale.x * (root.userData.cloudScale || 1);
    return {
      x: root.position.x + (lx * c + lz * s) * sc,
      y: root.position.y + ly * sc,
      z: root.position.z + (-lx * s + lz * c) * sc
    };
  }
  function pointBeam(mesh, a, b, thick){
    if(!mesh) return;
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const len = Math.hypot(dx, dy, dz) || .001;
    mesh.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    mesh.scale.set(thick || .3, len, thick || .3);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / len, dy / len, dz / len));
  }

  /* ------------------------------------------------- door, lock, effects */
  let doorGroup = null, doorLight = null, doorHalo = null, doorPortal = null;
  function buildDoor(){
    doorGroup = new THREE.Group();
    doorGroup.visible = false;
    fxGroup.add(doorGroup);
    const white = new THREE.MeshBasicMaterial({color: 0xffffff, fog: false});
    const soft = new THREE.MeshBasicMaterial({color: 0xdfeaff, fog: false});
    bx(doorGroup, white, -1.62, 2.5, 0, .34, 5.0, .34);
    bx(doorGroup, white, 1.62, 2.5, 0, .34, 5.0, .34);
    bx(doorGroup, white, 0, 5.08, 0, 3.9, .36, .38);
    bx(doorGroup, soft, -1.35, 2.45, .1, .14, 4.5, .2);
    bx(doorGroup, soft, 1.35, 2.45, .1, .14, 4.5, .2);
    bx(doorGroup, soft, 0, 4.75, .1, 2.8, .14, .2);
    doorPortal = new THREE.Mesh(new THREE.PlaneGeometry(2.85, 4.55), new THREE.MeshBasicMaterial({
      map: portalTex, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide
    }));
    doorPortal.position.set(0, 2.32, .02);
    doorGroup.add(doorPortal);
    // solid bright inner slab so the doorway reads as a real opening
    const slab = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 4.4), new THREE.MeshBasicMaterial({color: 0xe8f1ff, fog: false}));
    slab.position.set(0, 2.3, -.05);
    doorGroup.add(slab);
    doorHalo = makeGlowSprite(0xcfe2ff, 13, .85);
    doorHalo.position.set(0, 2.6, -.25);
    doorGroup.add(doorHalo);
    for(const [sx, sy, rz] of [[-2.6, 3.0, .5], [2.6, 3.0, -.5], [-1.5, 5.2, .2], [1.5, 5.2, -.2]]){
      const ray = bx(doorGroup, new THREE.MeshBasicMaterial({color: 0xdfeaff, transparent: true, opacity: .33, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide}), sx, sy, -.15, .22, 4.2, .04);
      ray.rotation.z = rz;
    }
    // ground glow in front of the threshold
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 3.2), new THREE.MeshBasicMaterial({color: 0xcfe2ff, transparent: true, opacity: .28, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide}));
    gl.rotation.x = -Math.PI / 2; gl.position.set(0, .05, .8);
    doorGroup.add(gl);
    doorLight = new THREE.PointLight(0xdfeaff, 0, 26, 2);
    doorLight.position.set(0, 2.8, 1.4);
    doorGroup.add(doorLight);
  }

  function setDoor(k, pulse){
    if(!doorGroup) return;
    const kk = clamp(k, 0, 1);
    doorGroup.visible = kk > .005;
    if(!doorGroup.visible) return;
    const e = 1 - Math.pow(1 - kk, 3);
    doorGroup.scale.set(.8 + .2 * e, .06 + .94 * e, 1);
    if(doorPortal) doorPortal.material.opacity = e * (0.9 + 0.1 * Math.sin(T * 9));
    if(doorHalo) doorHalo.material.opacity = e * (0.72 + (pulse || 0) * .25 + .05 * Math.sin(T * 7));
    if(doorLight) doorLight.intensity = e * (3.4 + (pulse || 0) * 1.6);
  }

  let lockGroup = null;
  function buildLock(){
    lockGroup = new THREE.Group();
    lockGroup.visible = false;
    scene.add(lockGroup);
    const m1 = new THREE.MeshBasicMaterial({color: 0xff3324, transparent: true, opacity: .85, depthWrite: false, fog: false, side: THREE.DoubleSide});
    const m2 = new THREE.MeshBasicMaterial({color: 0xff7a4a, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide});
    // burning sigil rings on the floor around the trapped player
    const r1 = mk(unitRing, m1, 0, .05, 0, 4.0, 4.0, 1, lockGroup); r1.rotation.x = -Math.PI / 2;
    const r2 = mk(unitRing, m2, 0, .07, 0, 3.0, 3.0, 1, lockGroup); r2.rotation.x = -Math.PI / 2;
    // short crimson barbs around the player's feet (kept low so they never block the view)
    for(let i = 0; i < 6; i++){
      const a = i / 6 * Math.PI * 2;
      const rad = 2.85;
      const spike = mk(unitCone, m1, Math.cos(a) * rad, .16, Math.sin(a) * rad, .18, .46, .18, lockGroup);
      spike.rotation.set(0, 0, 0);
      spike.rotation.z = -Math.cos(a) * .12;
      spike.rotation.x = Math.sin(a) * .12;
      spike.userData.ang = a;
    }
    lockGroup.userData = {spikes: lockGroup.children.filter(c => c.userData && c.userData.ang != null)};
  }

  /* shockwave rings + sparks pools */
  const rings = [], sparks = [];
  let ringCursor = 0, sparkCursor = 0;
  function buildPools(){
    for(let i = 0; i < 8; i++){
      const m = new THREE.Mesh(unitRing, new THREE.MeshBasicMaterial({color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide}));
      m.visible = false; scene.add(m);
      rings.push({mesh: m, life: 0, max: 1, s0: 1, s1: 5, op: .8});
    }
    for(let i = 0; i < 42; i++){
      const m = new THREE.Mesh(unitOcta, new THREE.MeshBasicMaterial({color: 0xffffff, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending, fog: false}));
      m.visible = false; scene.add(m);
      sparks.push({mesh: m, life: 0, max: 1, vx: 0, vy: 0, vz: 0, size: .2, g: 3});
    }
  }
  function spawnRing(pos, color, s0, s1, life, vertical, op){
    if(!rings.length) return;
    const r = rings[(ringCursor++) % rings.length];
    r.mesh.material.color.setHex(color);
    r.mesh.position.set(pos.x, pos.y == null ? .07 : pos.y, pos.z);
    if(vertical) r.mesh.rotation.set(0, Math.atan2(A.x - pos.x, A.z - pos.z), 0);
    else r.mesh.rotation.set(-Math.PI / 2, 0, 0);
    r.mesh.scale.setScalar(s0); r.mesh.visible = true; r.mesh.material.opacity = op == null ? .85 : op;
    r.life = r.max = life || .6; r.s0 = s0; r.s1 = s1; r.op = op == null ? .85 : op;
  }
  function spawnSparks(pos, n, color, speed, up, size){
    for(let i = 0; i < n; i++){
      const s = sparks[(sparkCursor++) % sparks.length];
      const a = Math.random() * Math.PI * 2, e = Math.random() * 1.2 - .2;
      const sp = (speed || 4) * (.3 + Math.random() * .8);
      s.mesh.material.color.setHex(color);
      s.mesh.position.set(pos.x, pos.y == null ? 3 : pos.y, pos.z);
      s.size = (size || .22) * (.6 + Math.random() * .9);
      s.mesh.scale.setScalar(s.size);
      s.mesh.visible = true; s.mesh.material.opacity = 1;
      s.vx = Math.cos(a) * Math.cos(e) * sp;
      s.vz = Math.sin(a) * Math.cos(e) * sp;
      s.vy = Math.sin(e) * sp + (up || 0);
      s.life = s.max = .5 + Math.random() * .7;
      s.g = 3.2;
    }
  }
  function updatePools(dt){
    for(const r of rings){
      if(r.life <= 0){ r.mesh.visible = false; continue; }
      r.life -= dt;
      const k = 1 - clamp(r.life / r.max, 0, 1);
      const e = 1 - Math.pow(1 - k, 2);
      r.mesh.scale.setScalar(r.s0 + (r.s1 - r.s0) * e);
      r.mesh.material.opacity = r.op * (1 - k);
      if(r.life <= 0) r.mesh.visible = false;
    }
    for(const s of sparks){
      if(s.life <= 0){ if(s.mesh.visible) s.mesh.visible = false; continue; }
      s.life -= dt;
      s.vy -= s.g * dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y += s.vy * dt;
      s.mesh.position.z += s.vz * dt;
      if(s.mesh.position.y < .05){ s.mesh.position.y = .05; s.vy *= -.35; s.vx *= .7; s.vz *= .7; }
      const k = clamp(s.life / s.max, 0, 1);
      s.mesh.material.opacity = k;
      s.mesh.scale.setScalar(s.size * (.4 + .6 * k));
      s.mesh.rotation.x += dt * 6; s.mesh.rotation.y += dt * 7;
      if(s.life <= 0) s.mesh.visible = false;
    }
  }

  function buildActors(){
    if(built) return;
    built = true;
    ensureRoomTextures();
    darkRoot = buildGiant('dark');
    brightRoot = buildGiant('bright');
    buildDoor();
    buildLock();
    buildTrapCage();
    buildPools();
  }

  /* Red energy cage that snaps shut around the player in a false hallway. */
  function buildTrapCage(){
    if(trapCage) return;
    trapCage = new THREE.Group();
    trapCage.visible = false;
    scene.add(trapCage);
    const hot = new THREE.MeshBasicMaterial({color: 0xff2a1a, fog: false});
    const core = new THREE.MeshBasicMaterial({color: 0xff6a42, transparent: true, opacity: .92, fog: false});
    const ringMat = new THREE.MeshBasicMaterial({color: 0xff3524, transparent: true, opacity: .8, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide});
    trapCageMats = [hot, core, ringMat];
    const W = 3.3, L = 3.45, H = HALL_H;
    // frame rings at floor, mid height and ceiling
    for(const y of [.12, H - .22]){
      for(const z of [-L / 2, L / 2]) bx(trapCage, hot, 0, y, z, W, .16, .16);
      for(const x of [-W / 2, W / 2]) bx(trapCage, hot, x, y, 0, .16, .16, L);
    }
    // vertical bars on all four sides (close enough to fill the first-person view)
    for(let i = 0; i <= 8; i++){
      const x = -W / 2 + W * i / 8;
      for(const z of [-L / 2, L / 2]) bx(trapCage, i % 2 ? core : hot, x, H / 2, z, .11, H, .11);
    }
    for(let i = 0; i <= 9; i++){
      const z = -L / 2 + L * i / 9;
      for(const x of [-W / 2, W / 2]) bx(trapCage, i % 2 ? core : hot, x, H / 2, z, .11, H, .11);
    }
    // horizontal bands
    for(const y of [1.15, 2.55, 3.95]){
      for(const z of [-L / 2, L / 2]) bx(trapCage, core, 0, y, z, W, .07, .07);
      for(const x of [-W / 2, W / 2]) bx(trapCage, core, x, y, 0, .07, .07, L);
    }
    // burning red seal on the floor around the trapped player
    const r1 = new THREE.Mesh(new THREE.RingGeometry(.95, 1.1, 36), ringMat);
    r1.rotation.x = -Math.PI / 2; r1.position.y = .06; trapCage.add(r1);
    const r2 = new THREE.Mesh(new THREE.RingGeometry(1.34, 1.42, 36), ringMat);
    r2.rotation.x = -Math.PI / 2; r2.position.y = .075; trapCage.add(r2);
    trapCage.userData = {rings: [r1, r2]};
    // red torture bolts from Darklight's hands into the player
    for(let i = 0; i < 4; i++){
      const bm = new THREE.MeshBasicMaterial({color: i % 2 ? 0xff8a5a : 0xff3a26, transparent: true, opacity: .88, depthWrite: false, blending: THREE.AdditiveBlending, fog: false});
      const b = new THREE.Mesh(unitCyl, bm);
      b.visible = false;
      scene.add(b);
      trapBeams.push(b);
    }
  }

  /* ------------------------------------------------------- final room */
  const solids = [];
  const signCache = {};
  function signTex(text, style){
    const key = style + '|' + text;
    if(signCache[key]) return signCache[key];
    const S = {
      plateRed:    {bg:'#15181b', border:'#ff3a2a', fg:'#ff5a48', font:'Impact, "Arial Black", sans-serif'},
      plateYellow: {bg:'#15181b', border:'#e2b01f', fg:'#f0c23c', font:'Impact, "Arial Black", sans-serif'},
      plateWhite:  {bg:'#15181b', border:'#9aa4ac', fg:'#dfe6ea', font:'Impact, "Arial Black", sans-serif'},
      stencil:     {bg:null, border:null, fg:'rgba(212,220,226,.82)', font:'Impact, "Arial Black", sans-serif'},
      floor:       {bg:null, border:null, fg:'rgba(214,222,228,.52)', font:'Impact, "Arial Black", sans-serif'}
    }[style] || {};
    const tex = canvasTex(512, 256, (x, w, h) => {
      x.clearRect(0, 0, w, h);
      if(S.bg){ x.fillStyle = S.bg; x.fillRect(0, 0, w, h); }
      if(S.border){
        x.strokeStyle = S.border; x.lineWidth = 10; x.strokeRect(9, 9, w - 18, h - 18);
        x.fillStyle = S.border; x.fillRect(20, 24, w - 40, 5);
      }
      const lines = String(text).split('\n');
      const fs = lines.length > 1 ? 82 : 112;
      x.font = '900 ' + fs + 'px ' + S.font;
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillStyle = S.fg;
      if(style === 'stencil' || style === 'floor'){
        x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = 6; x.shadowOffsetY = 4;
      }
      const lh = fs * 0.98, y0 = h / 2 - (lines.length - 1) * lh / 2 + 2;
      lines.forEach((ln, i) => x.fillText(ln, w / 2, y0 + i * lh, w - 46));
    });
    signTex.cache = signCache;
    signCache[key] = tex;
    return tex;
  }
  function addSign(parent, text, style, x, y, z, w, h, ry, extraRot){
    const mat = new THREE.MeshBasicMaterial({map: signTex(text, style), transparent: (style === 'stencil' || style === 'floor'), side: THREE.DoubleSide, fog: true});
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z);
    if(ry) m.rotation.y = ry;
    if(extraRot) m.rotation.x = extraRot;
    parent.add(m);
    return m;
  }
  function glowSpriteIn(parent, color, scale, opacity, x, y, z){
    const s = makeGlowSprite(color, scale, opacity);
    s.position.set(x, y, z);
    parent.add(s);
    return s;
  }

  function buildFinalRoom(){
    if(roomBuilt) return;
    roomBuilt = true;
    ensureRoomTextures();
    const P = fxRoom;
    const M = {
      floor: new THREE.MeshLambertMaterial({map: floorTex, color: 0x969c9a}),
      concrete: new THREE.MeshLambertMaterial({map: wallTex, color: 0x9da39f}),
      concreteDark: new THREE.MeshLambertMaterial({color: 0x222726}),
      concreteLight: new THREE.MeshLambertMaterial({color: 0x5c625e}),
      steel: new THREE.MeshLambertMaterial({color: 0x1a2024}),
      steelLight: new THREE.MeshLambertMaterial({color: 0x3f494f}),
      rail: new THREE.MeshLambertMaterial({color: 0x6e787f}),
      hazard: new THREE.MeshLambertMaterial({map: hazardTex}),
      pipe: new THREE.MeshLambertMaterial({color: 0x3e4b52}),
      pipeRed: new THREE.MeshLambertMaterial({color: 0x7c2d25}),
      dark: new THREE.MeshBasicMaterial({color: 0x0a0d10, fog: false}),
      lamp: new THREE.MeshBasicMaterial({color: 0xffe2ad, fog: false}),
      lampOff: new THREE.MeshBasicMaterial({color: 0x4c4636, fog: false}),
      red: new THREE.MeshBasicMaterial({color: 0xff3524, fog: false}),
      white: new THREE.MeshBasicMaterial({color: 0xe9f0ff, fog: false}),
      whiteSoft: new THREE.MeshBasicMaterial({color: 0xb4c6e6, fog: false}),
      bombRed: new THREE.MeshLambertMaterial({color: 0xc22a1e, emissive: 0x3a0804}),
      bombYellow: new THREE.MeshBasicMaterial({color: 0xffd24a, fog: false}),
      bombDark: new THREE.MeshLambertMaterial({color: 0x241b16})
    };

    // floor + ceiling shell (50 x 50 footprint, tall stairwell walls)
    bx(P, M.floor, 25, -.15, 25, ROOM_SIZE, .3, ROOM_SIZE);
    bx(P, M.concreteDark, 25, ROOM_H + .25, 25, ROOM_SIZE + 2, .5, ROOM_SIZE + 2);

    // outer walls: 10 panels of 5 units per side
    const wallY = ROOM_H / 2;
    for(let i = 0; i < 10; i++){
      const c = 2.5 + i * 5;
      bx(P, M.concrete, c, wallY, -.6, 5, ROOM_H, 1.2);
      bx(P, M.concrete, c, wallY, ROOM_SIZE + .6, 5, ROOM_H, 1.2);
      // leave a doorway in the west wall where the hallway run begins
      if(Math.abs(c - HALL_Z) > 1) bx(P, M.concrete, -.6, wallY, c, 1.2, ROOM_H, 5);
      bx(P, M.concrete, ROOM_SIZE + .6, wallY, c, 1.2, ROOM_H, 5);
    }
    // steel ribs at panel joints + horizontal stringcourses
    for(let k = 1; k < 10; k++){
      const c = k * 5;
      for(const z of [.07, ROOM_SIZE - .07]) bx(P, M.steel, c, wallY, z, .42, ROOM_H, .17);
      for(const x of [.07, ROOM_SIZE - .07]) bx(P, M.steel, x, wallY, c, .17, ROOM_H, .42);
    }
    for(const y of [.32, 3.02, 6.6]){
      const hh = y < .5 ? .46 : .2;
      for(const z of [.09, ROOM_SIZE - .09]) bx(P, M.concreteLight, 25, y, z, ROOM_SIZE - .5, hh, .14);
      // east wall is continuous; the west wall's stringcourses stop at the hallway doorway
      bx(P, M.concreteLight, ROOM_SIZE - .09, y, 25, .14, hh, ROOM_SIZE - .5);
      bx(P, M.concreteLight, .09, y, 17.575, .14, hh, 34.65);
      bx(P, M.concreteLight, .09, y, 44.925, .14, hh, 9.65);
    }
    // ceiling beams
    for(const z of [5, 15, 25, 35, 45]) bx(P, M.concreteDark, 25, ROOM_H - .28, z, ROOM_SIZE - .4, .5, .46);
    for(const x of [10, 20, 30, 40]) bx(P, M.concreteDark, x, ROOM_H - .18, 25, .4, .36, ROOM_SIZE - .4);

    /* ---- TWO rooms: a dividing wall at z = 24 with a wide archway between ---- */
    const WALL_Z = 24, OPEN_X0 = 19.2, OPEN_X1 = 30.8, OPEN_H = 5.4;
    const westW = OPEN_X0, eastW = ROOM_SIZE - OPEN_X1;
    bx(P, M.concrete, westW / 2, wallY, WALL_Z, westW, ROOM_H, .8);
    bx(P, M.concrete, OPEN_X1 + eastW / 2, wallY, WALL_Z, eastW, ROOM_H, .8);
    bx(P, M.concrete, 25, (OPEN_H + ROOM_H) / 2, WALL_Z, OPEN_X1 - OPEN_X0, ROOM_H - OPEN_H, .8);
    bx(P, M.steel, 25, OPEN_H + .12, WALL_Z, OPEN_X1 - OPEN_X0 + .5, .28, 1.0);
    bx(P, M.hazard, 25, OPEN_H - .06, WALL_Z - .43, OPEN_X1 - OPEN_X0, .2, .1);
    bx(P, M.hazard, 25, OPEN_H - .06, WALL_Z + .43, OPEN_X1 - OPEN_X0, .2, .1);
    for(const jx of [OPEN_X0, OPEN_X1]){
      for(const jz of [WALL_Z - .44, WALL_Z + .44]){
        bx(P, M.steel, jx, OPEN_H / 2, jz, .34, OPEN_H, .2);
        bx(P, M.hazard, jx, .34, jz, .46, .62, .24);
      }
    }
    solids.push({x: westW / 2, z: WALL_Z, hw: westW / 2, hd: .4});
    solids.push({x: OPEN_X1 + eastW / 2, z: WALL_Z, hw: eastW / 2, hd: .4});

    // four concrete columns with hazard bases (two per room, clear of the run path)
    for(const [cx, cz] of [[11, 14.5], [39, 14.5], [13, 41], [37, 32]]){
      bx(P, M.concrete, cx, wallY, cz, 1.42, ROOM_H, 1.42);
      bx(P, M.hazard, cx, .34, cz, 1.56, .6, 1.56);
      bx(P, M.concreteDark, cx, ROOM_H - .22, cz, 1.76, .34, 1.76);
      bx(P, M.steel, cx, 3.1, cz, 1.52, .16, 1.52);
      bx(P, M.steel, cx, 6.7, cz, 1.52, .16, 1.52);
      solids.push({x: cx, z: cz, hw: .72, hd: .72});
    }

    // ceiling lamps + warm point lights
    const lamps = [[11, 8], [25, 9], [39, 8], [12, 16], [38, 16], [12, 31], [25, 30], [38, 31], [12, 44], [25, 43], [38, 44]];
    lamps.forEach(([lx, lz], i) => {
      bx(P, M.steel, lx, ROOM_H - .14, lz, 2.0, .14, .62);
      bx(P, i === 5 ? M.lampOff : M.lamp, lx, ROOM_H - .23, lz, 1.72, .08, .44);
      for(const s of [-.55, 0, .55]) bx(P, M.steel, lx + s, ROOM_H - .27, lz, .05, .05, .5);
    });
    for(const [lx, ly, lz, inten] of [[25, ROOM_H - 1.6, 13, 1.8], [25, ROOM_H - 1.6, 35, 1.8], [11, ROOM_H - 1.6, 34, 1.2], [39, ROOM_H - 1.6, 32, 1.2]]){
      const l = new THREE.PointLight(0xffdcae, inten, 40, 1.8);
      l.position.set(lx, ly, lz);
      P.add(l);
    }

    /* ---------------- catwalks with railings and no stairs ---------------- */
    function railRun(ax, az, bx2, bz2, baseY){
      const dx = bx2 - ax, dz = bz2 - az, len = Math.hypot(dx, dz);
      const ry = Math.atan2(dx, dz);
      const cx = (ax + bx2) / 2, cz = (az + bz2) / 2;
      const top = bx(P, M.rail, cx, baseY + 1.06, cz, .09, .09, len); top.rotation.y = ry;
      const mid = bx(P, M.rail, cx, baseY + .58, cz, .06, .06, len); mid.rotation.y = ry;
      const n = Math.max(1, Math.round(len / 2.3));
      for(let i = 0; i <= n; i++){
        const k = i / n, px = ax + dx * k, pz = az + dz * k;
        bx(P, M.rail, px, baseY + .54, pz, .075, 1.08, .075);
      }
    }
    // stairwell room (north): north catwalk x 3..47, z 0..3.4, top at y 3.22
    bx(P, M.steel, 25, 3.13, 1.7, 44, .2, 3.4);
    bx(P, M.steelLight, 25, 3.13, 3.38, 44, .24, .12);
    bx(P, M.hazard, 25, 3.3, 3.34, 44, .1, .03);
    for(const px of [5, 13, 21, 29, 37, 45]){
      bx(P, M.steel, px, 1.56, 3.08, .24, 3.1, .24);
      bx(P, M.hazard, px, .2, 3.08, .3, .4, .3);
      solids.push({x: px, z: 3.08, hw: .16, hd: .16});
    }
    railRun(3.1, 3.3, 46.9, 3.3, 3.22);

    // west return catwalk dead-ending at a railing (no stairs)
    bx(P, M.steel, 1.7, 3.13, 8.9, 3.4, .2, 11.0);
    bx(P, M.steelLight, 3.36, 3.13, 8.9, .12, .24, 11.0);
    railRun(3.3, 3.4, 3.3, 14.45, 3.22);
    railRun(0.15, 14.45, 3.34, 14.45, 3.22);
    for(const pz of [6.5, 11.5, 13.8]){
      bx(P, M.steel, 3.12, 1.56, pz, .24, 3.1, .24);
      solids.push({x: 3.12, z: pz, hw: .16, hd: .16});
    }
    // east return catwalk (shorter, also dead-ended by a railing)
    bx(P, M.steel, 48.3, 3.13, 7.9, 3.4, .2, 9.0);
    bx(P, M.steelLight, 46.64, 3.13, 7.9, .12, .24, 9.0);
    railRun(46.7, 3.4, 46.7, 12.45, 3.22);
    railRun(46.66, 12.45, 49.85, 12.45, 3.22);
    for(const pz of [6.5, 9.5, 11.8]){
      bx(P, M.steel, 46.88, 1.56, pz, .24, 3.1, .24);
      solids.push({x: 46.88, z: pz, hw: .16, hd: .16});
    }

    // sealed stair door on the north catwalk (nothing behind it, no steps up from the floor)
    bx(P, M.hazard, 23.86, 4.62, .2, .22, 2.9, .32);
    bx(P, M.hazard, 26.14, 4.62, .2, .22, 2.9, .32);
    bx(P, M.steel, 25, 6.1, .2, 2.74, .24, .34);
    bx(P, M.steel, 25, 4.62, .12, 2.0, 2.78, .14);
    bx(P, M.steelLight, 25, 4.62, .2, 2.05, 2.84, .05);
    bx(P, M.hazard, 25, 4.62, .25, 2.8, .28, .05, 0, 0, .82);
    bx(P, M.hazard, 25, 4.62, .25, 2.8, .28, .05, 0, 0, -.82);
    bx(P, M.red, 25, 6.32, .2, .42, .14, .14);
    glowSpriteIn(P, 0xff3524, 1.5, .65, 25, 6.32, .34);
    addSign(P, 'STAIRS\nSEALED', 'plateRed', 25, 4.72, .29, 2.0, 1.05, 0);
    addSign(P, 'STAIRS →', 'stencil', 29.4, 5.45, .12, 3.8, 1.0, 0);
    // hanging chains at the dead-end platforms (railings only — no flight down)
    for(const [cx, cz] of [[3.3, 14.45], [46.7, 12.45]]) bx(P, M.rail, cx, 2.65, cz, .07, 1.2, .07);

    /* ---------------- doors ---------------- */
    function makeDoor(px, pz, ry, w, h, style){
      const g = new THREE.Group();
      g.position.set(px, 0, pz); g.rotation.y = ry;
      P.add(g);
      const white = style === 'white';
      const frameMat = white ? M.white : M.steel;
      bx(g, frameMat, -(w / 2 + .14), h / 2 + .06, .1, .3, h + .12, .36);
      bx(g, frameMat, (w / 2 + .14), h / 2 + .06, .1, .3, h + .12, .36);
      bx(g, frameMat, 0, h + .17, .1, w + .6, .32, .4);
      if(white){
        bx(g, M.white, 0, h / 2 + .02, .06, w, h, .16);
        bx(g, M.whiteSoft, 0, h / 2 + .02, .15, w - .5, h - .5, .06);
        const portal = new THREE.Mesh(new THREE.PlaneGeometry(w - .42, h - .42), new THREE.MeshBasicMaterial({
          map: portalTex, transparent: true, opacity: .18, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide
        }));
        portal.position.set(0, h / 2 + .02, .19);
        g.add(portal);
        const halo = glowSpriteIn(g, 0xcfe2ff, 11, .16, 0, h * .52, .1);
        const lite = new THREE.PointLight(0xdfeaff, .7, 24, 2);
        lite.position.set(0, 2.8, 1.4);
        g.add(lite);
        // Darklight's seal: black-red vapour bars and a burning lock sigil that
        // stay across the white door until the player tears his locks off.
        const seal = new THREE.Group();
        seal.visible = false;
        g.add(seal);
        const shadeMat = new THREE.MeshBasicMaterial({color: 0x1a0305, transparent: true, opacity: .92, fog: false});
        const veinMat = new THREE.MeshBasicMaterial({color: 0xff3a2a, transparent: true, opacity: .86, blending: THREE.AdditiveBlending, depthWrite: false, fog: false});
        for(const [yy, rz, len, th] of [[1.15, .62, 4.6, .26], [2.35, -.58, 4.8, .3], [3.55, .48, 4.7, .24]]){
          const b1 = bx(seal, shadeMat, 0, yy, .46, len, th, .12); b1.rotation.z = rz;
          const b2 = bx(seal, veinMat, 0, yy, .52, len * .86, th * .34, .06); b2.rotation.z = rz;
        }
        for(const sx of [-.95, 0, .95]){
          bx(seal, shadeMat, sx, h / 2 + .02, .47, .2, h * .96, .1);
          bx(seal, veinMat, sx, h / 2 + .02, .53, .06, h * .9, .05);
        }
        const sig = new THREE.Mesh(new THREE.RingGeometry(.42, .56, 24), veinMat);
        sig.position.set(0, h * .5, .58);
        seal.add(sig);
        const sig2 = new THREE.Mesh(new THREE.RingGeometry(.2, .3, 6), shadeMat);
        sig2.position.set(0, h * .5, .6);
        seal.add(sig2);
        const sl = new THREE.PointLight(0xff3524, 0, 19, 2);
        sl.position.set(0, 2.6, 1.3);
        seal.add(sl);
        seal.userData = {mats: [veinMat, shadeMat], sig, sig2, light: sl};
        g.userData = {portal, halo, light: lite, seal};
        entryDoor = g; entrySeal = seal;
        return g;
      }
      bx(g, M.steel, 0, h / 2 + .02, .08, w, h, .16);
      bx(g, M.steelLight, 0, h / 2 + .02, .17, w - .34, h - .34, .06);
      bx(g, M.dark, 0, h / 2 + .02, .215, .06, h - .4, .03);
      bx(g, M.steel, -w / 4, h / 2 + .02, .21, w / 2 - .3, h / 1.9, .04);
      bx(g, M.steel, w / 4, h / 2 + .02, .21, w / 2 - .3, h / 1.9, .04);
      if(style === 'fire'){
        bx(g, M.dark, 0, h * .68, .24, w - .8, .62, .05);
        bx(g, M.whiteSoft, 0, h * .68, .27, w - 1.0, .42, .03);
      }
      // heavy seal bar + bolts
      bx(g, M.hazard, 0, h * .5, .29, w + .56, .32, .1);
      bx(g, M.steel, -(w / 2 + .3), h * .5, .3, .2, .42, .16);
      bx(g, M.steel, (w / 2 + .3), h * .5, .3, .2, .42, .16);
      // red lamp + plate
      bx(g, M.red, 0, h + .52, .22, .42, .16, .16);
      glowSpriteIn(g, 0xff3524, 1.8, .6, 0, h + .52, .4);
      const label = style === 'exit' ? 'EXIT\nSEALED' : 'FIRE EXIT';
      addSign(g, label, 'plateRed', 0, h + .98, .22, Math.min(w + 1.5, 3.9), .95, 0);
      // hazard threshold strip on the floor
      bx(g, M.hazard, 0, .025, .96, w + 1.9, .03, 1.0);
      bx(g, M.steelLight, 0, .045, .44, w + .7, .05, .3);
      return g;
    }
    // At the far end of the twenty hallways, a stairwell climbs up to the
    // ending room. The white door waits below that room now.
    {
      const sg = new THREE.Group();
      sg.position.set(HALL_END_X - .02, 0, HALL_END_Z);
      sg.rotation.y = Math.PI / 2;
      P.add(sg);
      const w = 3.0, h = 4.5;
      bx(sg, M.white, -(w / 2 + .14), h / 2 + .06, .1, .3, h + .12, .36);
      bx(sg, M.white, (w / 2 + .14), h / 2 + .06, .1, .3, h + .12, .36);
      bx(sg, M.white, 0, h + .17, .1, w + .6, .32, .4);
      bx(sg, M.dark, 0, h / 2 + .02, .05, w, h, .12);
      for(let i = 0; i < 6; i++){
        bx(sg, M.concreteLight, 0, .48 + i * .58, .18, 2.5 - i * .18, .2, .42);
        bx(sg, M.whiteSoft, 0, .58 + i * .58, .41, 2.3 - i * .18, .035, .05);
      }
      const portal = new THREE.Mesh(new THREE.PlaneGeometry(w - .35, h - .35), new THREE.MeshBasicMaterial({
        map: portalTex, transparent: true, opacity: .26, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide
      }));
      portal.position.set(0, h / 2 + .02, .16);
      sg.add(portal);
      glowSpriteIn(sg, 0xdfeaff, 8.5, .24, 0, h * .52, .1);
      addSign(sg, 'STAIRS\nUP', 'plateWhite', 0, 5.28, .12, 2.9, 1.0, 0);
    }
    makeDoor(25, ROOM_SIZE - .02, Math.PI, 3.6, 4.3, 'exit');
    makeDoor(.02, 29.0, Math.PI / 2, 2.0, 3.2, 'fire');
    makeDoor(ROOM_SIZE - .02, 37.0, -Math.PI / 2, 2.0, 3.2, 'fire');
    makeDoor(ROOM_SIZE - .02, 19.0, -Math.PI / 2, 2.0, 3.2, 'fire');

    /* ---------------- wall lettering, floor paint, pipes, props ---------------- */
    addSign(P, 'STAIRWELL 01', 'stencil', 13.6, 5.7, .1, 5.6, 1.35, 0);
    addSign(P, 'LEVEL B2', 'stencil', 39.0, 5.7, .1, 4.2, 1.0, 0);
    addSign(P, 'LANDING 1', 'stencil', .1, 5.6, 19.2, 4.6, 1.0, Math.PI / 2);
    addSign(P, 'AUTHORIZED PERSONNEL ONLY', 'stencil', ROOM_SIZE - .1, 5.6, 19.2, 8.0, 1.15, -Math.PI / 2);
    addSign(P, 'LANDING 2', 'stencil', ROOM_SIZE - .1, 5.4, 42.5, 4.2, 1.0, -Math.PI / 2);
    addSign(P, 'LEVEL B2', 'floor', 25, .03, 26.6, 4.6, 1.1, Math.PI, -Math.PI / 2);
    addSign(P, 'LANDING 2', 'floor', 25, .03, 31.0, 5.2, 1.2, Math.PI, -Math.PI / 2);

    // horizontal pipes near the ceiling (split around the white door on the west wall)
    cyl(P, M.pipe, 25, ROOM_H - .86, 49.5, .17, 45, 0, 0, Math.PI / 2);
    cyl(P, M.pipeRed, 25, ROOM_H - 1.18, 49.45, .1, 45, 0, 0, Math.PI / 2);
    cyl(P, M.pipe, .45, ROOM_H - .86, 17.6, .16, 32.6, Math.PI / 2, 0, 0);
    cyl(P, M.pipeRed, .46, ROOM_H - 1.18, 17.6, .1, 32.6, Math.PI / 2, 0, 0);
    cyl(P, M.pipe, .45, ROOM_H - .86, 44.25, .16, 9.5, Math.PI / 2, 0, 0);
    cyl(P, M.pipeRed, .46, ROOM_H - 1.18, 44.25, .1, 9.5, Math.PI / 2, 0, 0);
    cyl(P, M.pipe, 49.55, ROOM_H - .86, 25, .16, 46, Math.PI / 2, 0, 0);
    cyl(P, M.pipeRed, 49.54, ROOM_H - 1.18, 25, .1, 46, Math.PI / 2, 0, 0);
    for(const [px, pz] of [[1.1, 1.1], [48.9, 1.1], [1.1, 48.9], [48.9, 48.9]]){
      cyl(P, M.pipe, px, ROOM_H / 2, pz, .18, ROOM_H, 0, 0, 0);
      bx(P, M.steel, px, 1.2, pz, .34, .14, .34);
      bx(P, M.steel, px, ROOM_H - 1.0, pz, .34, .14, .34);
    }
    // valve wheel on the west wall pipe
    cyl(P, M.pipeRed, .72, ROOM_H - 1.5, 33.0, .5, .08, 0, 0, Math.PI / 2, unitTorus);
    // electrical cabinet + conduit on the north wall (right of the stair door)
    bx(P, M.steelLight, 34.5, 1.8, .22, 1.3, 1.9, .36);
    bx(P, M.steel, 34.5, 2.02, .42, 1.02, 1.1, .05);
    bx(P, M.hazard, 34.5, 3.02, .25, 1.34, .22, .38);
    addSign(P, 'HIGH\nVOLTAGE', 'plateYellow', 34.5, 2.05, .47, .86, .62, 0);
    cyl(P, M.pipe, 35.3, 4.7, .22, .12, 4.0, 0, 0, 0);
    // fire extinguisher near the west fire door
    cyl(P, M.pipeRed, 4.4, .95, 31.6, .3, 1.1, 0, 0, 0);
    bx(P, M.steel, 4.4, .38, 31.6, .5, .12, .5);
    bx(P, M.steel, 4.4, 1.55, 31.6, .16, .22, .16);
    // floor drain grate in the second room
    bx(P, M.dark, 25, .022, 37.5, 2.2, .025, 2.2);
    for(let i = -3; i <= 3; i++) bx(P, M.steelLight, 25 + i * .3, .04, 37.5, .08, .02, 2.0);
    // ceiling conduits
    cyl(P, M.pipe, 14, ROOM_H - .55, 11, .1, 26, 0, 0, Math.PI / 2);
    cyl(P, M.pipeRed, 36, ROOM_H - .55, 11, .08, 26, 0, 0, Math.PI / 2);
    cyl(P, M.pipe, 25, ROOM_H - .55, 34, .1, 34, 0, 0, Math.PI / 2);

    /* ---------------- twenty twisty hallways from the west doorway to the stairs ---------------- */
    // The doorway is cut into the west wall at HALL_Z. Each 4-way junction has
    // one real route and the other branches are false hallways ending at fake
    // white doors, so the player has to pick the real hallway.
    bx(P, M.concrete, -.6, (HALL_H + ROOM_H) / 2, HALL_Z, 1.2, ROOM_H - HALL_H, HALL_W);
    for(const dz of [-HALL_W / 2, HALL_W / 2]){
      bx(P, M.steel, .1, HALL_H / 2, HALL_Z + dz, .3, HALL_H, .3);
      bx(P, M.hazard, .16, .38, HALL_Z + dz, .4, .76, .4);
    }
    bx(P, M.steel, .1, HALL_H + .1, HALL_Z, .34, .26, HALL_W + .4);
    bx(P, M.hazard, .16, HALL_H - .14, HALL_Z, .12, .26, HALL_W - .2);
    addSign(P, 'WHITE DOOR\n' + HALL_COUNT + ' HALLWAYS', 'stencil', .02, 5.15, HALL_Z, 4.3, 1.35, Math.PI / 2);

    // Corridor shell from the union of real hallway + false-hallway rectangles.
    const CELL = .5;
    const allRects = HALL_RECTS.concat(HALL_STUB_RECTS);
    let hx0 = Infinity, hx1 = -Infinity, hz0 = Infinity, hz1 = -Infinity;
    for(const r of allRects){
      if(r.x0 < hx0) hx0 = r.x0;
      if(r.x1 > hx1) hx1 = r.x1;
      if(r.z0 < hz0) hz0 = r.z0;
      if(r.z1 > hz1) hz1 = r.z1;
    }
    const nx = Math.round((hx1 - hx0) / CELL), nz = Math.round((hz1 - hz0) / CELL);
    const occ = new Uint8Array(nx * nz);
    for(const r of allRects){
      const ix0 = Math.round((r.x0 - hx0) / CELL), ix1 = Math.round((r.x1 - hx0) / CELL);
      const iz0 = Math.round((r.z0 - hz0) / CELL), iz1 = Math.round((r.z1 - hz0) / CELL);
      for(let iz = iz0; iz < iz1; iz++) for(let ix = ix0; ix < ix1; ix++) occ[iz * nx + ix] = 1;
    }
    // Partition the occupied cells into non-overlapping rectangles for the floor and ceiling slabs.
    const parts = [];
    let activeRuns = new Map();
    for(let iz = 0; iz <= nz; iz++){
      const nextRuns = new Map();
      if(iz < nz){
        let ix = 0;
        while(ix < nx){
          if(!occ[iz * nx + ix]){ ix++; continue; }
          const a = ix;
          while(ix < nx && occ[iz * nx + ix]) ix++;
          const key = a + ':' + ix;
          const prev = activeRuns.get(key);
          nextRuns.set(key, prev || { ix0: a, ix1: ix, iz0: iz, iz1: iz + 1 });
        }
      }
      for(const [key, r] of activeRuns){
        if(!nextRuns.has(key)){ r.iz1 = iz; parts.push(r); }
      }
      activeRuns = nextRuns;
    }
    function emitSlab(r, mat, y, h){
      const x0 = hx0 + r.ix0 * CELL, x1 = hx0 + r.ix1 * CELL;
      const z0 = hz0 + r.iz0 * CELL, z1 = hz0 + r.iz1 * CELL;
      const w = x1 - x0, d = z1 - z0;
      if(w >= d){
        const n = Math.max(1, Math.ceil(w / 15)), cw = w / n;
        for(let k = 0; k < n; k++) bx(P, mat, x0 + cw * (k + .5), y, (z0 + z1) / 2, cw, h, d);
      }else{
        const n = Math.max(1, Math.ceil(d / 15)), cd = d / n;
        for(let k = 0; k < n; k++) bx(P, mat, (x0 + x1) / 2, y, z0 + cd * (k + .5), w, h, cd);
      }
    }
    for(const r of parts){
      emitSlab(r, M.floor, -.15, .3);
      emitSlab(r, M.concreteDark, HALL_H + .25, .5);
    }
    // Extract boundary walls (with hazard skirting + stringcourse) from the occupied cells.
    const edgeN = new Map(), edgeS = new Map(), edgeW = new Map(), edgeE = new Map();
    const pushEdge = (map, key, val) => {
      let a = map.get(key);
      if(!a){ a = []; map.set(key, a); }
      a.push(val);
    };
    for(let iz = 0; iz < nz; iz++){
      for(let ix = 0; ix < nx; ix++){
        if(!occ[iz * nx + ix]) continue;
        if(iz === 0 || !occ[(iz - 1) * nx + ix]) pushEdge(edgeN, iz, ix);
        if(iz === nz - 1 || !occ[(iz + 1) * nx + ix]) pushEdge(edgeS, iz + 1, ix);
        if(ix === 0 || !occ[iz * nx + ix - 1]) pushEdge(edgeW, ix, iz);
        if(ix === nx - 1 || !occ[iz * nx + ix + 1]){
          const bxC = hx0 + (ix + 1) * CELL;
          const czC = hz0 + (iz + .5) * CELL;
          const doorway = Math.abs(bxC) < .01 && czC > HALL_Z - HALL_W / 2 - .01 && czC < HALL_Z + HALL_W / 2 + .01;
          if(!doorway) pushEdge(edgeE, ix + 1, iz);
        }
      }
    }
    function emitWall(axis, boundary, s0, s1, outSign){
      const len = s1 - s0;
      const n = Math.max(1, Math.ceil(len / 15));
      const cl = len / n;
      for(let k = 0; k < n; k++){
        const a = s0 + cl * k, b = a + cl, mid = (a + b) / 2;
        if(axis === 'x'){
          bx(P, M.concrete, mid, HALL_H / 2, boundary + outSign * .3, cl, HALL_H, .6);
          bx(P, M.hazard, mid, .22, boundary - outSign * .025, cl, .34, .05);
          bx(P, M.concreteLight, mid, 2.95, boundary - outSign * .05, cl, .16, .1);
        }else{
          bx(P, M.concrete, boundary + outSign * .3, HALL_H / 2, mid, .6, HALL_H, cl);
          bx(P, M.hazard, boundary - outSign * .025, .22, mid, .05, .34, cl);
          bx(P, M.concreteLight, boundary - outSign * .05, 2.95, mid, .1, .16, cl);
        }
      }
    }
    function mergeEdges(map, axis, outSign){
      for(const [key, arr] of map){
        arr.sort((a, b) => a - b);
        const boundary = (axis === 'x' ? hz0 : hx0) + key * CELL;
        const origin = axis === 'x' ? hx0 : hz0;
        let st = arr[0], prev = arr[0];
        for(let i = 1; i <= arr.length; i++){
          const v = arr[i];
          if(i < arr.length && v === prev + 1){ prev = v; continue; }
          emitWall(axis, boundary, origin + st * CELL, origin + (prev + 1) * CELL, outSign);
          st = v; prev = v;
        }
      }
    }
    mergeEdges(edgeN, 'x', -1);
    mergeEdges(edgeS, 'x', +1);
    mergeEdges(edgeW, 'z', -1);
    mergeEdges(edgeE, 'z', +1);

    // False hallways: the wrong branches at every 4-way junction are fully
    // built hallways dressed like the real route, ending at fake white doors.
    function makeFakeWhiteDoor(px, pz, ry){
      const g = new THREE.Group();
      g.position.set(px, 0, pz); g.rotation.y = ry;
      P.add(g);
      const w = 2.9, h = 4.2;
      bx(g, M.white, -(w / 2 + .14), h / 2 + .06, .1, .3, h + .12, .36);
      bx(g, M.white, (w / 2 + .14), h / 2 + .06, .1, .3, h + .12, .36);
      bx(g, M.white, 0, h + .17, .1, w + .6, .32, .4);
      bx(g, M.white, 0, h / 2 + .02, .06, w, h, .16);
      bx(g, M.whiteSoft, 0, h / 2 + .02, .15, w - .5, h - .5, .06);
      const portal = new THREE.Mesh(new THREE.PlaneGeometry(w - .42, h - .42), new THREE.MeshBasicMaterial({
        map: portalTex, transparent: true, opacity: .26, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide
      }));
      portal.position.set(0, h / 2 + .02, .19);
      g.add(portal);
      const halo = glowSpriteIn(g, 0xcfe2ff, 6.2, .2, 0, h * .52, .1);
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 3.2), new THREE.MeshBasicMaterial({
        color: 0xcfe2ff, transparent: true, opacity: .16, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide
      }));
      gl.rotation.x = -Math.PI / 2; gl.position.set(0, .05, .8);
      g.add(gl);
      addSign(g, 'WHITE\nDOOR', 'plateWhite', 0, 5.15, .12, 2.9, .95, 0);
      // red seal revealed over the fake door when the trap springs
      const plate = new THREE.Group();
      plate.visible = false;
      g.add(plate);
      const sealDark = new THREE.MeshBasicMaterial({color: 0x1a0305, fog: false});
      const sealRed = new THREE.MeshBasicMaterial({color: 0xff2a1a, fog: false});
      const sealHot = new THREE.MeshBasicMaterial({color: 0xff7a52, transparent: true, opacity: .85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false});
      bx(plate, sealDark, 0, h / 2 + .02, .3, w + .4, h + .4, .08);
      bx(plate, sealRed, -w * .28, h / 2 + .02, .36, .14, h * .92, .05, 0, 0, .5);
      bx(plate, sealRed, w * .28, h / 2 + .02, .36, .14, h * .92, .05, 0, 0, -.5);
      bx(plate, sealRed, 0, h * .5, .37, w * .82, .16, .05);
      bx(plate, sealHot, 0, h * .5, .4, .09, h * .72, .04);
      bx(plate, sealHot, 0, h * .5, .4, w * .6, .07, .04);
      const sig = new THREE.Mesh(new THREE.RingGeometry(.42, .56, 24), sealRed);
      sig.position.set(0, h * .5, .42);
      plate.add(sig);
      glowSpriteIn(plate, 0xff2a1a, 4.6, .42, 0, h * .5, .46);
      g.userData = {portal, halo, glow: gl, plate};
      return g;
    }
    HALL_STUBS.forEach((st) => {
      const horiz = st.dx !== 0;
      const px = -st.dz, pz = st.dx;
      const at = (t, perp) => ({
        x: st.face.x + st.dx * t + px * (perp || 0),
        z: st.face.z + st.dz * t + pz * (perp || 0)
      });
      const obox = (mat, t, perp, y, along, h, thick) => {
        const c = at(t, perp);
        return horiz ? bx(P, mat, c.x, y, c.z, along, h, thick) : bx(P, mat, c.x, y, c.z, thick, h, along);
      };
      // fake white door on the end wall, facing back down the false hallway
      const ry = Math.atan2(-st.dx, -st.dz);
      st.door = makeFakeWhiteDoor(st.end.x + st.dx * .02, st.end.z + st.dz * .02, ry);
      // hallway dressing matching the real corridors
      for(const t of [3.5, 8.5, 13.5]) obox(M.concreteDark, t, 0, HALL_H - .16, .38, .36, HALL_W + .8);
      for(const t of [4.75, 9.75, 14.75]){
        for(const side of [-1, 1]) obox(M.steel, t, side * (HALL_W / 2 - .06), HALL_H / 2, .34, HALL_H, .14);
      }
      obox(M.hazard, 1.2, 0, HALL_H - .32, .1, .42, HALL_W - .3);
      obox(M.hazard, 1.2, 0, .025, .34, .03, HALL_W - .5);
      for(const t of [4.5, 12.5]){
        obox(M.steel, t, 0, HALL_H - .1, 1.6, .12, .5);
        obox(M.lamp, t, 0, HALL_H - .18, 1.34, .07, .34);
        for(const s of [-.42, 0, .42]) obox(M.steel, t + s, 0, HALL_H - .21, .04, .04, .38);
      }
      const sp = at(2.0, 0);
      addSign(P, 'WHITE DOOR', 'plateWhite', sp.x, HALL_H - .95, sp.z, 3.4, .85, ry);
      const side = st.joint % 2 === 0 ? 1 : -1;
      const dp = at(8.0, side * (HALL_W / 2 - .02));
      const wallRot = Math.atan2(-px * side, -pz * side);
      makeDoor(dp.x, dp.z, wallRot, 1.9, 3.1, 'fire');
    });

    // Darklight's junction seals: four PATH BLOCKED walls sealing every mouth
    // of each 4-way junction, hidden until the player enters the junction.
    {
      const shadeMat = new THREE.MeshBasicMaterial({color: 0x160305, transparent: true, opacity: .95, fog: false});
      const veinMat = new THREE.MeshBasicMaterial({color: 0xff3524, transparent: true, opacity: .88, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide});
      const dirs = [['N', 0, -1], ['E', 1, 0], ['S', 0, 1], ['W', -1, 0]];
      for(const jb of JUNCTION_BLOCK){
        const p = HALL_PTS[jb.joint];
        const g = new THREE.Group();
        g.visible = false;
        P.add(g);
        jb.group = g;
        jb.walls = [];
        for(const [dir, dx, dz] of dirs){
          const wg = new THREE.Group();
          const bx0 = p.x + dx * (HALL_W / 2), bz0 = p.z + dz * (HALL_W / 2);
          wg.position.set(bx0, 0, bz0);
          wg.rotation.y = Math.atan2(-dx, -dz);
          g.add(wg);
          // dark vapour panel filling the corridor mouth
          bx(wg, shadeMat, 0, HALL_H / 2, 0, HALL_W, HALL_H, .26);
          // burning veins across the barrier
          for(const [vy, rz, len, th] of [[1.25, .55, 4.5, .24], [2.5, -.5, 4.7, .28], [3.85, .46, 4.6, .22]]){
            const v1 = bx(wg, shadeMat, 0, vy, .18, len, th, .1); v1.rotation.z = rz;
            const v2 = bx(wg, veinMat, 0, vy, .23, len * .84, th * .32, .05); v2.rotation.z = rz;
          }
          for(const vx of [-1.1, 0, 1.1]){
            bx(wg, shadeMat, vx, HALL_H / 2, .2, .19, HALL_H * .94, .08);
            bx(wg, veinMat, vx, HALL_H / 2, .25, .055, HALL_H * .88, .04);
          }
          bx(wg, M.hazard, 0, .26, .16, HALL_W, .34, .04);
          addSign(wg, 'PATH\nBLOCKED', 'plateRed', 0, 2.95, .32, 3.0, 1.25, 0);
          glowSpriteIn(wg, 0xff3524, 5.0, .46, 0, 2.7, .36);
          jb.walls.push({group: wg, base: {x: bx0, z: bz0}, dir: {x: dx, z: dz}});
        }
      }
    }

    // Per-hallway decoration: ribs, beams, sign, lamps, stencils, fire doors, catwalk, cabinet.
    for(let i = 0; i < HALL_COUNT; i++){
      const g = HALL_SEGS[i];
      const horiz = g.dx !== 0;
      const px = -g.dz, pz = g.dx;
      const at = (t, perp) => ({ x: g.ax + g.dx * t + px * (perp || 0), z: g.az + g.dz * t + pz * (perp || 0) });
      const obox = (mat, t, perp, y, along, h, thick) => {
        const c = at(t, perp);
        return horiz ? bx(P, mat, c.x, y, c.z, along, h, thick) : bx(P, mat, c.x, y, c.z, thick, h, along);
      };
      const wallRot = side => Math.atan2(-px * side, -pz * side);
      for(const t of [2.5, 7.5, 12.5, 17.5, 22.5]) obox(M.concreteDark, t, 0, HALL_H - .16, .38, .36, HALL_W + .8);
      for(const t of [3.75, 8.75, 13.75, 18.75]){
        for(const side of [-1, 1]) obox(M.steel, t, side * (HALL_W / 2 - .06), HALL_H / 2, .34, HALL_H, .14);
      }
      for(const side of [-1, 1]) obox(M.steel, 1.2, side * (HALL_W / 2 - .12), HALL_H / 2, .26, HALL_H, .26);
      obox(M.hazard, 1.2, 0, HALL_H - .32, .1, .42, HALL_W - .3);
      obox(M.hazard, 1.2, 0, .025, .34, .03, HALL_W - .5);
      const sc = at(1.75, 0);
      const sry = Math.atan2(-g.dx, -g.dz);
      addSign(P, 'HALLWAY ' + String(i + 1).padStart(2, '0') + ' / ' + HALL_COUNT,
        i === HALL_COUNT - 1 ? 'plateWhite' : 'stencil', sc.x, HALL_H - .95, sc.z, 3.6, .9, sry);
      [4.5, 18.5].forEach((t, li) => {
        obox(M.steel, t, 0, HALL_H - .1, 1.6, .12, .5);
        obox(((i === 4 || i === 14) && li === 1) ? M.lampOff : M.lamp, t, 0, HALL_H - .18, 1.34, .07, .34);
        for(const s of [-.42, 0, .42]) obox(M.steel, t + s, 0, HALL_H - .21, .04, .04, .38);
      });
      {
        const side = i % 2 === 0 ? 1 : -1;
        const p = at(6.2, side * (HALL_W / 2 - .04));
        const label = i === 0 ? 'LEVEL B2' : (i === HALL_COUNT - 1 ? 'STAIRS UP' : ((i % 5 === 1) ? 'TURN AHEAD' : 'KEEP MOVING'));
        addSign(P, label, 'stencil', p.x, 5.02, p.z, 3.0, .66, wallRot(side));
      }
      {
        const side = i % 2 === 0 ? -1 : 1;
        const p = at(11.6, side * (HALL_W / 2 - .02));
        makeDoor(p.x, p.z, wallRot(side), 1.9, 3.1, 'fire');
      }
      if(i === 2 || i === 6 || i === 12 || i === 16){
        const perpC = HALL_W / 2 - .48;
        obox(M.steel, 7.5, perpC, 3.6, HALL_LEN - 1.2, .18, .85);
        obox(M.steelLight, 7.5, perpC - .40, 3.6, HALL_LEN - 1.2, .22, .1);
        const railPerp = perpC - .42;
        obox(M.rail, 7.5, railPerp, 4.64, HALL_LEN - 1.2, .08, .08);
        obox(M.rail, 7.5, railPerp, 4.16, HALL_LEN - 1.2, .055, .055);
        for(let j = 0; j <= 6; j++){
          const t = 7.5 - (HALL_LEN - 1.4) / 2 + j * (HALL_LEN - 1.4) / 6;
          obox(M.rail, t, railPerp, 4.14, .07, 1.04, .07);
        }
        for(const t of [3.5, 11.5]) obox(M.steel, t, perpC - .30, 1.8, .2, 3.6, .2);
      }
      if(i === 1 || i === 5 || i === 9 || i === 13 || i === 17){
        const side = -1;
        const p = at(4.0, side * (HALL_W / 2));
        const cg = new THREE.Group();
        cg.position.set(p.x, 0, p.z);
        cg.rotation.y = wallRot(side);
        P.add(cg);
        bx(cg, M.steelLight, 0, 1.9, .17, 1.0, 1.5, .3);
        bx(cg, M.steel, 0, 2.05, .33, .76, .88, .05);
        bx(cg, M.hazard, 0, 2.72, .17, 1.04, .18, .32);
        addSign(cg, 'HIGH\nVOLTAGE', 'plateYellow', 0, 2.05, .365, .7, .54, 0);
      }
    }

    // Wall-mounted bomb pickups.
    BOMB_SPOTS.forEach((spot, idx) => {
      const g = HALL_SEGS[spot.seg];
      const px = -g.dz, pz = g.dx;
      const cx = g.ax + g.dx * spot.t, cz = g.az + g.dz * spot.t;
      const side = spot.side;
      const wx = cx + px * side * (HALL_W / 2), wz = cz + pz * side * (HALL_W / 2);
      const nx = -px * side, nz = -pz * side;
      const bg = new THREE.Group();
      bg.position.set(wx, 0, wz);
      bg.rotation.y = Math.atan2(nx, nz);
      P.add(bg);
      bx(bg, M.steel, 0, 1.75, .04, 1.15, 1.55, .08);
      bx(bg, M.hazard, 0, 1.12, .09, 1.2, .16, .04);
      bx(bg, M.hazard, 0, 2.38, .09, 1.2, .16, .04);
      for(const ox of [-.28, 0, .28]){
        cyl(bg, M.bombRed, ox, 1.75, .25, .23, .95, 0, 0, 0);
        cyl(bg, M.bombDark, ox, 2.24, .25, .27, .08, 0, 0, 0);
        cyl(bg, M.bombDark, ox, 1.26, .25, .27, .08, 0, 0, 0);
        bx(bg, M.bombYellow, ox, 1.75, .25, .24, .14, .24);
      }
      bx(bg, M.bombDark, 0, 2.37, .25, .72, .12, .14);
      bx(bg, M.red, 0, 2.37, .33, .12, .08, .06);
      const glow = glowSpriteIn(bg, 0xffb43a, 2.3, .42, 0, 1.75, .34);
      addSign(bg, 'BOMBS', 'plateYellow', 0, 2.98, .1, 1.35, .62, 0);
      bombPickups.push({ group: bg, glow: glow, x: wx, z: wz, nx: nx, nz: nz, taken: false, spot: spot });
    });

    // a few warm pools so the twisting corridor reads in the dark
    for(let k = 0; k < 10; k++){
      const ls = (k + .5) * PATH_LEN / 10;
      const lp = pathPointAt(ls);
      const l = new THREE.PointLight(0xffdcae, k % 2 ? 1.45 : 1.35, 19, 1.8);
      l.position.set(lp.x, HALL_H - 1.0, lp.z);
      P.add(l);
    }
    buildBarrier(P, M);
    // hidden until the finale uses it
    P.visible = false;
  }

  /* Darklight's blockage halfway down the hallways. Brightlight blows it open. */
  function buildBarrier(P, M){
    if(barrierGroup) return;
    barrierGroup = new THREE.Group();
    barrierGroup.position.set(BARRIER_X, 0, BARRIER_Z);
    P.add(barrierGroup);
    const shadeMat = new THREE.MeshBasicMaterial({color: 0x160305, transparent: true, opacity: .95, fog: true});
    const veinMat = new THREE.MeshBasicMaterial({color: 0xff3524, transparent: true, opacity: .86, blending: THREE.AdditiveBlending, depthWrite: false, fog: true});
    const sealG = new THREE.Group();
    barrierGroup.add(sealG);
    barrierSealMeshes.push(bx(sealG, shadeMat, 0, 2.55, 0, .26, 5.1, HALL_W - .2));
    for(let i = 0; i < 6; i++){
      const z = -2.0 + i * .8;
      const v = bx(sealG, veinMat, .16, 1.5 + (i % 3) * 1.25, z, .08, .16, 1.1);
      v.rotation.x = i % 2 ? .5 : -.55;
      barrierSealMeshes.push(v);
    }
    const pieceMats = [M.concrete, M.concreteLight, M.steel, M.hazard];
    const specs = [
      [0, 1.25, -1.55, 1.1, 1.9, 1.6, .35], [0, 2.25, .95, 1.25, 1.5, 2.0, -.4],
      [0, .7, .1, 1.0, 1.1, 1.8, .2], [0, 3.4, -1.7, 1.5, .8, 2.1, .6],
      [0, 4.15, 1.2, 1.3, .9, 1.7, -.25], [0, .55, 1.85, .95, .9, 1.4, .12],
      [0, 2.85, 1.95, 1.3, .75, 1.3, -.55]
    ];
    specs.forEach((s, idx) => {
      const mesh = bx(barrierGroup, pieceMats[idx % pieceMats.length], s[0], s[1], s[2], s[3], s[4], s[5]);
      mesh.rotation.z = s[6];
      mesh.userData = {
        hx: mesh.position.x, hy: mesh.position.y, hz: mesh.position.z,
        hrx: mesh.rotation.x, hry: mesh.rotation.y, hrz: mesh.rotation.z,
        vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, launched: false
      };
      barrierPieces.push(mesh);
    });
    barrierSealMeshes.push(addSign(barrierGroup, 'PATH\nBLOCKED', 'plateRed', .24, 2.95, 0, 2.6, 1.25, Math.PI / 2));
    barrierSealMeshes.push(glowSpriteIn(barrierGroup, 0xff3524, 5.5, .55, .1, 2.7, 0));
    barrierLight = new THREE.PointLight(0xff3a26, 1.8, 14, 2);
    barrierLight.position.set(1.2, 2.6, 0);
    barrierGroup.add(barrierLight);
    resetBarrier();
  }

  /* All-white room with nothing in it but the player. */
  function buildWhiteRoom(){
    if(whiteBuilt) return;
    whiteBuilt = true;
    whiteRoom = new THREE.Group();
    whiteRoom.visible = false;
    scene.add(whiteRoom);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshBasicMaterial({color: 0xffffff, fog: false}));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    whiteRoom.add(floor);
    const shadowTex = canvasTex(128, 128, (x, n) => {
      const g = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
      g.addColorStop(0, 'rgba(0,0,0,.34)');
      g.addColorStop(.55, 'rgba(0,0,0,.12)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, n, n);
    });
    whiteBlob = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), new THREE.MeshBasicMaterial({map: shadowTex, transparent: true, opacity: .6, depthWrite: false, fog: false}));
    whiteBlob.rotation.x = -Math.PI / 2;
    whiteBlob.position.y = .012;
    whiteRoom.add(whiteBlob);
  }

  /* --------------- ending staircase, big room and 20-bomb finale --------------- */
  function makeArenaBombMesh(){
    if(!bombProjMats) ensureBombFx();
    const mesh = new THREE.Group();
    mk(unitIco, bombProjMats.red, 0, 0, 0, .36, .36, .36, mesh);
    mk(unitSph, bombProjMats.dark, 0, 0, 0, .12, .12, .12, mesh);
    const band = mk(unitTorus, bombProjMats.yellow, 0, 0, 0, .44, .44, .44, mesh);
    band.rotation.x = Math.PI / 2;
    const glow = makeGlowSprite(0xffb43a, 1.5, .58);
    mesh.add(glow);
    return mesh;
  }

  function buildArena(){
    if(arenaRoom.children.length) return;
    ensureRoomTextures();
    const AM = {
      floor: new THREE.MeshLambertMaterial({map: floorTex, color: 0x8e9694}),
      step: new THREE.MeshLambertMaterial({color: 0x596063}),
      concrete: new THREE.MeshLambertMaterial({map: wallTex, color: 0x8d9492}),
      concreteDark: new THREE.MeshLambertMaterial({color: 0x222729}),
      concreteLight: new THREE.MeshLambertMaterial({color: 0x747c7f}),
      steel: new THREE.MeshLambertMaterial({color: 0x1b2226}),
      steelLight: new THREE.MeshLambertMaterial({color: 0x445057}),
      rail: new THREE.MeshLambertMaterial({color: 0x7b858b}),
      hazard: new THREE.MeshLambertMaterial({map: hazardTex}),
      lamp: new THREE.MeshBasicMaterial({color: 0xffe2ad, fog: false}),
      red: new THREE.MeshBasicMaterial({color: 0xff3524, fog: false}),
      dark: new THREE.MeshBasicMaterial({color: 0x0a0d10, fog: false}),
      white: new THREE.MeshBasicMaterial({color: 0xe9f0ff, fog: false}),
      whiteSoft: new THREE.MeshBasicMaterial({color: 0xb4c6e6, fog: false})
    };
    const ab = (mat, lx, y, lz, w, h, d, rx, ry, rz) =>
      bx(arenaRoom, mat, ARENA_OX + lx, y, ARENA_OZ + lz, w, h, d, rx, ry, rz);

    // entry landing and the stairs going UP into the big room
    ab(AM.floor, 0, -.15, -21.5, 8.6, .3, 7.2);
    const STEPS = 20;
    for(let i = 0; i < STEPS; i++){
      const top = ARENA_FLOOR_Y * (i + 1) / STEPS;
      const lz = -18 + (i + .5) * (8 / STEPS);
      ab(AM.step, 0, top / 2, lz, 6, top, 8 / STEPS + .025);
      ab(AM.steelLight, 0, top - .03, lz - (8 / STEPS) / 2 - .01, 5.7, .06, .07);
    }
    for(const side of [-1, 1]){
      for(let i = 0; i <= 4; i++){
        const zz = -18 + i * 2;
        const base = ARENA_FLOOR_Y * (i / 4);
        ab(AM.steel, side * 3.08, base + .55, zz, .09, 1.1, .09);
        ab(AM.rail, side * 3.08, base + 1.12, zz, .11, .09, .11);
      }
      ab(AM.rail, side * 3.08, ARENA_FLOOR_Y * .5 + 1.08, -14, .1, .1, 9.0, -Math.atan2(ARENA_FLOOR_Y, 8), 0, 0);
      ab(AM.rail, side * 3.08, ARENA_FLOOR_Y * .5 + .55, -14, .07, .07, 9.0, -Math.atan2(ARENA_FLOOR_Y, 8), 0, 0);
    }
    // stairwell enclosure around the entry flight
    for(const side of [-1, 1]){
      ab(AM.concrete, side * 4.3, 6, -17.75, .6, 12, 15.5);
      for(const zz of [-23, -19.5, -16, -12.5]) ab(AM.steel, side * 3.98, 4.5, zz, .18, 9, .34);
    }
    ab(AM.concrete, 0, 5, -25.6, 9.2, 10, .6);
    ab(AM.concreteDark, 0, 10.2, -17.75, 9.2, .4, 15.5);
    for(const zz of [-22, -17, -12]) ab(AM.lamp, 0, 9.9, zz, 1.4, .08, .32);
    ab(AM.hazard, 0, ARENA_FLOOR_Y - .12, -10.62, 6.2, .34, .3);

    // big ending room (24 wide x 24 long x 12 high), raised 4m
    ab(AM.floor, 0, ARENA_FLOOR_Y - .15, 2, 24, .3, 24);
    ab(AM.concreteDark, 0, 16.25, 2, 25.2, .5, 25.2);
    for(const [lx, lz, w, d] of [[-7.5, -10, 9, .6], [7.5, -10, 9, .6], [-7.5, 14, 9, .6], [7.5, 14, 9, .6]]){
      ab(AM.concrete, lx, 10, lz, w, 12, d);
    }
    ab(AM.concrete, -12, 10, 2, .6, 12, 24.6);
    ab(AM.concrete, 12, 10, 2, .6, 12, 24.6);
    // hazard skirting, steel ribs and ceiling beams
    for(const lx of [-10, -5, 5, 10]){
      ab(AM.steel, lx, 10, -9.67, .28, 12, .18);
      ab(AM.steel, lx, 10, 13.67, .28, 12, .18);
      ab(AM.concreteDark, lx, 15.72, 2, .34, .42, 23.2);
    }
    for(const lz of [-6, 2, 10]) ab(AM.concreteDark, 0, 15.72, lz, 23.4, .42, .38);
    ab(AM.hazard, 0, ARENA_FLOOR_Y + .2, -9.72, 18, .34, .06);
    ab(AM.hazard, 0, ARENA_FLOOR_Y + .2, 13.72, 18, .34, .06);
    ab(AM.hazard, -11.72, ARENA_FLOOR_Y + .2, 2, .06, .34, 23.4);
    ab(AM.hazard, 11.72, ARENA_FLOOR_Y + .2, 2, .06, .34, 23.4);
    addSign(arenaRoom, 'THE FINAL ROOM', 'stencil', ARENA_OX, 13.2, ARENA_OZ - 9.67, 8.4, 1.5, 0);
    addSign(arenaRoom, 'NO ESCAPE', 'plateRed', ARENA_OX, 13.2, ARENA_OZ + 13.67, 6.2, 1.45, Math.PI);
    addSign(arenaRoom, 'STAIRS DOWN', 'stencil', ARENA_OX - 11.69, 6.1, ARENA_OZ - 3.5, 4.6, 1.0, Math.PI / 2);
    addSign(arenaRoom, 'STAIRS UP', 'stencil', ARENA_OX - 11.69, 6.1, ARENA_OZ + 8.5, 4.4, 1.0, Math.PI / 2);

    // bomb rack: 20 bombs in two rows of ten
    ab(AM.steel, 0, ARENA_FLOOR_Y + .23, -.4, 14.2, .46, 3.0);
    ab(AM.hazard, 0, ARENA_FLOOR_Y + .47, -.4, 14.2, .09, .34);
    ab(AM.hazard, 0, ARENA_FLOOR_Y + .47, -.4, 14.2, .09, .34);
    for(const lx of [-6.9, 6.9]) ab(AM.steelLight, lx, ARENA_FLOOR_Y + .75, -.4, .26, 1.5, 3.0);
    arenaBombPickups = [];
    for(let i = 0; i < ARENA_BOMB_COUNT; i++){
      const col = i % 10, row = Math.floor(i / 10);
      const lx = -6.3 + col * 1.4;
      const lz = -1.0 + row * 1.25;
      const ly = ARENA_FLOOR_Y + 1.05 + row * .1;
      const g = makeArenaBombMesh();
      g.position.set(ARENA_OX + lx, ly, ARENA_OZ + lz);
      g.visible = false;
      g.scale.setScalar(.001);
      arenaRoom.add(g);
      arenaBombPickups.push({ group: g, bx: ARENA_OX + lx, by: ly, bz: ARENA_OZ + lz, phase: i * .63, taken: false });
    }

    // stairs going DOWN from the big room to the white-door landing
    for(let i = 0; i < STEPS; i++){
      const top = ARENA_FLOOR_Y * (STEPS - i) / STEPS;
      const lz = 14 + (i + .5) * (8 / STEPS);
      ab(AM.step, 0, top / 2, lz, 6, top, 8 / STEPS + .025);
      ab(AM.steelLight, 0, top - .03, lz - (8 / STEPS) / 2 - .01, 5.7, .06, .07);
    }
    for(const side of [-1, 1]){
      for(let i = 0; i <= 4; i++){
        const zz = 22 - i * 2;
        const base = ARENA_FLOOR_Y * (i / 4);
        ab(AM.steel, side * 3.08, base + .55, zz, .09, 1.1, .09);
        ab(AM.rail, side * 3.08, base + 1.12, zz, .11, .09, .11);
      }
      ab(AM.rail, side * 3.08, ARENA_FLOOR_Y * .5 + 1.08, 18, .1, .1, 9.0, Math.atan2(ARENA_FLOOR_Y, 8), 0, 0);
      ab(AM.rail, side * 3.08, ARENA_FLOOR_Y * .5 + .55, 18, .07, .07, 9.0, Math.atan2(ARENA_FLOOR_Y, 8), 0, 0);
    }
    ab(AM.floor, 0, -.15, 25.5, 8.6, .3, 7.2);
    for(const side of [-1, 1]){
      ab(AM.concrete, side * 4.3, 5, 21.65, .6, 10, 15.3);
      for(const zz of [15.5, 19, 22.5, 26]) ab(AM.steel, side * 3.98, 4.2, zz, .18, 8.4, .34);
    }
    ab(AM.concreteDark, 0, 10.2, 21.65, 9.2, .4, 15.3);
    ab(AM.concrete, 0, 5, 29.35, 9.2, 10, .6);
    for(const zz of [16, 20, 24, 27.5]) ab(AM.lamp, 0, 9.9, zz, 1.4, .08, .32);
    ab(AM.hazard, 0, .2, 22.1, 6.2, .34, .3);

    // white door at the bottom of the stairs
    const wdg = new THREE.Group();
    wdg.position.set(ARENA_OX, 0, ARENA_OZ + 29);
    wdg.rotation.y = Math.PI;
    arenaRoom.add(wdg);
    const ww = 3.4, wh = 4.5;
    bx(wdg, AM.white, -(ww / 2 + .16), wh / 2 + .07, .12, .34, wh + .14, .4);
    bx(wdg, AM.white, (ww / 2 + .16), wh / 2 + .07, .12, .34, wh + .14, .4);
    bx(wdg, AM.white, 0, wh + .2, .12, ww + .7, .34, .42);
    bx(wdg, AM.dark, 0, wh / 2 + .02, .05, ww, wh, .14);
    bx(wdg, AM.whiteSoft, 0, wh / 2 + .02, .15, ww - .55, wh - .5, .06);
    const wportal = new THREE.Mesh(new THREE.PlaneGeometry(ww - .5, wh - .5), new THREE.MeshBasicMaterial({
      map: portalTex, transparent: true, opacity: .2, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide
    }));
    wportal.position.set(0, wh / 2 + .02, .2);
    wdg.add(wportal);
    const whalo = glowSpriteIn(wdg, 0xcfe2ff, 9.5, .18, 0, wh * .52, .1);
    const wlite = new THREE.PointLight(0xdfeaff, .6, 22, 2);
    wlite.position.set(0, 2.8, 1.5);
    wdg.add(wlite);
    addSign(wdg, 'WHITE\nDOOR', 'plateWhite', 0, 5.45, .14, 3.1, .98, 0);
    const wseal = new THREE.Group();
    wdg.add(wseal);
    const wsShade = new THREE.MeshBasicMaterial({color: 0x1a0305, transparent: true, opacity: .9, fog: false});
    const wsVein = new THREE.MeshBasicMaterial({color: 0xff3a2a, transparent: true, opacity: .88, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide});
    for(const [yy, rz, len, th] of [[1.1, .62, 4.3, .26], [2.3, -.58, 4.5, .3], [3.5, .48, 4.4, .24]]){
      const b1 = bx(wseal, wsShade, 0, yy, .27, len, th, .12); b1.rotation.z = rz;
      const b2 = bx(wseal, wsVein, 0, yy, .33, len * .86, th * .34, .06); b2.rotation.z = rz;
    }
    for(const sx of [-.95, 0, .95]){
      bx(wseal, wsShade, sx, wh / 2 + .02, .28, .2, wh * .94, .1);
      bx(wseal, wsVein, sx, wh / 2 + .02, .34, .06, wh * .88, .05);
    }
    glowSpriteIn(wseal, 0xff2a1a, 4.2, .38, 0, wh * .5, .38);
    arenaWhiteDoor = {group: wdg, portal: wportal, halo: whalo, light: wlite, seal: wseal, sealMats: [wsShade, wsVein]};

    // arena lighting
    for(const [lx, ly, lz, color, inten, dist] of [
      [0, 14.4, 1.5, 0xffe2ad, 2.0, 32],
      [-6, 12.5, 8, 0xffc79a, 1.4, 24],
      [0, 7.0, -21.5, 0xffdcae, 1.25, 18],
      [0, 7.4, 25.0, 0xcfe2ff, 1.2, 18]
    ]){
      const l = new THREE.PointLight(color, inten, dist, 1.7);
      l.position.set(ARENA_OX + lx, ly, ARENA_OZ + lz);
      arenaRoom.add(l);
    }
  }

  function arenaFloorAt(x, z){
    const lz = z - ARENA_OZ;
    if(lz <= -18) return 0;
    if(lz < -10) return ARENA_FLOOR_Y * clamp((lz + 18) / 8, 0, 1);
    if(lz <= 14) return ARENA_FLOOR_Y;
    if(lz < 22) return ARENA_FLOOR_Y * (1 - clamp((lz - 14) / 8, 0, 1));
    return 0;
  }
  function arenaCanStand(x, z){
    const lx = x - ARENA_OX, lz = z - ARENA_OZ, r = .38;
    const inR = (x0, x1, z0, z1) => lx >= x0 + r && lx <= x1 - r && lz >= z0 + r && lz <= z1 - r;
    return inR(-4, 4, -25, -17.5) ||
      inR(-3, 3, -18.5, -8.5) ||
      inR(-11.7, 11.7, -9.7, 13.7) ||
      inR(-3, 3, 12.5, 22.8) ||
      inR(-4, 4, 21.8, 28.7);
  }
  function clearArenaShots(){
    for(const s of arenaShots){ if(s.mesh && s.mesh.parent) s.mesh.parent.remove(s.mesh); }
    arenaShots.length = 0;
  }
  function resetArenaState(){
    arenaPhase = 'climb'; arenaT = 0; arenaNearBomb = false; arenaBombShowT = 0;
    arenaBombsTaken = false; arenaThrown = 0; arenaHits = 0; arenaDarklightGone = false;
    arenaDissipateT = 0; arenaDoorOpenK = 0;
    clearArenaShots();
    for(const b of arenaBombPickups){
      b.taken = false;
      if(b.group){ b.group.visible = false; b.group.scale.setScalar(.001); }
    }
    if(arenaWhiteDoor){
      if(arenaWhiteDoor.seal) arenaWhiteDoor.seal.visible = true;
      if(arenaWhiteDoor.portal) arenaWhiteDoor.portal.material.opacity = .2;
      if(arenaWhiteDoor.halo) arenaWhiteDoor.halo.material.opacity = .18;
      if(arenaWhiteDoor.light) arenaWhiteDoor.light.intensity = .6;
    }
  }

  function enterArena(){
    if(stage !== 'run') return;
    stage = 'arena'; T = 0; arenaT = 0;
    moving = false; lockHeld = false;
    clearBombShots(); resetJunctionBlocks(); resetBombs(); resetArenaState();
    if(lockGroup) lockGroup.visible = false;
    if(entrySeal) entrySeal.visible = false;
    if(darkRoot) darkRoot.visible = false;
    if(brightRoot) brightRoot.visible = false;
    if(fxRoom) fxRoom.visible = false;
    if(whiteRoom) whiteRoom.visible = false;
    arenaRoom.visible = true;
    for(const r of rings){ r.life = 0; r.mesh.visible = false; }
    for(const s of sparks){ s.life = 0; s.mesh.visible = false; }
    player.x = ARENA_OX; player.y = ARENA_OZ - 22.0; player.yaw = Math.PI / 2; player.pitch = 0;
    player.level = 0; player.floorH = 0; player.vy = 0;
    hidden = null; crouching = false; moving = false;
    for(const k in keys) keys[k] = false;
    flashVal = 0; tintVal = 0; shakeVal = 0;
    clearCap();
    cap('', 'CLIMB THE STAIRS', 'sys', 1.8, 0);
    setPrompt('CLIMB THE STAIRS');
    updateDom();
  }

  function startArenaStandoff(){
    arenaPhase = 'standoff'; arenaBombShowT = 0; arenaNearBomb = false;
    pulse(.4, 255, 185, 80, .34, .48);
    spawnRing({x: ARENA_OX, y: ARENA_FLOOR_Y + .08, z: ARENA_OZ - .4}, 0xffc24a, .8, 9.5, .75, false, .92);
    spawnRing({x: ARENA_OX, y: ARENA_FLOOR_Y + .08, z: ARENA_OZ + ARENA_DARK_Z}, 0xff2a24, .8, 8.5, .7, false, .9);
    spawnSparks({x: ARENA_OX, y: ARENA_FLOOR_Y + 1.2, z: ARENA_OZ - .4}, 24, 0xffcf5a, 5.2, 2.4, .2);
    spawnSparks({x: ARENA_OX, y: ARENA_FLOOR_Y + 1.6, z: ARENA_OZ + ARENA_DARK_Z}, 20, 0xff5a3a, 4.8, 1.8, .2);
    sfxBoom(.85); sfxWhoosh(); sfxChime();
    cap('', '20 BOMBS APPEAR — TAKE THEM ALL', 'sys', 2.1, 0);
    for(const b of arenaBombPickups){
      b.taken = false;
      if(b.group){ b.group.visible = true; b.group.scale.setScalar(.001); }
    }
    updateDom();
  }

  function collectArenaBombs(){
    if(stage !== 'arena' || arenaPhase !== 'standoff' || !arenaNearBomb) return false;
    arenaBombsTaken = true; arenaPhase = 'armed'; arenaNearBomb = false; bombsHeld = ARENA_BOMB_COUNT;
    for(const b of arenaBombPickups){
      b.taken = true;
      if(b.group) b.group.visible = false;
    }
    sfxChime(); sfxWhoosh();
    cap('', '20 BOMBS TAKEN — THROW THEM ALL AT ONCE', 'sys', 2.0, 0);
    updateDom();
    return true;
  }

  function throwArenaBombs(){
    if(stage !== 'arena' || arenaPhase !== 'armed' || bombsHeld < ARENA_BOMB_COUNT) return false;
    bombsHeld = 0; arenaPhase = 'throwing'; arenaThrown = ARENA_BOMB_COUNT; arenaHits = 0;
    const tx = ARENA_OX, ty = ARENA_FLOOR_Y + 1.38, tz = ARENA_OZ + ARENA_DARK_Z;
    for(let i = 0; i < ARENA_BOMB_COUNT; i++){
      const mesh = makeArenaBombMesh();
      arenaRoom.add(mesh);
      const a = (i / ARENA_BOMB_COUNT) * Math.PI * 2;
      const rad = .55 + (i % 4) * .22;
      const sx = player.x + Math.cos(a) * rad;
      const sy = (player.floorH || 0) + 1.35 + Math.sin(a * 2) * .14;
      const sz = player.y + Math.sin(a) * rad;
      mesh.position.set(sx, sy, sz);
      arenaShots.push({
        mesh: mesh, sx: sx, sy: sy, sz: sz,
        tx: tx + ((i % 5) - 2) * .22,
        ty: ty + (((i % 4) - 1.5)) * .16,
        tz: tz + (Math.floor(i / 5) - 1.5) * .22,
        age: 0, delay: (i % 5) * .012, dur: .42 + (i % 4) * .05,
        arc: 1.15 + (i % 3) * .35, hit: false
      });
    }
    cap('', 'THROW ALL 20 BOMBS AT ONCE', 'sys', 1.1, 0);
    sfxWhoosh();
    updateDom();
    return true;
  }

  function startArenaDissipate(){
    arenaPhase = 'dissipate'; arenaDissipateT = 0; arenaDarklightGone = false;
    const cx = ARENA_OX, cy = ARENA_FLOOR_Y + 1.4, cz = ARENA_OZ + ARENA_DARK_Z;
    pulse(.85, 255, 190, 80, .55, 1.0);
    spawnRing({x: cx, y: ARENA_FLOOR_Y + .1, z: cz}, 0xffffff, .8, 12.5, .78, false, 1);
    spawnRing({x: cx, y: ARENA_FLOOR_Y + .1, z: cz}, 0xffc24a, .7, 9.5, .66, false, .95);
    spawnSparks({x: cx, y: cy, z: cz}, 42, 0xffcf5a, 8, 3.0, .28);
    spawnSparks({x: cx, y: cy, z: cz}, 28, 0xff5a2a, 6.5, 2.4, .24);
    sfxBoom(1); sfxZap(1); sfxWhoosh();
    cap('DARKLIGHT', 'NO — NOT LIKE THIS...', 'dark', 1.4, 0);
  }

  function updateArenaShots(dt){
    if(arenaPhase !== 'throwing') return;
    for(const s of arenaShots){
      if(s.hit) continue;
      s.age += dt;
      const t = clamp((s.age - s.delay) / s.dur, 0, 1);
      const p = ease(t);
      const x = s.sx + (s.tx - s.sx) * p;
      const y = s.sy + (s.ty - s.sy) * p + Math.sin(p * Math.PI) * s.arc;
      const z = s.sz + (s.tz - s.sz) * p;
      s.mesh.position.set(x, y, z);
      s.mesh.rotation.x += dt * 14; s.mesh.rotation.y += dt * 17;
      if(t >= 1){
        s.hit = true;
        if(s.mesh.parent) s.mesh.parent.remove(s.mesh);
        arenaHits++;
        spawnRing({x: s.tx, y: ARENA_FLOOR_Y + .12, z: s.tz}, 0xffc24a, .35, 2.4, .22, false, .9);
        spawnSparks({x: s.tx, y: s.ty, z: s.tz}, 2, 0xffcf5a, 3.2, 1.0, .16);
        pulse(.15, 255, 180, 70, .22, .22);
        if(arenaHits % 4 === 0 || arenaHits === ARENA_BOMB_COUNT) sfxBoom(.42);
        if(arenaHits >= ARENA_BOMB_COUNT && arenaPhase === 'throwing') startArenaDissipate();
      }
    }
  }

  function updateArenaWhiteDoor(dt){
    if(!arenaWhiteDoor) return;
    const open = arenaDarklightGone;
    arenaDoorOpenK += ((open ? 1 : 0) - arenaDoorOpenK) * Math.min(1, dt * 5);
    const pk = arenaDoorOpenK;
    const pulseK = .5 + .5 * Math.sin(totalT * 5.2);
    if(arenaWhiteDoor.portal) arenaWhiteDoor.portal.material.opacity = .2 + .76 * pk * (.88 + .12 * pulseK);
    if(arenaWhiteDoor.halo) arenaWhiteDoor.halo.material.opacity = .18 + .7 * pk * (.85 + .15 * pulseK);
    if(arenaWhiteDoor.light) arenaWhiteDoor.light.intensity = .6 + 4.0 * pk * (.85 + .15 * pulseK);
    if(arenaWhiteDoor.seal){
      arenaWhiteDoor.seal.visible = !open;
      if(arenaWhiteDoor.seal.visible && arenaWhiteDoor.sealMats){
        arenaWhiteDoor.sealMats[0].opacity = .8 + .12 * pulseK;
        arenaWhiteDoor.sealMats[1].opacity = .66 + .26 * pulseK;
      }
    }
  }

  function updateArena(dt){
    arenaT += dt;
    const lx = player.x - ARENA_OX, lz = player.y - ARENA_OZ;
    if(arenaPhase === 'climb'){
      if(darkRoot) darkRoot.visible = false;
      if(lz >= -8.8) startArenaStandoff();
      else setPrompt('CLIMB THE STAIRS');
    }
    if(arenaPhase === 'standoff' || arenaPhase === 'armed'){
      arenaBombShowT += dt;
      const showK = ease(clamp(arenaBombShowT / .7, 0, 1));
      if(!arenaBombsTaken){
        for(const b of arenaBombPickups){
          if(!b.group) continue;
          b.group.visible = true;
          b.group.position.set(b.bx, b.by + Math.sin(totalT * 3 + b.phase) * .06, b.bz);
          b.group.scale.setScalar(Math.max(.001, showK * (1 + .06 * Math.sin(totalT * 7 + b.phase))));
        }
      }
      if(darkRoot){
        const dx = ARENA_OX + Math.sin(totalT * .7) * .55;
        const dz = ARENA_OZ + ARENA_DARK_Z;
        const dy = ARENA_FLOOR_Y + .34 + Math.sin(totalT * 2.4) * .08;
        darkRoot.visible = true;
        darkRoot.position.set(dx, dy, dz);
        darkRoot.scale.setScalar(ROOM_SC * 1.06 * (1 + .04 * Math.sin(totalT * 4)));
        darkRoot.rotation.set(0, lookYaw(dx, dz, player.x, player.y, 0), Math.sin(totalT * 7) * .03);
        const taunt = .5 + .5 * Math.sin(totalT * 3.2);
        poseActor(darkRoot, {
          armLx: -.55 - .35 * taunt, armRx: -.55 - .35 * taunt, armLz: -1.15, armRz: 1.15,
          headX: .08, aura: .26 + .08 * taunt, wingOp: .78 + .08 * taunt,
          light: 6.0 + 1.8 * taunt + .7 * Math.sin(totalT * 8)
        });
      }
      const dRack = Math.hypot(player.x - ARENA_OX, player.y - (ARENA_OZ - .4));
      arenaNearBomb = arenaPhase === 'standoff' && !arenaBombsTaken && dRack < 4.6;
      if(arenaPhase === 'standoff'){
        setPrompt(arenaNearBomb ? '[E] TAKE ALL 20 BOMBS' : '20 BOMBS — WALK TO THE RACK');
      }else{
        setPrompt('E / LEFT CLICK — THROW ALL 20 BOMBS AT ONCE');
      }
    }else if(arenaPhase === 'throwing'){
      updateArenaShots(dt);
      if(arenaPhase === 'throwing'){
        setPrompt('20 BOMBS — THROWN AT ONCE');
        if(darkRoot){
          const dx = ARENA_OX + Math.sin(totalT * 41) * .12;
          const dz = ARENA_OZ + ARENA_DARK_Z;
          darkRoot.visible = true;
          darkRoot.position.set(dx, ARENA_FLOOR_Y + .34 + Math.sin(totalT * 31) * .1, dz);
          darkRoot.scale.setScalar(ROOM_SC * 1.06 * (1 + .08 * Math.sin(totalT * 30)));
          darkRoot.rotation.set(0, lookYaw(dx, dz, player.x, player.y, 0), Math.sin(totalT * 37) * .12);
          poseActor(darkRoot, {
            armLx: -1.2 + .2 * Math.sin(totalT * 44), armRx: -1.2 - .2 * Math.sin(totalT * 44),
            armLz: -1.35, armRz: 1.35, headX: -.24,
            aura: .42, wingOp: 1.0, light: 8.0 + 3.0 * Math.abs(Math.sin(totalT * 24))
          });
        }
      }
    }else if(arenaPhase === 'dissipate'){
      arenaDissipateT += dt;
      const k = clamp(arenaDissipateT / 1.35, 0, 1);
      if(darkRoot){
        if(k < 1){
          const dx = ARENA_OX + Math.sin(totalT * 37) * .18 * k;
          const dz = ARENA_OZ + ARENA_DARK_Z + Math.cos(totalT * 29) * .18 * k;
          darkRoot.visible = true;
          darkRoot.position.set(dx, ARENA_FLOOR_Y + .34 + k * 2.8, dz);
          darkRoot.scale.setScalar(Math.max(.001, ROOM_SC * 1.06 * (1 - k) * (.8 + .28 * Math.abs(Math.sin(totalT * 25)))));
          darkRoot.rotation.set(0, lookYaw(dx, dz, player.x, player.y, 0), Math.sin(totalT * 31) * .2 * (1 - k));
          poseActor(darkRoot, {
            armLx: -1.7, armRx: -1.7, armLz: -.55, armRz: .55, headX: -.32,
            aura: .1 + .48 * (1 - k), wingOp: 1.05, light: 8 + 4 * Math.sin(totalT * 22)
          });
        }else{
          darkRoot.visible = false;
        }
      }
      setPrompt('');
      if(arenaDissipateT >= 1.55 && !arenaDarklightGone){
        arenaDarklightGone = true; arenaPhase = 'done';
        if(darkRoot) darkRoot.visible = false;
        const cx = ARENA_OX, cz = ARENA_OZ + ARENA_DARK_Z;
        spawnRing({x: cx, y: ARENA_FLOOR_Y + .1, z: cz}, 0xffe6b0, .7, 10.5, .72, false, .95);
        spawnRing({x: cx, y: ARENA_FLOOR_Y + .1, z: cz}, 0xffffff, .5, 6.5, .58, false, .9);
        spawnSparks({x: cx, y: ARENA_FLOOR_Y + 1.6, z: cz}, 30, 0xffe0a0, 6.5, 2.2, .2);
        sfxChime(); sfxWhoosh();
        cap('', 'DARKLIGHT DISSIPATED — GO DOWNSTAIRS', 'sys', 2.4, 0);
      }
    }else if(arenaPhase === 'done'){
      if(darkRoot) darkRoot.visible = false;
      if(arenaPhase === 'done'){
        if(lz >= 23.0) setPrompt('ENTER THE WHITE DOOR');
        else setPrompt('GO DOWNSTAIRS — THE WHITE DOOR IS BELOW');
        if(lz >= 27.5 && Math.abs(lx) <= 2.5){
          enterWhiteRoom();
          return;
        }
      }
    }
    if(!arenaDarklightGone && lz > 24.4 && Math.abs(lx) < 3.0){
      setPrompt('THE WHITE DOOR IS SEALED — DEFEAT DARKLIGHT');
    }
    updateArenaWhiteDoor(dt);
  }

  function moveArena(dt){
    const f = ((keys.w || keys.arrowup) ? 1 : 0) - ((keys.s || keys.arrowdown) ? 1 : 0);
    const s = ((keys.d || keys.arrowright) ? 1 : 0) - ((keys.a || keys.arrowleft) ? 1 : 0);
    if(keys.j) player.yaw -= dt * 1.9;
    if(keys.l) player.yaw += dt * 1.9;
    player.pitch = clamp(player.pitch, -1.15, 1.15);
    let moved = false;
    if(f || s){
      const len = Math.hypot(f, s) || 1;
      const nf = f / len, ns = s / len;
      const sp = (keys.shift ? 5.2 : 3.2) * dt;
      const fx = Math.cos(player.yaw), fz = Math.sin(player.yaw);
      const rx = -Math.sin(player.yaw), rz = Math.cos(player.yaw);
      const dx = (fx * nf + rx * ns) * sp, dz = (fz * nf + rz * ns) * sp;
      if(arenaCanStand(player.x + dx, player.y)){ player.x += dx; moved = true; }
      if(arenaCanStand(player.x, player.y + dz)){ player.y += dz; moved = true; }
    }
    moving = moved;
    const ground = arenaFloorAt(player.x, player.y);
    player.floorH = ground; player.vy = 0; player.level = ground > 1.8 ? 1 : 0;
  }

  /* --------------------------------------------------------- finale logic */
  const ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  function fr(f, r, y){
    return {x: A.x + F.x * f + R.x * r, y: y == null ? 0 : y, z: A.z + F.z * f + R.z * r};
  }
  function once(k){ if(cues.has(k)) return false; cues.add(k); return true; }
  function pulse(f, r, g, b, tv, sh){
    flashVal = Math.max(flashVal, f || 0);
    if(r != null){ tintRGB = [r, g, b]; tintVal = Math.max(tintVal, tv || 0); }
    if(sh) shakeVal = Math.max(shakeVal, sh);
  }
  function scanRefs(){
    let sun = null, hemi = null;
    for(const o of scene.children){
      if(o.isDirectionalLight) sun = o;
      else if(o.isHemisphereLight) hemi = o;
    }
    sceneRefs = {sun, hemi};
  }

  /* WebAudio stingers (short, guarded) */
  function sfxTone(type, f0, f1, dur, vol, delay){
    try{
      if(AC.state === 'suspended') AC.resume();
      const t0 = AC.currentTime + (delay || 0);
      const o = AC.createOscillator(), g = AC.createGain();
      o.type = type;
      o.frequency.setValueAtTime(Math.max(20, f0), t0);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
      g.gain.setValueAtTime(.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(.0002, vol), t0 + Math.min(.04, dur * .25));
      g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
      o.connect(g); g.connect(masterGain);
      o.start(t0); o.stop(t0 + dur + .05);
    }catch(e){}
  }
  function sfxBoom(v){ v = v || 1; sfxTone('sine', 104, 26, .85, .5 * v); sfxTone('triangle', 190, 42, .45, .22 * v); }
  function sfxChime(){ sfxTone('sine', 660, 990, .8, .2); sfxTone('sine', 990, 1500, .9, .13, .04); }
  function sfxZap(v){ sfxTone('sawtooth', 250, 55, .34, .24 * (v || 1)); }
  function sfxWhoosh(){ sfxTone('triangle', 140, 720, .5, .2); }

  /* Soundtracks:
   *   run.wav    (/home/liam/Desktop/Run.wav)    - 10 s loop during the hallway chase
   *   ending.wav (/home/liam/Desktop/ENDING.wav) - loops forever in the white room */
  function makeSoundtrack(key, url, loop, volume, fadeIn, loopEnd){
    const track = { src: null, gain: null, wanted: false };
    try{ loadSnd(key, url); }catch(e){}
    track.start = function(){
      track.wanted = true;
      if(track.src) return;
      const buf = SFX[key];
      if(!buf) return;
      try{
        if(AC.state === 'suspended') AC.resume();
        const s = AC.createBufferSource(), g = AC.createGain();
        s.buffer = buf; s.loop = loop;
        if(loop && loopEnd > 0 && buf.duration > loopEnd){
          s.loopStart = 0;
          s.loopEnd = loopEnd;
        }
        const now = AC.currentTime;
        g.gain.setValueAtTime(.0001, now);
        g.gain.exponentialRampToValueAtTime(volume, now + fadeIn);
        s.connect(g); g.connect(masterGain);
        if(!loop){
          s.onended = function(){
            if(track.src === s){ track.src = null; track.gain = null; track.wanted = false; }
          };
        }
        s.start();
        track.src = s; track.gain = g;
      }catch(e){}
    };
    track.stop = function(fade){
      track.wanted = false;
      const s = track.src, g = track.gain;
      track.src = null; track.gain = null;
      if(!s) return;
      try{
        const now = AC.currentTime, f = Math.max(.08, fade == null ? .5 : fade);
        if(g){
          g.gain.cancelScheduledValues(now);
          g.gain.setValueAtTime(Math.max(.0001, g.gain.value || .0001), now);
          g.gain.exponentialRampToValueAtTime(.0001, now + f);
        }
        setTimeout(() => { try{ s.stop(); }catch(e){} }, Math.round((f + .15) * 1000));
      }catch(e){ try{ s.stop(); }catch(e2){} }
    };
    track.playing = function(){ return !!track.src; };
    return track;
  }
  const runSnd = makeSoundtrack('jurassicRun', 'assets/sounds/run.wav?v=1', true, .7, .1, 10.0);
  const endSnd = makeSoundtrack('jurassicEnding', 'assets/sounds/ending.wav?v=2', true, .62, .8);

  /* ------------------------------------------- gas beings in the complex */
  // Facing blend: mostly toward the player (the first-person camera) with a
  // share of the head turned toward the other being so the scene reads.
  function lookYaw(x, z, tx, tz, k){
    const pY = Math.atan2(player.x - x, player.y - z);
    const tY = Math.atan2(tx - x, tz - z);
    let d = tY - pY; while(d > Math.PI) d -= Math.PI * 2; while(d < -Math.PI) d += Math.PI * 2;
    return pY + d * (k == null ? .35 : k);
  }
  function resetActorsInRoom(){
    if(!darkRoot) return;
    darkRoot.visible = false;
    darkRoot.position.set(DK_HOME.x, .12, DK_HOME.z);
    darkRoot.rotation.set(0, 0, 0);
    darkRoot.scale.setScalar(ROOM_SC);
    brightRoot.visible = false;
    brightRoot.position.set(BR_ENTRY.x, .12, BR_ENTRY.z);
    brightRoot.rotation.set(0, 0, 0);
    brightRoot.scale.setScalar(ROOM_SC);
    poseActor(darkRoot, {armLx: -.4, armRx: -.4, armLz: -.9, armRz: .9, aura: .12, wingOp: .52, light: 3.6});
    poseActor(brightRoot, {armLx: -.3, armRx: -.3, armLz: -.8, armRz: .8, aura: .12, wingOp: .58, light: 3.2});
  }
  function updateShowActors(){
    if(!darkRoot) return;
    const t = dlgT;

    /* ---------------- Darklight ---------------- */
    darkRoot.visible = true;
    const pushK = ease(clamp((t - DIA.push) / .42, 0, 1));
    let dkx = DK_HOME.x + (DK_PUSHED.x - DK_HOME.x) * pushK;
    let dkz = DK_HOME.z + (DK_PUSHED.z - DK_HOME.z) * pushK;
    // (pushed sideways across the stairwell room during 6.1s..6.5s)
    let dky = .12 + Math.sin(totalT * 2.1) * .06;
    let dsc = ROOM_SC, dRoll = 0;
    if(stage === 'run'){
      const ck = ease(clamp(runT / RUN_TIME, 0, 1));
      dkx += (22.6 - dkx) * ck * .85;
      dkz += (12.6 - dkz) * ck * .82;
      dsc = ROOM_SC * (1 + .1 * ck);
    }
    let yawK = .4, armLx = -.4, armRx = -.4, armLz = -.9, armRz = .9, headX = .06;
    let aura = .14, wingOp = .52, light = 4.2;
    if(t < DIA.push){
      // 0..3.3: "Did you really think that you could escape this place, there is no escape"
      if(t < DIA.lock - .18){
        const w = Math.sin(totalT * 2.4) * .08;
        armLx = -.5 + w; armRx = -.5 - w; armLz = -1.0; armRz = 1.0;
        aura = .16 + .02 * Math.sin(totalT * 3); wingOp = .55; light = 4.4 + .5 * Math.sin(totalT * 5);
      }else if(t < 3.3){
        // 3.3: the laugh — arms thrust out as the locks slam onto the player
        const k = ease(clamp((t - (DIA.lock - .18)) / .2, 0, 1));
        armLx = -1.25 * k - .4 * (1 - k); armRx = -1.25 * k - .4 * (1 - k);
        armLz = .2 * k - .9 * (1 - k); armRz = -.2 * k + .9 * (1 - k);
        headX = .16 * k + .04; aura = .16 + .14 * k; wingOp = .55 + .12 * k;
        light = 4.4 + 2.6 * k + .8 * Math.sin(totalT * 11);
      }else{
        // "HAHAHAHAHAHAHAHAHAA."
        const k = ease(clamp((t - 3.3) / .3, 0, 1));
        const sh = Math.sin(totalT * 7.5);
        armLx = -.55 + sh * .28 * k; armRx = -.55 - sh * .28 * k;
        armLz = -.95 + .35 * k; armRz = .95 - .35 * k;
        headX = -.08 * k; aura = .19 + .03 * Math.sin(totalT * 6);
        wingOp = .62 + .06 * Math.sin(totalT * 4.5);
        light = 4.6 + 1.2 * Math.abs(Math.sin(totalT * 6.5));
      }
    }else if(t < 8.8){
      // shoved by Brightlight, then glaring at him: "What are you doing."
      yawK = .62; headX = .12;
      armLx = -.35; armRx = -.35; armLz = -.75; armRz = .75;
      aura = .11; wingOp = .5; light = 3.8 + .3 * Math.sin(totalT * 5);
      const ak = clamp((t - DIA.push) / .42, 0, 1);
      if(ak < 1){
        const w = Math.sin(ak * Math.PI);
        dRoll = -.24 * w;
        armLx = -1.15; armRx = -1.25; armLz = -1.15; armRz = 1.15;
        headX = .2; yawK = .1;
        light = 5.6 + 1.4 * Math.sin(totalT * 22); aura = .24; wingOp = .72;
      }
    }else if(t < 11.8){
      // "Dont you know, IM TOURTURING THIS BEING I CREATED" — presents the player
      yawK = .14; headX = .08;
      const jab = Math.max(0, Math.sin((t - 9.9) * 4.6)) * clamp((t - 9.8) * 2, 0, 1);
      armLx = -.2; armLz = -.7;
      armRx = -1.15 - .3 * jab; armRz = .35;
      aura = .15 + .04 * jab; wingOp = .55; light = 4.3 + .9 * jab + .3 * Math.sin(totalT * 6);
    }else if(t < 13.25){
      // "Why?!" — Darklight turns back to Brightlight with a shrug
      yawK = .55; headX = .1;
      armLx = -.75; armRx = -.75; armLz = -.85; armRz = .85;
      aura = .13; wingOp = .52; light = 4.0 + .3 * Math.sin(totalT * 5);
    }else if(t < DIA_END){
      // "Because its fun" — arms wide, revelling
      yawK = .2; headX = .04;
      const w = Math.sin(totalT * 5.2) * .06;
      armLx = -.35 + w; armRx = -.35 - w; armLz = -1.2; armRz = 1.2;
      aura = .22 + .03 * Math.sin(totalT * 5); wingOp = .68 + .05 * Math.sin(totalT * 4);
      light = 5.2 + .9 * Math.sin(totalT * 7);
    }else if(stage === 'run'){
      // the player is loose: Darklight seethes and starts to drift after them
      const k = clamp(runT / RUN_TIME, 0, 1);
      yawK = 0; headX = .18;
      armLx = -.75; armRx = -1.25 - .3 * k; armLz = -.9; armRz = .25;
      aura = .2 + .14 * k; wingOp = .62 + .12 * k;
      light = 4.4 + 3.2 * k + .7 * Math.sin(totalT * 9);
      dRoll = Math.sin(totalT * 26) * .012 * (1 + k * 2);
    }else{
      // dialogue over, player still locked: looming, waiting for the locks to break
      yawK = 0; headX = .16; armLx = -.5; armRx = -.5; armLz = -1.0; armRz = 1.0;
      aura = .18 + .02 * Math.sin(totalT * 4); wingOp = .58; light = 4.4 + .6 * Math.sin(totalT * 4.2);
    }
    const bVis = t >= DIA.push;
    const btx = bVis ? brightRoot.position.x : player.x, btz = bVis ? brightRoot.position.z : player.y;
    darkRoot.position.set(dkx, dky, dkz);
    darkRoot.scale.setScalar(dsc);
    darkRoot.rotation.y = lookYaw(dkx, dkz, btx, btz, yawK);
    darkRoot.rotation.z = dRoll;
    poseActor(darkRoot, {armLx, armRx, armLz, armRz, headX, aura, wingOp, light});

    /* ---------------- Brightlight ---------------- */
    if(!bVis){
      brightRoot.visible = false;
    }else{
      brightRoot.visible = true;
      const dashK = ease(clamp((t - DIA.push) / .36, 0, 1));
      const rec = ease(clamp((t - 8.9) / .5, 0, 1));
      const back = ease(clamp((t - 13.25) / .6, 0, 1));
      const bpx = BR_ENTRY.x + (BR_HOME.x - BR_ENTRY.x) * dashK + rec * .5 + back * 2.4;
      const bpz = BR_ENTRY.z + (BR_HOME.z - BR_ENTRY.z) * dashK + rec * .2 + back * 1.2;
      const bpy = .12 + Math.sin(totalT * 1.9 + 1) * .07;
      let bArmLx = -.3, bArmRx = -.3, bArmLz = -.8, bArmRz = .8, bHeadX = 0;
      let bAura = .14, bWing = .6, bLight = 3.8, bYawK = .55, bRoll = 0;
      if(t < DIA.push + .36){
        // dashes in and shoves Darklight
        bArmLx = -1.35; bArmRx = -1.35; bArmLz = .2; bArmRz = -.2;
        bHeadX = .1; bAura = .22; bWing = .72; bLight = 5.4;
      }else if(t < 8.8){
        // "What are you doing." — pointing at Darklight
        bArmLx = -1.3; bArmLz = .14; bArmRx = -.25; bArmRz = .35;
        bHeadX = .07; bAura = .15; bWing = .62; bLight = 4.0;
      }else if(t < 11.8){
        // listening to the explanation, recoiling
        bArmLx = -.25; bArmRx = -.25; bArmLz = -.95; bArmRz = .95;
        bHeadX = -.08; bAura = .12; bWing = .58; bLight = 3.5;
      }else if(t < 13.25){
        // "Why?!"
        const w = Math.sin(totalT * 13) * .05;
        bArmLx = -.95 + w; bArmRx = -.95 - w; bArmLz = -.5; bArmRz = .5;
        bHeadX = .04; bAura = .14; bWing = .62; bLight = 4.1;
      }else{
        // "Because its fun" — backs away in disgust
        bArmLx = -.3; bArmRx = -.3; bArmLz = -.45; bArmRz = .45;
        bHeadX = .02; bAura = .1; bWing = .55; bLight = 3.3;
      }
      if(stage === 'run'){
        // the player is loose — Brightlight turns to them and urges them toward the door
        const urg = .5 + .5 * Math.sin(totalT * 5);
        bYawK = .2;
        bArmLx = -1.25 - .2 * urg; bArmRx = -1.25 - .2 * urg; bArmLz = .18; bArmRz = -.18;
        bHeadX = .02; bAura = .14; bWing = .62; bLight = 4.0;
      }
      brightRoot.position.set(bpx, bpy, bpz);
      brightRoot.scale.setScalar(ROOM_SC);
      brightRoot.rotation.y = lookYaw(bpx, bpz, dkx, dkz, bYawK);
      brightRoot.rotation.z = bRoll;
      poseActor(brightRoot, {armLx: bArmLx, armRx: bArmRx, armLz: bArmLz, armRz: bArmRz, headX: bHeadX, aura: bAura, wingOp: bWing, light: bLight});
    }
  }

  /* ------------------------------------- hallway chase + blocked path */
  function resetBarrier(){
    barrierActive = true; barrierStarted = false; barrierBroken = false;
    barrierEventT = 0; barrierBurstT = 0;
    if(!barrierGroup) return;
    barrierGroup.visible = true;
    barrierSealMeshes.forEach(m => { m.visible = true; });
    barrierPieces.forEach(m => {
      const u = m.userData;
      m.position.set(u.hx, u.hy, u.hz);
      m.rotation.set(u.hrx, u.hry, u.hrz);
      m.scale.setScalar(1);
      m.visible = true;
      u.vx = u.vy = u.vz = u.wx = u.wy = u.wz = 0;
      u.launched = false;
    });
    if(barrierLight) barrierLight.intensity = 1.8;
  }
  function clearBombShots(){
    for(const b of bombShots){ if(b.mesh && b.mesh.parent) b.mesh.parent.remove(b.mesh); }
    bombShots.length = 0;
  }
  function resetBombs(){
    for(const p of bombPickups){ p.taken = false; if(p.group) p.group.visible = true; }
    bombsHeld = 0; bombThrowCd = 0; bombStunT = 0; bombSlowT = 0; bombHits = 0; chaseGraceT = 1.6; nearBomb = null;
    clearBombShots();
    if(bombHudEl) bombHudEl.style.display = 'none';
  }
  /* ------------------------------ false-white-door trap + bad ending */
  function restoreTrapDoor(){
    if(!trapDoor) return;
    const u = trapDoor.userData || {};
    if(u.portal) u.portal.visible = true;
    if(u.halo) u.halo.visible = true;
    if(u.glow) u.glow.visible = true;
    if(u.plate) u.plate.visible = false;
    trapDoor = null;
  }
  function hideTrapFx(){
    if(trapCage) trapCage.visible = false;
    for(const b of trapBeams) b.visible = false;
    restoreTrapDoor();
  }
  function resetTrapState(){
    trapStub = null; trapT = 0; trapFxT = 0; trapOverlayShown = false;
    hideTrapFx();
  }
  function checkFakeDoors(){
    if(stage !== 'run') return false;
    for(const st of HALL_STUBS){
      const rx = player.x - st.face.x, rz = player.y - st.face.z;
      const along = rx * st.dx + rz * st.dz;
      if(along < STUB_LEN - FAKE_DOOR_DIST || along > STUB_LEN + .4) continue;
      const lat = rx * (-st.dz) + rz * st.dx;
      if(Math.abs(lat) > 1.75) continue;
      startFakeDoorTrap(st);
      return true;
    }
    return false;
  }
  function startFakeDoorTrap(st){
    if(stage !== 'run' || !st) return;
    trapStub = st; trapT = 0; trapFxT = 0; trapOverlayShown = false;
    if(deadEl){ deadEl.classList.remove('show'); deadEl.style.display = 'none'; }
    stage = 'trap'; T = 0;
    moving = false; lockHeld = false;
    clearBombShots();
    runSnd.stop(.2);
    resetJunctionBlocks();
    if(lockGroup) lockGroup.visible = false;
    for(const k in keys) keys[k] = false;
    setPrompt(''); capT = 0; capHold = 0;
    if(capEl) capEl.className = '';
    document.body.classList.add('jeCine');
    try{ if(document.pointerLockElement && document.exitPointerLock) document.exitPointerLock(); }catch(e){}
    if(!trapCage) buildTrapCage();
    restoreTrapDoor();
    if(st.door && st.door.userData){
      const du = st.door.userData;
      if(du.portal) du.portal.visible = false;
      if(du.halo) du.halo.visible = false;
      if(du.glow) du.glow.visible = false;
      if(du.plate) du.plate.visible = true;
      trapDoor = st.door;
    }
    const cx = player.x, cz = player.y;
    trapCage.visible = true;
    trapCage.position.set(cx, 0, cz);
    trapCage.rotation.y = Math.atan2(st.dx, st.dz);
    trapCage.scale.set(1, 1, 1);
    if(darkRoot){
      const dx = cx + st.dx * 2.8, dz = cz + st.dz * 2.8;
      darkRoot.visible = true;
      darkRoot.position.set(dx, .32, dz);
      darkRoot.scale.setScalar(HALL_ACTOR_SC * .86);
      darkRoot.rotation.set(0, lookYaw(dx, dz, cx, cz, 0), 0);
      poseActor(darkRoot, {armLx: -.5, armRx: -.5, armLz: -.8, armRz: .8, headX: .2, aura: .2, wingOp: .78, light: 5.2});
    }
    if(brightRoot) brightRoot.visible = false;
    tintRGB = [255, 28, 20]; tintVal = .95;
    pulse(.55, 255, 26, 16, .9, .8);
    spawnRing({x: cx, z: cz}, 0xff2a24, .6, 4.6, .55, false, .95);
    spawnRing({x: cx, z: cz}, 0xff7a3a, .45, 3.0, .45, false, .85);
    spawnSparks({x: cx, y: 1.4, z: cz}, 24, 0xff4a2a, 4.5, 1.8, .22);
    sfxBoom(.95); sfxZap(.9); sfxWhoosh();
    cap('DARKLIGHT', 'WRONG WHITE DOOR.', 'dark', 1.6, 0);
    updateDom();
  }
  function updateFakeDoorTrap(dt){
    if(trapOverlayShown) return;
    trapT += dt;
    if(trapCage && trapCage.visible){
      const pulseK = .62 + .3 * Math.abs(Math.sin(totalT * 9));
      if(trapCageMats[0]) trapCageMats[0].opacity = .8 + .18 * pulseK;
      if(trapCageMats[1]) trapCageMats[1].opacity = .58 + .34 * pulseK;
      if(trapCageMats[2]) trapCageMats[2].opacity = .5 + .42 * pulseK;
      const u = trapCage.userData;
      if(u && u.rings){
        const s = 1 + .06 * Math.sin(totalT * 8);
        u.rings.forEach(r => r.scale.set(s, s, 1));
      }
    }
    if(darkRoot && trapStub && trapCage){
      const cx = trapCage.position.x, cz = trapCage.position.z;
      const tx = cx + trapStub.dx * 2.8, tz = cz + trapStub.dz * 2.8;
      const beat = Math.max(0, Math.sin(trapT * 7.5));
      darkRoot.visible = true;
      darkRoot.position.set(tx, .32 + Math.sin(totalT * 17) * .05, tz);
      darkRoot.rotation.set(0, lookYaw(tx, tz, cx, cz, 0), Math.sin(totalT * 27) * .04);
      darkRoot.scale.setScalar(HALL_ACTOR_SC * .86 * (1 + .05 * beat));
      poseActor(darkRoot, {
        armLx: -1.2 - .35 * beat, armRx: -1.2 - .35 * beat, armLz: .18, armRz: -.18,
        headX: .26 + .06 * beat, aura: .22 + .1 * beat, wingOp: .8,
        light: 5.4 + 2.1 * Math.sin(totalT * 21)
      });
    }
    const heavy = trapT > 1.9;
    for(let i = 0; i < trapBeams.length; i++){
      const b = trapBeams[i];
      if(!heavy || !darkRoot){ b.visible = false; continue; }
      const ph = totalT * (12 + i * 3) + i * 2.1;
      const sx = darkRoot.position.x + Math.sin(ph) * .35;
      const sy = 1.55 + Math.cos(ph * 1.3) * .35;
      const sz = darkRoot.position.z + Math.cos(ph) * .35;
      const ex = player.x + Math.sin(ph * 2.7 + i) * .35;
      const ey = 1.25 + Math.cos(ph * 1.9 + i) * .45;
      const ez = player.y + Math.cos(ph * 2.3 + i) * .35;
      b.visible = Math.sin(totalT * 31 + i * 1.7) > -.35;
      pointBeam(b, {x: sx, y: sy, z: sz}, {x: ex, y: ey, z: ez}, .12 + .06 * Math.abs(Math.sin(ph)));
      b.material.opacity = .55 + .35 * Math.abs(Math.sin(totalT * 24 + i));
    }
    trapFxT += dt;
    if(trapFxT >= (heavy ? .16 : .34)){
      trapFxT = 0;
      tintRGB = [255, 24, 16]; tintVal = Math.max(tintVal, .82);
      shakeVal = Math.max(shakeVal, heavy ? .32 : .14);
      spawnRing({x: player.x, z: player.y}, 0xff3524, .4, heavy ? 2.6 : 1.8, .26, false, .85);
      spawnSparks({x: player.x, y: 1.3, z: player.y}, heavy ? 8 : 4, 0xff4a2a, 3.4, 1.2, .16);
      if(heavy) sfxZap(.45);
    }
    if(trapT >= 1.45 && once('tr2')) cap('DARKLIGHT', 'NOW YOU ARE MINE TO TORTURE.', 'dark', 1.5, 0);
    if(trapT >= 2.95 && once('tr3')){ cap('DARKLIGHT', 'HAHAHAHAHAHAHAHAHAA.', 'dark', 1.7, 0); sfxBoom(.85); }
    updateWhiteDoor(dt);
    updatePools(dt);
    setPrompt('');
    if(trapT >= TRAP_TIME) showTrapRetry();
  }
  function showDeadOverlay(mode){
    if(!deadEl) return;
    deadMode = mode || 'caught';
    const title = deadEl.querySelector('.jdTitle');
    const text = deadEl.querySelector('.jdText');
    const btn = document.getElementById('jeRetryBtn');
    if(deadMode === 'trap'){
      if(title) title.textContent = 'WRONG WHITE DOOR';
      if(text) text.textContent = 'The white door was fake. Darklight trapped you in the hallway and tortured you — but this is not the end. Try again from here.';
      if(btn) btn.textContent = 'TRY AGAIN';
    }else{
      if(title) title.textContent = 'DARKLIGHT CAUGHT YOU';
      if(text) text.textContent = 'Darklight caught you before you reached the white door.';
      if(btn) btn.textContent = 'TRY AGAIN';
    }
    deadEl.style.display = 'flex';
    requestAnimationFrame(function(){ if(deadEl) deadEl.classList.add('show'); });
  }
  function showTrapRetry(){
    if(trapOverlayShown) return;
    trapOverlayShown = true;
    capT = 0; capHold = 0;
    if(capEl) capEl.className = '';
    if(fxEl) fxEl.style.display = 'none';
    document.body.classList.remove('jeCine');
    try{ if(document.pointerLockElement && document.exitPointerLock) document.exitPointerLock(); }catch(e){}
    showDeadOverlay('trap');
    updateDom();
  }
  function retryTrap(){
    if(stage !== 'trap' || !trapStub) return;
    const st = trapStub;
    if(deadEl){ deadEl.classList.remove('show'); deadEl.style.display = 'none'; }
    trapOverlayShown = false;
    resetTrapState();
    tintRGB = [255, 28, 20]; tintVal = 0; shakeVal = 0; flashVal = 0;
    capT = 0; capHold = 0;
    if(capEl) capEl.className = '';
    clearCap();
    for(const k in keys) keys[k] = false;
    const along = STUB_LEN - 9.3;
    player.x = st.face.x + st.dx * along;
    player.y = st.face.z + st.dz * along;
    player.yaw = Math.atan2(-st.dz, -st.dx);
    player.pitch = 0; lastYaw = player.yaw;
    player.level = 0; player.floorH = 0; player.vy = 0;
    hidden = null; crouching = false; moving = false;
    stage = 'run'; T = 0; moving = false; lockHeld = false;
    if(lockGroup) lockGroup.visible = false;
    const proj = pathOf(player.x, player.y);
    playerS = proj.s;
    chaseMode = 'hall';
    chaseS = Math.max(0, proj.s - 9.0);
    const cp = pathPointAt(chaseS);
    chaseX = cp.x; chaseZ = cp.z;
    bombStunT = 0; bombSlowT = 0; chaseGraceT = 2.4;
    clearBombShots();
    hallIndex = hallNumberAtS(playerS);
    document.body.classList.remove('jeGlitch', 'jeCine');
    setPrompt('');
    cap('', 'WRONG WHITE DOOR — TURN BACK!', 'sys', 1.8, 0);
    if(darkRoot){ darkRoot.visible = true; darkRoot.position.set(chaseX, .32, chaseZ); }
    if(brightRoot) brightRoot.visible = false;
    runSnd.start();
    paused = false;
    try{ requestLock(); }catch(e){}
    updateDom();
  }
  function resetJunctionBlocks(){
    for(const jb of JUNCTION_BLOCK){
      jb.used = false; jb.active = false; jb.broke = false; jb.t = 0; jb.breakT = 0;
      if(jb.group) jb.group.visible = false;
      for(const w of jb.walls){
        w.group.position.set(w.base.x, 0, w.base.z);
        w.group.rotation.set(0, Math.atan2(-w.dir.x, -w.dir.z), 0);
        w.group.scale.set(1, 1, 1);
      }
    }
  }
  function activeJunctionBlock(){
    for(const jb of JUNCTION_BLOCK) if(jb.active) return jb;
    return null;
  }
  function triggerJunctionBlock(jb){
    if(!jb || jb.used || !jb.group) return;
    const p = HALL_PTS[jb.joint];
    jb.used = true; jb.active = true; jb.broke = false; jb.t = 0; jb.breakT = 0;
    jb.group.visible = true;
    for(const w of jb.walls){
      w.group.position.set(w.base.x, 0, w.base.z);
      w.group.rotation.set(0, Math.atan2(-w.dir.x, -w.dir.z), 0);
      w.group.scale.set(1, 1, 1);
    }
    pulse(.24, 255, 40, 28, .5, .38);
    sfxBoom(.55); sfxZap(.6); sfxWhoosh();
    spawnRing({x: p.x, z: p.z}, 0xff2a24, .6, 4.8, .55, false, .92);
    spawnSparks({x: p.x, y: 2.2, z: p.z}, 16, 0xff3a2a, 4.6, 1.5, .18);
    cap('DARKLIGHT', 'PATH BLOCKED — NOWHERE TO RUN.', 'dark', 1.5, 0);
  }
  function updateJunctionBlocks(dt){
    if(stage === 'run'){
      for(const jb of JUNCTION_BLOCK){
        if(jb.used) continue;
        const p = HALL_PTS[jb.joint];
        if(Math.abs(player.x - p.x) < JUNCTION_BLOCK_R && Math.abs(player.y - p.z) < JUNCTION_BLOCK_R){
          triggerJunctionBlock(jb);
          break;
        }
      }
    }
    for(const jb of JUNCTION_BLOCK){
      if(!jb.group || !jb.group.visible) continue;
      const p = HALL_PTS[jb.joint];
      if(jb.active){
        jb.t += dt;
        if(jb.t >= JUNCTION_BLOCK_TIME){
          jb.active = false; jb.broke = true; jb.breakT = 0;
          // Brightlight shatters all four PATH BLOCKED walls
          pulse(.3, 150, 255, 185, .38, .36);
          spawnRing({x: p.x, z: p.z}, 0x8dffb0, .7, 8.5, .65, false, .95);
          spawnRing({x: p.x, z: p.z}, 0xd8ffe6, .5, 5.5, .5, false, .9);
          spawnSparks({x: p.x, y: 2.4, z: p.z}, 28, 0x9affbf, 6.2, 2.2, .22);
          spawnSparks({x: p.x, y: 1.6, z: p.z}, 14, 0xffffff, 4.5, 1.5, .16);
          sfxBoom(.8); sfxZap(.7); sfxWhoosh(); sfxChime();
          cap('BRIGHTLIGHT', 'THE PATH IS OPEN — RUN!', 'bright', 1.4, 0);
        }
      }else if(jb.broke){
        jb.breakT += dt;
        const k = clamp(jb.breakT / .42, 0, 1);
        for(const w of jb.walls){
          w.group.position.set(w.base.x + w.dir.x * k * 1.4, Math.sin(k * Math.PI) * .35, w.base.z + w.dir.z * k * 1.4);
          const s = Math.max(.02, 1 - k);
          w.group.scale.set(1 + .22 * k, s, 1);
        }
        if(k >= 1){
          jb.broke = false;
          jb.group.visible = false;
          for(const w of jb.walls) w.group.scale.set(1, 1, 1);
        }
      }
    }
  }
  function resetChaseState(){
    chaseX = DK_PUSHED.x; chaseZ = DK_PUSHED.z; chaseSpeed = 0;
    chaseMode = 'room'; chaseS = 0; playerS = 0;
    hallReached = 0; hallIndex = 0;
    resetBarrier();
    resetBombs();
    resetTrapState();
    resetJunctionBlocks();
    if(brightRoot) brightRoot.visible = false;
  }
  function hallNumberAtS(s){
    return Math.min(HALL_COUNT, Math.floor(clamp(s, 0, PATH_LEN - 1e-4) / HALL_LEN) + 1);
  }
  function startBrightBreak(){
    if(barrierStarted) return;
    barrierStarted = true; barrierEventT = 0;
    if(brightRoot){
      brightRoot.visible = true;
      brightRoot.position.set(BARRIER_X + 4.0, 1.0, BARRIER_Z + .8);
      brightRoot.scale.setScalar(HALL_ACTOR_SC * 1.2);
      brightRoot.rotation.set(0, -Math.PI / 2, 0);
      poseActor(brightRoot, {armLx: -.8, armRx: -.8, armLz: .2, armRz: -.2, aura: .32, wingOp: .74, light: 5.4});
    }
    sfxWhoosh();
    cap('BRIGHTLIGHT', 'THE WAY IS BLOCKED — I\'LL TEAR IT OPEN!', 'bright', 1.3, 0);
    pulse(.16, 150, 255, 185, .2, .25);
  }
  function destroyBarrier(){
    if(barrierBroken) return;
    barrierBroken = true; barrierActive = false; barrierBurstT = 0;
    barrierSealMeshes.forEach(m => { m.visible = false; });
    if(barrierLight) barrierLight.intensity = 0;
    barrierPieces.forEach((m, i) => {
      const u = m.userData;
      u.launched = true;
      u.vx = (i % 3 === 0 ? -1 : 1) * (1.6 + Math.random() * 4.8);
      u.vy = 1.8 + Math.random() * 3.2;
      u.vz = (Math.random() - .5) * 5.2;
      u.wx = (Math.random() - .5) * 6;
      u.wy = (Math.random() - .5) * 6;
      u.wz = (Math.random() - .5) * 6;
    });
    pulse(.62, 130, 255, 170, .5, .9);
    spawnRing({x: BARRIER_X, z: BARRIER_Z}, 0x8dffb0, .8, 8.5, .65, false, .95);
    spawnRing({x: BARRIER_X, z: BARRIER_Z}, 0xd8ffe6, .6, 5.5, .5, false, .9);
    spawnSparks({x: BARRIER_X, y: 2.5, z: BARRIER_Z}, 36, 0x9affbf, 7, 2.5, .24);
    spawnSparks({x: BARRIER_X, y: 2.1, z: BARRIER_Z}, 18, 0xffffff, 5, 1.5, .18);
    sfxBoom(.95); sfxZap(.85); sfxWhoosh(); sfxChime();
    cap('BRIGHTLIGHT', 'THE WAY IS OPEN — KEEP RUNNING!', 'bright', 1.4, 0);
  }
  function updateBarrierBurst(dt){
    if(!barrierGroup || !barrierBroken || !barrierGroup.visible) return;
    barrierBurstT += dt;
    for(const m of barrierPieces){
      const u = m.userData;
      if(!u.launched) continue;
      u.vy -= 9.5 * dt;
      m.position.x += u.vx * dt;
      m.position.y += u.vy * dt;
      m.position.z += u.vz * dt;
      m.rotation.x += u.wx * dt; m.rotation.y += u.wy * dt; m.rotation.z += u.wz * dt;
      if(m.position.y < .35){
        m.position.y = .35; u.vy *= -.25; u.vx *= .7; u.vz *= .7;
        u.wx *= .5; u.wy *= .5; u.wz *= .5;
      }
      if(barrierBurstT > 1.0){
        const k = clamp(1 - (barrierBurstT - 1.0) / .55, 0, 1);
        m.scale.setScalar(Math.max(.02, k));
      }
    }
    if(barrierBurstT >= 1.58) barrierGroup.visible = false;
  }
  function updateBrightBreak(dt){
    if(!barrierStarted || !brightRoot) return;
    barrierEventT += dt;
    const t = barrierEventT;
    if(t >= .5 && !barrierBroken) destroyBarrier();
    if(!brightRoot.visible) return;
    if(t < .5){
      // wind up facing the blockage
      const k = t / .5;
      brightRoot.position.set(BARRIER_X + 4.0 - .5 * k, 1.0 + .12 * Math.sin(t * 22), BARRIER_Z + .8);
      brightRoot.rotation.y = -Math.PI / 2;
      poseActor(brightRoot, {
        armLx: -1.1 - .25 * k, armRx: -1.1 - .25 * k, armLz: .18, armRz: -.18,
        headX: .12, aura: .32 + .28 * k, wingOp: .74 + .1 * k, light: 5.4 + 3.6 * k
      });
      shakeVal = Math.max(shakeVal, .05 * k);
    }else if(t < 1.0){
      // blast recoil, waving the player forward
      const k = ease(clamp((t - .5) / .5, 0, 1));
      brightRoot.position.set(BARRIER_X + 3.7 - .6 * k, 1.05, BARRIER_Z + .8);
      brightRoot.rotation.y = -Math.PI / 2;
      poseActor(brightRoot, {
        armLx: -1.35, armRx: -1.35, armLz: .12, armRz: -.12,
        headX: .05, aura: .4, wingOp: .82, light: 6.8 + 1.5 * Math.sin(totalT * 18)
      });
    }else if(t < 2.3){
      // darts on ahead along the twisting hallway toward the white door
      const k = (t - 1.0) / 1.3;
      const startS = pathOf(BARRIER_X + 3.1, BARRIER_Z + .8).s;
      const bp = pathPointAt(startS + k * 16);
      brightRoot.position.set(bp.x, 1.1 + k * 1.5, bp.z);
      brightRoot.rotation.y = Math.atan2(bp.dx, bp.dz);
      brightRoot.scale.setScalar(HALL_ACTOR_SC * 1.15 * (1 - .35 * k));
      poseActor(brightRoot, {
        armLx: -1.1, armRx: -1.1, armLz: .2, armRz: -.2,
        headX: 0, aura: .24, wingOp: .7, light: 4.4
      });
    }else{
      brightRoot.visible = false;
    }
  }

  /* ------------------------------------------- wall bombs + thrown bombs */
  let bombProjMats = null;
  function ensureBombFx(){
    if(!bombProjMats){
      bombProjMats = {
        red: new THREE.MeshLambertMaterial({color: 0xb52a1f, emissive: 0x4a0e06}),
        dark: new THREE.MeshLambertMaterial({color: 0x241b16}),
        yellow: new THREE.MeshBasicMaterial({color: 0xffd24a, fog: false})
      };
    }
    if(!bombFxGroup){
      bombFxGroup = new THREE.Group();
      (fxRoom || scene).add(bombFxGroup);
    }
    return bombFxGroup;
  }
  function updateBombPickups(dt){
    nearBomb = null;
    let best = BOMB_TAKE_DIST;
    for(const p of bombPickups){
      if(p.taken) continue;
      if(p.glow) p.glow.material.opacity = .34 + .2 * (.5 + .5 * Math.sin(totalT * 6 + p.x));
      const ax = p.x + p.nx * .9, az = p.z + p.nz * .9;
      const d = Math.hypot(player.x - ax, player.y - az);
      if(d < best){ best = d; nearBomb = p; }
    }
  }
  function collectBomb(){
    if(stage !== 'run' || lockHeld || !nearBomb || nearBomb.taken) return false;
    nearBomb.taken = true;
    if(nearBomb.group) nearBomb.group.visible = false;
    bombsHeld++;
    nearBomb = null;
    sfxTone('triangle', 520, 880, .18, .14);
    if(bombsHeld === 1) cap('', 'BOMB ACQUIRED — LEFT CLICK TO THROW AT DARKLIGHT', 'sys', 1.9, 0);
    updateDom();
    return true;
  }
  function throwBomb(){
    if(stage !== 'run' || lockHeld || bombsHeld <= 0 || bombThrowCd > 0) return false;
    bombsHeld--; bombThrowCd = BOMB_COOLDOWN;
    ensureBombFx();
    const mesh = new THREE.Group();
    bombFxGroup.add(mesh);
    const core = mk(unitIco, bombProjMats.red, 0, 0, 0, .34, .34, .34, mesh);
    mk(unitSph, bombProjMats.dark, 0, 0, 0, .12, .12, .12, mesh);
    const band = mk(unitTorus, bombProjMats.yellow, 0, 0, 0, .42, .42, .42, mesh);
    band.rotation.x = Math.PI / 2;
    const glow = makeGlowSprite(0xffb43a, 2.4, .85);
    mesh.add(glow);
    const fx = Math.cos(player.yaw), fz = Math.sin(player.yaw);
    mesh.position.set(player.x + fx * .35, 1.35, player.y + fz * .35);
    let shot;
    if(chaseMode === 'hall' && player.x < .85){
      const ps = pathOf(player.x, player.y);
      shot = { mode: 'path', s: ps.s, targetS: chaseS, age: 0, mesh: mesh };
    }else{
      let vx = chaseX - mesh.position.x, vy = 1.25 - mesh.position.y, vz = chaseZ - mesh.position.z;
      const len = Math.hypot(vx, vy, vz);
      if(len < .01){ vx = fx; vy = 0; vz = fz; }
      else { vx /= len; vy /= len; vz /= len; }
      shot = { mode: 'straight', vx: vx * BOMB_SPEED, vy: vy * BOMB_SPEED, vz: vz * BOMB_SPEED, age: 0, mesh: mesh };
    }
    bombShots.push(shot);
    sfxWhoosh();
    updateDom();
    return true;
  }
  function applyBombHit(){
    bombHits++;
    bombStunT = Math.max(bombStunT, 1.15);
    bombSlowT = Math.max(bombSlowT, BOMB_SLOW);
    if(chaseMode === 'hall'){
      chaseS = Math.max(0, chaseS - BOMB_KNOCKBACK);
      if(barrierActive) chaseS = Math.min(chaseS, BARRIER_S - .65);
      const pp = pathPointAt(chaseS);
      chaseX = pp.x; chaseZ = pp.z;
    }else{
      const ddx = chaseX - player.x, ddz = chaseZ - player.y, dl = Math.hypot(ddx, ddz) || 1;
      chaseX = clamp(chaseX + ddx / dl * 2.2, 1, ROOM_SIZE - 1);
      chaseZ = clamp(chaseZ + ddz / dl * 2.2, 1, ROOM_SIZE - 1);
    }
    pulse(.48, 255, 185, 65, .38, .7);
    cap('', 'BOMB HIT — DARKLIGHT STAGGERED', 'bright', 1.0, 0);
    sfxBoom(.9);
    updateDom();
  }
  function detonateBomb(shot, x, y, z, direct){
    const nearDk = darkRoot && Math.hypot(x - chaseX, z - chaseZ) < 2.9;
    pulse(.34, 255, 170, 60, .32, .4);
    spawnRing({x: x, z: z}, 0xffc24a, .75, 5.0, .4, false, .9);
    spawnRing({x: x, z: z}, 0xff6a2a, .55, 3.0, .32, false, .8);
    spawnSparks({x: x, y: y, z: z}, 24, 0xffcf5a, 5.2, 2.0, .2);
    sfxBoom(.62); sfxZap(.35);
    if(direct || nearDk) applyBombHit();
  }
  function updateBombShots(dt){
    for(let i = bombShots.length - 1; i >= 0; i--){
      const shot = bombShots[i];
      shot.age += dt;
      let x = shot.mesh.position.x, y = shot.mesh.position.y, z = shot.mesh.position.z;
      let done = false;
      if(shot.mode === 'path'){
        const targetS = chaseMode === 'hall' ? chaseS : shot.targetS;
        const diff = targetS - shot.s;
        const step = BOMB_SPEED * dt;
        if(Math.abs(diff) > 1.6 + step) shot.s += Math.sign(diff) * step;
        else shot.s = targetS;
        shot.s = Math.max(0, Math.min(PATH_LEN, shot.s));
        const p = pathPointAt(shot.s);
        x = p.x; z = p.z; y = 1.35 + Math.sin(shot.age * 20) * .05;
        shot.mesh.position.set(x, y, z);
        shot.mesh.rotation.x += dt * 11; shot.mesh.rotation.y += dt * 14;
        if(chaseMode === 'hall' && Math.abs(shot.s - chaseS) < 1.9){ detonateBomb(shot, x, y, z, true); done = true; }
        else if(shot.age > 2.2){ detonateBomb(shot, x, y, z, false); done = true; }
      }else{
        shot.vy -= 5.5 * dt;
        shot.mesh.position.x += shot.vx * dt;
        shot.mesh.position.y += shot.vy * dt;
        shot.mesh.position.z += shot.vz * dt;
        x = shot.mesh.position.x; y = shot.mesh.position.y; z = shot.mesh.position.z;
        shot.mesh.rotation.x += dt * 11; shot.mesh.rotation.y += dt * 14;
        if(darkRoot && Math.hypot(x - chaseX, z - chaseZ) < 1.9 && Math.abs(y - 1.3) < 1.8){
          detonateBomb(shot, x, y, z, true); done = true;
        }else if(shot.age > 1.7 || x < .2 || x > ROOM_SIZE - .2 || z < .2 || z > ROOM_SIZE - .2 || y < .15 || y > ROOM_H){
          detonateBomb(shot, x, y, z, false); done = true;
        }
      }
      if(done){
        if(shot.mesh.parent) shot.mesh.parent.remove(shot.mesh);
        bombShots.splice(i, 1);
      }
    }
  }

  function updateChaseActors(dt){
    if(!darkRoot) return;
    const px = player.x, py = player.y;
    const proj = pathOf(px, py);
    const inHallPlayer = px < .85;
    playerS = inHallPlayer ? proj.s : 0;
    if(!barrierStarted && barrierActive && inHallPlayer && playerS >= BARRIER_S - 5.1) startBrightBreak();
    updateBrightBreak(dt);

    if(bombThrowCd > 0) bombThrowCd = Math.max(0, bombThrowCd - dt);
    updateBombPickups(dt);
    updateBombShots(dt);

    // Darklight is faster than the player's sprint; bombs stun, slow and knock him back.
    chaseSpeed = Math.min(CHASE_MAX, CHASE_BASE + runT * CHASE_RAMP);
    if(bombStunT > 0) bombStunT = Math.max(0, bombStunT - dt);
    if(bombSlowT > 0) bombSlowT = Math.max(0, bombSlowT - dt);
    if(chaseGraceT > 0) chaseGraceT = Math.max(0, chaseGraceT - dt);
    const stunned = bombStunT > 0;
    // While the junction seal is up Darklight is channelling it and can't move.
    const channeling = !!activeJunctionBlock();
    let speedNow = (stunned || channeling || chaseGraceT > 0) ? 0 : chaseSpeed * (bombSlowT > 0 ? .58 : 1);
    // Darklight eases off when he gets within 5 units of the player.
    let nearK = 1;
    if(!stunned && !channeling){
      const dgap = Math.hypot(chaseX - px, chaseZ - py);
      if(dgap < 5) nearK = Math.max(.8, .8 + .04 * dgap);
    }

    if(chaseMode === 'room'){
      if(inHallPlayer){
        // Player is in the corridor: Darklight runs for the doorway from
        // wherever he actually is, then enters the hallway at its start.
        const tx = -.35, tz = HALL_Z;
        const ddx = tx - chaseX, ddz = tz - chaseZ;
        const dist = Math.hypot(ddx, ddz);
        if(dist > .001 && speedNow > 0){
          const step = Math.min(dist, speedNow * dt);
          chaseX += ddx / dist * step;
          chaseZ += ddz / dist * step;
        }
        if(chaseX <= .12 && Math.abs(chaseZ - HALL_Z) < 1.6){
          chaseMode = 'hall';
          chaseS = 0;
          const pp = pathPointAt(0);
          chaseX = pp.x; chaseZ = pp.z;
        }
      }else{
        // chase the player directly while still in the room
        const ddx = px - chaseX, ddz = py - chaseZ;
        const dist = Math.hypot(ddx, ddz);
        if(dist > .001 && speedNow > 0){
          const step = Math.min(dist, speedNow * dt * nearK);
          chaseX += ddx / dist * step;
          chaseZ += ddz / dist * step;
        }
      }
    }else{
      // path-follow: Darklight advances along the corridor path toward
      // the player's progress (or back to the doorway when the player
      // left the corridor).
      const targetS = inHallPlayer ? playerS : 0;
      const diff = targetS - chaseS;
      if(!stunned && Math.abs(diff) > .001){
        // in the hallway mode Darklight moves a bit slower (10%)
        const step = Math.min(Math.abs(diff), speedNow * dt * .9 * nearK);
        chaseS += Math.sign(diff) * step;
        if(barrierActive) chaseS = Math.min(chaseS, BARRIER_S - .65);
        chaseS = Math.max(0, Math.min(PATH_LEN, chaseS));
      }
      const pp = pathPointAt(chaseS);
      chaseX = pp.x; chaseZ = pp.z;
    }

    const inHallActor = chaseMode === 'hall' || chaseX < .5;
    const sc = inHallActor ? HALL_ACTOR_SC : ROOM_SC;
    const baseY = inHallActor ? .32 : .12;
    const jx = stunned ? Math.sin(totalT * 47) * .09 : (channeling ? Math.sin(totalT * 29) * .05 : 0);
    const jz = stunned ? Math.cos(totalT * 39) * .09 : (channeling ? Math.cos(totalT * 23) * .05 : 0);
    darkRoot.visible = true;
    const floatY = channeling ? .34 + Math.abs(Math.sin(totalT * 4.2)) * .22 : baseY + Math.sin(totalT * 3.4) * .06;
    darkRoot.position.set(chaseX + jx, floatY, chaseZ + jz);
    darkRoot.scale.setScalar(sc * (1 + .05 * Math.sin(totalT * 5)) * (stunned ? 1 + .04 * Math.sin(totalT * 33) : (channeling ? 1.08 + .04 * Math.sin(totalT * 11) : 1)));
    darkRoot.rotation.set(0, lookYaw(chaseX, chaseZ, px, py, 0), Math.sin(totalT * 9) * .03 + (stunned ? Math.sin(totalT * 40) * .08 : (channeling ? Math.sin(totalT * 15) * .05 : 0)));
    const chaseK = clamp(runT / 25, 0, 1);
    const swipe = Math.sin(totalT * 8);
    if(channeling){
      // arms spread wide, feeding the four PATH BLOCKED seals
      const pulseSeal = Math.abs(Math.sin(totalT * 10));
      poseActor(darkRoot, {
        armLx: -1.5 + .1 * swipe, armRx: -1.5 - .1 * swipe, armLz: -1.1, armRz: 1.1,
        headX: -.14, aura: .3 + .14 * pulseSeal, wingOp: .9 + .08 * pulseSeal,
        light: 6.6 + 3.0 * pulseSeal
      });
    }else if(stunned){
      poseActor(darkRoot, {
        armLx: -.35 + .15 * swipe, armRx: -.35 - .15 * swipe, armLz: -1.35, armRz: 1.35,
        headX: -.22, aura: .12 + .08 * Math.abs(Math.sin(totalT * 26)),
        wingOp: .48 + .12 * Math.sin(totalT * 21), light: 3.0 + 1.4 * Math.abs(Math.sin(totalT * 30))
      });
    }else{
      poseActor(darkRoot, {
        armLx: -1.15 - .15 * swipe, armRx: -1.25 - .15 * Math.sin(totalT * 8 + 1),
        armLz: .25, armRz: -.25, headX: .2, aura: .3 + .15 * chaseK,
        wingOp: .8 + .1 * chaseK, light: 6.2 + 2.2 * chaseK + .8 * Math.sin(totalT * 12)
      });
    }

    // hallway progress callouts
    const hi = inHallPlayer ? hallNumberAtS(playerS) : 0;
    if(hi > hallReached){
      hallReached = hi;
      if(hi === 1) cap('', 'HALLWAY 1 / ' + HALL_COUNT, 'sys', .9, 0);
      else if(hi === HALL_COUNT) cap('', 'HALLWAY ' + HALL_COUNT + ' / ' + HALL_COUNT + ' — THE STAIRS', 'sys', 1.1, 0);
      else sfxTone('sine', 300 + hi * 35, 420 + hi * 40, .25, .08);
    }
    hallIndex = hi;

    // caught by proximity (with the same crucifix attempt window)
    const pd = Math.hypot(chaseX - px, chaseZ - py);
    if(runT > 1.2 && chaseMode === 'hall' && playerS > 4 && pd < 2.15 && !stunned){
      if(typeof heldCrossReady === 'function' && heldCrossReady()) tryDarklightCrucifix();
      startCaught();
    }
  }

  /* --------------------------------------------- locks, escape, catch */
  function applyLock(){
    lockHeld = true; lockProgress = 0; lockBroken = false;
    if(lockGroup) lockGroup.visible = true;
    pulse(.2, 255, 38, 28, .72, .65);
    sfxBoom(.85); sfxZap(.6);
    spawnRing({x: player.x, z: player.y}, 0xff2a24, .6, 4.4, .7, false, .9);
    spawnRing({x: player.x, z: player.y}, 0xff6a3a, .4, 2.8, .5, false, .8);
    spawnSparks({x: player.x, y: 1.2, z: player.y}, 16, 0xff3a2a, 3.8, 1.8, .16);
    updateDom();
  }
  function struggle(amt){
    if(!lockHeld || (stage !== 'showdown' && stage !== 'run')) return;
    lockProgress = Math.min(1, lockProgress + (amt || .15));
    spawnRing({x: player.x, z: player.y}, 0xff3a2a, .5, 2.6, .3, false, .75);
    shakeVal = Math.max(shakeVal, .18);
    sfxZap(.35);
    if(lockProgress >= 1) breakLock();
    updateDom();
  }
  function breakLock(){
    if(lockBroken) return;
    lockBroken = true; lockHeld = false; lockProgress = 1;
    if(lockGroup) lockGroup.visible = false;
    entryLocked = false; if(entrySeal) entrySeal.visible = false; whiteOpen = true;
    resetBarrier();
    resetBombs();
    resetTrapState();
    resetJunctionBlocks();
    runT = 0; T = 0;
    chaseMode = 'room'; chaseS = 0; playerS = 0;
    hallReached = 0; hallIndex = 0;
    if(darkRoot){ chaseX = darkRoot.position.x; chaseZ = darkRoot.position.z; }
    if(brightRoot) brightRoot.visible = false;
    cap('', 'YOU BREAK FREE — RUN!', 'bright', 1.5, 0);
    pulse(.36, 255, 240, 215, .28, .75);
    spawnRing({x: player.x, z: player.y}, 0xffffff, .8, 7.5, .65, false, .95);
    spawnRing({x: player.x, z: player.y}, 0xff5a36, .7, 5.5, .55, false, .85);
    spawnSparks({x: player.x, y: 1.5, z: player.y}, 16, 0xffffff, 5, 2, .2);
    spawnSparks({x: .6, y: 2.4, z: HALL_Z}, 18, 0xcfe2ff, 5, 1.6, .22);
    spawnRing({x: .6, z: HALL_Z}, 0xcfe2ff, .8, 7.5, .7, false, .9);
    spawnRing({x: .6, z: HALL_Z}, 0xff3a2a, .6, 5.0, .55, false, .85);
    sfxBoom(.55); sfxChime(); sfxZap(.5);
    document.body.classList.remove('jeCine');
    setPrompt('');
    // the argument is cut off as Darklight gives chase through the hallways
    stage = 'run';
    runSnd.start();
    updateDom();
  }

  /* --------------------------------------------------- movement + door */
  function updateWhiteDoor(dt){
    if(!entryDoor) return;
    const ud = entryDoor.userData || {};
    const target = whiteOpen ? 1 : 0;
    whiteOpenK += (target - whiteOpenK) * Math.min(1, dt * (whiteOpen ? 7 : 5));
    if(Math.abs(target - whiteOpenK) < .002) whiteOpenK = target;
    const pk = whiteOpenK, pulseK = .5 + .5 * Math.sin(totalT * 5.2);
    if(ud.portal) ud.portal.material.opacity = .16 + .8 * pk * (.9 + .1 * pulseK);
    if(ud.halo) ud.halo.material.opacity = .14 + .76 * pk * (.85 + .15 * pulseK);
    if(ud.light) ud.light.intensity = .7 + 4.2 * pk * (.85 + .15 * pulseK);
    if(entrySeal){
      if(entrySeal.visible !== entryLocked) entrySeal.visible = entryLocked;
      if(entrySeal.visible && entryLocked){
        const u = entrySeal.userData;
        const k = .72 + .28 * Math.abs(Math.sin(totalT * 5.2));
        if(u.mats){ u.mats[0].opacity = .55 + .4 * k; u.mats[1].opacity = .82 + .14 * k; }
        if(u.light) u.light.intensity = 1.8 + 2.2 * k;
        if(u.sig){ u.sig.rotation.z += dt * 1.5; const ss = 1 + .1 * Math.sin(totalT * 6); u.sig.scale.set(ss, ss, ss); }
        if(u.sig2) u.sig2.rotation.z -= dt * 2.2;
      }
    }
  }
  function canStand(x, z){
    const r = .38;
    // west doorway + the twisting ten-hallway corridor are only open during the escape run
    if(x < .85){
      if(stage !== 'run') return false;
      const jb = activeJunctionBlock();
      if(jb){
        const p = HALL_PTS[jb.joint];
        if(Math.abs(x - p.x) > HALL_W / 2 - r || Math.abs(z - p.z) > HALL_W / 2 - r) return false;
      }
      if(!inHallWalkable(x, z, r)) return false;
      if(barrierActive && Math.abs(z - BARRIER_Z) <= HALL_W / 2 && Math.abs(x - BARRIER_X) < .55 + r) return false;
      return true;
    }
    if(x > ROOM_SIZE - .85 || z < .85 || z > ROOM_SIZE - .85) return false;
    for(const s of solids){
      if(Math.abs(x - s.x) < s.hw + r && Math.abs(z - s.z) < s.hd + r) return false;
    }
    // the gas beings fill too much space to walk through (not while fleeing or caught)
    if(stage !== 'run' && stage !== 'caught'){
      if(darkRoot && darkRoot.visible && Math.hypot(x - darkRoot.position.x, z - darkRoot.position.z) < 4.6) return false;
      if(brightRoot && brightRoot.visible && Math.hypot(x - brightRoot.position.x, z - brightRoot.position.z) < 4.6) return false;
    }
    return true;
  }
  function moveRoom(dt){
    const f = ((keys.w || keys.arrowup) ? 1 : 0) - ((keys.s || keys.arrowdown) ? 1 : 0);
    const s = ((keys.d || keys.arrowright) ? 1 : 0) - ((keys.a || keys.arrowleft) ? 1 : 0);
    if(keys.j) player.yaw -= dt * 1.9;
    if(keys.l) player.yaw += dt * 1.9;
    player.pitch = clamp(player.pitch, -1.15, 1.15);
    if(!f && !s){ moving = false; return; }
    const len = Math.hypot(f, s) || 1;
    const nf = f / len, ns = s / len;
    const sp = (keys.shift ? 5.2 : 3.2) * dt;
    const fx = Math.cos(player.yaw), fz = Math.sin(player.yaw);
    const rx = -Math.sin(player.yaw), rz = Math.cos(player.yaw);
    const dx = (fx * nf + rx * ns) * sp, dz = (fz * nf + rz * ns) * sp;
    let moved = false;
    if(canStand(player.x + dx, player.y)){ player.x += dx; moved = true; }
    if(canStand(player.x, player.y + dz)){ player.y += dz; moved = true; }
    moving = moved;
  }
  function moveWhite(dt){
    const f = ((keys.w || keys.arrowup) ? 1 : 0) - ((keys.s || keys.arrowdown) ? 1 : 0);
    const s = ((keys.d || keys.arrowright) ? 1 : 0) - ((keys.a || keys.arrowleft) ? 1 : 0);
    if(keys.j) player.yaw -= dt * 1.9;
    if(keys.l) player.yaw += dt * 1.9;
    const dyaw = player.yaw - lastYaw;
    lastYaw = player.yaw;
    panicTurn += Math.abs(dyaw);
    player.pitch = clamp(player.pitch, -.9, .9);
    if(!f && !s){ moving = false; return; }
    const len = Math.hypot(f, s) || 1;
    const nf = f / len, ns = s / len;
    const sp = (keys.shift ? 5.2 : 3.2) * dt;
    const fx = Math.cos(player.yaw), fz = Math.sin(player.yaw);
    const rx = -Math.sin(player.yaw), rz = Math.cos(player.yaw);
    const dx = (fx * nf + rx * ns) * sp, dz = (fz * nf + rz * ns) * sp;
    player.x = clamp(player.x + dx, -16, 16);
    player.y = clamp(player.y + dz, -16, 16);
    const md = Math.hypot(dx, dz);
    panicDist += md;
    moving = md > .0001;
  }
  function updateLockGroup(dt){
    if(!lockGroup) return;
    const show = lockHeld && (stage === 'showdown' || stage === 'run');
    lockGroup.visible = show;
    if(!show) return;
    lockGroup.position.set(player.x, 0, player.y);
    lockGroup.rotation.y += dt * 1.7;
    const u = lockGroup.userData;
    u.spikes.forEach((sp, i) => {
      sp.position.y = .13 + lockProgress * .07 + Math.sin(totalT * 5 + i * 1.3) * .015;
      sp.scale.y = .4 + lockProgress * .36 + Math.sin(totalT * 8 + i) * .04;
    });
    const s = 1 + lockProgress * .05 + Math.sin(totalT * 9) * .02;
    lockGroup.scale.set(s, 1, s);
  }

  /* ------------------------------------------------------- stage changes */
  function enterComplex(){
    stage = 'arrive'; T = 0; roomT = 0; cues.clear(); capHold = 0;
    world.visible = false; fxRoom.visible = true; fxGroup.visible = false;
    document.body.classList.remove('jeGlitch');
    document.body.classList.add('jeCine');
    player.x = SPAWN.x; player.y = SPAWN.z; player.yaw = SPAWN.yaw; player.pitch = 0;
    player.level = 0; player.floorH = 0; player.vy = 0;
    crouching = false; hidden = null; moving = false;
    for(const k in keys) keys[k] = false;
    entryLocked = true; whiteOpen = false; whiteOpenK = 0; lockHeld = false; lockBroken = false; lockProgress = 0;
    if(entrySeal) entrySeal.visible = true;
    if(lockGroup) lockGroup.visible = false;
    resetActorsInRoom();
    resetChaseState();
    flashVal = 0; tintVal = 0; shakeVal = 0; dlgT = 0; runT = 0;
    fovNow = 74; camera.fov = 74; camera.updateProjectionMatrix();
    clearCap();
    cap('', 'THIS IS NOT WHERE YOU CAME IN.', 'sys', 1.6, 0);
    setPrompt('WASD / ARROWS — WALK · MOUSE — LOOK · SHIFT — RUN');
    try{ requestLock(); }catch(e){}
    updateDom();
  }
  function enterShowdown(){
    stage = 'showdown'; T = 0; dlgT = 0; cues.clear(); capHold = 0;
    clearCap();
    setPrompt('');
    updateDom();
  }
  function enterWhiteRoom(){
    stage = 'white'; T = 0; whiteT = 0; whiteActive = true;
    whiteDarkShown = false;
    panicDist = 0; panicTurn = 0;
    clearCap(); promptText = '';
    if(promptEl){ promptEl.style.display = 'none'; promptEl.textContent = ''; }
    capHold = 0;
    if(lockGroup) lockGroup.visible = false;
    if(entrySeal) entrySeal.visible = false;
    resetJunctionBlocks();
    clearArenaShots();
    for(const r of rings){ r.life = 0; r.mesh.visible = false; }
    for(const s of sparks){ s.life = 0; s.mesh.visible = false; }
    if(darkRoot){ darkRoot.visible = false; darkRoot.scale.setScalar(ROOM_SC); darkRoot.rotation.set(0, 0, 0); }
    if(brightRoot) brightRoot.visible = false;
    if(fxRoom) fxRoom.visible = false;
    if(arenaRoom) arenaRoom.visible = false;
    if(whiteRoom) whiteRoom.visible = true;
    hideTrapFx();
    document.body.classList.remove('jeGlitch', 'jeCine');
    player.x = 0; player.y = 0; player.yaw = 0; player.pitch = 0; lastYaw = 0;
    player.level = 0; player.floorH = 0; player.vy = 0;
    hidden = null; crouching = false; moving = false;
    for(const k in keys) keys[k] = false;
    flashVal = 1; tintVal = 0; shakeVal = 0;
    resetBombs();
    runSnd.stop(.18);
    endSnd.start();
    sfxChime(); sfxWhoosh();
    try{ requestLock(); }catch(e){}
    updateDom();
  }
  function startCaught(){
    stage = 'caught'; T = 0; caughtT = 0;
    caughtFrom = { x: darkRoot ? darkRoot.position.x : DK_PUSHED.x, z: darkRoot ? darkRoot.position.z : DK_PUSHED.z };
    moving = false; lockHeld = false;
    clearBombShots();
    runSnd.stop(.2);
    resetJunctionBlocks();
    if(lockGroup) lockGroup.visible = false;
    for(const k in keys) keys[k] = false;
    setPrompt(''); capT = 0; capHold = 0;
    if(capEl) capEl.className = '';
    if(capLineEl) capLineEl.textContent = '';
    if(capNameEl) capNameEl.textContent = '';
    document.body.classList.remove('jeCine');
    try{ if(document.pointerLockElement && document.exitPointerLock) document.exitPointerLock(); }catch(e){}
    sfxBoom(1); sfxZap(1); pulse(.9, 255, 24, 16, 1, 1);
    spawnRing({x: player.x, z: player.y}, 0xff2a24, 1, 9, .7, false, .95);
    spawnSparks({x: player.x, y: 1.4, z: player.y}, 20, 0xff3a2a, 5, 1.5, .22);
    tintRGB = [255, 28, 20]; tintVal = 1;
    updateDom();
  }
  function retryRun(){
    if(stage !== 'caught') return;
    if(deadEl){ deadEl.classList.remove('show'); deadEl.style.display = 'none'; }
    player.x = SPAWN.x; player.y = SPAWN.z; player.yaw = SPAWN.yaw; player.pitch = 0;
    player.level = 0; player.floorH = 0; player.vy = 0;
    hidden = null; crouching = false; moving = false;
    for(const k in keys) keys[k] = false;
    stage = 'showdown'; T = 0; dlgT = 3.28; runT = 0; caughtT = 0;
    cues.clear(); cues.add('ln0'); cues.add('ln1'); cues.add('lock');
    entryLocked = true; whiteOpen = false; whiteOpenK = 0;
    if(entrySeal) entrySeal.visible = true;
    resetActorsInRoom();
    resetChaseState();
    darkRoot.visible = true;
    darkRoot.position.set(DK_HOME.x, .12, DK_HOME.z);
    darkRoot.scale.setScalar(ROOM_SC);
    flashVal = 0; tintVal = 0; shakeVal = 0; capHold = 0; capT = 0;
    clearCap();
    runSnd.stop(.15); endSnd.stop(.25);
    lockHeld = false; lockProgress = 0; lockBroken = false;
    applyLock();
    cap('DARKLIGHT', 'HAHAHAHAHAHAHAHAHAA.', 'dark', 2.7, 0);
    document.body.classList.remove('jeGlitch');
    document.body.classList.add('jeCine');
    paused = false;
    try{ requestLock(); }catch(e){}
    updateDom();
  }
  function scheduleDialogue(){
    for(let i = 0; i < DLG.length; i++){
      const d = DLG[i];
      if(dlgT >= d.t && once('ln' + i)) cap(d.who, d.line, d.tone, d.dur, 0);
    }
    if(dlgT >= DIA.lock && once('lock')){
      applyLock();
    }
    if(dlgT >= DIA.push && once('push')){
      if(brightRoot) brightRoot.visible = true;
      sfxWhoosh(); sfxBoom(.45);
      spawnRing({x: BR_HOME.x, z: BR_HOME.z}, 0x9affbf, 1, 9, .7, false, .85);
      pulse(.25, 150, 255, 185, .25, .5);
    }
    if(dlgT >= DIA.pushHit && once('pushHit')){
      const mx = (DK_HOME.x + DK_PUSHED.x) / 2 + .4, mz = (DK_HOME.z + DK_PUSHED.z) / 2 + .4;
      sfxBoom(.9); sfxZap(.45);
      pulse(.4, 255, 70, 45, .45, .85);
      spawnRing({x: mx, z: mz}, 0xffffff, .8, 8, .6, false, .9);
      spawnRing({x: DK_HOME.x, z: DK_HOME.z}, 0xff3a2a, .8, 7, .55, false, .85);
      spawnSparks({x: mx, y: 3.4, z: mz}, 16, 0x9affbf, 5.5, 1.2, .2);
    }
  }

  function withCrossHint(text){
    if(typeof hasCross === 'undefined' || !hasCross || typeof held === 'undefined' || held !== 'cross') return text;
    const hint = 'HOLDING THE CRUCIFIX';
    return text ? text + ' · ' + hint : hint;
  }

  /* The Wait What? attempt: holding the crucifix when Darklight's attack would
     land fails because Darklight is the crucifying magic itself. Darklight is
     never banished by this. */
  function tryDarklightCrucifix(){
    if(dead || !started || menuOn || paused) return false;
    if(typeof heldCrossReady === 'function' ? !heldCrossReady() : !(typeof hasCross !== 'undefined' && hasCross && held === 'cross')) return false;
    if(cross.on) return false;
    if(typeof consumeHeldCross === 'function') consumeHeldCross();
    else { hasCross = false; held = 'flash'; try{ hud(); }catch(e){} }
    darkCrossTried = true; darkCrossT = 0;
    try{ pulse(.75, 255, 55, 40, .9, .75); sfxBoom(.7); sfxZap(.9); sfxWhoosh(); }catch(e){}
    try{
      const dkx = darkRoot ? darkRoot.position.x : DK_HOME.x;
      const dkz = darkRoot ? darkRoot.position.z : DK_HOME.z;
      spawnRing({x:player.x, z:player.y}, 0xffd75e, .7, 5, .55, false, .85);
      spawnSparks({x:dkx, y:2.1, z:dkz}, 18, 0xff5a3a, 5, 1.2, .22);
      spawnRing({x:dkx, z:dkz}, 0xff2a24, .75, 6, .5, false, .8);
    }catch(e){}
    try{ cap('DARKLIGHT', 'You cannot crucify the crucifying magic. Darklight IS the crucifixion.', 'dark', 3.4, 0); }catch(e){}
    try{ if(typeof say === 'function') say('The crucifix crumbles to ash — Darklight is the crucifying magic!', 3.2); }catch(e){}
    try{ window.Achievements && window.Achievements.unlock && window.Achievements.unlock('wait_what'); }catch(e){}
    return true;
  }

  /* ------------------------------------------------------------ tick */
  function tick(dt){
    if(dt > .05) dt = .05;
    T += dt; totalT += dt;
    shakeVal = Math.max(0, shakeVal - dt * (2.2 + shakeVal * 1.8));
    flashVal = Math.max(0, flashVal - dt * 2.2);
    tintVal = Math.max(0, tintVal - dt * 1.7);
    capT = Math.max(0, capT - dt);
    capHold = Math.max(0, capHold - dt);
    if(runSnd.wanted && !runSnd.src) runSnd.start();
    if(endSnd.wanted && !endSnd.src) endSnd.start();

    if(stage === 'glitch'){
      if(T >= .15 && once('g1')) cap('', 'CROSSING 25', 'sys', 1.0);
      if(T >= .9 && once('g2')) cap('', 'REALITY ERROR', 'sys', 1.1);
      if(Math.sin(T * 51) > .95) flashVal = Math.max(flashVal, .16);
      if(T >= 1.55 && once('g3')){ sfxZap(.8); sfxBoom(.7); }
      updatePools(dt);
      if(T >= G.glitch) enterComplex();
    }
    else if(stage === 'arrive'){
      roomT += dt;
      updateWhiteDoor(dt);
      if(T >= 1.0){
        if(once('form')){ sfxBoom(.6); sfxTone('sine', 46, 30, 1.6, .3); pulse(.12, 255, 40, 28, .5, .25); }
        const k = ease(clamp((T - 1.0) / 1.6, 0, 1));
        darkRoot.visible = true;
        darkRoot.position.set(DK_HOME.x, .12 - 3.4 * (1 - k), DK_HOME.z);
        darkRoot.scale.setScalar(ROOM_SC * (.25 + .75 * k));
        darkRoot.rotation.set(0, lookYaw(DK_HOME.x, DK_HOME.z, player.x, player.y, .25), 0);
        poseActor(darkRoot, {
          armLx: -.4 - .3 * k, armRx: -.4 - .3 * k, armLz: -.9 + .2 * k, armRz: .9 - .2 * k,
          headX: .08, aura: .06 + .14 * k, wingOp: .45 + .2 * k, light: 1.0 + 3.8 * k + .5 * Math.sin(totalT * 7) * k
        });
        if(T >= 2.15 && once('formRise')) spawnRing({x: DK_HOME.x, z: DK_HOME.z}, 0xff2a24, .8, 9, .8, false, .8);
      }
      moveRoom(dt);
      setPrompt(roomT < 2.6 ? 'WASD / ARROWS — WALK · MOUSE — LOOK · SHIFT — RUN' : withCrossHint(''));
      updatePools(dt);
      if(T >= G.arrive) enterShowdown();
    }
    else if(stage === 'showdown'){
      roomT += dt; dlgT += dt;
      updateWhiteDoor(dt);
      scheduleDialogue();
      updateShowActors();
      updateLockGroup(dt);
      updatePools(dt);
      if(lockHeld){
        // held by Darklight's locks: look around and mash to break free
        player.pitch = clamp(player.pitch, -1.15, 1.15);
        moving = false;
        lockProgress = Math.max(0, lockProgress - dt * .022);
        setPrompt(withCrossHint('BREAK FREE — MASH E / SPACE / CLICK'));
      }else{
        // before the locks land the player can still walk and look
        moveRoom(dt);
        setPrompt(withCrossHint(''));
      }
      if(lockHeld && lockProgress >= 1) breakLock();
    }
    else if(stage === 'run'){
      roomT += dt; dlgT += dt; runT += dt;
      updateWhiteDoor(dt);
      updateLockGroup(dt);
      updatePools(dt);
      moveRoom(dt);
      updateJunctionBlocks(dt);
      if(checkFakeDoors()){ updateDom(); return; }
      updateChaseActors(dt);
      updateBarrierBurst(dt);
      if(stage !== 'run'){ updateDom(); return; }
      // prompt reads out the hallway count and warns when Darklight closes in
      let ptxt = hallIndex > 0 ? 'HALLWAY ' + hallIndex + '/' + HALL_COUNT : 'RUN — FOLLOW THE HALLWAYS TO THE WHITE DOOR';
      for(let j = 1; j < HALL_COUNT; j++){
        const jp = HALL_PTS[j];
        if(Math.hypot(player.x - jp.x, player.y - jp.z) < 9){ ptxt = '4-WAY JUNCTION — CHOOSE THE TRUE HALLWAY'; break; }
      }
      if(activeJunctionBlock()) ptxt = 'PATH BLOCKED — DARKLIGHT IS CLOSING IN';
      if(barrierActive && (barrierStarted || hallIndex >= 5)) ptxt = 'THE WAY IS BLOCKED!';
      if(hallIndex >= HALL_COUNT) ptxt = 'THE STAIRS — CLIMB UP!';
      if(nearBomb) ptxt += ' · [E] TAKE BOMB';
      const gap = Math.hypot(chaseX - player.x, chaseZ - player.y);
      if(gap < 6.5) ptxt += ' — DARKLIGHT IS CLOSE!';
      setPrompt(withCrossHint(ptxt));
      // reaching the stairwell at the end of hallway 20 leads up to the ending room
      if(player.x < HALL_END_X + 2.6 && Math.abs(player.y - HALL_END_Z) < 2.2){
        enterArena();
        updateDom();
        return;
      }
    }
    else if(stage === 'arena'){
      updatePools(dt);
      moveArena(dt);
      updateArena(dt);
      if(stage !== 'arena'){ updateDom(); return; }
      updateDom();
    }
    else if(stage === 'trap'){
      updateFakeDoorTrap(dt);
      if(stage === 'card') return;
    }
    else if(stage === 'caught'){
      caughtT += dt;
      tintRGB = [255, 28, 20];
      tintVal = Math.max(tintVal, .95 - caughtT * .1);
      shakeVal = Math.max(shakeVal, .55 - caughtT * .25);
      // Darklight lunges right into the player's face
      if(darkRoot){
        const k = ease(clamp(caughtT / .32, 0, 1));
        const fx = Math.cos(player.yaw), fz = Math.sin(player.yaw);
        const tx = player.x + fx * 2.6, tz = player.y + fz * 2.6;
        const dkx = caughtFrom.x + (tx - caughtFrom.x) * k;
        const dkz = caughtFrom.z + (tz - caughtFrom.z) * k;
        const caughtBase = player.x < .6 ? HALL_ACTOR_SC : ROOM_SC;
        darkRoot.visible = true;
        darkRoot.position.set(dkx, (player.x < .6 ? .25 : .05) - .25 * k, dkz);
        darkRoot.scale.setScalar(caughtBase * (1 + .28 * k));
        darkRoot.rotation.set(0, lookYaw(dkx, dkz, player.x, player.y, 0), Math.sin(totalT * 30) * .02 * k);
        poseActor(darkRoot, {
          armLx: -1.35 - .2 * k, armRx: -1.35 - .2 * k, armLz: .22, armRz: -.22,
          headX: .28, aura: .35 + .15 * k, wingOp: .9, light: 7 + 2 * Math.sin(totalT * 18)
        });
      }
      if(brightRoot && brightRoot.visible){
        brightRoot.rotation.y = lookYaw(brightRoot.position.x, brightRoot.position.z, player.x, player.y, 0);
        poseActor(brightRoot, {armLx: -.25, armRx: -.25, armLz: -.95, armRz: .95, headX: -.1, aura: .12, wingOp: .58, light: 3.2});
      }
      updateWhiteDoor(dt);
      updatePools(dt);
      setPrompt('');
      if(caughtT >= .7 && once('deadOv')){
        showDeadOverlay('caught');
      }
    }
    else if(stage === 'white'){
      whiteT += dt;
      moveWhite(dt);
      if(whiteBlob) whiteBlob.position.set(player.x, .012, player.y);
      setPrompt('');
      if(!whiteDarkShown && whiteT >= WHITE_RETURN_DELAY){
        whiteDarkShown = true;
        if(darkRoot){
          darkRoot.visible = true;
          darkRoot.scale.setScalar(ROOM_SC * .95);
        }
        pulse(.46, 255, 36, 26, .4, .55);
        spawnRing({x: player.x + Math.cos(player.yaw) * 4.2, z: player.y + Math.sin(player.yaw) * 4.2}, 0xff2a24, .7, 7.5, .65, false, .9);
        spawnSparks({x: player.x + Math.cos(player.yaw) * 4.2, y: 1.5, z: player.y + Math.sin(player.yaw) * 4.2}, 24, 0xff4a2a, 5.2, 2.0, .22);
        sfxBoom(.85); sfxZap(.5); sfxWhoosh();
        cap('DARKLIGHT', WHITE_RETURN_LINE, 'dark', 4.5, 0);
      }
      if(whiteDarkShown && darkRoot){
        const fx = Math.cos(player.yaw), fz = Math.sin(player.yaw);
        const dx = player.x + fx * 4.2;
        const dz = player.y + fz * 4.2;
        darkRoot.visible = true;
        darkRoot.position.set(dx, .18 + Math.sin(totalT * 2.4) * .08, dz);
        darkRoot.rotation.set(0, lookYaw(dx, dz, player.x, player.y, 0), Math.sin(totalT * 8) * .035);
        const loom = .5 + .5 * Math.sin(totalT * 3.4);
        darkRoot.scale.setScalar(ROOM_SC * .95 * (1 + .045 * Math.sin(totalT * 6)));
        poseActor(darkRoot, {
          armLx: -.55 - .4 * loom, armRx: -.55 - .4 * loom, armLz: -1.2, armRz: 1.2,
          headX: .05, aura: .3 + .1 * loom, wingOp: .86 + .08 * loom,
          light: 6.8 + 2.2 * loom + .8 * Math.sin(totalT * 9)
        });
      }
      // Darklight's return ends the run; panic just brings the card on sooner.
      if(whiteDarkShown && (panicDist >= PANIC_DIST || panicTurn >= PANIC_TURN)){
        showCard('panic'); return;
      }
      if(whiteT >= WHITE_RETURN_DELAY + WHITE_RETURN_HOLD || whiteT >= WHITE_CALM){
        showCard('calm'); return;
      }
    }
    updateDom();
  }

  /* ------------------------------------------------- look + camera */
  function applyLook(){
    if(stage === 'idle') return;
    if(!sceneRefs) scanRefs();
    const whiteLook = whiteActive && (stage === 'white' || stage === 'card');
    const darkEl = document.getElementById('dark');
    if(darkEl) darkEl.style.opacity = '0';
    // the base game vignette would dirty the all-white room
    const vigEl = document.getElementById('vig');
    if(vigEl) vigEl.style.opacity = whiteLook ? '0' : '';
    try{ flashLight.intensity = 0; beam.intensity = 0; redLight.intensity = 0; }catch(e){}
    try{ flashView.visible = false; crossView.visible = false; }catch(e){}
    if(whiteLook){
      // all-white room: nothing in it but the player
      scene.background.setHex(0xffffff);
      scene.fog.color.setHex(0xffffff);
      scene.fog.density = .003;
      if(sceneRefs.sun) sceneRefs.sun.intensity = 1.0;
      if(sceneRefs.hemi) sceneRefs.hemi.intensity = .8;
      try{ ambient.intensity = 1.05; }catch(e){}
      try{ if(typeof underDustPoints !== 'undefined' && underDustPoints) underDustPoints.visible = false; }catch(e){}
      world.visible = false;
      fxGroup.visible = false;
      if(roomBuilt) fxRoom.visible = false;
      if(arenaRoom) arenaRoom.visible = false;
      if(whiteRoom) whiteRoom.visible = true;
      try{
        if(typeof playerRig !== 'undefined' && playerRig){
          playerRig.visible = true;
          if(typeof avatarHead !== 'undefined' && avatarHead) avatarHead.visible = true;
          // undo the first-person offset so the avatar renders whole in third person
          if(typeof rigTorso !== 'undefined' && rigTorso) rigTorso.position.z = 0;
          if(typeof avatarSkirt !== 'undefined' && avatarSkirt) avatarSkirt.position.z = 0;
          if(typeof rigLegs !== 'undefined') for(const l of rigLegs) l.position.z = 0;
          if(typeof rigShoes !== 'undefined') for(const sh of rigShoes) sh.position.z = 0;
        }
      }catch(e){}
      return;
    }
    let bg = 0x070809, fc = 0x0b0d10, fd = .02, sun = 0, hemi = 0, amb = .3;
    if(stage === 'glitch'){
      const f = clamp(flashVal, 0, 1);
      bg = 0x160408; fc = 0x26060d; fd = .036; sun = .28 + f; hemi = .26 + f; amb = .2;
    }else if(stage === 'arena'){
      // the ending staircase, big room and white-door landing
      bg = 0x07090c; fc = 0x0b0e12; fd = .012; sun = 0; hemi = 0; amb = .86;
    }else{
      // inside the two-room complex (arrive / showdown / run / caught)
      const f = clamp(flashVal, 0, 1) * .18;
      bg = 0x07090c; fc = 0x0b0e12; fd = .016; sun = 0; hemi = 0; amb = .5 + f;
    }
    scene.background.setHex(bg);
    scene.fog.color.setHex(fc);
    scene.fog.density = fd;
    if(sceneRefs.sun) sceneRefs.sun.intensity = sun;
    if(sceneRefs.hemi) sceneRefs.hemi.intensity = hemi;
    try{ ambient.intensity = amb; }catch(e){}
    try{ if(typeof underDustPoints !== 'undefined' && underDustPoints) underDustPoints.visible = (stage === 'glitch'); }catch(e){}
    if(whiteRoom) whiteRoom.visible = false;
    const roomStage = (stage === 'arrive' || stage === 'showdown' || stage === 'run' || stage === 'caught' || stage === 'trap');
    // hide the blocky player rig in first-person scenes; the white room re-enables it above
    try{ if(typeof playerRig !== 'undefined' && playerRig) playerRig.visible = false; }catch(e){}
    world.visible = (stage === 'glitch');
    fxGroup.visible = false;
    if(roomBuilt) fxRoom.visible = roomStage;
    if(arenaRoom) arenaRoom.visible = (stage === 'arena');
  }

  function setFov(f){
    if(Math.abs(f - fovNow) > .01){
      fovNow = f; camera.fov = f; camera.updateProjectionMatrix();
    }
  }
  function overrideCamera(){
    if(stage === 'idle' || !camera) return;
    const whiteLook = whiteActive && (stage === 'white' || stage === 'card');
    if(whiteLook){
      // third-person view of the player alone in the all-white room
      const fx = Math.cos(player.yaw), fz = Math.sin(player.yaw);
      const rx = -Math.sin(player.yaw), rz = Math.cos(player.yaw);
      const pitch = clamp(player.pitch, -.8, .8);
      const px = player.x - fx * 4.6 + rx * 1.15;
      const pz = player.y - fz * 4.6 + rz * 1.15;
      const py = 2.75 + pitch * 1.5 + Math.sin(totalT * 1.3) * .04;
      camera.position.set(px, py, pz);
      camera.up.set(0, 1, 0);
      camera.lookAt(player.x + fx * .35, 1.12, player.y + fz * .35);
      setFov(60);
      return;
    }
    const j = k => Math.sin(T * 29.3 + k * 17.1);
    if(stage === 'glitch'){
      const eyeY = 1.62, amp = .06 + shakeVal * .1;
      camera.position.set(A.x + j(1) * amp, eyeY + j(2) * amp * .7, A.z + j(3) * amp);
      camera.up.set(0, 1, 0);
      camera.rotation.set(.05 + Math.sin(T * 19) * .07, -(A.yaw + j(4) * .13) - Math.PI / 2, Math.sin(T * 37) * .025, 'YXZ');
      setFov(78); return;
    }
    // arrive / showdown / run / arena / caught: first-person from the player's eyes
    let px = player.x, py = 1.62 + (player.floorH || 0), pz = player.y, roll = 0, fov = 74;
    if((stage === 'run' || stage === 'arena') && moving){
      py += Math.sin(totalT * (keys.shift ? 15 : 10)) * .04;
      fov += keys.shift ? 3 : 1.5;
    }
    if(shakeVal > .001){
      px += j(1) * shakeVal * .05; py += j(2) * shakeVal * .04; pz += j(3) * shakeVal * .05;
      roll = j(5) * shakeVal * .04;
    }
    camera.position.set(px, py, pz);
    camera.up.set(0, 1, 0);
    if((stage === 'caught' || stage === 'trap') && darkRoot){
      const isTrap = stage === 'trap';
      const k = ease(clamp((isTrap ? trapT : caughtT) / .35, 0, 1));
      const ky = Math.atan2(darkRoot.position.z - player.y, darkRoot.position.x - player.x);
      let dyaw = ky - player.yaw; while(dyaw > Math.PI) dyaw -= Math.PI * 2; while(dyaw < -Math.PI) dyaw += Math.PI * 2;
      const cy = player.yaw + dyaw * k;
      const kp = isTrap ? .16 : .5;
      camera.rotation.set(player.pitch + (kp - player.pitch) * k, -cy - Math.PI / 2, roll, 'YXZ');
    }else{
      camera.rotation.set(player.pitch, -player.yaw - Math.PI / 2, roll, 'YXZ');
    }
    setFov(fov);
  }

  /* ------------------------------------------------------- card + reset */
  function showCard(reason){
    if(stage === 'card') return;
    ensureDom();
    const isBad = reason === 'fake';
    cardReason = isBad ? 'fake' : (reason || 'calm');
    stage = 'card'; cues.clear(); moving = false; promptText = '';
    whiteActive = !isBad;
    if(promptEl){ promptEl.style.display = 'none'; promptEl.textContent = ''; }
    flashVal = 0; tintVal = 0; capT = 0; capHold = 0; lockHeld = false;
    if(lockGroup) lockGroup.visible = false;
    resetJunctionBlocks();
    if(isBad) hideTrapFx();
    if(arenaRoom) arenaRoom.visible = false;
    if(darkRoot) darkRoot.visible = !isBad && whiteActive && whiteDarkShown;
    if(brightRoot) brightRoot.visible = false;
    for(const r of rings){ r.life = 0; r.mesh.visible = false; }
    for(const s of sparks){ s.life = 0; s.mesh.visible = false; }
    if(deadEl){ deadEl.classList.remove('show'); deadEl.style.display = 'none'; }
    for(const k in keys) keys[k] = false;
    document.body.classList.remove('jeGlitch', 'jeCine');
    document.body.classList.add('jeActive');
    try{ if(document.pointerLockElement && document.exitPointerLock) document.exitPointerLock(); }catch(e){}
    if(capEl) capEl.className = '';
    if(fxEl) fxEl.style.display = 'none';
    const ov = $('endOv'), h = ov && ov.querySelector('h1'), et = $('endText');
    const cont = $('endContinueBtn'), ask = ov && ov.querySelector('.endAsk');
    const tail = 'The Jurassic Escape — and The Escape Series — ends here.';
    if(isBad){
      if(ov) ov.classList.add('jeBad');
      if(h) h.textContent = 'BAD ENDING — THE WRONG WHITE DOOR';
      if(et) et.textContent = 'You walked into a fake white door. A red cage slammed shut around you in the false hallway, and Darklight took his time torturing you. There is no escape this way. ' + tail;
      if(cont) cont.style.display = 'none';
      if(ask){ ask.style.display = 'none'; ask.textContent = 'Continue?'; }
    }else{
      if(ov) ov.classList.remove('jeBad');
      if(h) h.textContent = 'THERE IS NO ESCAPE';
      if(et){
        const line = '\u201c' + WHITE_RETURN_LINE + '\u201d';
        et.textContent = cardReason === 'panic'
          ? 'You ran ' + hallCountWord(HALL_COUNT) + ' hallways, climbed into the final room, destroyed Darklight with twenty bombs and went downstairs to the white door. You throw yourself around the white room — but it was never empty. Darklight rises out of the white and says: ' + line + ' There is no escape. ' + tail
          : 'You ran ' + hallCountWord(HALL_COUNT) + ' hallways, climbed into the final room, destroyed Darklight with twenty bombs and went downstairs to the white door. In the white room Darklight rises again and says: ' + line + ' There is no escape. ' + tail;
      }
      if(cont) cont.style.display = 'none';
      if(ask){ ask.style.display = 'none'; ask.textContent = 'Continue?'; }
    }
    if(ov){ ov.classList.add('jeEnd'); ov.style.display = 'flex'; ov.classList.remove('closing'); }
    try{ if(typeof stopCrucifixAudio === 'function') stopCrucifixAudio(.08); }catch(e){}
    if(!isBad){
      try{ if(window.Jurassic && typeof Jurassic.setDone === 'function') Jurassic.setDone(true); }catch(e){}
      try{ window.Achievements && window.Achievements.unlock && window.Achievements.unlock('jurassic_win'); }catch(e){}
      try{ markSeriesComplete('jurassic'); }catch(e){}
      try{ if(typeof slotsUnlocked !== 'undefined' && activeSlot > 0) saveSession(activeSlot); }catch(e){}
    }
    paused = true;
    updateDom();
  }

  function resetFinale(){
    if(stage === 'idle' && !fxEl) return;
    stage = 'idle'; T = 0; totalT = 0; roomT = 0; dlgT = 0; runT = 0; caughtT = 0; whiteT = 0;
    darkCrossTried = false; darkCrossT = 0;
    cardReason = 'calm';
    try{ if(typeof stopCrucifixAudio === 'function') stopCrucifixAudio(.08); }catch(e){}
    cues = new Set();
    lockHeld = false; lockProgress = 0; lockBroken = false;
    entryLocked = false; whiteOpen = false; whiteOpenK = 0;
    whiteActive = false; whiteDarkShown = false; panicDist = 0; panicTurn = 0; lastYaw = 0;
    if(entrySeal) entrySeal.visible = false;
    shakeVal = 0; flashVal = 0; tintVal = 0; capT = 0; capHold = 0; promptText = '';
    runSnd.stop(.3); endSnd.stop(.5);
    document.body.classList.remove('jeActive', 'jeGlitch', 'jeCine');
    if(fxEl) fxEl.style.display = 'none';
    if(deadEl){ deadEl.classList.remove('show'); deadEl.style.display = 'none'; }
    trapOverlayShown = false;
    if(glitchEl) glitchEl.style.opacity = '0';
    if(flashEl) flashEl.style.opacity = '0';
    if(tintEl){ tintEl.style.opacity = '0'; tintEl.style.background = 'transparent'; }
    if(lockEl) lockEl.style.opacity = '0';
    if(promptEl){ promptEl.style.display = 'none'; promptEl.textContent = ''; }
    if(capEl) capEl.className = '';
    const vigEl = document.getElementById('vig');
    if(vigEl) vigEl.style.opacity = '';
    if(fxGroup) fxGroup.visible = false;
    if(fxRoom) fxRoom.visible = false;
    if(arenaRoom) arenaRoom.visible = false;
    if(whiteRoom) whiteRoom.visible = false;
    resetChaseState();
    resetArenaState();
    if(darkRoot) darkRoot.visible = false;
    try{ if(window.Jurassic && typeof Jurassic.setFranksVisible === 'function') Jurassic.setFranksVisible(true); }catch(e){}
    if(typeof world !== 'undefined' && world) world.visible = true;
    if(doorGroup) doorGroup.visible = false;
    if(lockGroup) lockGroup.visible = false;
    for(const r of rings){ r.life = 0; r.mesh.visible = false; }
    for(const s of sparks){ s.life = 0; s.mesh.visible = false; }
    if(typeof camera !== 'undefined' && camera && camera.fov !== 74){ camera.fov = 74; camera.updateProjectionMatrix(); }
    fovNow = 74;
    const ov = $('endOv');
    if(ov && ov.classList.contains('jeEnd')){
      ov.classList.remove('jeEnd', 'jeBad');
      ov.style.display = 'none';
      const ask = ov.querySelector('.endAsk');
      if(ask) ask.textContent = 'Continue?';
    }
    if(ov) ov.classList.remove('jeBad');
  }

  function syncHallLayoutForMods(){
    const want = hallCountForMods();
    if(want === HALL_COUNT) return;
    rebuildHallData(want);
    while(fxRoom.children.length) fxRoom.remove(fxRoom.children[0]);
    solids.length = 0;
    bombPickups.length = 0;
    bombFxGroup = null;
    barrierGroup = null; barrierLight = null; barrierPieces.length = 0; barrierSealMeshes.length = 0;
    barrierActive = true; barrierStarted = false; barrierBroken = false; barrierEventT = 0; barrierBurstT = 0;
    roomBuilt = false;
    resetTrapState();
    resetJunctionBlocks();
  }
  function begin(){
    ensureDom();
    buildActors();
    syncHallLayoutForMods();
    buildFinalRoom();
    buildArena();
    buildWhiteRoom();
    resetFinale();
    // Anchor the opening glitch on the player's arrival spot at crossing 25.
    if(!(isFinite(player.x) && isFinite(player.y) && player.x > 1 && player.x < 49 && player.y > 1 && player.y < 49)){
      player.x = 25; player.y = 43; player.yaw = -Math.PI / 2;
    }
    A = {x: player.x, z: player.y, yaw: player.yaw};
    F = {x: Math.cos(A.yaw), z: Math.sin(A.yaw)};
    R = {x: -Math.sin(A.yaw), z: Math.cos(A.yaw)};
    paused = false; hidden = null; crouching = false; moving = false;
    player.level = 0; player.floorH = 0; player.vy = 0;
    try{ document.body.classList.remove('frankWarn'); }catch(e){}
    const jc = document.getElementById('jCaught'); if(jc) jc.style.display = 'none';
    for(const k in keys) keys[k] = false;
    try{ if(document.pointerLockElement && document.exitPointerLock) document.exitPointerLock(); }catch(e){}
    scanRefs();
    for(const r of rings){ r.life = 0; r.mesh.visible = false; }
    for(const s of sparks){ s.life = 0; s.mesh.visible = false; }
    resetActorsInRoom();
    fxGroup.visible = false; fxRoom.visible = false; if(arenaRoom) arenaRoom.visible = false; if(whiteRoom) whiteRoom.visible = false; world.visible = true;
    document.body.classList.add('jeActive', 'jeGlitch', 'jeCine');
    try{ if(window.Jurassic && typeof Jurassic.setDone === 'function') Jurassic.setDone(false); }catch(e){}
    try{ if(window.Jurassic && typeof Jurassic.setFranksVisible === 'function') Jurassic.setFranksVisible(false); }catch(e){}
    // The finale arms the player with a crucifix so the Darklight attempt is
    // always possible in normal play as well as from the admin jump.
    if(typeof hasCross !== 'undefined'){
      if(!hasCross) hasCross = true;
      held = 'cross';
      try{ cross.on = false; hud(); }catch(e){}
    }
    darkCrossTried = false; darkCrossT = 0;
    try{ if(typeof stopCrucifixAudio === 'function') stopCrucifixAudio(.08); }catch(e){}
    // silence the in-game bed; the run track starts when the player breaks free
    try{ if(typeof stopGameMusic === 'function') stopGameMusic(.8); }catch(e){}
    stage = 'glitch'; T = 0; totalT = 0; cues.clear();
    cap('', 'CROSSING 25', 'sys', 1.3);
    setPrompt('');
    updateDom();
    sfxZap(.5); sfxTone('sine', 52, 38, 1.8, .22);
  }

  /* ------------------------------------------------------------- hooks */
  const _jePrevUpdate = update;
  update = function(dt){
    if(stage !== 'idle'){
      if(stage === 'card' || (stage === 'trap' && trapOverlayShown)){ paused = true; moving = false; return; }
      paused = false;
      tick(dt == null ? .016 : dt);
      try{ autoSaveT = 0; }catch(e){}
      return;
    }
    return _jePrevUpdate.apply(this, arguments);
  };

  const _jePrevRestart = restart;
  restart = function(){
    if(stage !== 'idle') resetFinale();
    return _jePrevRestart.apply(this, arguments);
  };

  const _jePrevQuit = quitToMenu;
  quitToMenu = function(){
    if(stage !== 'idle') resetFinale();
    return _jePrevQuit.apply(this, arguments);
  };

  const _jePrevInteract = interact;
  interact = function(){
    if(stage !== 'idle'){
      if(stage === 'caught'){ if(caughtT > .45) retryRun(); return; }
      if(lockHeld && (stage === 'showdown' || stage === 'run')){ struggle(.16); return; }
      if(stage === 'run' && nearBomb){ collectBomb(); return; }
      if(stage === 'arena'){
        if(arenaPhase === 'standoff' && arenaNearBomb) collectArenaBombs();
        else if(arenaPhase === 'armed') throwArenaBombs();
        return;
      }
      return;
    }
    return _jePrevInteract.apply(this, arguments);
  };

  const _jePrevApplyState = applyState;
  applyState = function(s){
    const r = _jePrevApplyState.apply(this, arguments);
    try{
      if(window.Jurassic && Jurassic.active && Jurassic.crossing >= CROSSINGS && !Jurassic.done && !window.replay){
        begin();
      }
    }catch(e){ console.warn('jurassic finale restore', e); }
    return r;
  };

  // Scene background/fog/lights right before each render.
  const _jePrevSceneHook = scene.onBeforeRender;
  scene.onBeforeRender = function(){
    if(stage !== 'idle'){ applyLook(); return; }
    if(typeof _jePrevSceneHook === 'function') return _jePrevSceneHook.apply(this, arguments);
  };

  // Camera override must happen after draw3D positions the player camera and
  // immediately before the WebGL render call.
  const _jeOrigRender = renderer.render.bind(renderer);
  renderer.render = function(sc, cam){
    if(stage !== 'idle' && sc === scene){
      overrideCamera();
    }
    return _jeOrigRender.apply(renderer, arguments);
  };

  /* ------------------------------------------------------------- input */
  const BLOCK_CARD = {r:1, b:1, g:1, o:1, m:1, tab:1, '1':1, '2':1, '3':1, '4':1};
  const BLOCK = {r:1, b:1, g:1, o:1, m:1, tab:1, escape:1, '1':1, '2':1, '3':1, '4':1};
  addEventListener('keydown', function(e){
    if(stage === 'idle') return;
    const k = (e.key || '').toLowerCase();
    if(stage === 'card'){
      if(BLOCK_CARD[k]){ e.preventDefault(); e.stopImmediatePropagation(); }
      return;
    }
    if(stage === 'trap' && trapOverlayShown){
      if(k === 'enter' || k === ' ' || k === 'e'){
        e.preventDefault(); e.stopImmediatePropagation();
        retryTrap();
      }else if(BLOCK[k]){
        e.preventDefault(); e.stopImmediatePropagation();
      }
      return;
    }
    if(BLOCK[k]){ e.preventDefault(); e.stopImmediatePropagation(); return; }
    if(lockHeld && (stage === 'showdown' || stage === 'run') && (k === ' ' || k === 'enter' || k === 'e')){
      e.preventDefault(); e.stopImmediatePropagation();
      struggle(k === 'e' ? .16 : .17);
      return;
    }
    if(stage === 'caught' && (k === 'enter' || k === ' ' || k === 'e')){
      e.preventDefault(); e.stopImmediatePropagation();
      if(caughtT > .45) retryRun();
      return;
    }
    if(k === ' ' || k.indexOf('arrow') === 0) e.preventDefault();
  }, true);

  addEventListener('mousedown', function(e){
    if(e.button !== 0) return;
    if(lockHeld && (stage === 'showdown' || stage === 'run')){ struggle(.13); return; }
    if(stage === 'run' && !lockHeld){ throwBomb(); return; }
    if(stage === 'arena' && !lockHeld){ throwArenaBombs(); return; }
  }, true);
  canvas.addEventListener('click', function(){
    if((stage === 'arrive' || stage === 'showdown' || stage === 'run' || stage === 'arena' || stage === 'white') && document.pointerLockElement !== canvas){
      try{ requestLock(); }catch(e){}
    }
  });

  window.JurassicEnding = {
    begin: begin,
    reset: resetFinale,
    showCard: showCard,
    retry: retryRun,
    retryTrap: retryTrap,
    struggle: function(amt){ struggle(amt == null ? .16 : amt); },
    get stage(){ return stage; },
    get hall(){ return hallIndex; },
    get hallCount(){ return HALL_COUNT; },
    get barrier(){ return barrierBroken ? 'broken' : (barrierActive ? 'intact' : 'breaking'); },
    get fakeDoors(){ return HALL_STUBS.map(st => ({ joint: st.joint, dir: st.dir, x: st.face.x + st.dx * STUB_LEN, z: st.face.z + st.dz * STUB_LEN, dx: st.dx, dz: st.dz })); },
    get caged(){ return !!(trapCage && trapCage.visible); },
    get badEnding(){ return stage === 'card' && cardReason === 'fake'; },
    get trapTime(){ return trapT; },
    get junctionBlocks(){ return JUNCTION_BLOCK.map(jb => ({ joint: jb.joint, used: jb.used, active: jb.active, t: +jb.t.toFixed(2) })); },
    get chaseGap(){ return Math.hypot(chaseX - player.x, chaseZ - player.y); },
    get darkCrossTried(){ return darkCrossTried; },
    get time(){ return T; },
    get roomTime(){ return stage === 'white' ? whiteT : (stage === 'caught' ? caughtT : (stage === 'trap' ? trapT : (stage === 'run' ? runT : (stage === 'showdown' ? dlgT : roomT)))); },
    get dlgTime(){ return dlgT; },
    get runTime(){ return runT; },
    get whiteTime(){ return whiteT; },
    get locked(){ return lockHeld; },
    get lockProgress(){ return lockProgress; },
    get panic(){ return Math.max(panicDist / PANIC_DIST, panicTurn / PANIC_TURN); },
    get sound(){ return runSnd.playing() || endSnd.playing(); },
    get runSound(){ return runSnd.playing(); },
    get endingSound(){ return endSnd.playing(); },
    get bombs(){ return bombsHeld; },
    get bombsLeft(){ return bombPickups.filter(p => !p.taken).length; },
    get bombHits(){ return bombHits; },
    get bombStun(){ return bombStunT; },
    get bombSlow(){ return bombSlowT; },
    get nearBomb(){ return !!nearBomb; },
    get playerProgress(){ return playerS; },
    get chaseProgress(){ return chaseS; },
    get chaseMode(){ return chaseMode; },
    get chaseX(){ return chaseX; },
    get chaseZ(){ return chaseZ; },
    get pathLength(){ return PATH_LEN; },
    get arenaPhase(){ return arenaPhase; },
    get arenaTime(){ return arenaT; },
    get arenaOrigin(){ return { x: ARENA_OX, z: ARENA_OZ }; },
    get arenaBombs(){ return arenaBombPickups.length; },
    get arenaBombsVisible(){ return arenaBombPickups.filter(b => b.group && b.group.visible).length; },
    get arenaNearBomb(){ return !!arenaNearBomb; },
    get arenaThrown(){ return arenaThrown; },
    get arenaHits(){ return arenaHits; },
    get arenaDarklightGone(){ return !!arenaDarklightGone; },
    get arenaFloor(){ return arenaFloorAt(player.x, player.y); },
    get whiteDarklight(){ return !!(whiteDarkShown && darkRoot && darkRoot.visible); },
    throwBomb: throwBomb,
    throwAllBombs: throwArenaBombs,
    collectBomb: collectBomb,
    collectAllBombs: collectArenaBombs,
    get active(){ return stage !== 'idle'; }
  };
})();
