/* The Jurassic Escape — Crossing 50 finale.
 * Reaching crossing 50 tears reality: the player glitches out of the jungle and
 * into a two-room complex that looks like The Stairs (switchback landings,
 * railings, a sealed stair door on the catwalk) — except there are no stairs.
 * Darklight manifests and locks the player, laughing that there is no escape.
 * Brightlight shoves him and the two gas beings argue ("Dont you know, IM
 * TOURTURING THIS BEING I CREATED" / "Why?!" / "Because its fun").
 * The player mashes free of the locks, runs through the side-wall white door
 * before Darklight's countdown runs out, and ends up in an all-white room
 * with nothing in it but the player. Panic (move a lot) or 30 seconds ends it.
 * Uses assets/sounds/run.wav for the 10-second escape run and
 * assets/sounds/ending.wav looping forever in the white room.
 * Loaded after 36-jurassic.js. */
(function(){
  'use strict';

  const CROSSINGS = 50, ROOM_SIZE = 50, ROOM_H = 10, ROOM_SC = .82;
  const G = { glitch:2.4, arrive:3.0 };
  const DIA = { lock:3.45, push:6.1, pushHit:6.4 };
  const RUN_TIME = 10.0;
  const WHITE_CALM = 30.0, PANIC_DIST = 22, PANIC_TURN = 18;
  const SPAWN = { x:25, z:17.5, yaw:-Math.PI/2 };
  const DK_HOME = { x:25, z:8.2 }, DK_PUSHED = { x:20.6, z:8.5 };
  const BR_HOME = { x:29.6, z:9.9 }, BR_ENTRY = { x:39.5, z:13.8 };
  const DOOR_AT = { x:2.8, z:37.0 };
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
  let A = {x:50, z:93, yaw:-Math.PI/2}, F = {x:0, z:-1}, R = {x:1, z:0};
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
      '<div id="jePrompt"></div>';
    document.body.appendChild(fxEl);
    glitchEl = document.getElementById('jeGlitch');
    tintEl = document.getElementById('jeTint');
    flashEl = document.getElementById('jeFlash');
    lockEl = document.getElementById('jeLock');
    capEl = document.getElementById('jeCap');
    capNameEl = document.getElementById('jeCapName');
    capLineEl = document.getElementById('jeCapLine');
    promptEl = document.getElementById('jePrompt');
    // Darklight caught the player: retry the escape run or quit to the menu.
    deadEl = document.createElement('div');
    deadEl.id = 'jeDead';
    deadEl.innerHTML =
      '<div class="jdCard">' +
        '<div class="jdTitle">DARKLIGHT CAUGHT YOU</div>' +
        '<div class="jdText">You didn\'t reach the white door in time.</div>' +
        '<div class="jdActions"><button id="jeRetryBtn" type="button">TRY AGAIN</button><button id="jeQuitBtn" type="button">QUIT TO MENU</button></div>' +
      '</div>';
    document.body.appendChild(deadEl);
    const rb = document.getElementById('jeRetryBtn'), qb = document.getElementById('jeQuitBtn');
    if(rb) rb.addEventListener('click', function(){ retryRun(); });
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
    fxEl.style.display = 'block';
    let gOp = 0;
    if(stage === 'glitch') gOp = 0.55 + 0.35 * Math.abs(Math.sin(T * 11));
    else if(stage === 'arrive') gOp = Math.max(0, 0.5 - T * 0.55) * (0.5 + 0.5 * Math.abs(Math.sin(T * 17)));
    else if(stage === 'showdown' || stage === 'run' || stage === 'caught'){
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
    buildPools();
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
      whiteSoft: new THREE.MeshBasicMaterial({color: 0xb4c6e6, fog: false})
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
      bx(P, M.concrete, -.6, wallY, c, 1.2, ROOM_H, 5);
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
      for(const x of [.09, ROOM_SIZE - .09]) bx(P, M.concreteLight, x, y, 25, .14, hh, ROOM_SIZE - .5);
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
    // the white door is on a SIDE wall of the second room — not where it was in the jungle
    makeDoor(.02, 37.0, Math.PI / 2, 2.9, 4.2, 'white');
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
    // hidden until the finale uses it
    P.visible = false;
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
   *   run.wav    (/home/liam/Desktop/Run.wav)    - plays once during the 10 s run
   *   ending.wav (/home/liam/Desktop/ENDING.wav) - loops forever in the white room */
  function makeSoundtrack(key, url, loop, volume, fadeIn){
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
  const runSnd = makeSoundtrack('jurassicRun', 'assets/sounds/run.wav?v=1', false, .7, .1);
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
    runT = 0; T = 0;
    cap('', 'YOU BREAK FREE — RUN TO THE WHITE DOOR!', 'bright', 1.6, 0);
    pulse(.36, 255, 240, 215, .28, .75);
    spawnRing({x: player.x, z: player.y}, 0xffffff, .8, 7.5, .65, false, .95);
    spawnRing({x: player.x, z: player.y}, 0xff5a36, .7, 5.5, .55, false, .85);
    spawnSparks({x: player.x, y: 1.5, z: player.y}, 16, 0xffffff, 5, 2, .2);
    spawnSparks({x: 1.6, y: 2.4, z: DOOR_AT.z}, 18, 0xcfe2ff, 5, 1.6, .22);
    spawnRing({x: 1.6, z: DOOR_AT.z}, 0xcfe2ff, .8, 7.5, .7, true, .9);
    spawnRing({x: 1.6, z: DOOR_AT.z}, 0xff3a2a, .6, 5.0, .55, true, .85);
    sfxBoom(.55); sfxChime(); sfxZap(.5);
    document.body.classList.remove('jeCine');
    setPrompt('');
    // keep cues + dlgT: the argument keeps playing while the player runs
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
    if(x < .85 || x > ROOM_SIZE - .85 || z < .85 || z > ROOM_SIZE - .85) return false;
    const r = .38;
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
    panicDist = 0; panicTurn = 0;
    clearCap(); promptText = '';
    if(promptEl){ promptEl.style.display = 'none'; promptEl.textContent = ''; }
    capHold = 0;
    if(lockGroup) lockGroup.visible = false;
    if(entrySeal) entrySeal.visible = false;
    for(const r of rings){ r.life = 0; r.mesh.visible = false; }
    for(const s of sparks){ s.life = 0; s.mesh.visible = false; }
    if(darkRoot) darkRoot.visible = false;
    if(brightRoot) brightRoot.visible = false;
    fxRoom.visible = false;
    if(whiteRoom) whiteRoom.visible = true;
    document.body.classList.remove('jeGlitch', 'jeCine');
    player.x = 0; player.y = 0; player.yaw = 0; player.pitch = 0; lastYaw = 0;
    player.level = 0; player.floorH = 0; player.vy = 0;
    hidden = null; crouching = false; moving = false;
    for(const k in keys) keys[k] = false;
    flashVal = 1; tintVal = 0; shakeVal = 0;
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
    runSnd.stop(.2);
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
      if(T >= .15 && once('g1')) cap('', 'CROSSING 50', 'sys', 1.0);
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
      scheduleDialogue();
      updateShowActors();
      updateLockGroup(dt);
      updatePools(dt);
      moveRoom(dt);
      const remain = Math.max(0, RUN_TIME - runT);
      setPrompt(withCrossHint('RUN TO THE WHITE DOOR — TURN BACK THROUGH THE ARCH — ' + remain.toFixed(1)));
      // reaching the white door on the side wall drops the player into the white room
      if(player.x < 3.35 && Math.abs(player.y - DOOR_AT.z) < 2.05){
        enterWhiteRoom();
      }else if(runT >= RUN_TIME){
        // Hold-only trigger: right before Darklight's catch would land, a held
        // crucifix automatically attempts the (always failing) Darklight crucifix.
        if(typeof heldCrossReady === 'function' && heldCrossReady()) tryDarklightCrucifix();
        startCaught();
      }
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
        darkRoot.visible = true;
        darkRoot.position.set(dkx, .05 - .25 * k, dkz);
        darkRoot.scale.setScalar(ROOM_SC * (1 + .28 * k));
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
        if(deadEl){
          deadEl.style.display = 'flex';
          requestAnimationFrame(function(){ if(deadEl) deadEl.classList.add('show'); });
        }
      }
    }
    else if(stage === 'white'){
      whiteT += dt;
      moveWhite(dt);
      if(whiteBlob) whiteBlob.position.set(player.x, .012, player.y);
      setPrompt('');
      // panic: thrashing/moving a lot ends the game early; otherwise 30 seconds
      if(panicDist >= PANIC_DIST || panicTurn >= PANIC_TURN){
        showCard('panic'); return;
      }
      if(whiteT >= WHITE_CALM){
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
    const roomStage = (stage === 'arrive' || stage === 'showdown' || stage === 'run' || stage === 'caught');
    // hide the blocky player rig in first-person scenes; the white room re-enables it above
    try{ if(typeof playerRig !== 'undefined' && playerRig) playerRig.visible = false; }catch(e){}
    world.visible = (stage === 'glitch');
    fxGroup.visible = false;
    if(roomBuilt) fxRoom.visible = roomStage;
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
    // arrive / showdown / run / caught: first-person from the player's eyes
    let px = player.x, py = 1.62, pz = player.y, roll = 0, fov = 74;
    if(stage === 'run' && moving){
      py += Math.sin(totalT * (keys.shift ? 15 : 10)) * .04;
      fov += keys.shift ? 3 : 1.5;
    }
    if(shakeVal > .001){
      px += j(1) * shakeVal * .05; py += j(2) * shakeVal * .04; pz += j(3) * shakeVal * .05;
      roll = j(5) * shakeVal * .04;
    }
    camera.position.set(px, py, pz);
    camera.up.set(0, 1, 0);
    if(stage === 'caught' && darkRoot){
      const k = ease(clamp(caughtT / .35, 0, 1));
      const ky = Math.atan2(darkRoot.position.z - player.y, darkRoot.position.x - player.x);
      let dyaw = ky - player.yaw; while(dyaw > Math.PI) dyaw -= Math.PI * 2; while(dyaw < -Math.PI) dyaw += Math.PI * 2;
      const cy = player.yaw + dyaw * k;
      camera.rotation.set(player.pitch + (.5 - player.pitch) * k, -cy - Math.PI / 2, roll, 'YXZ');
    }else{
      camera.rotation.set(player.pitch, -player.yaw - Math.PI / 2, roll, 'YXZ');
    }
    setFov(fov);
  }

  /* ------------------------------------------------------- card + reset */
  function showCard(reason){
    if(stage === 'card') return;
    ensureDom();
    cardReason = reason || 'calm';
    stage = 'card'; cues.clear(); moving = false; promptText = '';
    whiteActive = true;
    if(promptEl){ promptEl.style.display = 'none'; promptEl.textContent = ''; }
    flashVal = 0; tintVal = 0; capT = 0; capHold = 0; lockHeld = false;
    if(lockGroup) lockGroup.visible = false;
    if(darkRoot) darkRoot.visible = false;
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
    if(h) h.textContent = 'NO ESCAPE TO THIS REALITY';
    const tail = 'There is no escape to this reality. The Jurassic Escape — and The Escape Series — ends here.';
    if(et){
      et.textContent = cardReason === 'panic'
        ? 'You broke free, ran through the white door, and the white swallowed you whole. You run. You spin. You throw yourself at nothing until there is nothing left. ' + tail
        : 'You broke free, ran through the white door, and waited. Thirty seconds of nothing. No Darklight. No Brightlight. Only you, and all that white. ' + tail;
    }
    if(cont) cont.style.display = 'none';
    if(ask) ask.style.display = 'none';
    if(ov){ ov.classList.add('jeEnd'); ov.style.display = 'flex'; ov.classList.remove('closing'); }
    try{ if(window.Jurassic && typeof Jurassic.setDone === 'function') Jurassic.setDone(true); }catch(e){}
    try{ if(typeof stopCrucifixAudio === 'function') stopCrucifixAudio(.08); }catch(e){}
    try{ window.Achievements && window.Achievements.unlock && window.Achievements.unlock('jurassic_win'); }catch(e){}
    try{ markSeriesComplete('jurassic'); }catch(e){}
    try{ if(typeof slotsUnlocked !== 'undefined' && activeSlot > 0) saveSession(activeSlot); }catch(e){}
    paused = true;
    updateDom();
  }

  function resetFinale(){
    if(stage === 'idle' && !fxEl) return;
    stage = 'idle'; T = 0; totalT = 0; roomT = 0; dlgT = 0; runT = 0; caughtT = 0; whiteT = 0;
    darkCrossTried = false; darkCrossT = 0;
    try{ if(typeof stopCrucifixAudio === 'function') stopCrucifixAudio(.08); }catch(e){}
    cues = new Set();
    lockHeld = false; lockProgress = 0; lockBroken = false;
    entryLocked = false; whiteOpen = false; whiteOpenK = 0;
    whiteActive = false; panicDist = 0; panicTurn = 0; lastYaw = 0;
    if(entrySeal) entrySeal.visible = false;
    shakeVal = 0; flashVal = 0; tintVal = 0; capT = 0; capHold = 0; promptText = '';
    runSnd.stop(.3); endSnd.stop(.5);
    document.body.classList.remove('jeActive', 'jeGlitch', 'jeCine');
    if(fxEl) fxEl.style.display = 'none';
    if(deadEl){ deadEl.classList.remove('show'); deadEl.style.display = 'none'; }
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
    if(whiteRoom) whiteRoom.visible = false;
    if(darkRoot) darkRoot.visible = false;
    if(brightRoot) brightRoot.visible = false;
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
      ov.classList.remove('jeEnd');
      ov.style.display = 'none';
    }
  }

  function begin(){
    ensureDom();
    buildActors();
    buildFinalRoom();
    buildWhiteRoom();
    resetFinale();
    // Anchor the opening glitch on the player's arrival spot at crossing 50.
    if(!(isFinite(player.x) && isFinite(player.y) && player.x > 6 && player.x < 94 && player.y > 6 && player.y < 94)){
      player.x = 50; player.y = 85; player.yaw = -Math.PI / 2;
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
    fxGroup.visible = false; fxRoom.visible = false; if(whiteRoom) whiteRoom.visible = false; world.visible = true;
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
    cap('', 'CROSSING 50', 'sys', 1.3);
    setPrompt('');
    updateDom();
    sfxZap(.5); sfxTone('sine', 52, 38, 1.8, .22);
  }

  /* ------------------------------------------------------------- hooks */
  const _jePrevUpdate = update;
  update = function(dt){
    if(stage !== 'idle'){
      if(stage === 'card'){ paused = true; moving = false; return; }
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
    if(lockHeld && (stage === 'showdown' || stage === 'run') && e.button === 0) struggle(.13);
  }, true);
  canvas.addEventListener('click', function(){
    if((stage === 'arrive' || stage === 'showdown' || stage === 'run' || stage === 'white') && document.pointerLockElement !== canvas){
      try{ requestLock(); }catch(e){}
    }
  });

  window.JurassicEnding = {
    begin: begin,
    reset: resetFinale,
    showCard: showCard,
    retry: retryRun,
    struggle: function(amt){ struggle(amt == null ? .16 : amt); },
    get stage(){ return stage; },
    get darkCrossTried(){ return darkCrossTried; },
    get time(){ return T; },
    get roomTime(){ return stage === 'white' ? whiteT : (stage === 'caught' ? caughtT : (stage === 'run' ? runT : (stage === 'showdown' ? dlgT : roomT))); },
    get dlgTime(){ return dlgT; },
    get runTime(){ return runT; },
    get whiteTime(){ return whiteT; },
    get locked(){ return lockHeld; },
    get lockProgress(){ return lockProgress; },
    get panic(){ return Math.max(panicDist / PANIC_DIST, panicTurn / PANIC_TURN); },
    get sound(){ return runSnd.playing() || endSnd.playing(); },
    get runSound(){ return runSnd.playing(); },
    get endingSound(){ return endSnd.playing(); },
    get active(){ return stage !== 'idle'; }
  };
})();
