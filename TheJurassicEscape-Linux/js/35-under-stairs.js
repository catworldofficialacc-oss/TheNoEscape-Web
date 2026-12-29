/* The Underneath — Hallway 184, the smashed Door 185 and the old Stairwell.
 *
 * Hallway 184's main passage into Door 185 is blocked by the same smashed-door
 * barricade Rush leaves behind (broken stone door leaf + rubble chunks). A side
 * room off Hallway 184 has a door marked STAIRS.
 *
 * That door opens into one continuous old stairwell shaft. There is a landing
 * at every level; the numbered door 185..200 sits on the wall of its landing.
 * You physically climb the flights (floorH rises with the stairs) to reach the
 * next numbered door. After Door 200 the last flight ends at the top landing,
 * whose exit door is marked STAIRWELL. Loaded last so it can sit in front of the
 * normal Underneath room pipeline.
 */
(function(){
  'use strict';

  const US_FIRST = 185;
  const US_LAST  = 200;
  const US_TOP   = 201;             // top landing after Door 200 (exit door)
  const US_LEVELS = 17;             // 185..201 inclusive

  const US_COLS = 24, US_ROWS = 21, US_CY = 10; // compatibility for save snapshots
  const US_X0 = 1.0, US_X1 = 23.0;              // shaft interior x
  const US_Z0 = 6.0, US_Z1 = 15.0;              // shaft interior z
  const US_MID0 = 8.0, US_MID1 = 16.0;          // stair flights span x 8..16
  const US_H = 1.8;                             // height climbed per landing
  const US_FLOOR_H = 3.6;                       // vertical clearance per storey
  const US_TOP_H = (US_LEVELS - 1) * US_H;      // 28.8
  const US_STEPS = 10;
  const US_LANE_N = { z0: 6.35, z1: 10.25, c: 8.3 };
  const US_LANE_S = { z0: 10.75, z1: 14.65, c: 12.7 };
  const US_ZC = (US_Z0 + US_Z1) / 2;            // 10.5
  const US_DOOR_X_W = 4.5, US_DOOR_X_E = 19.5;
  const US_DOOR_NZ = US_Z0 + 0.035;             // north wall face
  const US_DOOR_SZ = US_Z1 - 0.035;             // south wall face

  const US_HALL_STAIR_DOOR_X = 14.5;
  const US_HALL_STAIR_DOOR_Z = 19.93;
  const US_HALL_FLOOR_Y = 10.5;

  let usActive = false;
  let usLevel = US_FIRST;
  let usFinished = false;
  let usDoors = [];
  let usLightA = null, usLightB = null;

  /* ---------------------------------------------------------------- materials */
  let usMatsCache = null;
  function usMats(){
    if(usMatsCache) return usMatsCache;
    usMatsCache = {
      wall:      new THREE.MeshLambertMaterial({color:0x484c54}),
      wallDark:  new THREE.MeshLambertMaterial({color:0x32363c}),
      floor:     new THREE.MeshLambertMaterial({color:0x3b3f46}),
      floorDark: new THREE.MeshLambertMaterial({color:0x23262b}),
      step:      new THREE.MeshLambertMaterial({color:0x555a62}),
      stepDark:  new THREE.MeshLambertMaterial({color:0x3e4249}),
      rail:      new THREE.MeshLambertMaterial({color:0x7c8792}),
      frame:     new THREE.MeshLambertMaterial({color:0x3e4248}),
      door:      new THREE.MeshLambertMaterial({color:0x33302b}),
      dark:      new THREE.MeshLambertMaterial({color:0x14171b}),
      handle:    new THREE.MeshLambertMaterial({color:0xb8a15a}),
      pipe:      new THREE.MeshLambertMaterial({color:0x5c646c})
    };
    return usMatsCache;
  }

  /* ------------------------------------------------------------ sign textures */
  const usSignCache = new Map();
  const usStencilCache = new Map();

  function usSignMat(text){
    if(usSignCache.has(text)) return usSignCache.get(text);
    const c = document.createElement('canvas');
    c.width = 512; c.height = 192;
    const x = c.getContext('2d');
    x.fillStyle = '#10141a'; x.fillRect(0, 0, 512, 192);
    x.strokeStyle = '#c9ced6'; x.lineWidth = 10; x.strokeRect(10, 10, 492, 172);
    x.fillStyle = '#eef2f7';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    const lines = String(text).split('\n');
    if(lines.length > 1){
      x.font = 'bold 44px "Courier New",monospace';
      x.fillText(lines[0], 256, 58);
      x.font = 'bold 96px "Courier New",monospace';
      x.fillText(lines[1], 256, 132);
    }else{
      const t = lines[0];
      x.font = 'bold ' + (t.length > 8 ? 66 : 84) + 'px "Courier New",monospace';
      x.fillText(t, 256, 102);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    const mat = new THREE.MeshBasicMaterial({map:tex, fog:false});
    usSignCache.set(text, mat);
    return mat;
  }

  function usStencilMat(text){
    if(usStencilCache.has(text)) return usStencilCache.get(text);
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 256;
    const x = c.getContext('2d');
    x.clearRect(0, 0, 1024, 256);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = 'bold 132px Arial';
    x.fillStyle = 'rgba(18,20,24,.55)';
    x.fillText(text, 516, 134);
    x.fillStyle = 'rgba(216,210,190,.78)';
    x.fillText(text, 512, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    const mat = new THREE.MeshBasicMaterial({map:tex, transparent:true, depthWrite:false, fog:false});
    usStencilCache.set(text, mat);
    return mat;
  }

  /* --------------------------------------------------------------- door maker */
  // Builds a free-standing door assembly in the wall plane. Local +Z faces into
  // the room; y is the floor height the door sits on.
  function usMakeDoor(o){
    const mats = usMats();
    const w = o.w || 1.4, h = o.h || 2.18;
    const rotY = o.rotY || 0;
    const y = o.y || 0;
    const g = new THREE.Group();
    g.position.set(o.x, y, o.z);
    g.rotation.y = rotY;
    // dark backing recess
    box(mats.dark, 0, h / 2, -0.04, w + 0.06, h + 0.06, 0.04, g);
    // frame
    box(mats.frame, -w / 2 - 0.11, h / 2, 0.02, 0.22, h, 0.24, g);
    box(mats.frame,  w / 2 + 0.11, h / 2, 0.02, 0.22, h, 0.24, g);
    box(mats.frame, 0, h + 0.12, 0.02, w + 0.44, 0.24, 0.24, g);
    // hinged leaf
    const pivot = new THREE.Group();
    pivot.position.set(-w / 2, 0, 0.075);
    g.add(pivot);
    box(mats.door, w / 2, h / 2, 0, w - 0.05, h - 0.07, 0.09, pivot);
    box(mats.frame, w / 2, h * 0.74, 0.052, w * 0.62, h * 0.24, 0.03, pivot);
    box(mats.frame, w / 2, h * 0.30, 0.052, w * 0.62, h * 0.30, 0.03, pivot);
    const hd = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), mats.handle);
    hd.position.set(w / 2 - 0.17, 1.08, 0.09);
    pivot.add(hd);
    // sign plate above the frame (kept under the landing slab above)
    const sw = o.signW || 1.48, sh = o.signH || 0.54;
    const sy = h + (o.signY != null ? o.signY : 0.62);
    box(mats.dark, 0, sy, 0.018, sw + 0.10, sh + 0.08, 0.035, g);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), usSignMat(o.sign));
    sign.position.set(0, sy, 0.05);
    g.add(sign);
    world.add(g);

    let ix, iz;
    if(rotY === Math.PI / 2){ ix = o.x + 0.85; iz = o.z; }
    else if(rotY === -Math.PI / 2){ ix = o.x - 0.85; iz = o.z; }
    else if(Math.abs(rotY - Math.PI) < 0.01){ ix = o.x; iz = o.z - 0.78; }
    else { ix = o.x; iz = o.z + 0.78; }
    return {
      group:g, pivot:pivot, o:0, open:false,
      kind:o.kind, n:o.n, iy:y,
      ix:ix, iz:iz
    };
  }

  /* ----------------------------------------------------- continuous stairwell */
  // Floor surface height at x,z nearest to refH. Surfaces overlap vertically in
  // the shaft (switchback landings/flights), so refH selects the storey.
  function usGroundAt(x, z, refH){
    if(refH == null) refH = (typeof player !== 'undefined' && player.floorH) || 0;
    let best = null, bd = 1e9;
    const eps = 0.03;
    // landings (even k on the west side, odd k on the east side)
    for(let k = 0; k < US_LEVELS; k++){
      const west = (k % 2 === 0);
      const okX = west ? (x >= US_X0 - eps && x <= US_MID0 + eps)
                       : (x >= US_MID1 - eps && x <= US_X1 + eps);
      if(!okX || z < US_Z0 - eps || z > US_Z1 + eps) continue;
      const h = k * US_H, d = Math.abs(h - refH);
      if(d < bd){ bd = d; best = h; }
    }
    // flights k=0..15 in the middle zone
    if(x >= US_MID0 - eps && x <= US_MID1 + eps){
      for(let k = 0; k < US_LEVELS - 1; k++){
        const even = (k % 2 === 0);
        const lane = even ? US_LANE_N : US_LANE_S;
        if(z < lane.z0 - eps || z > lane.z1 + eps) continue;
        let p = even ? (x - US_MID0) / (US_MID1 - US_MID0)
                     : (US_MID1 - x) / (US_MID1 - US_MID0);
        p = clamp(p, 0, 1);
        const h = k * US_H + US_H * p, d = Math.abs(h - refH);
        if(d < bd){ bd = d; best = h; }
      }
    }
    return best;
  }

  function usLandingIndex(level){
    return clamp((level | 0) - US_FIRST, 0, US_LEVELS - 1);
  }
  function usCurrentIndex(){
    return clamp(Math.round(((player.floorH || 0)) / US_H), 0, US_LEVELS - 1);
  }
  function usDoorXFor(k){
    return (k % 2 === 0) ? US_DOOR_X_W : US_DOOR_X_E;
  }

  function usEnsureLights(){
    if(!usLightA){
      usLightA = new THREE.PointLight(0xffdfb0, 1.55, 19);
      usLightB = new THREE.PointLight(0xffdfb0, 1.15, 15);
      usLightA.visible = false; usLightB.visible = false;
      scene.add(usLightA); scene.add(usLightB);
    }
  }
  function usSetLights(v){
    if(usLightA) usLightA.visible = !!v;
    if(usLightB) usLightB.visible = !!v;
  }
  function usUpdateLights(){
    if(!usLightA) return;
    if(!usActive){ usSetLights(false); return; }
    const k = usCurrentIndex();
    const h = k * US_H + US_FLOOR_H - 0.35;
    usLightA.visible = true;
    usLightA.position.set(usDoorXFor(k), h, US_ZC);
    const k2 = Math.min(US_LEVELS - 1, k + 1);
    usLightB.visible = true;
    usLightB.position.set(usDoorXFor(k2), k2 * US_H + US_FLOOR_H - 0.35, US_ZC);
  }

  function usBuildStairwellScene(){
    clearWorld();
    fixtureData = [];
    spikeHazards = [];
    items = []; lights = []; doors = []; roomDoors = []; mainDoors = [];
    fx = []; crats = []; cratViews = []; usDoors = [];
    if(world && world.position && (world.position.x || world.position.y || world.position.z)) world.position.set(0, 0, 0);

    const mats = usMats();
    const cx = (US_X0 + US_X1) / 2, zc = US_ZC;
    const W = US_X1 - US_X0, D = US_Z1 - US_Z0;
    const ceilY = US_TOP_H + US_FLOOR_H;
    const wallBot = -0.55, wallTop = ceilY + 0.25;
    const wallCY = (wallTop + wallBot) / 2, wallH = wallTop - wallBot;

    // Shaft shell: four tall walls, bottom slab, ceiling.
    box(mats.wall, cx, wallCY, US_Z0 - 0.15, W + 0.6, wallH, 0.3);
    box(mats.wall, cx, wallCY, US_Z1 + 0.15, W + 0.6, wallH, 0.3);
    box(mats.wallDark, US_X0 - 0.15, wallCY, zc, 0.3, wallH, D + 0.6);
    box(mats.wallDark, US_X1 + 0.15, wallCY, zc, 0.3, wallH, D + 0.6);
    box(mats.dark, cx, ceilY + 0.1, zc, W + 0.6, 0.2, D + 0.6);
    box(mats.floorDark, cx, -0.16, zc, W, 0.2, D);

    // Vertical pipes and conduits running the height of the shaft.
    for(const px of [US_X0 + 0.22, US_X1 - 0.22]){
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, wallH - 0.8, 8), mats.pipe);
      pipe.position.set(px, wallCY, US_Z0 + 0.22);
      world.add(pipe);
    }
    box(mats.pipe, cx, ceilY - 1.1, US_Z0 + 0.18, W - 0.8, 0.11, 0.11);

    // Landings, lamps, wall markings and doors.
    for(let k = 0; k < US_LEVELS; k++){
      const h = k * US_H;
      const west = (k % 2 === 0);
      const lx0 = west ? US_X0 : US_MID1, lx1 = west ? US_MID0 : US_X1;
      const lcx = (lx0 + lx1) / 2;
      const edgeX = west ? US_MID0 : US_MID1;

      // landing slab (top surface at h)
      box(mats.floor, lcx, h - 0.10, zc, lx1 - lx0, 0.20, D);
      box(mats.stepDark, edgeX + (west ? -0.06 : 0.06), h - 0.06, zc, 0.12, 0.12, D);
      // centre gap rail at the landing edge
      const gz0 = US_LANE_N.z1 + 0.02, gz1 = US_LANE_S.z0 - 0.02;
      box(mats.rail, edgeX, h + 0.52, (gz0 + gz1) / 2, 0.06, 1.0, 0.06);
      box(mats.rail, edgeX, h + 1.0, (gz0 + gz1) / 2, 0.07, 0.07, gz1 - gz0);
      // ceiling lamp under the landing above (or the shaft ceiling at the top)
      const lampY = h + US_FLOOR_H - 0.30;
      box(mats.dark, lcx, lampY + 0.10, zc, 0.62, 0.10, 0.36);
      box(M.light, lcx, lampY + 0.03, zc, 0.48, 0.04, 0.24);

      // big painted marking beside the door
      const stencil = new THREE.Mesh(
        new THREE.PlaneGeometry(1.9, 0.475),
        usStencilMat(k < US_LEVELS - 1 ? ('DOOR ' + (US_FIRST + k)) : 'STAIRWELL')
      );
      stencil.position.set(west ? 6.95 : 17.05, h + 1.95, US_Z0 + 0.046);
      world.add(stencil);

      // numbered door for rooms 185..200
      if(k < US_LEVELS - 1){
        usDoors.push(usMakeDoor({
          x: usDoorXFor(k), y: h, z: US_DOOR_NZ, rotY: 0,
          kind: 'room', n: US_FIRST + k, sign: 'DOOR\n' + (US_FIRST + k),
          w: 1.42, h: 2.18
        }));
      }
      // return door back to Hallway 184 on the bottom landing's south wall
      if(k === 0){
        usDoors.push(usMakeDoor({
          x: US_DOOR_X_W, y: 0, z: US_DOOR_SZ, rotY: Math.PI,
          kind: 'return', n: 184, sign: 'HALLWAY\n184',
          w: 1.32, h: 2.16
        }));
      }
      // exit door marked STAIRWELL on the top landing's west wall
      if(k === US_LEVELS - 1){
        usDoors.push(usMakeDoor({
          x: US_X0 + 0.035, y: h, z: zc, rotY: Math.PI / 2,
          kind: 'exit', n: US_TOP, sign: 'STAIRWELL',
          w: 1.5, h: 2.24, signW: 1.9, signH: 0.56
        }));
      }
    }

    // Stair flights: flight k climbs from landing k up to landing k+1.
    const run = (US_MID1 - US_MID0) / US_STEPS;
    const rise = US_H / US_STEPS;
    const sLen = Math.hypot(US_MID1 - US_MID0, US_H) + 0.15;
    for(let k = 0; k < US_LEVELS - 1; k++){
      const h0 = k * US_H, h1 = (k + 1) * US_H;
      const even = (k % 2 === 0);
      const lane = even ? US_LANE_N : US_LANE_S;
      const zl = lane.c, zw = lane.z1 - lane.z0;
      for(let i = 0; i < US_STEPS; i++){
        let xa, xb;
        const top = h0 + (i + 1) * rise;
        if(even){ xa = US_MID0 + i * run; xb = xa + run; }
        else    { xb = US_MID1 - i * run; xa = xb - run; }
        const xc = (xa + xb) / 2;
        box(mats.step, xc, top - 0.05, zl, run + 0.03, 0.10, zw);
        const rx = even ? xb - 0.02 : xa + 0.02;
        box(mats.stepDark, rx, top - rise / 2, zl, 0.055, rise + 0.02, zw);
      }
      const midY = (h0 + h1) / 2;
      const ang = (even ? 1 : -1) * Math.atan2(US_H, US_MID1 - US_MID0);
      for(const z of [lane.z0 - 0.04, lane.z1 + 0.04]){
        const st = box(mats.stepDark, (US_MID0 + US_MID1) / 2, midY - 0.12, z, sLen, 0.24, 0.10);
        st.rotation.z = ang;
        const tr = box(mats.rail, (US_MID0 + US_MID1) / 2, midY + 0.93, z, sLen, 0.055, 0.055);
        tr.rotation.z = ang;
        const lowX = even ? US_MID0 : US_MID1, highX = even ? US_MID1 : US_MID0;
        box(mats.rail, lowX, h0 + 0.5, z, 0.06, 1.0, 0.06);
        box(mats.rail, highX, h1 + 0.5, z, 0.06, 1.0, 0.06);
        for(const t of [0.33, 0.66]){
          const px = even ? US_MID0 + (US_MID1 - US_MID0) * t
                          : US_MID1 - (US_MID1 - US_MID0) * t;
          box(mats.rail, px, h0 + US_H * t + 0.48, z, 0.045, 0.96, 0.045);
        }
      }
    }

    usEnsureLights();
  }

  function usRender(){
    clearAdjacent();
    usBuildStairwellScene();
    usUpdateLights();
  }

  /* ------------------------------------------------------------ Hallway 184 */
  function generateHallway184(){
    COLS = US_COLS; ROWS = US_ROWS; CY = US_CY; UPPER_H = 0; WALL_H = 3.2;
    map = Array.from({length:ROWS}, () => Array(COLS).fill('#'));
    entryY = US_HALL_FLOOR_Y;
    frontY = US_HALL_FLOOR_Y;
    roomShape = 'I';
    // Main east-west hallway.
    carveRect(1, COLS - 2, 8, 12);
    // Side room to the south, joined by a wide opening.
    carveRect(10, 20, 14, 19);
    carveRect(13, 15, 12, 15);
    roomPath = [{x:-4, y:entryY}, {x:COLS + 4, y:entryY}];
    branchSpots = [];

    whoopStop(); ambStop(); crStop(); stepSnd(false);
    items = []; lights = []; doors = []; roomDoors = []; mainDoors = []; fx = [];
    spikeHazards = [];
    hidden = null; keysNeed = 0; keyCount = 0; locked = false;
    postRush = false; crP = 0; crTouchT = 0; crats = []; rushTrail = [];
    setDark(false);
    rush = {state:'wait', t:1e9, x:-3, y:entryY, d:0, dir:1};
    amb  = {state:'wait', t:1e9, x:-3, y:entryY, d:0, dir:1, passes:0, total:0};

    // A few supplies in the side room, clear of the STAIRS door.
    items.push({type:'drawer', x:11.5, y:16.5, level:0, open:false, loot:'battery'});
    items.push({type:'drawer', x:17.5, y:16.5, level:0, open:false, loot:'gold'});
    items.push({type:'wardrobe', x:18.7, y:15.05});
    items.push({type:'battery', x:7.5, y:11.6, level:0});

    lights.push({x:4.5, y:10.5}, {x:11, y:10.5}, {x:17.5, y:10.5});
    lights.push({x:12.2, y:17.2}, {x:17.6, y:17.4});

    if(!preloading){
      player.x = 2.5; player.y = entryY; player.yaw = 0; player.pitch = 0;
      player.level = 0; player.floorH = 0; player.vy = 0;
      trail = [{x:player.x, y:player.y, level:0, t:clock}];
      lpx = player.x; lpy = player.y;
    }
    renderCurrent();
    if(!preloading){
      hud();
      say("Hallway 184. Door 185 is smashed shut. A side room to the south has a door marked STAIRS.", 3.6);
    }
  }

  // Post-process the normal generated 184 scenery: kill spike/stalactite cones,
  // add the side-room STAIRS door and smash the front Door 185 with the same
  // broken-door barricade Rush leaves behind.
  function usDecorate184(){
    // The base generator dresses every wall cell with jagged cave rocks. They
    // crowd the side-room doorway and bury the STAIRS sign, so strip that
    // scenery here and leave clean corridor walls around the door.
    const kill = [];
    world.traverse(o => {
      if(!o || !o.isMesh || !o.geometry) return;
      if(o.isInstancedMesh) return;
      const t = o.geometry.type;
      if(t === 'ConeGeometry' || t === 'DodecahedronGeometry'){ kill.push(o); return; }
      // Cave wall blocks use their own BoxGeometry; the wall backing, frames,
      // furniture and door leaves all share the unit boxG.
      if(t === 'BoxGeometry' && o.geometry !== boxG) kill.push(o);
    });
    for(const o of kill){ if(o.parent) o.parent.remove(o); }
    spikeHazards = [];

    usMakeDoor({
      x: US_HALL_STAIR_DOOR_X, z: US_HALL_STAIR_DOOR_Z, rotY: Math.PI,
      kind: 'stairs184', sign: 'STAIRS', w: 1.38, h: 2.18, signW: 1.72, signH: 0.54
    });

    const fd = mainDoors.find(d => d.front);
    if(fd){
      fd.state = 'broken';
      fd.o = 0;
      try{ applyBackDoorState(fd); }catch(e){}
    }
  }

  function usFixBackSignForRoom(){
    const mat = usSignMat('STAIRWELL');
    world.traverse(o => {
      if(!o || !o.isMesh || !o.geometry || o.geometry.type !== 'PlaneGeometry') return;
      if(Math.abs(o.position.x - 0.505) < 0.06 && Math.abs(o.position.y - 2.8) < 0.09){
        o.material = mat;
      }
    });
  }

  function usHallStairsDoorDist(){
    return Math.hypot(player.x - US_HALL_STAIR_DOOR_X, player.y - (US_HALL_STAIR_DOOR_Z - 0.78));
  }
  function usHallBarricadeDist(){
    return Math.hypot(player.x - (COLS - 1), player.y - frontY);
  }

  /* --------------------------------------------------- stairwell enter/leave */
  function usEnterStair(level, opt){
    opt = opt || {};
    usActive = true; usFinished = false;
    usLevel = clamp(level | 0, US_FIRST, US_TOP);
    const k = usLandingIndex(usLevel);
    room = 184;
    COLS = US_COLS; ROWS = US_ROWS; CY = US_CY; UPPER_H = 0; WALL_H = US_FLOOR_H;
    entryY = CY + 0.5; frontY = entryY;
    roomShape = 'I';
    roomPath = [{x:-4, y:entryY}, {x:COLS + 4, y:entryY}];
    branchSpots = [];

    whoopStop(); ambStop(); crStop(); stepSnd(false);
    items = []; lights = []; doors = []; roomDoors = []; mainDoors = []; fx = [];
    spikeHazards = []; fixtureData = [];
    hidden = null; keysNeed = 0; keyCount = 0; locked = false; postRush = false;
    darkRoom = false;
    crats = []; crP = 0; crTouchT = 0;
    rush = {state:'wait', t:1e9, x:-3, y:entryY, d:0, dir:1};
    amb  = {state:'wait', t:1e9, x:-3, y:entryY, d:0, dir:1, passes:0, total:0};

    const west = (k % 2 === 0);
    const dx = west ? US_DOOR_X_W : US_DOOR_X_E;
    if(opt.fromRoom){
      // Came out of a numbered room's back door: stand in front of its door.
      player.x = dx;
      player.y = US_Z0 + 1.35;
      player.yaw = Math.PI / 2; // face south into the stairwell
      player.pitch = 0;
      player.floorH = k * US_H;
    }else if(opt.fromHall){
      // Came in from Hallway 184: just inside the return door on the bottom landing.
      player.x = US_DOOR_X_W;
      player.y = US_Z1 - 1.35;
      player.yaw = -Math.PI / 2; // face north across the landing
      player.pitch = 0;
      player.floorH = 0;
    }else{
      // Direct jump / debug: centre of the landing, facing its numbered door.
      player.x = dx;
      player.y = US_Z1 - 2.2;
      player.yaw = -Math.PI / 2;
      player.pitch = 0;
      player.floorH = k * US_H;
    }
    player.level = 0; player.vy = 0;
    trail = [{x:player.x, y:player.y, level:0, t:clock}];
    lpx = player.x; lpy = player.y;

    usRender();
    hud();
    if(!opt.quiet){
      const kNow = usLandingIndex(usLevel);
      if(usLevel <= US_LAST){
        const up = (kNow < US_LEVELS - 1)
          ? (' Climb the stairs up for Door ' + (usLevel + 1) + '.')
          : '';
        say('The old stairwell. Door ' + usLevel + ' is here.' + up, 3.0);
      }else{
        say('The top of the stairs. The exit door is marked STAIRWELL.', 3.0);
      }
    }
  }

  function usOpenFromHall(){
    try{ roomCache.set(184, snapshotRoom()); }catch(e){}
    try{ window.Achievements&&window.Achievements.unlock&&window.Achievements.unlock('floor1_clear'); }catch(e){}
    usEnterStair(US_FIRST, {fromHall:true});
  }

  function usEnterHall184(){
    usActive = false; usFinished = false; usLevel = US_FIRST; usDoors = [];
    usSetLights(false);
    whoopStop(); ambStop(); crStop(); stepSnd(false);
    hidden = null;
    if(minRoom > 183) minRoom = 183;
    room = 184;
    let restored = false;
    if(roomCache.has(184)){
      try{ restoreRoom(roomCache.get(184)); restored = true; }catch(e){ restored = false; }
    }
    if(!restored) generate();
    player.x = US_HALL_STAIR_DOOR_X;
    player.y = 17.55;
    player.yaw = -Math.PI / 2; // face north toward the hallway
    player.pitch = 0; player.level = 0; player.floorH = 0; player.vy = 0;
    trail = [{x:player.x, y:player.y, level:0, t:clock}];
    lpx = player.x; lpy = player.y;
    hud();
    say("Back in Hallway 184.", 2.0);
  }

  function usEnterNormalRoom(n){
    n = clamp(n | 0, US_FIRST, US_LAST);
    usActive = false; usFinished = false; usLevel = US_FIRST; usDoors = [];
    usSetLights(false);
    whoopStop(); ambStop(); crStop(); stepSnd(false);
    hidden = null;
    room = n;
    if(minRoom > n - 1) minRoom = n - 1;
    let restored = false;
    if(roomCache.has(n)){
      try{ restoreRoom(roomCache.get(n)); restored = true; }catch(e){ restored = false; }
    }
    if(!restored){
      generate();
    }
    // Enter from the west end of the normal room.
    player.x = 1.5;
    player.y = entryY;
    player.yaw = 0; player.pitch = 0;
    player.level = 0; player.floorH = 0; player.vy = 0;
    exitMsgT = 2.5;
    trail = [{x:player.x, y:player.y, level:0, t:clock}];
    lpx = player.x; lpy = player.y;
    try{ precacheNext(); }catch(e){}
    scheduleEncounters();
    hud();
    say("Room " + n + ". Walking back through its west door returns to the stairwell.", 2.8);
  }

  function usNearDoor(){
    let best = null, bd = 2.3;
    const fh = player.floorH || 0;
    for(const d of usDoors){
      if(Math.abs(fh - d.iy) > 1.35) continue;
      const dd = Math.hypot(player.x - d.ix, player.y - d.iz);
      if(dd < bd){ bd = dd; best = d; }
    }
    return best;
  }

  function usFinishStairwell(){
    if(usFinished) return;
    usFinished = true;
    moving = false;
    try{ stepSnd(false); }catch(e){}
    try{ markSeriesComplete('under'); }catch(e){}
    try{ window.Achievements && window.Achievements.unlock && window.Achievements.unlock('floor2_clear'); }catch(e){}
    try{ if(document.pointerLockElement && document.exitPointerLock) document.exitPointerLock(); }catch(e){}
    const ov = $("endOv");
    const h = ov && ov.querySelector("h1");
    const et = $("endText");
    if(h) h.textContent = "THE END";
    if(et) et.textContent = "You push open the Stairwell door. The old stairs end here, and The Underneath is behind you.";
    if(ov){ ov.style.display = 'flex'; ov.classList.remove('closing'); }
  }

  /* ------------------------------------------------------- room pipeline hooks */
  const _usPrevGenerate = generate;
  generate = function(entry){
    if(usActive){
      usBuildStairwellScene();
      return;
    }
    if(room === 184){
      generateHallway184(entry);
      return;
    }
    usFinished = false;
    return _usPrevGenerate.apply(this, arguments);
  };

  const _usPrevBuildWorld = buildWorld;
  buildWorld = function(){
    if(usActive){
      usBuildStairwellScene();
      return;
    }
    const r = _usPrevBuildWorld.apply(this, arguments);
    if(room === 184) usDecorate184();
    else if(room >= US_FIRST && room <= US_LAST) usFixBackSignForRoom();
    return r;
  };

  const _usPrevRenderCurrent = renderCurrent;
  renderCurrent = function(){
    if(usActive){
      usRender();
      return;
    }
    return _usPrevRenderCurrent.apply(this, arguments);
  };

  const _usPrevPrecacheNext = precacheNext;
  precacheNext = function(){
    if(usActive || room === 184 || room >= US_LAST) return;
    return _usPrevPrecacheNext.apply(this, arguments);
  };

  const _usPrevSchedule = scheduleEncounters;
  scheduleEncounters = function(){
    if(usActive || room === 184){
      rush = {state:'wait', t:1e9, x:-3, y:entryY, d:0, dir:1};
      amb  = {state:'wait', t:1e9, x:-3, y:entryY, d:0, dir:1, passes:0, total:0};
      crats = [];
      return;
    }
    return _usPrevSchedule.apply(this, arguments);
  };

  const _usPrevEnterRoom = enterRoom;
  enterRoom = function(n, fromBack){
    if(usActive){
      if(n >= US_FIRST && n <= US_LAST) usEnterNormalRoom(n);
      return;
    }
    // Walking out of a normal room 185..200's west door returns to the
    // stairwell landing that room's numbered door is on.
    if(room >= US_FIRST && room <= US_LAST && fromBack){
      try{ roomCache.set(room, snapshotRoom()); }catch(e){}
      usEnterStair(room, {fromRoom:true});
      return;
    }
    // The smashed Door 185 in Hallway 184 can never be walked through.
    if(room === 184 && n === 185 && !fromBack){
      say("Door 185 is smashed shut. The side room has a door marked STAIRS.", 2.6);
      exitMsgT = 2.5;
      return;
    }
    return _usPrevEnterRoom.apply(this, arguments);
  };

  const _usPrevSnapshot = snapshotRoom;
  function usStairSnapshot(){
    return {
      __usStair:true, usLevel:usLevel, usFinished:usFinished,
      cols:US_COLS, rows:US_ROWS, cy:US_CY, upper:0, wallH:US_FLOOR_H,
      shape:'I', entryY:US_CY + 0.5, frontY:US_CY + 0.5,
      path:[{x:-4, y:US_CY + 0.5}, {x:US_COLS + 4, y:US_CY + 0.5}],
      map:Array.from({length:US_ROWS}, () => Array(US_COLS).fill('#')),
      items:[], lights:[], doors:[], roomDoors:[], keysNeed:0, locked:false,
      keyCount:0, darkRoom:false, backState:'intact', branches:[]
    };
  }
  snapshotRoom = function(){
    if(usActive) return usStairSnapshot();
    return _usPrevSnapshot.apply(this, arguments);
  };

  const _usPrevRestoreRoom = restoreRoom;
  restoreRoom = function(s){
    if(s && s.__usStair){
      usActive = true; usFinished = !!s.usFinished;
      usLevel = clamp(s.usLevel || US_FIRST, US_FIRST, US_TOP);
      room = 184;
      COLS = US_COLS; ROWS = US_ROWS; CY = US_CY; UPPER_H = 0; WALL_H = US_FLOOR_H;
      entryY = CY + 0.5; frontY = entryY; roomShape = 'I';
      roomPath = [{x:-4, y:entryY}, {x:US_COLS + 4, y:entryY}];
      branchSpots = [];
      items = []; lights = []; doors = []; roomDoors = []; mainDoors = []; fx = [];
      spikeHazards = []; fixtureData = []; hidden = null; postRush = false;
      locked = false; keysNeed = 0; keyCount = 0; darkRoom = false;
      crats = []; crP = 0; crTouchT = 0;
      rush = {state:'wait', t:1e9, x:-3, y:entryY, d:0, dir:1};
      amb  = {state:'wait', t:1e9, x:-3, y:entryY, d:0, dir:1, passes:0, total:0};
      usRender();
      // player x/y/floorH were assigned by applyState before restoreRoom.
      if(typeof player.floorH !== 'number' || !isFinite(player.floorH)){
        player.floorH = usLandingIndex(usLevel) * US_H;
      }
      const g = usGroundAt(player.x, player.y, player.floorH);
      if(g != null) player.floorH = g;
      player.level = 0; player.vy = 0;
      usLevel = US_FIRST + clamp(Math.round(player.floorH / US_H), 0, US_LEVELS - 1);
      trail = [{x:player.x, y:player.y, level:0, t:clock}];
      lpx = player.x; lpy = player.y;
      hud();
      return;
    }
    usActive = false; usFinished = false; usLevel = US_FIRST; usDoors = [];
    usSetLights(false);
    return _usPrevRestoreRoom.apply(this, arguments);
  };

  const _usPrevSerialize = serializeState;
  serializeState = function(){
    const s = _usPrevSerialize.apply(this, arguments);
    s.underStair = {active:usActive, level:usLevel, finished:usFinished};
    return s;
  };

  const _usPrevApplyState = applyState;
  applyState = function(s){
    if(!(s && s.current && s.current.__usStair)){
      usActive = false; usFinished = false; usLevel = US_FIRST; usDoors = [];
      usSetLights(false);
    }
    return _usPrevApplyState.apply(this, arguments);
  };

  /* --------------------------------------------------------- movement / floor */
  const _usPrevUpdateFloor = updateFloor;
  updateFloor = function(dt){
    if(!usActive) return _usPrevUpdateFloor.apply(this, arguments);
    const ground = usGroundAt(player.x, player.y, player.floorH || 0);
    if(ground == null){ player.vy = 0; return; }
    // Stairs are a smooth ramp under the visible treads, so follow the surface
    // directly; floorH carries the camera up and down the shaft.
    player.floorH = ground;
    player.vy = 0;
    player.level = 0;
  };

  const _usPrevCanMove = canMove;
  canMove = function(nx, ny){
    if(usActive){
      if(usFinished) return false;
      const r = player.r || 0.28;
      if(nx < US_X0 + r || nx > US_X1 - r) return false;
      if(ny < US_Z0 + r || ny > US_Z1 - r) return false;
      const cur = player.floorH || 0;
      const g1 = usGroundAt(nx, ny, cur);
      if(g1 == null) return false;
      if(Math.abs(g1 - cur) > 0.45) return false; // no climbing rails / dropping floors
      return true;
    }
    if(room === 184){
      // The smashed Door 185 barricade blocks the east passage.
      if(nx > COLS - 1 - (player.r || 0.28) && Math.abs(ny - frontY) < 1.6) return false;
    }
    return _usPrevCanMove.apply(this, arguments);
  };

  const _usPrevNear = near;
  near = function(){
    if(usActive) return null;
    return _usPrevNear.apply(this, arguments);
  };

  const _usPrevInteract = interact;
  interact = function(){
    if(dead) return;
    if(usActive){
      if(usFinished || !started || intro.on) return;
      const d = usNearDoor();
      if(!d) return;
      if(d.kind === 'room'){
        try{ doorCreak(); }catch(e){}
        d.open = true;
        usEnterNormalRoom(d.n);
        return;
      }
      if(d.kind === 'return'){
        try{ doorCreak(); }catch(e){}
        usEnterHall184();
        return;
      }
      if(d.kind === 'exit'){
        try{ doorCreak(); }catch(e){}
        d.open = true;
        usFinishStairwell();
        return;
      }
      return;
    }
    if(room === 184 && started && !dead && !menuOn && !intro.on){
      if(usHallStairsDoorDist() < 2.25){
        try{ doorCreak(); }catch(e){}
        usOpenFromHall();
        return;
      }
      if(usHallBarricadeDist() < 2.45){
        say("Door 185 is smashed shut. The side room has a door marked STAIRS.", 2.5);
        exitMsgT = 2.5;
        return;
      }
    }
    return _usPrevInteract.apply(this, arguments);
  };

  const _usPrevUpdate = update;
  update = function(dt){
    // Rooms 185..200 are all reachable through the stairwell, so never let the
    // normal "4 rooms back" seal rule lock their west doors. In the stairwell
    // itself keep minRoom low enough that the 184 marker never reads as sealed.
    if(usActive) minRoom = Math.min(minRoom, US_FIRST - 2);
    else if(room >= US_FIRST && room <= US_LAST) minRoom = Math.min(minRoom, US_FIRST - 1);
    _usPrevUpdate(dt);

    if(usActive){
      // The stairwell has its own lamps; keep the room-light failure grade off,
      // except while a Chaos Mode blackout is active.
      if(!window.__tneChaosDark){ try{ window.u32Dark = 0; }catch(e){} }
      if(crats.length){ crats = []; crP = 0; crTouchT = 0; }
      for(const d of usDoors){
        d.o += ((d.open ? 1 : 0) - d.o) * Math.min(1, dt * 8);
        if(d.pivot) d.pivot.rotation.y = -1.25 * d.o;
      }
      usUpdateLights();
      const k = usCurrentIndex();
      const lvl = US_FIRST + k;
      if(lvl !== usLevel){ usLevel = lvl; hud(); }
      if(!started || dead || intro.on || preloading || window.r3Cutscene) return;
      if(usFinished){ moving = false; return; }
      if(msgT <= 0){
        const d = usNearDoor();
        const msg = $("msg");
        if(d && msg){
          msg.style.display = "block";
          msg.textContent = d.kind === 'room'
            ? ('E — Enter Room ' + d.n)
            : (d.kind === 'return' ? 'E — Back to Hallway 184' : 'E — Open the Stairwell door');
        }
      }
      return;
    }

    if(room === 184 && started && !dead && !intro.on && msgT <= 0){
      const msg = $("msg");
      if(msg && !near()){
        if(usHallStairsDoorDist() < 2.25){
          msg.style.display = "block";
          msg.textContent = "E — Enter the stairwell";
        }else if(usHallBarricadeDist() < 2.45){
          msg.style.display = "block";
          msg.textContent = "E — Smashed shut. Try the side room marked STAIRS.";
        }
      }
    }
  };

  const _usPrevRestart = restart;
  restart = function(){
    usActive = false; usFinished = false; usLevel = US_FIRST; usDoors = [];
    usSetLights(false);
    return _usPrevRestart.apply(this, arguments);
  };

  const _usPrevQuit = quitToMenu;
  quitToMenu = function(){
    usActive = false; usFinished = false; usLevel = US_FIRST; usDoors = [];
    usSetLights(false);
    const ov = $("endOv");
    if(ov) ov.style.display = 'none';
    return _usPrevQuit.apply(this, arguments);
  };

  const _usPrevHud = hud;
  hud = function(){
    if(usActive){
      const st = $("stats");
      if(st){
        const where = usLevel <= US_LAST
          ? ('Door ' + usLevel + '  |  Doors 185-200')
          : 'Top of the stairs  |  Exit: STAIRWELL';
        st.textContent = 'Stairwell  |  ' + where +
          '  |  Gold ' + gold + '  |  Coins ' + coins +
          '  |  Flash: ' + (flashOn && flashCharge > 0 ? 'on' : 'off') + ' (' + Math.round(flashCharge * 100) + '%)' +
          (crouching ? '  |  Crouch: ON' : '');
      }
      try{ slotbar(); }catch(e){}
      return;
    }
    return _usPrevHud.apply(this, arguments);
  };

  /* ------------------------------------------------------------ test handles */
  window.UnderStairwell = {
    get active(){ return usActive; },
    get level(){ return usLevel; },
    get finished(){ return usFinished; },
    get doors(){ return usDoors.map(d => ({kind:d.kind, n:d.n, x:d.ix, z:d.iz, iy:d.iy, open:d.open})); },
    height: US_H, topHeight: US_TOP_H, levels: US_LEVELS,
    first: US_FIRST, last: US_LAST, top: US_TOP,
    groundAt: usGroundAt,
    isRoom: function(n){ return typeof n === 'number' && n >= US_FIRST && n <= US_LAST; },
    enterStair: function(level, opt){ usEnterStair(level || US_FIRST, opt || {}); },
    openFromHall: usOpenFromHall,
    enterRoom: usEnterNormalRoom,
    enterHall184: usEnterHall184,
    finish: usFinishStairwell,
    buildHall184: generateHallway184
  };

  // The title screen is drawn before this script runs; refresh to be safe.
  try{ if(typeof hud === 'function') hud(); }catch(e){}
})();
