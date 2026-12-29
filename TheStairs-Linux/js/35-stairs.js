/* The Stairs — Chapter 3: the Switchback Stairwell.
 *
 * 200 flights, grouped into 100 landings. Every room is a flight: you enter on
 * a landing, climb the flight, and step through the opening at the top into the
 * next room, which is the return flight on the other lane. Every 5–10 landings
 * the stairwell opens onto a service floor: a small maze with no stairs. Find
 * 3 gears, fit them to the panel by the elevator, then enter the elevator, press
 * the button and ride it up to the next landing.
 */
(function(){
  'use strict';

  const HAS_STAIRS = typeof STAIR_FIRST === 'number';
  const DOOR_Z0 = 8.2, DOOR_Z1 = 12.8;   // z span of the landing openings

  /* ---------- service-floor maze / elevator constants ---------- */
  const FLOOR_MAZE_N = 6;                 // 6x6 maze blocks of 2x2 metres
  const FLOOR_ENTRY = {bx: 0, by: 3};     // west entry block (world x 1..3, z 10..12)
  const FLOOR_LOBBY = {bx: 5, by: 3};     // elevator lobby block (world x 16..18, z 10..12)
  const ELEV_DOOR_X = 18.0;               // door plane between lobby and cabin
  const ELEV_DOOR_Z0 = 10.0, ELEV_DOOR_Z1 = 12.0;
  const ELEV_RIDE_TIME = 2.2;

  let stairFloorCarried = 0;
  let elevRide = null;                    // {room, dest, t} while the floor lift is moving
  let elevDoorOpen = 0;                   // animated 0..1 sliding door opening on a service floor
  let elevSwitching = false;              // true while the ride swaps rooms into the landing elevator
  let elevHumNodes = null;                // soft motor hum while the lift moves
  let floorBurnLock = false;              // true while the Follower's incinerator burn seals the floor lift
  let floorMapBoardBurned = false;        // true after the incinerator burn destroys the floor map board

  let landingElev = null;                 // geometry refs for the landing's elevator cabin
  let landingElevOpen = 0;                // animated 0..1 door opening on the landing elevator
  let landingElevAutoT = 0;               // delay before the landing doors automatically open
  let landingElevArrival = false;         // true when we arrived here by riding the elevator
  let floorMapBoard = null;               // standing service-floor map display + canvas

  function elevSmooth(t){ t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }

  /* Rooms that directly follow a service floor have an elevator cabin built
     into the back wall of their entry landing. */
  function isLandingElevatorRoom(n){
    return stairChapter(n) && !stairFloorRoom(n) && n > STAIR_FIRST && stairFloorRoom(n - 1);
  }
  function landingElevGeom(n){
    const east = stairDir(n) > 0;
    const zc = stairFlightLane(n).c;
    const halfW = 0.98;
    const backX = east ? 1.0 : 23.0;
    const doorX = east ? 4.0 : 20.0;
    return {
      east, zc, halfW, backX, doorX,
      dir: east ? 1 : -1,
      wallX0: east ? 1.0 : doorX - 0.12,
      wallX1: east ? doorX + 0.12 : 23.0,
      spawnX: east ? 1.6 : 22.4
    };
  }
  function rectHit(px, py, r, x0, x1, z0, z1){
    const cx = Math.max(x0, Math.min(px, x1));
    const cz = Math.max(z0, Math.min(py, z1));
    const dx = px - cx, dz = py - cz;
    return dx * dx + dz * dz < r * r;
  }
  function landingElevBlocked(nx, ny, n){
    if(!isLandingElevatorRoom(n)) return false;
    const g = landingElevGeom(n);
    const r = player.r || 0.28;
    const zc = g.zc, hw = g.halfW;
    // Cabin side walls.
    if(rectHit(nx, ny, r, g.wallX0, g.wallX1, zc - hw - 0.12, zc - hw)) return true;
    if(rectHit(nx, ny, r, g.wallX0, g.wallX1, zc + hw, zc + hw + 0.12)) return true;
    // Door pillars / sliding-door pockets either side of the opening.
    if(rectHit(nx, ny, r, g.doorX - 0.18, g.doorX + 0.18, zc - hw - 1.05, zc - hw)) return true;
    if(rectHit(nx, ny, r, g.doorX - 0.18, g.doorX + 0.18, zc + hw, zc + hw + 1.05)) return true;
    // Sliding doors: closed until they open wide enough to step through.
    const gapHalf = landingElevOpen * hw;
    const passable = gapHalf > r + 0.03 && Math.abs(ny - zc) < gapHalf - r;
    const crossing = (player.x - g.doorX) * (nx - g.doorX) <= 0;
    if(!passable && (crossing || Math.abs(nx - g.doorX) < r + 0.12) && Math.abs(ny - zc) < hw + 0.08) return true;
    return false;
  }

  /* Build the elevator cabin set into the back wall of a landing that follows
     a service floor. The player arrives inside this cabin and the sliding
     doors open automatically onto the landing. */
  function applyLandingElevVisual(){
    if(!landingElev) return;
    const e = landingElev, zc = e.zc, hw = e.hw, open = landingElevOpen;
    const slide = open * hw;
    if(e.doorL) e.doorL.position.z = zc - hw / 2 - slide;
    if(e.doorR) e.doorR.position.z = zc + hw / 2 + slide;
    if(e.lampMat){
      const col = (landingElevArrival && open < 0.999) ? 0xffd45e : 0x6dff8a;
      e.lampMat.color.setHex(col);
    }
  }
  function buildLandingElevator(){
    landingElev = null;
    if(!isLandingElevatorRoom(room)) return;
    const g = landingElevGeom(room);
    const east = g.east, zc = g.zc, hw = g.halfW;
    const xBack = g.backX, xDoor = g.doorX;
    const inDir = east ? 1 : -1;
    const outDir = g.dir;
    const midX = (xBack + xDoor) / 2;
    const cabinLen = Math.abs(xDoor - xBack) + 0.12;
    const wallMat = M.stairWall, darkMat = M.stairDark, trimMat = M.stairTrim;
    const doorMat = new THREE.MeshPhongMaterial({color:0x39444f,specular:0x8b9aa8,shininess:80});
    const doorDark = new THREE.MeshPhongMaterial({color:0x1c232a,specular:0x3b4650,shininess:50});
    const lampMat = new THREE.MeshBasicMaterial({color:0x6dff8a,fog:false});
    const cabinLampMat = new THREE.MeshBasicMaterial({color:0xfff0cf,fog:false});
    const pocketDepth = 1.05;

    // Cabin floor, ceiling and ceiling lamp.
    box(M.stairTrim, midX, 0.012, zc, Math.abs(xDoor - xBack) - 0.14, 0.024, hw * 2 - 0.08);
    box(darkMat, midX, 2.68, zc, Math.abs(xDoor - xBack) + 0.18, 0.14, hw * 2 + 0.36);
    box(darkMat, midX, 2.59, zc, 0.78, 0.06, 0.78);
    box(cabinLampMat, midX, 2.555, zc, 0.56, 0.025, 0.56);

    // Back wall and interior panel.
    box(wallMat, xBack + inDir * 0.07, 1.36, zc, 0.16, 2.72, hw * 2 + 0.36);
    box(trimMat, xBack + inDir * 0.16, 1.36, zc, 0.06, 2.56, hw * 2 + 0.22);
    box(darkMat, xBack + inDir * 0.19, 1.36, zc, 0.03, 2.2, hw * 2 - 0.18);

    // Side walls with inset panels and grab rails.
    for(const s of [-1, 1]){
      box(wallMat, midX, 1.36, zc + s * (hw + 0.08), cabinLen, 2.72, 0.16);
      box(trimMat, midX, 1.36, zc + s * (hw + 0.01), Math.abs(xDoor - xBack) - 0.42, 1.9, 0.03);
      box(darkMat, midX, 1.36, zc + s * (hw - 0.012), Math.abs(xDoor - xBack) - 0.62, 1.62, 0.025);
      box(trimMat, midX, 1.06, zc + s * (hw - 0.06), 1.7, 0.07, 0.07);
      // Door pillars / pockets that hide the sliding leaves when open.
      const zPocket = zc + s * (hw + pocketDepth / 2);
      box(trimMat, xDoor, 1.36, zPocket, 0.36, 2.72, pocketDepth);
      box(darkMat, xDoor + outDir * 0.185, 1.36, zPocket, 0.035, 2.46, pocketDepth - 0.16);
    }

    // Door header with glowing floor indicator.
    box(trimMat, xDoor, 2.62, zc, 0.38, 0.34, hw * 2 + pocketDepth * 2);
    box(darkMat, xDoor + outDir * 0.2, 2.62, zc, 0.03, 0.22, 1.84);
    box(lampMat, xDoor + outDir * 0.215, 2.64, zc, 0.035, 0.13, 0.62);
    // Upper frontage carrying the elevator sign.
    box(trimMat, xDoor, 3.24, zc, 0.32, 0.94, hw * 2 + pocketDepth * 2);
    box(darkMat, xDoor + outDir * 0.165, 3.24, zc, 0.03, 0.78, 2.56);
    addWallSign('ELEVATOR', 'LANDING ' + stairLanding(room), xDoor + outDir * 0.19, 3.22, zc, 2.4, 0.7, east ? Math.PI / 2 : -Math.PI / 2);

    // Two sliding leaves, built in local groups so they slide sideways in z.
    const leafW = hw;
    function makeLeaf(side){
      const grp = new THREE.Group();
      grp.position.set(xDoor, 0, zc + side * leafW / 2);
      world.add(grp);
      box(doorMat, 0, 1.23, 0, 0.1, 2.42, leafW - 0.015, grp);
      box(doorDark, outDir * 0.061, 1.35, 0, 0.02, 1.72, leafW - 0.22, grp);
      box(doorDark, outDir * 0.061, 0.36, 0, 0.02, 0.32, leafW - 0.22, grp);
      box(trimMat, outDir * 0.068, 1.23, 0, 0.015, 2.38, 0.035, grp);
      return grp;
    }
    const doorL = makeLeaf(-1), doorR = makeLeaf(1);
    landingElev = {room, east, zc, hw, doorX:xDoor, backX:xBack, outDir, doorL, doorR, lampMat};
    applyLandingElevVisual();
  }
  function updateLandingElevator(dt){
    if(!isLandingElevatorRoom(room) || !landingElev || landingElev.room !== room) return;
    if(landingElevAutoT > 0){
      landingElevAutoT -= dt;
      if(landingElevAutoT > 0){
        applyLandingElevVisual();
        return;
      }
      landingElevAutoT = 0;
      elevDing();
      say('The elevator arrives. The doors slide open onto Landing ' + stairLanding(room) + '.', 3.4);
      hud();
    }
    if(landingElevArrival && landingElevOpen < 1){
      landingElevOpen = Math.min(1, landingElevOpen + dt * 1.45);
      applyLandingElevVisual();
    }else if(!landingElevArrival && landingElevOpen < 1){
      landingElevOpen = 1;
      applyLandingElevVisual();
    }else if(landingElevOpen >= 1 && landingElev.lampMat){
      landingElev.lampMat.color.setHex(0x6dff8a);
    }
  }

  /* ---------- standing service-floor map board ---------- */
  const MAP_W = 512, MAP_H = 416;
  const MAP_X = 14, MAP_Y = 54, MAP_WORLD_W = 384, MAP_WORLD_H = 336;
  function floorMapChoice(fno, layout){
    if(layout && layout.big && layout.mapSpot){
      let seed = ((0xA511E9B3 ^ Math.imul(fno, 2654435761)) >>> 0) || 1;
      const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
      return {x: layout.mapSpot.x, y: layout.mapSpot.y, rot: Math.floor(rnd() * 4) * Math.PI / 2};
    }
    const ex = new Set([
      FLOOR_ENTRY.bx + ',' + FLOOR_ENTRY.by,
      FLOOR_LOBBY.bx + ',' + FLOOR_LOBBY.by
    ]);
    for(const g of layout.gears){
      ex.add(Math.round((g.x - 2) / 3) + ',' + Math.round((g.y - 2) / 3));
    }
    const cands = [];
    for(let by = 0; by < FLOOR_MAZE_N; by++) for(let bx = 0; bx < FLOOR_MAZE_N; bx++){
      if(!ex.has(bx + ',' + by)) cands.push([bx, by]);
    }
    let seed = ((0xA511E9B3 ^ Math.imul(fno, 2654435761)) >>> 0) || 1;
    const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    const pick = cands[Math.floor(rnd() * cands.length)] || [2, 2];
    const c = floorBlockCenter(pick[0], pick[1]);
    return {x: c.x, y: c.y, rot: Math.floor(rnd() * 4) * Math.PI / 2};
  }
  function drawMapGearIcon(ctx, x, y, r, fill, stroke){
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.2;
    for(let i = 0; i < 8; i++){
      ctx.save();
      ctx.rotate(i / 8 * Math.PI * 2);
      ctx.fillRect(-r * 0.24, -r * 1.2, r * 0.48, r * 0.66);
      ctx.restore();
    }
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, r * 0.36, 0, Math.PI * 2); ctx.fillStyle = stroke; ctx.fill();
    ctx.restore();
  }
  function drawStaticFloorMap(ctx, fno, layout){
    const grad = ctx.createLinearGradient(0, 0, 0, MAP_H);
    grad.addColorStop(0, '#08151e');
    grad.addColorStop(1, '#04090e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, MAP_W, MAP_H);

    // Header bar.
    ctx.fillStyle = '#0d2532';
    ctx.fillRect(0, 0, MAP_W, 44);
    ctx.fillStyle = '#7df3ff';
    ctx.fillRect(0, 43, MAP_W, 2);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#dff8ff';
    ctx.font = 'bold 18px Arial, sans-serif';
    ctx.fillText('SERVICE FLOOR MAP', 14, 22);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffd45e';
    ctx.font = 'bold 16px monospace, monospace';
    ctx.fillText('FLOOR ' + fno, MAP_W - 14, 22);

    const cw = MAP_WORLD_W / COLS, ch = MAP_WORLD_H / ROWS;
    ctx.fillStyle = '#03070b';
    ctx.fillRect(MAP_X, MAP_Y, MAP_WORLD_W, MAP_WORLD_H);
    for(let y = 0; y < ROWS; y++) for(let x = 0; x < COLS; x++){
      const px = MAP_X + x * cw, py = MAP_Y + y * ch;
      if(layout.map[y] && layout.map[y][x] === '.'){
        ctx.fillStyle = ((x + y) & 1) ? '#263b48' : '#22343f';
        ctx.fillRect(px + 1, py + 1, cw - 2, ch - 2);
      }else{
        ctx.fillStyle = '#071018';
        ctx.fillRect(px, py, cw, ch);
      }
    }
    ctx.strokeStyle = 'rgba(130,190,210,.08)';
    ctx.lineWidth = 1;
    for(let x = 0; x <= COLS; x++){
      ctx.beginPath(); ctx.moveTo(MAP_X + x * cw, MAP_Y); ctx.lineTo(MAP_X + x * cw, MAP_Y + MAP_WORLD_H); ctx.stroke();
    }
    for(let y = 0; y <= ROWS; y++){
      ctx.beginPath(); ctx.moveTo(MAP_X, MAP_Y + y * ch); ctx.lineTo(MAP_X + MAP_WORLD_W, MAP_Y + y * ch); ctx.stroke();
    }
    // Entry block, elevator lobby and lift cabin markers.
    ctx.strokeStyle = 'rgba(125,243,255,.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(MAP_X + 1 * cw + 2, MAP_Y + 10 * ch + 2, 2 * cw - 4, 2 * ch - 4);
    ctx.fillStyle = 'rgba(109,255,138,.12)';
    ctx.fillRect(MAP_X + 18 * cw, MAP_Y + 10 * ch, 3 * cw, 2 * ch);
    ctx.strokeStyle = 'rgba(109,255,138,.6)';
    ctx.strokeRect(MAP_X + 16 * cw + 2, MAP_Y + 10 * ch + 2, 5 * cw - 4, 2 * ch - 4);
    ctx.strokeStyle = '#50788a';
    ctx.lineWidth = 2;
    ctx.strokeRect(MAP_X + 1, MAP_Y + 1, MAP_WORLD_W - 2, MAP_WORLD_H - 2);

    // Right-hand legend panel.
    const sx = 408, sy = MAP_Y, sw = 90, sh = MAP_WORLD_H;
    ctx.fillStyle = '#0a1923';
    ctx.fillRect(sx, sy, sw, sh);
    ctx.strokeStyle = '#33505e';
    ctx.lineWidth = 1;
    ctx.strokeRect(sx + 0.5, sy + 0.5, sw - 1, sh - 1);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#8fb4c6';
    ctx.font = 'bold 11px monospace, monospace';
    ctx.fillText('LEGEND', sx + 10, sy + 20);

    // You marker.
    ctx.save(); ctx.translate(sx + 20, sy + 50); ctx.rotate(0);
    ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-5, -5); ctx.lineTo(-3, 0); ctx.lineTo(-5, 5); ctx.closePath();
    ctx.fillStyle = '#7df3ff'; ctx.fill(); ctx.strokeStyle = '#041016'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#d7f7ff';
    ctx.font = 'bold 11px Arial, sans-serif';
    ctx.fillText('YOU', sx + 38, sy + 50);

    // Gear marker.
    drawMapGearIcon(ctx, sx + 20, sy + 82, 6, '#ffd45e', '#3a2a05');
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText('GEAR', sx + 38, sy + 82);

    // Lift marker.
    ctx.fillStyle = 'rgba(109,255,138,.22)';
    ctx.fillRect(sx + 12, sy + 109, 16, 12);
    ctx.strokeStyle = '#6dff8a'; ctx.lineWidth = 1.5;
    ctx.strokeRect(sx + 12.5, sy + 109.5, 15, 11);
    ctx.fillStyle = '#d8ffe2';
    ctx.fillText('LIFT', sx + 38, sy + 115);

    // Entry marker.
    ctx.strokeStyle = 'rgba(125,243,255,.7)'; ctx.lineWidth = 1.5;
    ctx.strokeRect(sx + 12.5, sy + 138.5, 15, 11);
    ctx.fillStyle = '#d7f7ff';
    ctx.fillText('ENTRY', sx + 38, sy + 144);

    ctx.fillStyle = '#2c4857';
    ctx.fillRect(sx + 10, sy + 174, sw - 20, 1);
  }
  function drawFloorMapBoard(){
    const b = floorMapBoard;
    if(!b) return;
    const ctx = b.ctx;
    ctx.clearRect(0, 0, MAP_W, MAP_H);
    ctx.drawImage(b.staticCanvas, 0, 0);
    const cw = MAP_WORLD_W / COLS, ch = MAP_WORLD_H / ROWS;
    const mapPx = x => MAP_X + (x / COLS) * MAP_WORLD_W;
    const mapPy = y => MAP_Y + (y / ROWS) * MAP_WORLD_H;

    let left = 0;
    for(const g of b.layout.gears){
      const present = items.some(o => o.type === 'gear' && Math.hypot(o.x - g.x, o.y - g.y) < 0.2);
      const px = mapPx(g.x), py = mapPy(g.y);
      if(present){
        left++;
        const pulse = 0.5 + 0.5 * Math.sin(clock * 4.5 + g.x + g.y);
        ctx.beginPath();
        ctx.arc(px, py, 10 + pulse * 3, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,212,90,' + (0.14 + 0.12 * pulse).toFixed(3) + ')';
        ctx.fill();
        drawMapGearIcon(ctx, px, py, 7.5, '#ffd45e', '#3a2a05');
      }else{
        ctx.globalAlpha = 0.42;
        drawMapGearIcon(ctx, px, py, 6.5, '#7b6a3a', '#1a1408');
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#9a8a56';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(px - 5, py - 5); ctx.lineTo(px + 5, py + 5); ctx.moveTo(px + 5, py - 5); ctx.lineTo(px - 5, py + 5); ctx.stroke();
      }
    }

    // Current player marker with facing arrow.
    const px = clamp(mapPx(player.x), MAP_X + 7, MAP_X + MAP_WORLD_W - 7);
    const py = clamp(mapPy(player.y), MAP_Y + 7, MAP_Y + MAP_WORLD_H - 7);
    const pulse = 0.5 + 0.5 * Math.sin(clock * 6);
    ctx.beginPath();
    ctx.arc(px, py, 11 + pulse * 4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(125,243,255,' + (0.14 + 0.1 * pulse).toFixed(3) + ')';
    ctx.fill();
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(player.yaw);
    ctx.beginPath();
    ctx.moveTo(9, 0); ctx.lineTo(-6, -6); ctx.lineTo(-3, 0); ctx.lineTo(-6, 6); ctx.closePath();
    ctx.fillStyle = '#7df3ff'; ctx.fill();
    ctx.strokeStyle = '#041016'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.restore();

    // Live gear count on the legend panel.
    const sx = 408, sy = MAP_Y;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#8fb4c6';
    ctx.font = 'bold 10px monospace, monospace';
    ctx.fillText('GEARS LEFT', sx + 45, sy + 202);
    ctx.fillStyle = left > 0 ? '#ffd45e' : '#7dff9a';
    ctx.font = 'bold 30px Arial, sans-serif';
    ctx.fillText(String(left), sx + 45, sy + 236);
    ctx.font = 'bold 9px monospace, monospace';
    ctx.fillStyle = left > 0 ? '#8fb4c6' : '#7dff9a';
    ctx.fillText(left > 0 ? 'FIND THEM' : 'LIFT READY', sx + 45, sy + 260);
    b.tex.needsUpdate = true;
  }
  function buildFloorMapBoard(){
    floorMapBoard = null;
    if(!stairFloorRoom(room)) return;
    const fno = stairFloorNo(room) || 1;
    const layout = floorMazeLayout(fno);
    const pos = floorMapChoice(fno, layout);
    const canvas = document.createElement('canvas');
    canvas.width = MAP_W; canvas.height = MAP_H;
    const ctx = canvas.getContext('2d');
    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    const staticCanvas = document.createElement('canvas');
    staticCanvas.width = MAP_W; staticCanvas.height = MAP_H;
    drawStaticFloorMap(staticCanvas.getContext('2d'), fno, layout);

    // Stand the board off to one side of the 2m block so the corridor stays passable.
    const off = 0.40;
    const bx = pos.x + Math.cos(pos.rot) * off;
    const bz = pos.y - Math.sin(pos.rot) * off;
    const group = new THREE.Group();
    group.position.set(bx, 0, bz);
    group.rotation.y = pos.rot;
    group.visible = !floorMapBoardBurned;
    world.add(group);
    const darkMat = M.stairDark, trimMat = M.stairTrim;
    // Rectangular backlit board with a metal frame.
    box(darkMat, 0, 1.23, 0, 1.04, 0.92, 0.10, group);
    box(trimMat, 0, 1.71, 0, 1.08, 0.06, 0.08, group);
    box(trimMat, 0, 0.75, 0, 1.08, 0.06, 0.08, group);
    box(trimMat, -0.52, 1.23, 0, 0.06, 0.92, 0.08, group);
    box(trimMat, 0.52, 1.23, 0, 0.06, 0.92, 0.08, group);
    const screenMat = new THREE.MeshBasicMaterial({map: tex, fog: false});
    const pg = new THREE.PlaneGeometry(0.94, 0.764);
    const front = new THREE.Mesh(pg, screenMat);
    front.position.set(0, 1.23, 0.061);
    group.add(front);
    const back = new THREE.Mesh(pg, screenMat);
    back.position.set(0, 1.23, -0.061);
    back.rotation.y = Math.PI;
    group.add(back);
    // Stand legs and feet.
    for(const s of [-1, 1]){
      box(trimMat, s * 0.40, 0.38, 0, 0.09, 0.74, 0.09, group);
      box(trimMat, s * 0.40, 0.88, 0, 0.12, 0.08, 0.14, group);
      box(darkMat, s * 0.40, 0.035, 0, 0.26, 0.07, 0.42, group);
    }
    floorMapBoard = {room, fno, layout, pos, bx, bz, canvas, ctx, tex, staticCanvas, group, lastKey: '', lastT: 0};
    drawFloorMapBoard();
  }
  function updateFloorMapBoard(dt){
    if(!floorMapBoard || floorMapBoardBurned) return;
    floorMapBoard.lastT += dt;
    const gearKey = items.reduce((n, o) => n + (o.type === 'gear' ? 1 : 0), 0);
    const key = Math.round(player.x * 25) + ',' + Math.round(player.y * 25) + ',' + Math.round(player.yaw * 25) + ',' + gearKey;
    if(key !== floorMapBoard.lastKey || floorMapBoard.lastT >= 0.12){
      floorMapBoard.lastKey = key;
      floorMapBoard.lastT = 0;
      drawFloorMapBoard();
    }
  }
  function floorMapBlocked(nx, ny){
    const b = floorMapBoard;
    if(!b || floorMapBoardBurned) return false;
    const r = player.r || 0.28;
    const dx = nx - b.bx, dz = ny - b.bz;
    const c = Math.cos(b.pos.rot), s = Math.sin(b.pos.rot);
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    return Math.abs(lx) < 0.56 + r && Math.abs(lz) < 0.10 + r;
  }

  function elevHumStop(){
    try{
      if(elevHumNodes){
        const h = elevHumNodes, now = AC.currentTime;
        elevHumNodes = null;
        h.gain.gain.cancelScheduledValues(now);
        h.gain.gain.setValueAtTime(Math.max(.0001, h.gain.gain.value || .0001), now);
        h.gain.gain.exponentialRampToValueAtTime(.0001, now + .3);
        setTimeout(function(){
          try{ h.o1.stop(); }catch(e){}
          try{ h.o2.stop(); }catch(e){}
          try{ h.gain.disconnect(); }catch(e){}
        }, 360);
      }
    }catch(e){}
  }
  function elevHumStart(){
    try{
      if(AC.state === 'suspended') AC.resume();
      elevHumStop();
      const now = AC.currentTime;
      const o1 = AC.createOscillator(), o2 = AC.createOscillator(), gain = AC.createGain();
      o1.type = 'sine'; o1.frequency.value = 54;
      o2.type = 'triangle'; o2.frequency.value = 108;
      gain.gain.setValueAtTime(.0001, now);
      gain.gain.exponentialRampToValueAtTime(.045, now + .25);
      o1.connect(gain); o2.connect(gain); gain.connect(masterGain);
      o1.start(now); o2.start(now);
      elevHumNodes = {o1, o2, gain};
    }catch(e){}
  }
  function elevDing(){
    try{
      if(AC.state === 'suspended') AC.resume();
      const now = AC.currentTime;
      [660, 880].forEach(function(f, i){
        const o = AC.createOscillator(), g = AC.createGain();
        o.type = 'sine'; o.frequency.value = f;
        const t = now + i * .17;
        g.gain.setValueAtTime(.0001, t);
        g.gain.exponentialRampToValueAtTime(.08, t + .015);
        g.gain.exponentialRampToValueAtTime(.0001, t + .45);
        o.connect(g); g.connect(masterGain);
        o.start(t); o.stop(t + .5);
      });
    }catch(e){}
  }

  function floorBlockCenter(bx, by){
    return {x: 2 + 3 * bx, y: 2 + 3 * by};
  }

  /* Deterministic maze for each floor: a 6x6 grid of 2x2m blocks separated by
     1m walls, carved with a randomised DFS. The south wall of the elevator
     lobby is kept solid for the gear panel. */
  function floorMazeLayout(fno){
    const mods = window.TNEMods && TNEMods.get ? TNEMods.get() : null;
    if(mods && mods.biggerMazes) return floorBigMazeLayout(fno);
    let seed = ((0x9E3779B9 ^ (Math.imul(fno, 2654435761))) >>> 0) || 1;
    const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    const N = FLOOR_MAZE_N;
    const m = Array.from({length: ROWS}, () => Array(COLS).fill('#'));
    const open = (x, y) => { if(x >= 0 && x < COLS && y >= 0 && y < ROWS) m[y][x] = '.'; };

    // Carve every 2x2 maze block.
    for(let by = 0; by < N; by++) for(let bx = 0; bx < N; bx++){
      for(let dy = 0; dy < 2; dy++) for(let dx = 0; dx < 2; dx++)
        open(1 + 3 * bx + dx, 1 + 3 * by + dy);
    }
    // Elevator cabin interior: immediately east of the lobby block.
    for(let y = 10; y <= 11; y++) for(let x = 18; x <= 20; x++) open(x, y);

    const forbidden = (ax, ay, bx, by) =>
      (ax === FLOOR_LOBBY.bx && ay === FLOOR_LOBBY.by && bx === FLOOR_LOBBY.bx && by === FLOOR_LOBBY.by + 1) ||
      (ax === FLOOR_LOBBY.bx && ay === FLOOR_LOBBY.by + 1 && bx === FLOOR_LOBBY.bx && by === FLOOR_LOBBY.by);
    const edgeKey = (ax, ay, bx, by) =>
      ax < bx ? ax + ',' + ay + '-' + bx + ',' + by :
      (ax === bx && ay < by ? ax + ',' + ay + '-' + bx + ',' + by : bx + ',' + by + '-' + ax + ',' + ay);
    const carved = new Set();
    function carveWall(ax, ay, bx, by){
      if(ax === bx){
        const y = 3 + 3 * Math.min(ay, by), x0 = 1 + 3 * ax;
        open(x0, y); open(x0 + 1, y);
      }else{
        const x = 3 + 3 * Math.min(ax, bx), y0 = 1 + 3 * ay;
        open(x, y0); open(x, y0 + 1);
      }
      carved.add(edgeKey(ax, ay, bx, by));
    }

    const visited = Array.from({length: N}, () => Array(N).fill(false));
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    visited[FLOOR_ENTRY.by][FLOOR_ENTRY.bx] = true;
    // Always open the entry block eastward so the player starts facing the maze.
    visited[FLOOR_ENTRY.by][1] = true;
    carveWall(FLOOR_ENTRY.bx, FLOOR_ENTRY.by, 1, FLOOR_ENTRY.by);
    const stack = [[1, FLOOR_ENTRY.by]];
    while(stack.length){
      const [bx, by] = stack[stack.length - 1];
      const opts = [];
      for(const [dx, dy] of dirs){
        const nx = bx + dx, ny = by + dy;
        if(nx < 0 || nx >= N || ny < 0 || ny >= N || visited[ny][nx] || forbidden(bx, by, nx, ny)) continue;
        opts.push([nx, ny]);
      }
      if(!opts.length){ stack.pop(); continue; }
      const [nx, ny] = opts[Math.floor(rnd() * opts.length)];
      carveWall(bx, by, nx, ny);
      visited[ny][nx] = true;
      stack.push([nx, ny]);
    }
    // A few loops give alternate routes without touching the panel wall.
    for(let i = 0; i < 4; i++){
      const bx = Math.floor(rnd() * N), by = Math.floor(rnd() * N);
      const dir = Math.floor(rnd() * 2);
      const nx = bx + (dir === 0 ? 1 : 0), ny = by + (dir === 1 ? 1 : 0);
      if(nx >= N || ny >= N || forbidden(bx, by, nx, ny)) continue;
      if(carved.has(edgeKey(bx, by, nx, ny))) continue;
      carveWall(bx, by, nx, ny);
    }

    // Pick three dead ends (not the entry or lobby) for the gears.
    const deg = Array.from({length: N}, () => Array(N).fill(0));
    for(let by = 0; by < N; by++) for(let bx = 0; bx < N; bx++){
      for(const [dx, dy] of dirs){
        const nx = bx + dx, ny = by + dy;
        if(nx >= 0 && nx < N && ny >= 0 && ny < N && carved.has(edgeKey(bx, by, nx, ny))) deg[by][bx]++;
      }
    }
    const excluded = new Set([FLOOR_ENTRY.bx + ',' + FLOOR_ENTRY.by, FLOOR_LOBBY.bx + ',' + FLOOR_LOBBY.by]);
    let candidates = [];
    for(let by = 0; by < N; by++) for(let bx = 0; bx < N; bx++){
      if(excluded.has(bx + ',' + by)) continue;
      if(deg[by][bx] === 1) candidates.push([bx, by]);
    }
    if(candidates.length < 3){
      for(let by = 0; by < N; by++) for(let bx = 0; bx < N; bx++){
        if(excluded.has(bx + ',' + by)) continue;
        if(candidates.some(c => c[0] === bx && c[1] === by)) continue;
        candidates.push([bx, by]);
      }
    }
    for(let i = candidates.length - 1; i > 0; i--){
      const j = Math.floor(rnd() * (i + 1));
      const t = candidates[i]; candidates[i] = candidates[j]; candidates[j] = t;
    }
    const gears = candidates.slice(0, 3).map(([bx, by]) => floorBlockCenter(bx, by));
    return {map: m, gears};
  }

  /* Bigger maze modifier: a dense 1x1-cell maze filling the same 24x21 floor
     grid, carved with a randomised DFS between odd grid nodes. The entry room,
     elevator lobby and lift cabin keep their original footprints, and a 2x2
     map-board clearing is reserved so the floor map stays readable. */
  function floorBigMazeLayout(fno){
    let seed = ((0x9E3779B9 ^ (Math.imul(fno, 2654435761)) ^ 0x5BD1E995) >>> 0) || 1;
    const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    const m = Array.from({length: ROWS}, () => Array(COLS).fill('#'));
    const open = (x, y) => { if(x >= 0 && x < COLS && y >= 0 && y < ROWS) m[y][x] = '.'; };
    const openRoom = (x0, y0, w, h) => {
      for(let y = y0; y < y0 + h; y++) for(let x = x0; x < x0 + w; x++) open(x, y);
    };
    // Entry landing room (x 1..2, z 10..11), elevator lobby (x 16..17, z 10..11)
    // and the lift cabin (x 18..20, z 10..11).
    openRoom(1, 10, 2, 2);
    openRoom(16, 10, 2, 2);
    openRoom(18, 10, 3, 2);

    const maxX = COLS - 3, maxY = ROWS - 3; // odd corridor nodes x 1..21, y 1..19
    const inCabinZone = (x, y) => x >= 18 && y >= 9 && y <= 12;

    // Reserve a 3x3 map-board clearing centred on an odd grid node so the
    // board fits with room to walk around it.
    const mapCenters = [[5, 5], [7, 5], [11, 5], [15, 5], [5, 15], [7, 15], [11, 15], [15, 15]];
    const mapC = mapCenters[Math.floor(rnd() * mapCenters.length)];
    const mapCX = mapC[0], mapCY = mapC[1];
    openRoom(mapCX - 1, mapCY - 1, 3, 3);
    const nearMapRoom = (x, y) => Math.abs(x - mapCX) <= 2 && Math.abs(y - mapCY) <= 2;

    // The lobby's south wall carries the gear panel and must stay solid.
    const forbiddenEdge = (ax, ay, bx, by) =>
      (ax === 17 && ay === 11 && bx === 17 && by === 13) ||
      (ax === 17 && ay === 13 && bx === 17 && by === 11);
    const edgeKey = (ax, ay, bx, by) => ax + ',' + ay + '-' + bx + ',' + by;
    const carved = new Set();
    function carveEdge(ax, ay, bx, by){
      open(ax, ay); open(bx, by);
      if(ax === bx) open(ax, (ay + by) / 2);
      else open((ax + bx) / 2, ay);
      carved.add(edgeKey(ax, ay, bx, by));
      carved.add(edgeKey(bx, by, ax, ay));
    }
    const visited = new Set();
    const startX = 1, startY = 11;
    visited.add(startX + ',' + startY);
    open(startX, startY);
    const stack = [[startX, startY]];
    const dirs = [[2, 0], [-2, 0], [0, 2], [0, -2]];
    while(stack.length){
      const [ax, ay] = stack[stack.length - 1];
      const opts = [];
      for(const [dx, dy] of dirs){
        const bx = ax + dx, by = ay + dy;
        if(bx < 1 || bx > maxX || by < 1 || by > maxY) continue;
        if(inCabinZone(bx, by) || inCabinZone(ax, ay)) continue;
        if(visited.has(bx + ',' + by)) continue;
        if(forbiddenEdge(ax, ay, bx, by)) continue;
        opts.push([bx, by]);
      }
      if(!opts.length){ stack.pop(); continue; }
      const [bx, by] = opts[Math.floor(rnd() * opts.length)];
      carveEdge(ax, ay, bx, by);
      visited.add(bx + ',' + by);
      stack.push([bx, by]);
    }
    // Open a few loops so a wrong turn is not always a dead end.
    for(let i = 0; i < 6; i++){
      const ax = 1 + 2 * Math.floor(rnd() * ((maxX - 1) / 2 + 1));
      const ay = 1 + 2 * Math.floor(rnd() * ((maxY - 1) / 2 + 1));
      if(inCabinZone(ax, ay)) continue;
      const horiz = rnd() < 0.5;
      const bx = ax + (horiz ? 2 : 0), by = ay + (horiz ? 0 : 2);
      if(bx < 1 || bx > maxX || by < 1 || by > maxY) continue;
      if(inCabinZone(bx, by)) continue;
      if(forbiddenEdge(ax, ay, bx, by)) continue;
      if(carved.has(edgeKey(ax, ay, bx, by))) continue;
      carveEdge(ax, ay, bx, by);
    }

    // Pick three dead-end corridor nodes for the gears.
    const excluded = new Set([
      startX + ',' + startY,
      '17,11'
    ]);
    const neighbours = (x, y) => {
      let n = 0;
      if(m[y] && m[y][x - 1] === '.') n++;
      if(m[y] && m[y][x + 1] === '.') n++;
      if(m[y - 1] && m[y - 1][x] === '.') n++;
      if(m[y + 1] && m[y + 1][x] === '.') n++;
      return n;
    };
    let candidates = [];
    for(let y = 1; y <= maxY; y += 2) for(let x = 1; x <= maxX; x += 2){
      if(inCabinZone(x, y) || excluded.has(x + ',' + y) || nearMapRoom(x, y)) continue;
      if(m[y][x] === '.' && neighbours(x, y) === 1) candidates.push({x: x + 0.5, y: y + 0.5});
    }
    if(candidates.length < 3){
      for(let y = 1; y <= maxY; y += 2) for(let x = 1; x <= maxX; x += 2){
        if(inCabinZone(x, y) || excluded.has(x + ',' + y) || nearMapRoom(x, y)) continue;
        if(m[y][x] !== '.') continue;
        if(candidates.some(c => Math.abs(c.x - (x + 0.5)) < 0.1 && Math.abs(c.y - (y + 0.5)) < 0.1)) continue;
        candidates.push({x: x + 0.5, y: y + 0.5});
      }
    }
    for(let i = candidates.length - 1; i > 0; i--){
      const j = Math.floor(rnd() * (i + 1));
      const tmp = candidates[i]; candidates[i] = candidates[j]; candidates[j] = tmp;
    }
    const gears = [];
    for(const c of candidates){
      if(gears.length >= 3) break;
      if(gears.some(g => Math.hypot(g.x - c.x, g.y - c.y) < 5)) continue;
      gears.push(c);
    }
    for(const c of candidates){
      if(gears.length >= 3) break;
      if(!gears.some(g => Math.abs(g.x - c.x) < 0.1 && Math.abs(g.y - c.y) < 0.1)) gears.push(c);
    }

    // Ceiling lights sampled evenly across the open corridors (skip the cabin,
    // which gets its own lamp in generateStairFloor).
    const openCells = [];
    for(let y = 1; y < ROWS - 1; y++) for(let x = 1; x < COLS - 1; x++){
      if(m[y][x] !== '.') continue;
      if(x >= 18 && y >= 9 && y <= 12) continue;
      openCells.push({x: x + 0.5, y: y + 0.5});
    }
    const step = Math.max(4, Math.ceil(openCells.length / 34));
    const lights = [];
    for(let i = Math.floor(step / 2); i < openCells.length; i += step) lights.push(openCells[i]);

    return {map: m, gears: gears, big: true, mapSpot: {x: mapCX + 0.5, y: mapCY + 0.5}, lights: lights};
  }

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

  function generateStairFloor(){
    // A flat service-floor maze: no stairs, just corridors with 3 gears, a
    // panel by the elevator lobby, and a walk-in elevator cabin.
    COLS = 24; ROWS = 21; CY = 10; UPPER_H = 0; WALL_H = 3.2;
    entryY = CY + 0.5;
    roomShape = 'I'; frontY = entryY;
    const fno = stairFloorNo(room) || 1;
    const L = stairLanding(room);
    const layout = floorMazeLayout(fno);
    map = layout.map;
    roomPath = [{x: -4, y: entryY}, {x: COLS + 4, y: entryY}];
    branchSpots = [];

    try{ whoopStop(); ambStop(); crStop(); }catch(e){}
    items = []; lights = []; doors = []; roomDoors = []; mainDoors = []; fx = [];
    hidden = null; keysNeed = 0; locked = false; keyCount = 0;
    setDark(false);
    postRush = false; crP = 0; crTouchT = 0; crats = []; rushTrail = [];
    rush = {state:'done', t:1e9, x:-3, y:entryY, d:0, dir:1};
    amb = {state:'done', t:1e9, x:-3, y:entryY, d:0, dir:1, passes:0, total:0};

    // One ceiling lamp per maze block (or sampled corridor cell), plus one
    // inside the elevator cabin.
    if(layout.big && layout.lights){
      for(const l of layout.lights) lights.push({x: l.x, y: l.y, h: 0, level: 0, dim: 0.72});
    }else{
      for(let by = 0; by < FLOOR_MAZE_N; by++) for(let bx = 0; bx < FLOOR_MAZE_N; bx++){
        const c = floorBlockCenter(bx, by);
        lights.push({x: c.x, y: c.y, h: 0, level: 0, dim: 0.72});
      }
    }
    lights.push({x: 19.5, y: 11.0, h: 0, level: 0, dim: 0.86});

    // Panel on the lobby's south wall, facing into the lobby.
    items.push({type:'gearPanel', x:17.0, y:11.94, rot:Math.PI, installed:0, active:false, level:0});
    // Walk-in elevator doorway in the plane x=18 between lobby and cabin.
    items.push({type:'elevator', x:ELEV_DOOR_X, y:11.0, rot:-Math.PI/2, level:0});
    // Up-button inside the cabin, on the east wall facing west.
    items.push({type:'elevatorButton', x:20.93, y:11.0, rot:-Math.PI/2, level:0});

    // 3 gears, one in each chosen maze dead end.
    for(const g of layout.gears) items.push({type:'gear', x:g.x, y:g.y, rot:0, level:0});

    if(!preloading){
      elevRide = null; elevDoorOpen = 0;
      stairFloorCarried = 0;
      player.x = 2.2; player.y = entryY;
      player.yaw = 0; player.pitch = 0;
      player.level = 0; player.floorH = 0; player.vy = 0;
      trail = [{x:player.x, y:player.y, level:0, t:clock}];
      lpx = player.x; lpy = player.y;
    }
    renderCurrent();
    if(!preloading){
      say('Floor ' + fno + ' (after landing ' + L + ') — maze: find 3 gears, power the panel, then ride the elevator.', 4.0);
      hud();
    }
  }

  const _prevGenerate = generate;
  generate = function(entry){
    if(stairChapter(room)){
      if(stairFloorRoom(room)) generateStairFloor();
      else generateStairs();
      return;
    }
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
    // The neighbouring flights occupy the other lane at each end. A service
    // floor room has no visible flight stub on that side.
    if(z >= other.z0 - 0.001 && z <= other.z1 + 0.001){
      const entryEdge = east ? STAIR_X0 : STAIR_X1;
      const exitEdge = east ? STAIR_X1 : STAIR_X0;
      if(room < STAIR_LAST && !stairFloorRoom(room + 1)){
        const d = east ? exitEdge - x : x - exitEdge;
        if(d >= -0.001 && d < STAIR_STUB * run){
          const k = Math.min(STAIR_STUB - 1, Math.max(0, Math.floor(d / run)));
          return HH + (k + 1) * rise;
        }
      }
      if(room > STAIR_FIRST && !stairFloorRoom(room - 1)){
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
    if(stairFloorRoom(room)){ player.level = 0; player.floorH = 0; player.vy = 0; return; }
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
  function floorDoorPassable(){
    return floorElevatorPowered() && !elevRide && elevDoorOpen > 0.55 && !floorBurnLock;
  }
  const _prevCanMove = canMove;
  canMove = function(nx, ny){
    if(!stairChapter(room)) return _prevCanMove(nx, ny);
    if(elevRide) return false;   // locked inside the moving elevator
    const r = player.r || 0.28;
    if(stairFloorRoom(room)){
      if(nx < 1 + r || nx > COLS - 1 - r || ny < 1 + r || ny > ROWS - 1 - r) return false;
      // Closed elevator door is a solid slab in the doorway plane.
      if(!floorDoorPassable() && ny > ELEV_DOOR_Z0 && ny < ELEV_DOOR_Z1 &&
         ((player.x - ELEV_DOOR_X) * (nx - ELEV_DOOR_X) <= 0 || Math.abs(nx - ELEV_DOOR_X) < r + 0.08)) return false;
      if(floorMapBlocked(nx, ny)) return false;
      return !solid(nx - r, ny - r) && !solid(nx + r, ny - r) &&
             !solid(nx - r, ny + r) && !solid(nx + r, ny + r);
    }
    // Inside the stair hall walls (x 1..23, z 6..15).
    if(nx < 1 + r || nx > COLS - 1 - r) return false;
    if(ny < STAIR_Z0 + r || ny > STAIR_Z1 - r) return false;
    if(landingElevBlocked(nx, ny, room)) return false;
    const g0 = stairGroundAt(player.x, player.y);
    const g1 = stairGroundAt(nx, ny);
    if(g1 == null) return false;
    if(g0 != null){
      if(g1 - g0 > 0.42) return false;   // no climbing rails / ledges
      if(g0 - g1 > 0.42) return false;   // no dropping into the well
    }
    return true;
  };

  /* ---------- floor room helpers ---------- */
  function floorPanelItem(){ return items.find(o => o.type === 'gearPanel') || null; }
  function floorPanelInstalled(){ const p = floorPanelItem(); return p ? (p.installed || 0) : 0; }
  function floorElevatorPowered(){ return floorPanelInstalled() >= 3; }
  function floorPrompt(n){
    if(n.type === 'gear') return 'E — Take gear';
    if(n.type === 'gearPanel'){
      const inst = n.installed || 0;
      if(inst >= 3) return 'Panel powered — elevator door is open';
      if(stairFloorCarried > 0) return 'E — Install gear (' + inst + '/3)';
      return 'E — Gear panel (' + inst + '/3 — find 3 gears in the maze)';
    }
    if(n.type === 'elevatorButton'){
      if(elevRide) return 'Elevator going up…';
      if(floorBurnLock) return 'Elevator sealed — incinerator burn active';
      if(!floorElevatorPowered()) return 'E — Elevator button (no power)';
      return 'E — Press button: go up to the next landing';
    }
    return '';
  }
  function updateElevRide(dt){
    if(!elevRide) return;
    const r = elevRide;
    if(room !== r.room){
      elevRide = null;
      window.__stairsElevCam = null;
      elevHumStop();
      return;
    }
    r.t += dt;
    // Gentle motor hum and cabin vibration while the lift moves.
    const amp = elevSmooth((r.t - 0.25) / 0.3) * (1 - elevSmooth((r.t - ELEV_RIDE_TIME + 0.5) / 0.35));
    if(amp > 0.001){
      window.__stairsElevCam = {
        x: Math.sin(clock * 6.1) * 0.016 * amp,
        y: Math.sin(clock * 13) * 0.018 * amp + Math.sin(clock * 31) * 0.006 * amp,
        z: Math.sin(clock * 5.3) * 0.012 * amp,
        roll: Math.sin(clock * 7.7) * 0.006 * amp
      };
    }else if(window.__stairsElevCam){
      window.__stairsElevCam = null;
    }
    if(r.t >= ELEV_RIDE_TIME){
      const dest = r.dest;
      window.__stairsElevCam = null;
      elevHumStop();
      elevRide = null;
      elevSwitching = true;
      enterRoom(dest, false);
      elevSwitching = false;
      if(room === dest && stairChapter(room)){
        elevDing();
        if(isLandingElevatorRoom(room)){
          say('The elevator arrives at Landing ' + stairLanding(room) + '.', 2.6);
          hud();
        }
      }
    }
  }
  function updateFloorRoom(dt){
    const powered = floorElevatorPowered();
    if(msgT <= 0 && !hidden){
      if(elevRide){
        const left = Math.max(0, Math.ceil(ELEV_RIDE_TIME - elevRide.t));
        $('msg').style.display = 'block';
        $('msg').textContent = elevRide.t < 0.35 ? 'The doors close…' : 'Elevator going up… ' + left + 's';
      }else{
        const n = near();
        if(n){
          $('msg').style.display = 'block';
          $('msg').textContent = floorPrompt(n);
        }
      }
    }
    const targetOpen = (powered && !elevRide && !floorBurnLock) ? 1 : 0;
    const rate = elevRide ? 7.5 : (floorBurnLock ? 10 : 4.5);
    elevDoorOpen += (targetOpen - elevDoorOpen) * Math.min(1, dt * rate);
    if(Math.abs(targetOpen - elevDoorOpen) < 0.002) elevDoorOpen = targetOpen;
    const nearItem = near();
    for(const o of items){
      if(o.type === 'gear' && o.view){
        o.view.rotation.y += dt * 1.7;
        const hi = nearItem === o;
        o.view.scale.setScalar(hi ? 1.12 + Math.sin(clock * 8) * 0.05 : 1);
      }else if(o.type === 'gearPanel' && o.view && o.view.userData.panel){
        const pv = o.view.userData.panel;
        const inst = o.installed || 0;
        for(let i = 0; i < pv.socketMats.length; i++){
          pv.socketMats[i].color.setHex(i < inst ? 0xffd45e : 0x20262e);
          pv.gearMeshes[i].visible = i < inst;
          if(pv.gearMeshes[i].visible) pv.gearMeshes[i].rotation.z += dt * 1.2;
        }
        pv.lampMat.color.setHex(powered ? 0x6dff8a : 0xff3b30);
      }else if(o.type === 'elevator' && o.view && o.view.userData.elev){
        const ev = o.view.userData.elev;
        ev.lampMat.color.setHex(elevRide ? 0xffd45e : (powered ? 0x6dff8a : 0xff3b30));
        ev.open = elevDoorOpen;
        ev.doorL.position.x = -0.5 - ev.open * 0.98;
        ev.doorR.position.x = 0.5 + ev.open * 0.98;
      }else if(o.type === 'elevatorButton' && o.view && o.view.userData.button){
        const bv = o.view.userData.button;
        const col = elevRide ? 0xffd45e : (powered ? 0x6dff8a : 0xff3b30);
        bv.lampMat.color.setHex(col);
        bv.btnMat.color.setHex(col);
        bv.btn.position.z = 0.14 - (elevRide ? 0.025 : 0);
      }
    }
  }
  function floorInteract(n){
    if(elevRide){
      say('Hold on — the elevator is moving.', 1.8);
      return true;
    }
    if(n.type === 'gear'){
      items = items.filter(o => o !== n);
      if(n.view) world.remove(n.view);
      stairFloorCarried = Math.min(3, stairFloorCarried + 1);
      say('Gear collected (' + stairFloorCarried + '/3). Bring it to the panel near the elevator.', 2.8);
      hud();
      return true;
    }
    if(n.type === 'gearPanel'){
      const inst = n.installed || 0;
      if(inst >= 3){ say('The panel has all 3 gears. The elevator door is open.', 2.4); return true; }
      if(stairFloorCarried <= 0){ say('The panel needs 3 gears. Search the maze.', 2.8); return true; }
      stairFloorCarried--;
      n.installed = inst + 1;
      if(n.installed >= 3){ n.active = true; say('Third gear installed. The elevator door opens!', 3.2); }
      else say('Gear installed (' + n.installed + '/3).', 2.4);
      hud();
      return true;
    }
    if(n.type === 'elevatorButton'){
      if(floorBurnLock){ say('The doors are sealed while the incinerator burns.', 2.2); return true; }
      if(!floorElevatorPowered()){ say('The elevator has no power. Find 3 gears for the panel.', 2.8); return true; }
      if(player.x < ELEV_DOOR_X + 0.2){ say('Step inside the elevator first.', 2.2); return true; }
      elevRide = {room, dest:room + 1, t:0};
      elevHumStart();
      say('The doors close. The elevator is going up…', 2.4);
      try{ if(typeof clickSnd === 'function') clickSnd(true); }catch(e){}
      hud();
      return true;
    }
    return false;
  }

  /* ---------- floor item interaction + prompts ---------- */
  const _prevNear = near;
  near = function(){
    if(stairFloorRoom(room)){
      let best = null, bd = Infinity;
      const inCabin = player.x > ELEV_DOOR_X + 0.25;
      for(const o of items){
        if((o.level || 0) !== (player.level || 0)) continue;
        let range = 0;
        if(o.type === 'gear'){ if(inCabin) continue; range = 1.45; }
        else if(o.type === 'gearPanel'){ if(inCabin) continue; range = 2.3; }
        else if(o.type === 'elevatorButton'){ if(!inCabin) continue; range = 2.0; }
        else continue;
        const d = Math.hypot(o.x - player.x, o.y - player.y);
        if(d < range && d < bd){ bd = d; best = o; }
      }
      return best;
    }
    return _prevNear();
  };
  const _prevInteract = interact;
  interact = function(){
    if(dead) return;
    if(stairFloorRoom(room)){
      if(elevRide) return;
      const n = near();
      if(n && floorInteract(n)) return;
      return;
    }
    return _prevInteract();
  };

  /* ---------- room transitions: one flight forward, one flight back ---------- */
  const _prevEnterRoom = enterRoom;
  enterRoom = function(n, fromBack){
    const fromRoom = room;
    const fromX = player.x, fromY = player.y, fromFh = player.floorH || 0;
    const fromYaw = player.yaw, fromPitch = player.pitch;
    const destStairs = stairChapter(n);
    const srcStairs = stairChapter(fromRoom);
    // Every service floor starts fresh: a burned map board from an earlier
    // floor must not carry over into the next maze.
    if(n !== fromRoom && stairFloorRoom(n)) floorMapBoardBurned = false;
    _prevEnterRoom(n, fromBack);
    const arrivedByElev = elevSwitching && room === n && isLandingElevatorRoom(room);
    if(room !== fromRoom){
      // The Follower achievement: leaving a maze floor alive for the landing above.
      if(stairFloorRoom(fromRoom) && n === fromRoom + 1 && room === n && isLandingElevatorRoom(room)){
        try{ window.Achievements && window.Achievements.unlock && window.Achievements.unlock('the_following'); }catch(e){}
      }
      elevDoorOpen = 0;
      floorBurnLock = false;
      if(!elevSwitching){
        elevRide = null;
        window.__stairsElevCam = null;
        elevHumStop();
      }
      if(stairFloorRoom(room)){
        landingElevArrival = false;
        landingElevAutoT = 0;
        landingElevOpen = 0;
      }else if(!arrivedByElev){
        landingElevArrival = false;
        landingElevAutoT = 0;
        landingElevOpen = 1;
      }
    }
    // Only place the player if the transition actually happened.
    if(room !== n || !destStairs || !stairChapter(room)){ applyLandingElevVisual(); return; }
    if(stairFloorRoom(room)){
      // Service floor maze: enter through the west doorway.
      landingElevArrival = false; landingElevAutoT = 0; landingElevOpen = 0;
      if(!stairFloorRoom(fromRoom)) stairFloorCarried = 0;
      if(!elevSwitching){
        elevRide = null; elevDoorOpen = 0;
        window.__stairsElevCam = null;
        elevHumStop();
      }
      player.x = 2.2; player.y = entryY;
      player.level = 0; player.floorH = 0; player.vy = 0;
      player.yaw = 0; player.pitch = 0;
      applyLandingElevVisual();
      return;
    }
    const HH = UPPER_H / 2;
    const fromFloor = stairFloorRoom(fromRoom);
    if(srcStairs && !fromFloor && Math.abs(n - fromRoom) === 1){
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
      // Direct load / debug jump / elevator arrival: start at the foot of the
      // flight on the entry landing, clear of the landing triggers.
      const east = stairDir(room) > 0;
      player.x = east ? STAIR_X0 - 1.2 : STAIR_X1 + 1.2;
      player.y = stairFlightLane(room).c;
      player.level = 0; player.floorH = 0; player.vy = 0;
      player.yaw = east ? 0 : Math.PI;
      player.pitch = 0;
    }
    if(isLandingElevatorRoom(room)){
      if(arrivedByElev){
        // The ride ends inside the elevator cabin on the next landing.
        const g = landingElevGeom(room);
        player.x = g.spawnX;
        player.y = g.zc;
        player.level = 0; player.floorH = 0; player.vy = 0;
        player.yaw = g.east ? 0 : Math.PI;
        player.pitch = 0;
        landingElevArrival = true;
        landingElevOpen = 0;
        landingElevAutoT = 0.35;
      }else{
        landingElevArrival = false;
        landingElevAutoT = 0;
        landingElevOpen = 1;
      }
    }
    applyLandingElevVisual();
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
    if(et) et.textContent = 'You climbed every flight and powered every floor. One hundred landings, and the stairwell ends here, at the top.';
    if(ov){ ov.style.display = 'flex'; ov.classList.remove('closing'); }
    try{ if(typeof requestLock === 'function' && document.pointerLockElement) document.exitPointerLock(); }catch(e){}
    try{ window.Achievements && window.Achievements.unlock && window.Achievements.unlock('floor3_clear'); }catch(e){}
  }
  window.stairsFinish = stairsFinish;
  window.stairsReset = function(){ stairsEnded = false; };

  let stairsFloor1Unlocked = false;
  const _prevUpdate = update;
  update = function(dt){
    if(stairChapter(room) && !stairChapter(room - 1) && !stairsFloor1Unlocked){
      stairsFloor1Unlocked = true;
      try{ window.Achievements && window.Achievements.unlock && window.Achievements.unlock('floor1_clear'); }catch(e){}
    }
    if(stairChapter(room)){
      if(crats.length){ crats = []; if(typeof cratViews !== 'undefined') cratViews = []; }
      if(rush.state !== 'done' && rush.state !== 'wait') rush.state = 'done';
      if(amb.state !== 'done' && amb.state !== 'wait') amb.state = 'done';
    }
    _prevUpdate(dt);
    if(!stairChapter(room) || preloading || !started || dead || intro.on || window.r3Cutscene) return;
    if(elevRide) updateElevRide(dt);
    if(!stairChapter(room)) return;
    if(stairFloorRoom(room)){ updateFloorMapBoard(dt); updateFloorRoom(dt); return; }
    updateLandingElevator(dt);
    if(elevRide) return;
    const HH = UPPER_H / 2, rise = HH / STAIR_STEPS;
    const fh = player.floorH || 0;
    const east = stairDir(room) > 0;
    const lane = stairFlightLane(room);
    const other = lane === STAIR_LANE_S ? STAIR_LANE_N : STAIR_LANE_S;
    const inOther = player.y >= other.z0 - 0.05 && player.y <= other.z1 + 0.05;
    const inZone = player.x > STAIR_X0 - 0.05 && player.x < STAIR_X1 + 0.05;
    const nextIsFloor = room < STAIR_LAST && stairFloorRoom(room + 1);
    // The last flight ends on the top landing.
    if(room >= STAIR_LAST){
      const exitSide = east ? player.x > STAIR_X1 + 0.02 : player.x < STAIR_X0 - 0.02;
      if(exitSide && fh >= HH - 0.12){
        if(!stairsEnded) stairsFinish();
        return;
      }
    }else if(nextIsFloor){
      // Walk through the doorway on the exit landing into the service floor.
      const zC = (STAIR_Z0 + STAIR_Z1) / 2;
      const nearOuter = east ? player.x > COLS - 1 - 1.2 : player.x < 1 + 1.2;
      if(fh >= HH - 0.12 && nearOuter && Math.abs(player.y - zC) < 1.4){
        enterRoom(room + 1, false);
        return;
      }
    }else if(inZone && inOther && fh > HH + rise * 0.5){
      // Stepped onto the visible beginning of the next flight.
      enterRoom(room + 1, false);
      return;
    }
    // Stepped onto the visible top of the previous flight.
    if(room > STAIR_FIRST && !stairFloorRoom(room - 1) && inZone && inOther && fh < -rise * 0.5){
      if(room - 1 >= minRoom) enterRoom(room - 1, true);
    }
  };

  /* ---------- floor room dressing ---------- */
  function decorateFloorRoom(){
    if(!stairFloorRoom(room)) return;
    const fno = stairFloorNo(room) || 1;
    addFloorLabel('FLOOR ' + fno, 'SERVICE MAZE', 2.0, 0.026, 11.0, 1.8, 0);
    addFloorLabel('FLOOR ' + fno, 'ELEVATOR', 17.0, 0.026, 11.0, 1.8, 0);
    addWallSign('FLOOR ' + fno, 'FIND 3 GEARS · POWER THE ELEVATOR', 17.0, 2.72, 11.96, 2.9, 0.5, Math.PI);
    addWallSign('ELEVATOR', 'PRESS THE BUTTON INSIDE', 20.96, 2.45, 11.0, 1.7, 0.42, -Math.PI / 2);
  }
  const _prevBuildWorld = buildWorld;
  buildWorld = function(){
    _prevBuildWorld();
    decorateFloorRoom();
    buildFloorMapBoard();
    buildLandingElevator();
  };

  /* ---------- persistence / reset hooks ---------- */
  const _prevRestart = restart;
  restart = function(){
    stairFloorCarried = 0;
    elevRide = null; elevDoorOpen = 0; elevSwitching = false;
    floorBurnLock = false; floorMapBoardBurned = false;
    floorMapBoard = null;
    landingElev = null; landingElevOpen = 0; landingElevAutoT = 0; landingElevArrival = false;
    window.__stairsElevCam = null;
    elevHumStop();
    return _prevRestart.apply(this, arguments);
  };
  window.StairsFloors = {
    get carried(){ return stairFloorCarried; },
    set carried(v){ stairFloorCarried = Math.max(0, Math.min(3, +v || 0)); },
    isFloorRoom: function(n){ return stairFloorRoom(n); },
    floorNo: function(n){ return stairFloorNo(n); },
    floorCount: function(){ return stairFloorCount(); },
    elevatorPowered: function(){ return floorElevatorPowered(); },
    isRiding: function(){ return !!elevRide; },
    doorOpen: function(){ return elevDoorOpen; },
    burnDoorLocked: function(){ return floorBurnLock; },
    setBurnDoorLock: function(v){ floorBurnLock = !!v; },
    mapBoardBurned: function(){ return floorMapBoardBurned; },
    setMapBoardBurned: function(v){
      floorMapBoardBurned = !!v;
      if(floorMapBoard && floorMapBoard.group) floorMapBoard.group.visible = !floorMapBoardBurned;
    },
    landingElevatorRoom: function(n){ return isLandingElevatorRoom(n); },
    landingDoorOpen: function(){ return landingElevOpen; },
    landingArrival: function(){ return landingElevArrival; },
    mapBoard: function(){ return floorMapBoard ? {x: floorMapBoard.bx, y: floorMapBoard.bz, rot: floorMapBoard.pos.rot, room: floorMapBoard.room} : null; },
    roomForFloorAfter: function(landing){
      for(let r = STAIR_FIRST; r <= STAIR_LAST; r++){
        const e = stairEntry(r);
        if(e && e.kind === 'floor' && e.landing === landing) return r;
      }
      return -1;
    }
  };

  /* ---------- HUD ---------- */
  const _prevHud = hud;
  hud = function(){
    if(!stairChapter(room)) return _prevHud();
    if(stairFloorRoom(room)){
      const L = stairLanding(room), fn = stairFloorNo(room) || 1;
      const inst = floorPanelInstalled();
      const powered = inst >= 3;
      const mode = elevRide ? 'GOING UP' : (powered ? 'DOOR OPEN' : 'OFFLINE');
      $('stats').textContent = 'Floor ' + fn + ' / ' + stairFloorCount() +
        '  |  After landing ' + L + ' / ' + STAIR_LANDINGS +
        '  |  Gears: ' + inst + '/3 installed, ' + stairFloorCarried + ' carried' +
        '  |  Elevator: ' + mode +
        '  |  Flash: ' + (flashOn && flashCharge > 0 ? 'on' : 'off') + ' (' + Math.round(flashCharge * 100) + '%)' +
        (crouching ? '  |  Crouch: ON' : '');
      const db = $('darkBtn'); if(db) db.style.display = 'none';
      slotbar();
      return;
    }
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

  window.TNEChaosActive = function(){
    try{
      return !!(started && !dead && !menuOn && !paused && !preloading && !(intro && intro.on) &&
        !window.r3Cutscene && stairChapter(room) && !stairsEnded && !elevRide && !elevSwitching);
    }catch(e){ return false; }
  };

  window.StairsChapter = {first:STAIR_FIRST, last:STAIR_LAST, landings:STAIR_LANDINGS,
    x0:STAIR_X0, x1:STAIR_X1,
    groundAt:function(x, z){
      if(!stairChapter(room) || stairFloorRoom(room)) return 0;
      return stairGroundAt(x, z);
    },
    isRoom:function(n){ return typeof n === 'number' && n >= STAIR_FIRST && n <= STAIR_LAST; }};
})();
