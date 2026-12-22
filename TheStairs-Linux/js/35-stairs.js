/* The Stairs — Chapter 3: the Switchback Stairwell.
 *
 * 200 flights, grouped into 100 landings. Every room is exactly one flight:
 * you enter on a landing, climb the flight, and step through the opening at
 * the top into the next room, which is the return flight. The next flight is
 * on the other lane, so every landing is a 180° turn — the classic switchback.
 * The previous flight is unloaded behind you and regenerated if you walk back
 * down. There are no doors, no locks, no entities and no cave hazards — only
 * the climb. Loaded last so it can replace the room pipeline for this chapter.
 */
(function(){
  'use strict';

  const HAS_STAIRS = typeof STAIR_FIRST === 'number';
  const DOOR_Z0 = 8.2, DOOR_Z1 = 12.8;   // z span of the landing openings

  /* ---------- room generation ---------- */
  function generateStairs(){
    // One flight per room: a half-storey climb inside a tall steel shaft.
    COLS = 24; ROWS = 21; CY = 10; UPPER_H = 3.4; WALL_H = 6.8;
    map = Array.from({length: ROWS}, () => Array(COLS).fill('#'));
    entryY = CY + 0.5;
    roomShape = 'I'; frontY = entryY;
    // Open hall: x 1..22, z 6..14 (walls at x=0/23 and z=5/15 cells).
    carveRect(1, COLS - 2, Math.floor(STAIR_Z0), Math.floor(STAIR_Z1) - 1);
    STAIRS.x0 = STAIR_X0;
    STAIRS.x1 = STAIR_X1;
    STAIRS.y0 = STAIR_Z0;
    STAIRS.y1 = STAIR_Z1;
    roomPath = [{x: -4, y: entryY}, {x: COLS + 4, y: entryY}];
    branchSpots = [];

    try{ whoopStop(); ambStop(); crStop(); }catch(e){}
    items = []; lights = []; doors = []; roomDoors = []; mainDoors = []; fx = [];
    hidden = null; keysNeed = 0; locked = false; keyCount = 0;
    setDark(false);
    postRush = false; crP = 0; crTouchT = 0; crats = []; rushTrail = [];
    rush = {state:'done', t:1e9, x:-3, y:entryY, d:0, dir:1};
    amb = {state:'done', t:1e9, x:-3, y:entryY, d:0, dir:1, passes:0, total:0};

    const HH = UPPER_H / 2;
    const east = stairDir(room) > 0;
    const lane = stairFlightLane(room);
    const entryC = east ? (1 + STAIR_X0) / 2 : (STAIR_X1 + (COLS - 1)) / 2;
    const exitC = east ? (STAIR_X1 + (COLS - 1)) / 2 : (1 + STAIR_X0) / 2;
    const zC = (STAIR_Z0 + STAIR_Z1) / 2;

    // One lamp over each landing and one over the flight.
    lights.push({x: entryC, y: zC, h: 0, level: 0, dim: 0.62});
    lights.push({x: (STAIR_X0 + STAIR_X1) / 2, y: lane.c, h: UPPER_H, level: 1, dim: 0.50});
    lights.push({x: exitC, y: zC, h: HH, level: 1, dim: 0.62});

    // A spare battery on each landing.
    items.push({type:'battery', x: entryC - (east ? 0.9 : -0.9), y: zC, h: 0, level: 0});
    items.push({type:'battery', x: exitC + (east ? 0.9 : -0.9), y: zC, h: HH, level: 1});

    // New flight / fresh load: start on the entry landing, facing the flight.
    // When precaching the next flight, leave the current player, trail and
    // HUD untouched — the snapshot restores the room state afterwards.
    if(!preloading){
      player.x = east ? STAIR_X0 - 1.2 : STAIR_X1 + 1.2;
      player.y = lane.c;
      player.yaw = east ? 0 : Math.PI;
      player.pitch = 0;
      player.level = 0; player.floorH = 0; player.vy = 0;
      trail = [{x:player.x, y:player.y, level:0, t:clock}];
      lpx = player.x; lpy = player.y;
    }
    renderCurrent();
    if(!preloading){
      const L = stairLanding(room), f = stairFlightNo(room);
      if(room >= STAIR_LAST){
        say('Landing ' + L + ' — the top. One last flight to the end.', 3.2);
      }else if(f === 1){
        say('Landing ' + L + ' — flight 1 of 2. Climb, then turn around.', 3.2);
      }else{
        say('Landing ' + L + ' — flight 2 of 2. The next landing is above.', 3.2);
      }
      hud();
    }
  }

  const _prevGenerate = generate;
  generate = function(entry){
    if(stairChapter(room)){ generateStairs(); return; }
    return _prevGenerate(entry);
  };

  /* ---------- height of the flights at a world position ---------- */
  // Returns null for the open well between flights.
  function stairGroundAt(x, z){
    const HH = UPPER_H / 2, rise = HH / STAIR_STEPS, run = STAIR_RUN;
    const east = stairDir(room) > 0;
    const lane = stairFlightLane(room);
    const other = lane === STAIR_LANE_S ? STAIR_LANE_N : STAIR_LANE_S;
    // The two landings are on opposite sides; one at 0, one at HH.
    if(east){
      if(x <= STAIR_X0) return 0;
      if(x >= STAIR_X1) return HH;
    }else{
      if(x >= STAIR_X1) return 0;
      if(x <= STAIR_X0) return HH;
    }
    // This room's flight runs along one lane.
    if(z >= lane.z0 - 0.001 && z <= lane.z1 + 0.001){
      const i = east
        ? Math.min(STAIR_STEPS - 1, Math.max(0, Math.floor((x - STAIR_X0) / run + 1e-4)))
        : Math.min(STAIR_STEPS - 1, Math.max(0, Math.floor((STAIR_X1 - x) / run + 1e-4)));
      return (i + 1) * rise;
    }
    // The neighbouring flights occupy the other lane at each end.
    if(z >= other.z0 - 0.001 && z <= other.z1 + 0.001){
      const entryEdge = east ? STAIR_X0 : STAIR_X1;
      const exitEdge = east ? STAIR_X1 : STAIR_X0;
      if(room < STAIR_LAST){
        const d = east ? exitEdge - x : x - exitEdge;
        if(d >= -0.001 && d < STAIR_STUB * run){
          const k = Math.min(STAIR_STUB - 1, Math.max(0, Math.floor(d / run)));
          return HH + (k + 1) * rise;
        }
      }
      if(room > STAIR_FIRST){
        const d = east ? x - entryEdge : entryEdge - x;
        if(d >= -0.001 && d < STAIR_STUB * run){
          const k = Math.min(STAIR_STUB - 1, Math.max(0, Math.floor(d / run)));
          return -k * rise;
        }
      }
    }
    return null;
  }

  const _prevUpdateFloor = updateFloor;
  updateFloor = function(dt){
    if(!stairChapter(room)){ return _prevUpdateFloor(dt); }
    const HH = UPPER_H / 2;
    const ground = stairGroundAt(player.x, player.y);
    if(ground == null){ player.vy = 0; return; }
    if(player.floorH > ground + 0.01){
      player.vy = (player.vy || 0) + 28 * dt;
      player.floorH = Math.max(ground, player.floorH - player.vy * dt);
      if(player.floorH <= ground + 0.01){ player.floorH = ground; player.vy = 0; }
    }else if(player.floorH < ground - 0.01){
      player.vy = 0;
      const step = 8 * dt;
      if(ground - player.floorH <= step) player.floorH = ground;
      else player.floorH += step;
    }else{ player.floorH = ground; player.vy = 0; }
    player.level = (player.floorH > HH * 0.55) ? 1 : 0;
  };

  /* ---------- movement: landings, flights and the open well ---------- */
  const _prevCanMove = canMove;
  canMove = function(nx, ny){
    if(!stairChapter(room)) return _prevCanMove(nx, ny);
    const r = player.r || 0.28;
    // Inside the stair hall walls (x 1..23, z 6..15).
    if(nx < 1 + r || nx > COLS - 1 - r) return false;
    if(ny < STAIR_Z0 + r || ny > STAIR_Z1 - r) return false;
    const g0 = stairGroundAt(player.x, player.y);
    const g1 = stairGroundAt(nx, ny);
    if(g1 == null) return false;
    if(g0 != null){
      if(g1 - g0 > 0.42) return false;   // no climbing rails / ledges
      if(g0 - g1 > 0.42) return false;   // no dropping into the well
    }
    return true;
  };

  /* ---------- room transitions: one flight forward, one flight back ---------- */
  const _prevEnterRoom = enterRoom;
  enterRoom = function(n, fromBack){
    const fromRoom = room;
    const fromX = player.x, fromY = player.y, fromFh = player.floorH || 0;
    const fromYaw = player.yaw, fromPitch = player.pitch;
    const stairsDest = stairChapter(n);
    const stairsSrc = stairChapter(fromRoom);
    _prevEnterRoom(n, fromBack);
    // Only place the player if the transition actually happened.
    if(room !== n || !stairsDest || !stairChapter(room)) return;
    const HH = UPPER_H / 2;
    if(stairsSrc && Math.abs(n - fromRoom) === 1){
      // We walked onto the neighbouring flight's visible steps. The destination
      // room continues those exact steps, so keep x/z and the look direction and
      // only rebase the height by one half-storey.
      const target = fromBack ? fromFh + HH : fromFh - HH;
      player.x = fromX;
      player.y = fromY;
      player.floorH = Math.max(-HH, Math.min(HH + 2, target));
      player.level = player.floorH > HH * 0.55 ? 1 : 0;
      player.yaw = fromYaw; player.pitch = fromPitch; player.vy = 0;
    }else{
      // Direct load / debug jump into a stair flight: start at the foot of the
      // flight on the entry landing, clear of the landing triggers.
      const east = stairDir(room) > 0;
      player.x = east ? STAIR_X0 - 1.2 : STAIR_X1 + 1.2;
      player.y = stairFlightLane(room).c;
      player.level = 0; player.floorH = 0; player.vy = 0;
      player.yaw = east ? 0 : Math.PI;
      player.pitch = 0;
    }
  };

  /* ---------- nothing else lives here ---------- */
  scheduleEncounters = function(){
    rush = {state:'done', t:1e9, x:-3, y:entryY, d:0, dir:1};
    amb = {state:'done', t:1e9, x:-3, y:entryY, d:0, dir:1, passes:0, total:0};
    crats = []; crP = 0; crTouchT = 0;
  };
  spawnCrats = function(){ crats = []; };
  spawnRush = function(){ say('Nothing else is in the stairwell.', 1.6); };
  spawnAmbush = function(){ say('Nothing else is in the stairwell.', 1.6); };
  killRush = function(){ rush.state = 'done'; };
  killAmbush = function(){ amb.state = 'done'; };

  /* ---------- top of the stairs ---------- */
  let stairsEnded = false;
  function stairsFinish(){
    if(stairsEnded) return;
    stairsEnded = true;
    try{ markSeriesComplete('stairs'); }catch(e){}
    try{ if(typeof stopDramaticMusic === 'function') stopDramaticMusic(0.8); }catch(e){}
    const ov = $('endOv');
    const h = ov && ov.querySelector('h1');
    const et = $('endText');
    if(h) h.textContent = 'THE TOP';
    if(et) et.textContent = 'You climbed every flight. One hundred landings, and the stairwell ends here, at the top.';
    if(ov){ ov.style.display = 'flex'; ov.classList.remove('closing'); }
    try{ if(typeof requestLock === 'function' && document.pointerLockElement) document.exitPointerLock(); }catch(e){}
    try{ window.Achievements && window.Achievements.unlock && window.Achievements.unlock('floor3_clear'); }catch(e){}
  }
  window.stairsFinish = stairsFinish;
  window.stairsReset = function(){ stairsEnded = false; };

  let stairsFloor1Unlocked=false;
  const _prevUpdate = update;
  update = function(dt){
    if(stairChapter(room) && !stairChapter(room-1) && !stairsFloor1Unlocked){
      stairsFloor1Unlocked=true;
      try{ window.Achievements && window.Achievements.unlock && window.Achievements.unlock('floor1_clear'); }catch(e){}
    }
    if(stairChapter(room)){
      if(crats.length){ crats = []; if(typeof cratViews !== 'undefined') cratViews = []; }
      if(rush.state !== 'done' && rush.state !== 'wait') rush.state = 'done';
      if(amb.state !== 'done' && amb.state !== 'wait') amb.state = 'done';
    }
    _prevUpdate(dt);
    if(!stairChapter(room) || preloading || !started || dead || intro.on || window.r3Cutscene) return;
    const HH = UPPER_H / 2, rise = HH / STAIR_STEPS;
    const fh = player.floorH || 0;
    const east = stairDir(room) > 0;
    const lane = stairFlightLane(room);
    const other = lane === STAIR_LANE_S ? STAIR_LANE_N : STAIR_LANE_S;
    const inOther = player.y >= other.z0 - 0.05 && player.y <= other.z1 + 0.05;
    const inZone = player.x > STAIR_X0 - 0.05 && player.x < STAIR_X1 + 0.05;
    // The last flight ends on the top landing.
    if(room >= STAIR_LAST){
      const exitSide = east ? player.x > STAIR_X1 + 0.02 : player.x < STAIR_X0 - 0.02;
      if(exitSide && fh >= HH - 0.12){
        if(!stairsEnded) stairsFinish();
        return;
      }
    }else if(inZone && inOther && fh > HH + rise * 0.5){
      // Stepped onto the visible beginning of the next flight.
      enterRoom(room + 1, false);
      return;
    }
    // Stepped onto the visible top of the previous flight.
    if(room > STAIR_FIRST && inZone && inOther && fh < -rise * 0.5){
      if(room - 1 >= minRoom) enterRoom(room - 1, true);
    }
  };

  /* ---------- HUD ---------- */
  const _prevHud = hud;
  hud = function(){
    if(!stairChapter(room)) return _prevHud();
    const L = stairLanding(room), f = stairFlightNo(room);
    const togo = Math.max(0, STAIR_LANDINGS - L);
    const status = room >= STAIR_LAST
      ? 'THE TOP'
      : (L >= STAIR_LANDINGS ? 'THE LAST FLIGHT'
        : '↑ ' + togo + ' landing' + (togo === 1 ? '' : 's') + ' to go');
    $('stats').textContent = 'Landing ' + L + ' / ' + STAIR_LANDINGS +
      '  |  Flight ' + f + ' of 2  |  ' + status +
      '  |  Flash: ' + (flashOn && flashCharge > 0 ? 'on' : 'off') + ' (' + Math.round(flashCharge * 100) + '%)' +
      (crouching ? '  |  Crouch: ON' : '');
    const db = $('darkBtn'); if(db) db.style.display = 'none';
    slotbar();
  };

  // The title screen is drawn before this script runs; refresh its HUD with
  // the landing/flight wording now that the stair HUD wrapper is installed.
  try{ hud(); }catch(e){}

  window.StairsChapter = {first:STAIR_FIRST, last:STAIR_LAST, landings:STAIR_LANDINGS,
    x0:STAIR_X0, x1:STAIR_X1,
    isRoom:function(n){ return typeof n === 'number' && n >= STAIR_FIRST && n <= STAIR_LAST; }};
})();
