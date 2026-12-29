/* The Stairs — Chapter 3: THE FOLLOWER.
 *
 * A silent, solid-black figure that only exists on the service-floor mazes.
 * It trails the player with a gap, retreats to the floor start when watched or
 * approached, grows crazed under a long stare, reaches for the screen after
 * ~30 seconds, and eventually snaps the player's head if they linger too long.
 * When the elevator is powered an incinerator lever appears in the cabin:
 * pulling it seals the doors, burns the floor except the gears, then reopens
 * the doors on the Follower lying in the lobby, crying and fading away.
 * It returns fresh on the next service floor.
 */
(function(){
'use strict';

if(typeof THREE === 'undefined') return;
if(typeof stairFloorRoom !== 'function' || typeof stairChapter !== 'function') return;

/* ---------- tunables (exposed on window.FollowerEntity.config) ---------- */
const CFG = {
  FOLLOW_GAP: 2.7,
  FOLLOW_SPEED: 4.2,
  MIN_GAP: 1.05,
  RETREAT_SPEED: 4.3,
  CRAZED_SPEED: 5.1,
  TIMEOUT_SPEED: 5.9,
  ZIP_SPEED: 12.5,
  LOOK_RANGE: 9.5,
  LOOK_CONE: 0.72,          // radians half-angle of gaze (plus head silhouette slack)
  STARE_LIMIT: 4.2,
  STARE_DECAY: 1.7,
  HANDS_DELAY: 30.0,
  HANDS_GRACE: 3.4,
  FLOOR_TIMEOUT: 90.0,
  KILL_DIST: 0.68,
  BURN_TIME: 5.2,
  CRY_HOLD: 1.3,
  CRY_FADE: 5.6,
  LEVER_RANGE: 1.85
};

const FLOOR_START = {x: 1.55, y: 10.55};
const CRY_SPOT = {x: 17.9, y: 10.65};
const LEVER_POS = {x: 20.9, y: 10.42};
const ELEV_DOOR_X = 18.0, DOOR_Z0 = 10.0, DOOR_Z1 = 12.0;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/* ---------- persistent per-floor state ---------- */
const S = {
  active: false, room: -1, state: 'idle',
  x: FLOOR_START.x, y: FLOOR_START.y, yaw: 0, moveAngle: 0,
  floorT: 0, stareT: 0, handsT: 0, handsEventT: 0, zipT: 0, cryT: 0, burnT: 0,
  floorNo: 0, walkPhase: 0, moveAmt: 0, looked: false,
  lastPX: 0, lastPY: 0, lastMoveX: 0, lastMoveY: 0,
  trail: [], path: [], pathGoal: null, repathT: 0,
  zipTarget: null, mesh: null, rig: null, eyeMat: null, bodyMat: null, tearMat: null,
  burned: false, burnFx: null, charMesh: null,
  lever: null, leverPull: 0, leverShown: false,
  camHands: null, handAnim: {visible: false, retract: false, t: 0},
  statusEl: null, vigEl: null, lastStepSfx: 0, lastHeartSfx: 0, lastCrySfx: 0, tearPhase: 0
};

/* ---------- death messages ---------- */
if(typeof DEATH_MSGS !== 'undefined' && DEATH_MSGS){
  DEATH_MSGS.follower_snap = ["IT SNAPPED YOUR HEAD.", "YOU LOOKED TOO LONG.", "IT WOULD NOT STOP.", "YOU DIED!"];
  DEATH_MSGS.follower_hands = ["IT FOUND YOU.", "ITS HANDS CLOSED OVER YOUR FACE.", "YOU DIDN'T TURN AROUND.", "YOU DIED!"];
  DEATH_MSGS.follower_timeout = ["IT GREW TIRED OF WAITING.", "IT SNAPPED YOUR HEAD.", "YOU STAYED TOO LONG.", "YOU DIED!"];
}

/* ---------- small helpers ---------- */
let chaosStalkT = 0;
function stairFollowMod(){
  try{ return !!(window.TNEMods && TNEMods.get && TNEMods.get().followerStairs); }catch(e){ return false; }
}
function stairFlightNow(){ return stairChapter(room) && !stairFloorRoom(room); }
function stairFollowNow(){ return stairFlightNow() && stairFollowMod(); }
function followerRoomNow(){ return stairFloorRoom(room) || stairFollowNow() || (stairFlightNow() && chaosStalkT > 0); }
function floorNow(){ return followerRoomNow(); }
function stairGroundAtPoint(x, y){
  if(!stairFlightNow()) return 0;
  const sc = window.StairsChapter;
  if(!sc || typeof sc.groundAt !== 'function') return null;
  return sc.groundAt(x, y);
}
function surfaceGround(x, y){
  if(stairFlightNow()) return stairGroundAtPoint(x, y);
  return 0;
}
function stairSpawnPoint(){
  if(stairFloorRoom(room)) return FLOOR_START;
  const east = typeof stairDir === 'function' ? stairDir(room) > 0 : true;
  const lane = typeof stairFlightLane === 'function' ? stairFlightLane(room) : {c: 12.65};
  const a = east ? 2.4 : COLS - 2.4;
  const b = east ? 5.4 : COLS - 5.4;
  let landingElev = false;
  try{ landingElev = !!(window.StairsFloors && window.StairsFloors.landingElevatorRoom && window.StairsFloors.landingElevatorRoom(room)); }catch(e){}
  const useB = landingElev || Math.abs(player.x - a) < Math.abs(player.x - b);
  return {x: useB ? b : a, y: lane.c};
}
function followStartPoint(){ return stairFloorRoom(room) ? FLOOR_START : stairSpawnPoint(); }
function sf(){ return window.StairsFloors || null; }
function floorPowered(){ const a = sf(); return !!(a && a.elevatorPowered && a.elevatorPowered()); }
function mapBoardBurned(){ const a = sf(); return !!(a && a.mapBoardBurned && a.mapBoardBurned()); }
function doorPassable(){
  const a = sf(); if(!a) return true;
  if(a.elevatorPowered && !a.elevatorPowered()) return false;
  if(a.burnDoorLocked && a.burnDoorLocked()) return false;
  if(a.isRiding && a.isRiding()) return false;
  return (a.doorOpen ? a.doorOpen() : 0) > 0.55;
}
function playerEye(){ return {x: player.x, y: 1.62 + (player.floorH || 0) + (typeof stairViewY === 'function' ? stairViewY() : 0), z: player.y}; }
function dist2(ax, ay, bx, by){ return Math.hypot(ax - bx, ay - by); }

/* ---------- audio (WebAudio, all guarded) ---------- */
function audioOn(){
  try{
    if(typeof AC === 'undefined' || !AC || typeof masterGain === 'undefined' || !masterGain) return false;
    if(AC.state === 'suspended') AC.resume();
    return true;
  }catch(e){ return false; }
}
function tone(freq, dur, type, vol, slideTo, delay){
  try{
    if(!audioOn()) return;
    const now = AC.currentTime + (delay || 0), o = AC.createOscillator(), g = AC.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, now);
    if(slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.04), now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(g); g.connect(masterGain); o.start(now); o.stop(now + dur + 0.04);
  }catch(e){}
}
function noiseBurst(dur, freq, q, vol, delay, type){
  try{
    if(!audioOn()) return;
    const now = AC.currentTime + (delay || 0);
    const n = Math.max(1, (AC.sampleRate * dur) | 0);
    const buf = AC.createBuffer(1, n, AC.sampleRate), d = buf.getChannelData(0);
    for(let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 1.4);
    const src = AC.createBufferSource(); src.buffer = buf;
    const f = AC.createBiquadFilter(); f.type = type || 'lowpass';
    f.frequency.value = freq || 500; f.Q.value = q || 0.8;
    const g = AC.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.05), now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(f); f.connect(g); g.connect(masterGain);
    src.start(now); src.stop(now + dur + 0.02);
  }catch(e){}
}
function sndStep(vol){ noiseBurst(0.08, 260, 0.7, Math.max(0.008, 0.028 * vol), 0, 'bandpass'); }
function sndRetreat(){ noiseBurst(0.26, 420, 0.9, 0.035, 0, 'bandpass'); tone(260, 0.28, 'sine', 0.018, 90); }
function sndHeart(vol){ tone(56, 0.16, 'sine', Math.max(0.015, 0.06 * vol), 42); tone(48, 0.14, 'sine', Math.max(0.01, 0.045 * vol), 36, 0.14); }
function sndCrazed(){
  [410, 620, 930].forEach((f, i) => tone(f, 0.5, 'sawtooth', 0.045, f * 0.72, i * 0.025));
  noiseBurst(0.5, 1400, 1.2, 0.075, 0, 'highpass');
}
function sndHandsAppear(){
  tone(80, 0.45, 'sine', 0.11, 34);
  noiseBurst(0.38, 700, 1.0, 0.07, 0, 'bandpass');
  sndHeart(1.0);
}
function sndHandsRetract(){
  noiseBurst(0.24, 1100, 1.4, 0.055, 0, 'highpass');
  tone(520, 0.25, 'sine', 0.045, 140);
}
function sndLever(){
  tone(150, 0.16, 'square', 0.07, 62);
  tone(92, 0.4, 'triangle', 0.06, 44, 0.05);
  noiseBurst(0.14, 2200, 1.5, 0.05, 0, 'bandpass');
}
function sndBurn(){
  try{
    if(!audioOn()) return;
    const now = AC.currentTime, dur = CFG.BURN_TIME;
    const n = Math.max(1, (AC.sampleRate * dur) | 0), buf = AC.createBuffer(1, n, AC.sampleRate), d = buf.getChannelData(0);
    for(let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 0.8);
    const src = AC.createBufferSource(); src.buffer = buf;
    const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(1500, now); lp.frequency.exponentialRampToValueAtTime(320, now + dur);
    const g = AC.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.28, now + 0.25);
    g.gain.setValueAtTime(0.24, now + dur * 0.65);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(lp); lp.connect(g); g.connect(masterGain);
    src.start(now); src.stop(now + dur + 0.05);
  }catch(e){}
}
function sndCry(){
  tone(430, 0.32, 'sine', 0.022, 300);
  tone(370, 0.34, 'sine', 0.016, 250, 0.2);
  noiseBurst(0.12, 900, 1.2, 0.012, 0.12, 'bandpass');
}
function sndSnap(){
  noiseBurst(0.14, 2600, 1.5, 0.13, 0, 'highpass');
  tone(180, 0.18, 'square', 0.08, 55);
}

/* ---------- maze collision / pathfinding ---------- */
function cellOpen(ix, iy){
  return ix >= 0 && iy >= 0 && ix < COLS && iy < ROWS && map[iy] && map[iy][ix] === '.';
}
function cellOpenAt(x, y){ return cellOpen(Math.floor(x), Math.floor(y)); }
function cellWalkable(ix, iy){
  if(!cellOpen(ix, iy)) return false;
  if(stairFlightNow()){
    const g = stairGroundAtPoint(ix + 0.5, iy + 0.5);
    return g != null;
  }
  return true;
}
function doorEdgeBlocked(ax, ay, bx, by){
  if(!stairFloorRoom(room)) return false;
  if(doorPassable()) return false;
  if((ax < 18) === (bx < 18)) return false;
  const z = Math.min(ay, by);
  return z >= DOOR_Z0 && z <= DOOR_Z1;
}
function boardBlocked(nx, ny, r){
  if(!stairFloorRoom(room)) return false;
  const a = sf();
  if(!a || mapBoardBurned() || !a.mapBoard) return false;
  const b = a.mapBoard(); if(!b) return false;
  const dx = nx - b.x, dz = ny - b.y, c = Math.cos(b.rot), s = Math.sin(b.rot);
  const lx = dx * c - dz * s, lz = dx * s + dz * c;
  return Math.abs(lx) < 0.56 + r && Math.abs(lz) < 0.10 + r;
}
function pointWalkable(x, y, r){
  const rad = r == null ? 0.2 : r;
  if(!isFinite(x) || !isFinite(y)) return false;
  if(x < 1 + rad || x > COLS - 1 - rad || y < 1 + rad || y > ROWS - 1 - rad) return false;
  if(!cellOpenAt(x - rad, y - rad) || !cellOpenAt(x + rad, y - rad) ||
     !cellOpenAt(x - rad, y + rad) || !cellOpenAt(x + rad, y + rad)) return false;
  if(stairFlightNow()){
    const g0 = stairGroundAtPoint(x, y);
    if(g0 == null) return false;
    for(const [sx, sy] of [[-rad, -rad], [rad, -rad], [-rad, rad], [rad, rad]]){
      const g = stairGroundAtPoint(x + sx, y + sy);
      if(g == null || Math.abs(g - g0) > 0.42) return false;
    }
  }
  if(stairFloorRoom(room) && boardBlocked(x, y, rad)) return false;
  if(stairFloorRoom(room) && !doorPassable() && Math.abs(x - ELEV_DOOR_X) < rad + 0.06 && y > DOOR_Z0 - rad && y < DOOR_Z1 + rad) return false;
  return true;
}
function followerCanOccupy(nx, ny, ox, oy){
  if(!pointWalkable(nx, ny, 0.2)) return false;
  if(stairFlightNow()){
    const g0 = surfaceGround(ox, oy), g1 = surfaceGround(nx, ny);
    if(g0 == null || g1 == null || Math.abs(g1 - g0) > 0.42) return false;
  }
  if(stairFloorRoom(room) && !doorPassable() && (ox - ELEV_DOOR_X) * (nx - ELEV_DOOR_X) <= 0 &&
     ny > DOOR_Z0 && ny < DOOR_Z1) return false;
  return true;
}
function lineWalkable(x0, y0, x1, y1){
  const d = Math.hypot(x1 - x0, y1 - y0);
  const n = Math.max(2, Math.ceil(d / 0.12));
  let px = x0, py = y0;
  for(let i = 1; i <= n; i++){
    const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
    if(!cellOpenAt(x, y)) return false;
    if(stairFlightNow() && stairGroundAtPoint(x, y) == null) return false;
    if(stairFloorRoom(room) && !doorPassable() && (px < ELEV_DOOR_X) !== (x < ELEV_DOOR_X) && y > DOOR_Z0 && y < DOOR_Z1) return false;
    px = x; py = y;
  }
  return true;
}
function nearestOpenCell(ix, iy){
  let best = null, bd = Infinity;
  for(let y = 0; y < ROWS; y++) for(let x = 0; x < COLS; x++){
    if(!cellWalkable(x, y)) continue;
    const d = (x - ix) * (x - ix) + (y - iy) * (y - iy);
    if(d < bd){ bd = d; best = {x, y}; }
  }
  return best || {x: 1, y: 10};
}
function bfsCells(sx, sy, gx, gy){
  if(!cellWalkable(sx, sy)){ const n = nearestOpenCell(sx, sy); sx = n.x; sy = n.y; }
  if(!cellWalkable(gx, gy)){ const n = nearestOpenCell(gx, gy); gx = n.x; gy = n.y; }
  const W = COLS, H = ROWS, start = sy * W + sx, goal = gy * W + gx;
  const prev = new Int32Array(W * H); prev.fill(-1);
  const q = new Int32Array(W * H); let qh = 0, qt = 0;
  prev[start] = start; q[qt++] = start;
  while(qh < qt){
    const cur = q[qh++];
    if(cur === goal) break;
    const cx = cur % W, cy = (cur / W) | 0;
    for(let k = 0; k < 4; k++){
      const nx = cx + DIRS[k][0], ny = cy + DIRS[k][1];
      if(!cellWalkable(nx, ny)) continue;
      if(doorEdgeBlocked(cx, cy, nx, ny)) continue;
      const ni = ny * W + nx;
      if(prev[ni] !== -1) continue;
      prev[ni] = cur; q[qt++] = ni;
    }
  }
  if(prev[goal] === -1) return [];
  const out = []; let cur = goal, guard = 0;
  while(guard++ < W * H + 4){
    out.push({x: cur % W, y: (cur / W) | 0});
    if(cur === start) break;
    cur = prev[cur];
  }
  out.reverse();
  return out;
}
function computePath(x0, y0, tx, ty){
  let gx = tx, gy = ty;
  if(!cellOpenAt(gx, gy)){ const c = nearestOpenCell(Math.floor(gx), Math.floor(gy)); gx = c.x + 0.5; gy = c.y + 0.5; }
  if(!pointWalkable(gx, gy, 0.17)){ gx = Math.floor(gx) + 0.5; gy = Math.floor(gy) + 0.5; }
  if(lineWalkable(x0, y0, gx, gy) && pointWalkable(gx, gy, 0.17)) return [{x: gx, y: gy}];
  const cells = bfsCells(Math.floor(x0), Math.floor(y0), Math.floor(gx), Math.floor(gy));
  if(!cells.length) return [];
  const pts = cells.map(c => ({x: c.x + 0.5, y: c.y + 0.5}));
  if(pts.length){
    const last = pts[pts.length - 1];
    if(lineWalkable(last.x, last.y, gx, gy) && pointWalkable(gx, gy, 0.17)) pts[pts.length - 1] = {x: gx, y: gy};
  }
  // Greedy string-pulling: skip waypoints that can be seen directly.
  const out = []; let cx = x0, cy = y0, i = 0, guard = 0;
  while(i < pts.length && guard++ < 240){
    let far = i;
    for(let j = pts.length - 1; j > i; j--){
      if(lineWalkable(cx, cy, pts[j].x, pts[j].y)){ far = j; break; }
    }
    out.push(pts[far]); cx = pts[far].x; cy = pts[far].y; i = far + 1;
  }
  return out;
}
function ensurePath(tx, ty, force){
  const moved = !S.pathGoal || Math.hypot(tx - S.pathGoal.x, ty - S.pathGoal.y) > 0.32;
  if(force || moved || S.repathT <= 0){
    S.pathGoal = {x: tx, y: ty};
    S.path = computePath(S.x, S.y, tx, ty);
    S.repathT = 0.24;
  }
}
function tryFollowerMove(dx, dy){
  const ox = S.x, oy = S.y;
  if(Math.abs(dx) + Math.abs(dy) < 1e-6) return 0;
  if(followerCanOccupy(ox + dx, oy + dy, ox, oy)){
    S.x = ox + dx; S.y = oy + dy; S.lastMoveX = dx; S.lastMoveY = dy;
    return Math.hypot(dx, dy);
  }
  if(Math.abs(dx) > 1e-5 && followerCanOccupy(ox + dx, oy, ox, oy)){
    S.x = ox + dx; S.lastMoveX = dx; S.lastMoveY = 0; return Math.abs(dx);
  }
  if(Math.abs(dy) > 1e-5 && followerCanOccupy(ox, oy + dy, ox, oy)){
    S.y = oy + dy; S.lastMoveX = 0; S.lastMoveY = dy; return Math.abs(dy);
  }
  return 0;
}
function moveTowardGoal(tx, ty, dt, speed, stopNear){
  const dg = Math.hypot(tx - S.x, ty - S.y);
  if(stopNear && dg < 0.14){ S.moveAmt = Math.max(0, S.moveAmt - dt * 7); return 0; }
  if(dg < 0.06){ S.moveAmt = Math.max(0, S.moveAmt - dt * 7); return 0; }
  S.repathT -= dt;
  ensurePath(tx, ty, false);
  let moved = 0, budget = speed * dt, guard = 0;
  while(budget > 0.0005 && guard++ < 5){
    if(!S.path.length){
      const dx = tx - S.x, dy = ty - S.y, d = Math.hypot(dx, dy) || 1;
      const step = Math.min(budget, d);
      const got = tryFollowerMove(dx / d * step, dy / d * step);
      moved += got;
      if(got < step * 0.25) S.repathT = 0;
      break;
    }
    while(S.path.length && Math.hypot(S.path[0].x - S.x, S.path[0].y - S.y) < (S.path.length === 1 ? 0.1 : 0.17)) S.path.shift();
    if(!S.path.length) break;
    const wp = S.path[0], dx = wp.x - S.x, dy = wp.y - S.y, d = Math.hypot(dx, dy) || 1;
    const step = Math.min(d, budget);
    const got = tryFollowerMove(dx / d * step, dy / d * step);
    moved += got; budget -= step;
    if(got < step * 0.25){ S.repathT = 0; break; }
  }
  S.moveAmt = clamp(S.moveAmt + (moved > 0.0004 ? dt * 9 : -dt * 7), 0, 1);
  if(moved > 0.0004){
    S.walkPhase += moved * 5.7;
    S.moveAngle = Math.atan2(S.lastMoveY, S.lastMoveX);
  }
  return moved;
}
function moveAwayFromPlayer(dt, speed, minGap){
  const dx = S.x - player.x, dy = S.y - player.y, d = Math.hypot(dx, dy) || 1;
  if(d < minGap){
    const step = Math.min(minGap - d, speed * dt);
    const got = tryFollowerMove(dx / d * step, dy / d * step);
    S.moveAmt = clamp(S.moveAmt + (got > 0 ? dt * 6 : -dt * 7), 0, 1);
  }
}

/* ---------- trail / behind points ---------- */
function recordTrail(){
  const tr = S.trail, last = tr[tr.length - 1];
  if(!last || Math.hypot(player.x - last.x, player.y - last.y) > 0.14){
    tr.push({x: player.x, y: player.y});
    if(tr.length > 280) tr.shift();
  }
}
function trailPointBehind(gap){
  const tr = S.trail;
  if(!tr.length) return {x: player.x, y: player.y};
  let acc = 0, p = tr[tr.length - 1];
  for(let i = tr.length - 2; i >= 0; i--){
    const q = tr[i], seg = Math.hypot(p.x - q.x, p.y - q.y);
    if(seg > 1e-4 && acc + seg >= gap){
      const t = (gap - acc) / seg;
      return {x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t};
    }
    acc += seg; p = q;
  }
  return {x: tr[0].x, y: tr[0].y};
}
function findBehindPoint(distance, requireLOS){
  const fx = Math.cos(player.yaw), fz = Math.sin(player.yaw);
  const base = Math.atan2(-fz, -fx);
  const angles = [0, 0.3, -0.3, 0.62, -0.62, 0.95, -0.95, 1.35, -1.35, Math.PI];
  const dists = [distance, distance * 0.82, distance * 0.64, 1.35, 1.1, 0.9];
  for(let pass = 0; pass < (requireLOS ? 2 : 1); pass++){
    for(const a of angles){
      for(const d of dists){
        if(d < 0.65) continue;
        const ang = base + a, x = player.x + Math.cos(ang) * d, y = player.y + Math.sin(ang) * d;
        if(!pointWalkable(x, y, 0.21)) continue;
        if(stairFloorRoom(room) && !doorPassable() && ((player.x - ELEV_DOOR_X) * (x - ELEV_DOOR_X) <= 0) &&
           y > DOOR_Z0 && y < DOOR_Z1) continue;
        if(requireLOS && !lineWalkable(player.x, player.y, x, y)) continue;
        return {x, y};
      }
    }
  }
  return null;
}

/* ---------- gaze + approach detection ---------- */
function followerHeadPos(){
  const baseY = S.mesh ? S.mesh.position.y : 0;
  const sc = S.mesh ? S.mesh.scale.y : 0.95;
  return {x: S.x, y: baseY + 1.81 * sc, z: S.y};
}
function gazeLineBlocked(x0, y0, x1, y1){
  const d = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.ceil(d / 0.14));
  let px = x0, py = y0;
  for(let i = 1; i < n; i++){
    const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
    if(!cellOpenAt(x, y)) return true;
    if(stairFlightNow() && stairGroundAtPoint(x, y) == null) return true;
    if(stairFloorRoom(room) && !doorPassable() && (px < ELEV_DOOR_X) !== (x < ELEV_DOOR_X) && y > DOOR_Z0 && y < DOOR_Z1) return true;
    px = x; py = y;
  }
  return false;
}
function gazeAtFollower(){
  if(!S.active || !S.mesh || !S.mesh.visible) return false;
  if(S.state === 'idle' || S.state === 'gone' || S.state === 'crying' || S.state === 'burning') return false;
  const eye = playerEye(), head = followerHeadPos();
  const dx = head.x - eye.x, dy = head.y - eye.y, dz = head.z - eye.z;
  const d = Math.hypot(dx, dy, dz);
  if(d > CFG.LOOK_RANGE || d < 0.01) return false;
  const cp = Math.cos(player.pitch);
  const fx = Math.cos(player.yaw) * cp, fy = Math.sin(player.pitch), fz = Math.sin(player.yaw) * cp;
  const dot = clamp((fx * dx + fy * dy + fz * dz) / d, -1, 1);
  const ang = Math.acos(dot);
  const slack = Math.atan2(0.26, Math.max(0.35, d));
  if(ang > CFG.LOOK_CONE + slack) return false;
  if(gazeLineBlocked(eye.x, eye.z, head.x, head.z)) return false;
  return true;
}
function playerApproaching(prevX, prevY){
  const mx = player.x - prevX, my = player.y - prevY, md = Math.hypot(mx, my);
  if(md < 0.004) return false;
  const tx = S.x - player.x, ty = S.y - player.y, td = Math.hypot(tx, ty);
  if(td < 0.06) return true;
  if(td > 6.5) return false;
  return (mx / md) * (tx / td) + (my / md) * (ty / td) > 0.55;
}

/* ---------- 3D follower model ---------- */
function makeFollowerMaterials(){
  // Solid-black silhouette: unaffected by flashlight/lights, so it stays a
  // pitch-black figure with only the two white eyes catching the dark.
  const body = new THREE.MeshBasicMaterial({color: 0x020203, transparent: false, opacity: 1});
  const eye = new THREE.MeshBasicMaterial({color: 0xffffff, fog: false});
  const mouth = new THREE.MeshBasicMaterial({color: 0x2b2f38, fog: false});
  const tear = new THREE.MeshBasicMaterial({color: 0xbfe9ff, transparent: true, opacity: 0.9, fog: false, depthWrite: false});
  return {body, eye, mouth, tear};
}
function limbCylinder(parent, rTop, rBot, len, mat){
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, len, 8, 1), mat);
  m.position.y = -len / 2; parent.add(m); return m;
}
function jointSphere(parent, y, r, mat){
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), mat);
  m.position.y = y; parent.add(m); return m;
}
function buildHand(side, mat, scale){
  const sc = scale || 1;
  const hand = new THREE.Group();
  hand.userData.side = side;
  const palm = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), mat);
  palm.scale.set(0.052 * sc, 0.066 * sc, 0.03 * sc);
  palm.position.set(0, -0.045 * sc, 0); hand.add(palm);
  const fingers = [];
  const xs = [-0.035, -0.012, 0.012, 0.035];
  for(let i = 0; i < 4; i++){
    const len = (i === 0 || i === 3 ? 0.072 : 0.086) * sc;
    const f1 = new THREE.Group();
    f1.position.set(xs[i] * sc, -0.092 * sc, 0);
    f1.rotation.z = [-0.1, -0.035, 0.035, 0.1][i];
    f1.rotation.x = -0.06;
    hand.add(f1);
    limbCylinder(f1, 0.0115 * sc, 0.0105 * sc, len, mat);
    const f2 = new THREE.Group();
    f2.position.y = -len; f2.rotation.x = -0.22;
    f1.add(f2);
    limbCylinder(f2, 0.0102 * sc, 0.0075 * sc, len * 0.82, mat);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.0078 * sc, 6, 5), mat);
    tip.position.y = -len * 0.82; f2.add(tip);
    fingers.push({f1, f2, baseZ: f1.rotation.z, baseX: f1.rotation.x, baseX2: f2.rotation.x});
  }
  const thumb = new THREE.Group();
  thumb.position.set(-side * 0.047 * sc, -0.042 * sc, 0.012 * sc);
  thumb.rotation.z = side * 0.78; thumb.rotation.x = -0.3;
  hand.add(thumb);
  limbCylinder(thumb, 0.012 * sc, 0.009 * sc, 0.06 * sc, mat);
  const thumbTip = new THREE.Group();
  thumbTip.position.y = -0.06 * sc; thumbTip.rotation.x = -0.35;
  thumb.add(thumbTip);
  limbCylinder(thumbTip, 0.009 * sc, 0.0065 * sc, 0.046 * sc, mat);
  const tTip = new THREE.Mesh(new THREE.SphereGeometry(0.0068 * sc, 6, 5), mat);
  tTip.position.y = -0.046 * sc; thumbTip.add(tTip);
  hand.userData.fingers = fingers;
  hand.userData.thumb = {g: thumb, tip: thumbTip, baseZ: thumb.rotation.z, baseX: thumb.rotation.x};
  return hand;
}
function buildFollowerMesh(){
  const mats = makeFollowerMaterials();
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);

  // Pelvis / hips.
  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.135, 14, 10), mats.body);
  pelvis.scale.set(1.06, 0.68, 0.62); pelvis.position.set(0, 0.965, 0); body.add(pelvis);

  // Tapered slim torso (lathe).
  const prof = [
    [0.095, 0], [0.09, 0.06], [0.10, 0.16], [0.142, 0.28], [0.188, 0.39],
    [0.205, 0.445], [0.175, 0.495], [0.105, 0.535], [0.055, 0.55]
  ].map(p => new THREE.Vector2(p[0], p[1]));
  const torso = new THREE.Mesh(new THREE.LatheGeometry(prof, 16), mats.body);
  torso.position.y = 0.985; torso.scale.z = 0.58; body.add(torso);

  // Shoulders + neck.
  for(const s of [-1, 1]){
    const sh = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 8), mats.body);
    sh.position.set(s * 0.195, 1.43, 0); sh.scale.set(1.05, 0.85, 0.9); body.add(sh);
  }
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.058, 0.13, 9), mats.body);
  neck.position.set(0, 1.585, 0); body.add(neck);

  // Large oval head on a pivot.
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.60, 0); body.add(headPivot);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.228, 22, 18), mats.body);
  head.scale.set(0.94, 1.14, 0.9); head.position.set(0, 0.215, 0.012); headPivot.add(head);
  // Slight jaw fullness.
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), mats.body);
  jaw.scale.set(0.9, 0.78, 0.86); jaw.position.set(0, 0.095, 0.035); headPivot.add(jaw);
  const eyes = [];
  for(const s of [-1, 1]){
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.034, 12, 10), mats.eye);
    eye.scale.set(0.8, 1.28, 0.55);
    eye.position.set(s * 0.072, 0.235, 0.214);
    headPivot.add(eye); eyes.push(eye);
  }
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 6), mats.mouth);
  mouth.scale.set(1.0, 0.45, 0.25); mouth.position.set(0, 0.092, 0.19); mouth.visible = false; headPivot.add(mouth);
  const tears = [];
  for(const s of [-1, 1]) for(let k = 0; k < 2; k++){
    const tr = new THREE.Mesh(new THREE.SphereGeometry(0.013, 7, 6), mats.tear);
    tr.scale.set(0.8, 1.7, 0.7); tr.visible = false; headPivot.add(tr);
    tears.push({mesh: tr, side: s, k});
  }

  // Long thin bent arms with articulated hands.
  function makeArm(side){
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.205, 1.43, 0); body.add(pivot);
    jointSphere(pivot, 0, 0.068, mats.body);
    limbCylinder(pivot, 0.046, 0.036, 0.38, mats.body);
    const elbow = new THREE.Group(); elbow.position.y = -0.38; pivot.add(elbow);
    jointSphere(elbow, 0, 0.043, mats.body);
    limbCylinder(elbow, 0.036, 0.029, 0.42, mats.body);
    const wrist = new THREE.Group(); wrist.position.y = -0.42; elbow.add(wrist);
    jointSphere(wrist, 0, 0.033, mats.body);
    const hand = buildHand(side, mats.body, 1.05); wrist.add(hand);
    return {side, pivot, elbow, wrist, hand};
  }
  function makeLeg(side){
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.082, 0.94, 0); body.add(pivot);
    jointSphere(pivot, 0, 0.062, mats.body);
    limbCylinder(pivot, 0.06, 0.045, 0.46, mats.body);
    const knee = new THREE.Group(); knee.position.y = -0.46; pivot.add(knee);
    jointSphere(knee, 0, 0.048, mats.body);
    limbCylinder(knee, 0.043, 0.032, 0.45, mats.body);
    const ankle = new THREE.Group(); ankle.position.y = -0.45; knee.add(ankle);
    jointSphere(ankle, 0, 0.034, mats.body);
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.055, 9, 7), mats.body);
    foot.scale.set(0.74, 0.4, 1.9); foot.position.set(0, -0.02, 0.085); ankle.add(foot);
    return {side, pivot, knee, ankle, foot};
  }

  const armL = makeArm(-1), armR = makeArm(1);
  const legL = makeLeg(-1), legR = makeLeg(1);
  const rig = {
    root, body, headPivot, head, jaw, eyes, eyeL: eyes[0], eyeR: eyes[1], mouth, tears,
    torso, pelvis, neck, armL, armR, legL, legR, mats,
    allMats: [mats.body, mats.eye, mats.mouth, mats.tear]
  };
  root.userData.rig = rig;
  root.userData.mats = mats;
  applyRestPose(rig);
  return root;
}
function applyRestPose(rig){
  rig.body.position.set(0, 0, 0);
  rig.body.rotation.set(0, 0, 0);
  rig.body.scale.set(1, 1, 1);
  rig.headPivot.rotation.set(0, 0, 0);
  rig.headPivot.position.set(0, 1.60, 0);
  rig.mouth.visible = false;
  rig.tears.forEach(t => { t.mesh.visible = false; });
  for(const arm of [rig.armL, rig.armR]){
    const s = arm.side;
    arm.pivot.rotation.set(-0.06, 0, s * 0.58);
    arm.elbow.rotation.set(-0.14, 0, -s * 0.3);
    arm.wrist.rotation.set(0, 0, s * 0.05);
    arm.hand.rotation.set(0, 0, 0);
    arm.hand.userData.fingers.forEach(f => { f.f1.rotation.z = f.baseZ; f.f1.rotation.x = f.baseX; f.f2.rotation.x = f.baseX2; });
  }
  for(const leg of [rig.legL, rig.legR]){
    const s = leg.side;
    leg.pivot.rotation.set(0, 0, s * 0.15);
    leg.knee.rotation.set(0.06, 0, -s * 0.075);
    leg.ankle.rotation.set(-0.03, 0, 0);
  }
}
function setFollowerOpacity(op){
  const o = clamp(op, 0, 1);
  const mats = S.rig ? S.rig.mats : null; if(!mats) return;
  mats.body.transparent = o < 0.999; mats.body.opacity = o;
  mats.eye.transparent = o < 0.999; mats.eye.opacity = o;
  mats.mouth.transparent = o < 0.999; mats.mouth.opacity = o;
  mats.tear.opacity = 0.9 * o;
}
function setEyes(mode){
  const mats = S.rig ? S.rig.mats : null; if(!mats) return;
  if(mode === 'crazed' || mode === 'timeout') mats.eye.color.setHex(0xff2a1c);
  else if(mode === 'cry') mats.eye.color.setHex(0xd6f1ff);
  else mats.eye.color.setHex(0xffffff);
  S.eyeMat = mats.eye;
}

/* ---------- first-person hands overlay (attached to camera) ---------- */
function buildCameraHands(){
  const group = new THREE.Group();
  group.position.set(0, 0, 0);
  const mat = new THREE.MeshPhongMaterial({
    color: 0x08090c, specular: 0x5d6674, shininess: 48,
    transparent: true, opacity: 1, depthTest: false, depthWrite: false, fog: false
  });
  const hands = [];
  for(const side of [-1, 1]){
    const wrap = new THREE.Group();
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.075, 0.62, 10), mat);
    forearm.position.set(0, -0.31, 0); wrap.add(forearm);
    const cuff = new THREE.Mesh(new THREE.SphereGeometry(0.06, 9, 7), mat);
    cuff.position.set(0, 0, 0); cuff.scale.set(1.1, 0.8, 1.1); wrap.add(cuff);
    const hand = buildHand(side, mat, 1.42);
    hand.rotation.z = Math.PI; // fingers reach up from the bottom of the screen
    wrap.add(hand);
    wrap.position.set(side * 0.43, -0.14, -0.52);
    wrap.rotation.set(-0.18, side * 0.28, side * 0.30);
    group.add(wrap);
    hands.push({side, wrap, hand, baseX: wrap.position.x, baseY: wrap.position.y, baseZ: wrap.position.z, baseTilt: side * 0.30});
  }
  const light = new THREE.PointLight(0xaebfd4, 0.55, 1.8, 2);
  light.position.set(0, 0.05, 0.08); group.add(light);
  group.traverse(o => { if(o.isMesh){ o.renderOrder = 1000; o.frustumCulled = false; } });
  group.visible = false;
  camera.add(group);
  return {group, mat, hands, light};
}
function ensureCameraHands(){
  if(S.camHands) return S.camHands;
  S.camHands = buildCameraHands();
  return S.camHands;
}
function showCameraHands(){
  const ch = ensureCameraHands();
  S.handAnim.visible = true; S.handAnim.retract = false; S.handAnim.t = 0;
  ch.group.visible = true; ch.mat.opacity = 1;
  ch.hands.forEach(h => {
    h.wrap.position.set(h.baseX, h.baseY - 0.5, h.baseZ);
    h.wrap.rotation.z = h.baseTilt;
  });
}
function retractCameraHands(instant){
  const ch = S.camHands; if(!ch) return;
  if(instant){ ch.group.visible = false; S.handAnim.visible = false; S.handAnim.retract = false; return; }
  S.handAnim.visible = true; S.handAnim.retract = true; S.handAnim.t = 0;
}
function updateCameraHands(dt){
  const ch = S.camHands; if(!ch) return;
  if(!S.handAnim.visible){ ch.group.visible = false; return; }
  S.handAnim.t += dt;
  const t = S.handAnim.t;
  if(S.handAnim.retract){
    const k = clamp(t / 0.44, 0, 1), e = 1 - Math.pow(1 - k, 2);
    ch.mat.opacity = 1 - e;
    ch.hands.forEach(h => {
      h.wrap.position.set(h.baseX + h.side * 0.16 * e, h.baseY - 0.55 * e, h.baseZ);
      h.wrap.rotation.z = h.baseTilt - h.side * 0.35 * e;
    });
    if(k >= 1){ ch.group.visible = false; S.handAnim.visible = false; S.handAnim.retract = false; ch.mat.opacity = 1; }
    return;
  }
  const rise = clamp(t / 0.36, 0, 1), e = 1 - Math.pow(1 - rise, 3);
  const clutch = S.state === 'hands' ? clamp(S.handsEventT / CFG.HANDS_GRACE, 0, 1) : 0;
  const shake = 0.006 + clutch * 0.012;
  ch.mat.opacity = clamp(t / 0.22, 0, 1);
  ch.hands.forEach(h => {
    const sx = Math.sin(clock * 19 + h.side * 1.7) * shake;
    const sy = Math.sin(clock * 23 + h.side * 0.8) * shake;
    h.wrap.position.set(
      h.baseX + sx - h.side * (0.035 + clutch * 0.16),
      h.baseY + 0.48 * (1 - e) + clutch * 0.13 + sy,
      h.baseZ
    );
    h.wrap.rotation.z = h.baseTilt - h.side * (clutch * 0.25 + Math.sin(clock * 15 + h.side) * 0.02);
    h.hand.userData.fingers.forEach((f, i) => {
      f.f1.rotation.x = f.baseX - 0.08 - clutch * (0.45 + i * 0.04);
      f.f2.rotation.x = f.baseX2 - clutch * 0.5 + Math.sin(clock * 12 + i) * 0.03;
    });
    const th = h.hand.userData.thumb;
    th.g.rotation.x = th.baseX - clutch * 0.35;
    th.tip.rotation.x = -0.35 - clutch * 0.3;
  });
}

/* ---------- incinerator lever (cabin east wall) ---------- */
function makeHazardTexture(){
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#d6b12c'; g.fillRect(0, 0, 256, 64);
  g.fillStyle = '#17181b';
  for(let x = -64; x < 300; x += 48){
    g.beginPath(); g.moveTo(x, 64); g.lineTo(x + 24, 64); g.lineTo(x + 60, 0); g.lineTo(x + 36, 0); g.closePath(); g.fill();
  }
  g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 4; g.strokeRect(2, 2, 252, 60);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
}
function makeLeverLabelTexture(){
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#14171b'; g.fillRect(0, 0, 512, 128);
  g.strokeStyle = '#5e6a76'; g.lineWidth = 6; g.strokeRect(4, 4, 504, 120);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#ffd45e'; g.font = 'bold 46px Arial, sans-serif';
  g.fillText('INCINERATOR', 256, 42);
  g.fillStyle = '#e8eef4'; g.font = 'bold 28px monospace, monospace';
  g.fillText('PULL TO BURN FLOOR', 256, 92);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
}
function buildLeverView(){
  const group = new THREE.Group();
  group.position.set(LEVER_POS.x, 0, LEVER_POS.y);
  group.rotation.y = -Math.PI / 2;
  const steel = new THREE.MeshPhongMaterial({color: 0x252b32, specular: 0x8f9dab, shininess: 70});
  const dark = new THREE.MeshPhongMaterial({color: 0x101318, specular: 0x404852, shininess: 35});
  const red = new THREE.MeshPhongMaterial({color: 0xb72c22, specular: 0xffa090, shininess: 70, emissive: 0x220504});
  const stripeTex = makeHazardTexture();
  const stripeMat = new THREE.MeshBasicMaterial({map: stripeTex, fog: false});
  const labelMat = new THREE.MeshBasicMaterial({map: makeLeverLabelTexture(), fog: false});
  const lampMat = new THREE.MeshBasicMaterial({color: 0x6dff8a, fog: false});

  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.68, 0.07), steel);
  plate.position.set(0, 1.31, 0.035); group.add(plate);
  for(const y of [0.97, 1.65]){
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.075, 0.08), stripeMat);
    strip.position.set(0, y, 0.074); group.add(strip);
  }
  const label = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.105), labelMat);
  label.position.set(0, 1.53, 0.076); group.add(label);
  const slot = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.35, 0.035), dark);
  slot.position.set(0, 1.25, 0.076); group.add(slot);
  for(let i = 0; i < 5; i++){
    const mark = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.014, 0.02), i === 0 ? lampMat : dark);
    mark.position.set(0.13, 1.08 + i * 0.065, 0.078); group.add(mark);
  }
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), lampMat);
  lamp.position.set(0, 1.73, 0.085); group.add(lamp);
  const pivot = new THREE.Group();
  pivot.position.set(0, 1.23, 0.075); group.add(pivot);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 0.34, 9), steel);
  arm.position.y = 0.17; pivot.add(arm);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.18, 12), red);
  grip.rotation.z = Math.PI / 2; grip.position.y = 0.35; pivot.add(grip);
  for(const s of [-1, 1]){
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.056, 9, 7), red);
    cap.position.set(s * 0.09, 0.35, 0); pivot.add(cap);
  }
  const conduit = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.34, 7), dark);
  conduit.position.set(0, 0.78, 0.03); group.add(conduit);
  pivot.rotation.x = 0.55;
  group.userData.lever = {pivot, lampMat, lamp, material: red, stripeMat, labelMat};
  world.add(group);
  const pulled = S.burned || S.state === 'burning' || S.state === 'crying';
  S.leverPull = pulled ? 1 : 0;
  pivot.rotation.x = 0.55 + 1.6 * S.leverPull;
  S.lever = {group, pivot, lampMat, lamp, material: red};
  S.leverShown = true;
}
function ensureLever(){
  if(!stairFloorRoom(room) || !floorPowered()) return;
  if(S.lever && S.lever.group && S.lever.group.parent === world) return;
  buildLeverView();
}
function updateLever(dt){
  if(!S.lever) return;
  const burning = S.state === 'burning';
  const done = S.burned && !burning;
  const target = (burning || done) ? 1 : 0;
  S.leverPull += (target - S.leverPull) * Math.min(1, dt * (target ? 9 : 4));
  if(Math.abs(target - S.leverPull) < 0.002) S.leverPull = target;
  S.lever.pivot.rotation.x = 0.55 + 1.6 * S.leverPull;
  if(burning){
    const k = 0.65 + 0.35 * Math.sin(clock * 18);
    S.lever.lampMat.color.setHex(0xff5522);
    S.lever.lamp.scale.setScalar(1 + 0.15 * k);
  }else if(done){
    S.lever.lampMat.color.setHex(0x3a211b);
    S.lever.lamp.scale.setScalar(1);
  }else{
    const k = 0.5 + 0.5 * Math.sin(clock * 4.5);
    S.lever.lampMat.color.setHex(0x6dff8a);
    S.lever.lamp.scale.setScalar(1 + 0.08 * k);
  }
}

/* ---------- scorched floor overlay + incinerator fire ---------- */
function removeWorldObject(obj){
  if(obj && obj.parent) obj.parent.remove(obj);
}
function createCharOverlay(){
  if(S.charMesh) return;
  const W = COLS * 18, H = ROWS * 18;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  let seed = 1337;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  for(let cy = 0; cy < ROWS; cy++) for(let cx = 0; cx < COLS; cx++){
    if(!cellOpen(cx, cy)) continue;
    if(cx >= 18) continue; // elevator cabin stays clean
    const a = 0.5 + rnd() * 0.35;
    g.fillStyle = 'rgba(10,8,7,' + a.toFixed(3) + ')';
    g.fillRect(cx * 18 - 1, cy * 18 - 1, 20, 20);
    for(let i = 0; i < 2; i++){
      g.fillStyle = 'rgba(58,32,16,' + (0.1 + rnd() * 0.18).toFixed(3) + ')';
      g.beginPath();
      g.arc(cx * 18 + rnd() * 18, cy * 18 + rnd() * 18, 2 + rnd() * 5, 0, Math.PI * 2);
      g.fill();
    }
  }
  // Spare the gears: ragged unburnt bubbles around each remaining gear.
  g.globalCompositeOperation = 'destination-out';
  for(const o of items){
    if(o.type !== 'gear') continue;
    const px = o.x / COLS * W, py = o.y / ROWS * H;
    const rad = 1.05 / COLS * W;
    const gr = g.createRadialGradient(px, py, rad * 0.45, px, py, rad);
    gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(px, py, rad, 0, Math.PI * 2); g.fill();
  }
  g.globalCompositeOperation = 'source-over';
  const tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 2;
  const mat = new THREE.MeshBasicMaterial({map: tex, transparent: true, opacity: 0.95, depthWrite: false});
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(COLS, ROWS), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(COLS / 2, 0.034, ROWS / 2);
  mesh.renderOrder = 2;
  world.add(mesh);
  S.charMesh = mesh;
}
function removeCharOverlay(){
  if(S.charMesh){ removeWorldObject(S.charMesh); S.charMesh.geometry.dispose(); if(S.charMesh.material.map) S.charMesh.material.map.dispose(); S.charMesh.material.dispose(); }
  S.charMesh = null;
}
function gearPositions(){
  const out = [];
  for(const o of items) if(o.type === 'gear') out.push({x: o.x, y: o.y});
  return out;
}
function buildBurnFx(){
  if(S.burnFx) return;
  const group = new THREE.Group();
  const geo = new THREE.ConeGeometry(0.3, 1.0, 6);
  const mats = [
    new THREE.MeshBasicMaterial({color: 0xff3c0a, transparent: true, opacity: 0.9, fog: false, depthWrite: false}),
    new THREE.MeshBasicMaterial({color: 0xff8a18, transparent: true, opacity: 0.88, fog: false, depthWrite: false}),
    new THREE.MeshBasicMaterial({color: 0xffd85a, transparent: true, opacity: 0.82, fog: false, depthWrite: false})
  ];
  const gears = gearPositions();
  const flames = [];
  let count = 0;
  for(let cy = 0; cy < ROWS; cy++) for(let cx = 0; cx < COLS; cx++){
    if(!cellOpen(cx, cy) || cx >= 18) continue;
    const wx = cx + 0.5, wy = cy + 0.5;
    let safe = false;
    for(const g of gears) if(Math.hypot(wx - g.x, wy - g.y) < 1.25){ safe = true; break; }
    if(safe) continue;
    if(((cx * 13 + cy * 7 + count) % 3) !== 0) { count++; continue; }
    count++;
    const n = (cx * 31 + cy * 17) % 5 === 0 ? 2 : 1;
    for(let i = 0; i < n; i++){
      const mat = mats[(cx + cy + i) % 2];
      const m = new THREE.Mesh(geo, mat);
      const sc = 0.55 + ((cx * 7 + cy * 11 + i * 5) % 9) * 0.09;
      const fx = wx + Math.sin(cx * 2.3 + cy * 1.1 + i * 1.7) * 0.28;
      const fz = wy + Math.cos(cx * 1.7 + cy * 2.9 + i * 1.3) * 0.28;
      m.position.set(fx, 0.45 * sc, fz);
      m.scale.set(0.75 + (i * 0.2), sc, 0.75 + (i * 0.2));
      m.rotation.y = (cx * 1.3 + cy * 2.1 + i) % 6;
      group.add(m);
      flames.push({m, baseX: fx, baseZ: fz, sc, phase: cx * 1.9 + cy * 2.7 + i * 1.4, sp: 7 + ((cx + cy + i) % 5) * 1.3});
    }
  }
  // Small central core flames for brightness near the lobby and maze heart.
  const emberGeo = new THREE.BufferGeometry();
  const emberCount = 110, epos = new Float32Array(emberCount * 3);
  const evel = new Float32Array(emberCount);
  let placed = 0, tries = 0;
  while(placed < emberCount && tries++ < 2000){
    const cx = 1 + Math.floor(Math.random() * Math.min(17, COLS - 2));
    const cy = 1 + Math.floor(Math.random() * (ROWS - 2));
    if(!cellOpen(cx, cy)) continue;
    const wx = cx + Math.random(), wy = cy + Math.random();
    let safe = false;
    for(const g of gears) if(Math.hypot(wx - g.x, wy - g.y) < 1.15){ safe = true; break; }
    if(safe) continue;
    epos[placed * 3] = wx; epos[placed * 3 + 1] = 0.25 + Math.random() * 1.2; epos[placed * 3 + 2] = wy;
    evel[placed] = 0.5 + Math.random() * 1.1;
    placed++;
  }
  emberGeo.setAttribute('position', new THREE.BufferAttribute(epos, 3));
  const emberMat = new THREE.PointsMaterial({color: 0xffb347, size: 0.075, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false});
  const embers = new THREE.Points(emberGeo, emberMat);
  group.add(embers);
  const l1 = new THREE.PointLight(0xff5a1e, 2.2, 17, 1.4); l1.position.set(8, 1.6, 8); group.add(l1);
  const l2 = new THREE.PointLight(0xff6a22, 2.0, 15, 1.4); l2.position.set(16.4, 1.3, 11); group.add(l2);
  world.add(group);
  S.burnFx = {group, geo, mats, flames, emberGeo, emberMat, epos, evel, embers, lights: [l1, l2], t: 0};
}
function removeBurnFx(){
  const fx = S.burnFx; if(!fx) return;
  removeWorldObject(fx.group);
  try{ fx.geo.dispose(); fx.mats.forEach(m => m.dispose()); fx.emberGeo.dispose(); fx.emberMat.dispose(); }catch(e){}
  S.burnFx = null;
}
function updateBurnFx(dt){
  const fx = S.burnFx; if(!fx) return;
  fx.t += dt;
  const burnT = S.state === 'burning' ? S.burnT : CFG.BURN_TIME + (S.cryT || 0);
  const env = Math.min(clamp(burnT / 0.55, 0, 1), clamp((CFG.BURN_TIME - burnT) / 0.65 + 0.25, 0, 1));
  if(S.charMesh) S.charMesh.material.opacity = 0.28 + 0.67 * clamp(burnT / (CFG.BURN_TIME * 0.55), 0, 1);
  for(const f of fx.flames){
    const s = f.sc * (0.45 + 0.55 * env);
    const flick = 0.78 + 0.22 * Math.sin(clock * f.sp + f.phase);
    f.m.scale.y = Math.max(0.001, s * flick);
    f.m.position.y = 0.45 * s + 0.05 * Math.sin(clock * f.sp * 1.7 + f.phase);
    f.m.position.x = f.baseX + Math.sin(clock * 5 + f.phase) * 0.04;
    f.m.rotation.y = f.phase * 0.4 + clock * 0.3;
  }
  const pos = fx.emberGeo.attributes.position;
  for(let i = 0; i < fx.evel.length; i++){
    let y = pos.array[i * 3 + 1] + fx.evel[i] * dt;
    if(y > 2.6 || env < 0.05) y = 0.25 + Math.random() * 0.45;
    pos.array[i * 3 + 1] = y;
  }
  pos.needsUpdate = true;
  fx.emberMat.opacity = 0.9 * env;
  for(const l of fx.lights) l.intensity = (1.6 + 1.0 * Math.abs(Math.sin(clock * 17 + l.position.x))) * env;
}

/* ---------- poses + animation ---------- */
function faceDir(dx, dy){
  if(Math.abs(dx) + Math.abs(dy) < 1e-5) return;
  const target = Math.atan2(dx, dy);
  let d = target - S.yaw;
  while(d > Math.PI) d -= Math.PI * 2;
  while(d < -Math.PI) d += Math.PI * 2;
  S.yaw += d * 0.18;
}
function poseWalk(dt){
  const rig = S.rig; if(!rig) return;
  applyRestPose(rig);
  const m = S.moveAmt, ph = S.walkPhase;
  const sw = Math.sin(ph) * m;
  for(const leg of [rig.legL, rig.legR]){
    const s = leg.side === Math.sin(ph);
    const amp = s ? sw : -sw;
    leg.pivot.rotation.x = amp * 0.58;
    leg.knee.rotation.x = 0.06 + Math.max(0, -Math.cos(ph) * leg.side) * 0.82 * m;
    leg.ankle.rotation.x = -0.03 - Math.max(0, amp) * 0.25;
  }
  for(const arm of [rig.armL, rig.armR]){
    const s = arm.side;
    const amp = (s > 0 ? -1 : 1) * sw;
    arm.pivot.rotation.x = -0.08 + amp * 0.34;
    arm.elbow.rotation.x = -0.15 + Math.max(0, amp) * 0.22;
    arm.wrist.rotation.z = s * (0.05 + Math.sin(ph + 1) * 0.05 * m);
  }
  rig.headPivot.rotation.x = Math.sin(ph * 0.5) * 0.035 * m + Math.sin(clock * 1.3) * 0.015;
  rig.headPivot.rotation.z = Math.sin(clock * 0.9) * 0.025;
  rig.body.position.y = Math.abs(Math.sin(ph)) * 0.02 * m;
}
function poseCrazedPose(dt, timeout){
  const rig = S.rig; if(!rig) return;
  applyRestPose(rig);
  const ph = S.walkPhase, m = Math.max(0.45, S.moveAmt);
  const sw = Math.sin(ph) * m;
  for(const leg of [rig.legL, rig.legR]){
    const amp = (leg.side > 0 ? sw : -sw) * 1.18;
    leg.pivot.rotation.x = amp * 0.66;
    leg.knee.rotation.x = 0.12 + Math.max(0, -Math.cos(ph) * leg.side) * 1.0 * m;
    leg.ankle.rotation.x = -0.05 - Math.max(0, amp) * 0.3;
  }
  for(const arm of [rig.armL, rig.armR]){
    const s = arm.side, amp = (s > 0 ? -1 : 1) * sw;
    arm.pivot.rotation.x = -0.95 + amp * 0.55;
    arm.pivot.rotation.z = s * (0.42 + Math.sin(clock * 8 + s) * 0.08);
    arm.elbow.rotation.x = -0.82 + Math.sin(clock * 9 + s * 1.4) * 0.18;
    arm.elbow.rotation.z = -s * 0.35;
    arm.wrist.rotation.z = s * 0.28;
    arm.hand.userData.fingers.forEach((f, i) => {
      f.f1.rotation.x = f.baseX - 0.55 + Math.sin(clock * 14 + i) * 0.1;
      f.f2.rotation.x = f.baseX2 - 0.5;
    });
  }
  rig.body.position.y = Math.abs(Math.sin(ph)) * 0.035;
  rig.body.rotation.x = 0.13 + Math.sin(clock * 11) * 0.025;
  rig.headPivot.rotation.x = -0.12 + Math.sin(clock * 13) * 0.04;
  rig.headPivot.rotation.z = Math.sin(clock * 17) * 0.07;
  rig.jaw.visible = true;
  rig.mouth.visible = true;
  rig.mouth.scale.set(1.0, timeout ? 0.7 : 0.5, 0.25);
  rig.mats.eye.color.setHex(timeout ? 0xff5a12 : 0xff2a1c);
}
function poseHandsPose(dt){
  const rig = S.rig; if(!rig) return;
  applyRestPose(rig);
  const k = clamp(S.handsEventT / CFG.HANDS_GRACE, 0, 1);
  for(const arm of [rig.armL, rig.armR]){
    const s = arm.side;
    arm.pivot.rotation.x = -1.15 - k * 0.25;
    arm.pivot.rotation.z = s * (0.28 - k * 0.1);
    arm.elbow.rotation.x = -0.45 + Math.sin(clock * 12 + s) * 0.06;
    arm.elbow.rotation.z = -s * 0.28;
    arm.wrist.rotation.x = 0.2;
    arm.hand.userData.fingers.forEach((f, i) => {
      f.f1.rotation.x = f.baseX - 0.25 - k * 0.35;
      f.f2.rotation.x = f.baseX2 - k * 0.45;
    });
  }
  rig.body.rotation.x = 0.08;
  rig.headPivot.rotation.x = -0.05;
  rig.headPivot.rotation.z = Math.sin(clock * 5) * 0.045;
  rig.mouth.visible = true;
  rig.mouth.scale.set(1.0, 0.35 + 0.25 * k, 0.25);
}
function poseCryPose(dt, k){
  const rig = S.rig; if(!rig) return;
  applyRestPose(rig);
  const lie = k == null ? 1 : k;
  rig.body.rotation.z = Math.PI / 2 * lie;
  rig.body.rotation.x = 0.05 * lie;
  rig.body.position.set(0, 0.19 * lie, 0.05 * lie);
  const crySc = 1 - 0.12 * lie;
  rig.body.scale.set(crySc, crySc, crySc);
  const sob = Math.sin(clock * 6.2);
  for(const arm of [rig.armL, rig.armR]){
    const s = arm.side;
    arm.pivot.rotation.set(-2.25 + sob * 0.035, 0, s * 0.5);
    arm.elbow.rotation.set(-1.45 - sob * 0.05, 0, -s * 0.35);
    arm.wrist.rotation.set(0.35, 0, s * 0.12);
    arm.hand.userData.fingers.forEach((f, i) => {
      f.f1.rotation.x = f.baseX - 0.42 + sob * 0.03;
      f.f2.rotation.x = f.baseX2 - 0.55;
    });
  }
  for(const leg of [rig.legL, rig.legR]){
    const s = leg.side;
    leg.pivot.rotation.set(0.12 + s * 0.06, 0, s * 0.3);
    leg.knee.rotation.set(0.55 + Math.max(0, s) * 0.12, 0, -s * 0.14);
    leg.ankle.rotation.set(-0.2, 0, 0);
  }
  rig.headPivot.rotation.set(0.2 + sob * 0.025, 0, sob * 0.03);
  rig.mouth.visible = true;
  rig.mouth.scale.set(0.9, 0.75 + sob * 0.12, 0.2);
  rig.tears.forEach(t => {
    if(!t.mesh.visible) return;
    const ph = (S.tearPhase + t.k * 0.5 + (t.side > 0 ? 0.37 : 0)) % 1;
    const x = t.side * 0.074 + t.side * (0.018 + ph * 0.045);
    const y = 0.21 - ph * 0.14;
    t.mesh.position.set(x, y, 0.205);
    t.mesh.scale.set(0.8, 1.55 + ph * 1.3, 0.65);
  });
}
function updateVisualFromState(dt){
  const rig = S.rig;
  if(!S.mesh || !rig) return;
  const gy = surfaceGround(S.x, S.y);
  S.mesh.position.set(S.x, gy == null ? 0 : gy, S.y);
  if(S.state === 'follow' || S.state === 'retreat' || S.state === 'zip'){
    S.mesh.rotation.set(0, S.yaw, 0);
    S.mesh.visible = true;
    poseWalk(dt);
    rig.jaw.visible = false;
    rig.mouth.visible = false;
    rig.tears.forEach(t => { t.mesh.visible = false; });
    setFollowerOpacity(1);
    setEyes(S.state === 'retreat' ? 'retreat' : 'calm');
  }else if(S.state === 'hands'){
    S.mesh.rotation.set(0, S.yaw, 0);
    S.mesh.visible = true;
    poseHandsPose(dt);
    rig.tears.forEach(t => { t.mesh.visible = false; });
    setFollowerOpacity(1);
    setEyes('calm');
  }else if(S.state === 'crazed' || S.state === 'timeout'){
    S.mesh.rotation.set(0, S.yaw, 0);
    S.mesh.visible = true;
    poseCrazedPose(dt, S.state === 'timeout');
    rig.tears.forEach(t => { t.mesh.visible = false; });
    setFollowerOpacity(1);
  }else if(S.state === 'burning'){
    S.mesh.position.set(CRY_SPOT.x, 0, CRY_SPOT.y);
    S.mesh.rotation.set(0, 0, 0);
    S.mesh.visible = true;
    const k = clamp(S.burnT / 1.35, 0, 1), e = 1 - Math.pow(1 - k, 2);
    poseCryPose(dt, e);
    rig.tears.forEach(t => { t.mesh.visible = e > 0.7; });
    setFollowerOpacity(1);
    setEyes('cry');
  }else if(S.state === 'crying'){
    S.mesh.position.set(CRY_SPOT.x, 0, CRY_SPOT.y);
    S.mesh.rotation.set(0, 0, 0);
    S.mesh.visible = true;
    S.tearPhase = (S.tearPhase + dt * 0.72) % 1;
    poseCryPose(dt, 1);
    rig.tears.forEach(t => { t.mesh.visible = true; });
    const fade = clamp(1 - (S.cryT - CFG.CRY_HOLD) / CFG.CRY_FADE, 0, 1);
    setFollowerOpacity(fade);
    S.mesh.visible = fade > 0.004;
  }else if(S.state === 'gone'){
    S.mesh.visible = false;
  }
}

/* ---------- state transitions ---------- */
function enterHands(){
  if(S.state === 'hands' || S.state === 'burning' || S.state === 'crying' || S.state === 'gone') return;
  S.state = 'hands'; S.handsEventT = 0; S.handsT = 0; S.stareT = 0;
  showCameraHands();
  sndHandsAppear();
  S.lastHeartSfx = 0;
  try{ say('Cold hands close over your face.', 1.6); }catch(e){}
}
function escapeHands(){
  if(S.state !== 'hands') return;
  retractCameraHands(false);
  sndHandsRetract();
  S.state = 'zip'; S.zipT = 0; S.handsT = 0; S.handsEventT = 0; S.stareT = 0;
  S.zipTarget = findBehindPoint(CFG.FOLLOW_GAP + 0.35, false) || followStartPoint();
  S.path = []; S.repathT = 0; S.pathGoal = null;
  ensurePath(S.zipTarget.x, S.zipTarget.y, true);
  S.floorT = Math.min(S.floorT, CFG.FLOOR_TIMEOUT - 4);
}
function enterCrazed(timeout){
  if(S.state === 'burning' || S.state === 'crying' || S.state === 'gone') return;
  S.state = timeout ? 'timeout' : 'crazed';
  S.stareT = 0; S.handsEventT = 0;
  retractCameraHands(true);
  setEyes(timeout ? 'timeout' : 'crazed');
  if(timeout) sndCrazed(); else sndCrazed();
  try{
    say(timeout ? 'It has waited long enough. It is coming for you.' : 'Its eyes ignite. It knows you looked too long.', 2.4);
  }catch(e){}
  S.path = []; S.repathT = 0; S.pathGoal = null;
}
function startIncinerator(){
  if(!stairFloorRoom(room)) return;
  if(S.state === 'burning' || S.state === 'crying' || S.state === 'gone') return;
  if(S.burned) return;
  const a = sf();
  if(!floorPowered()){
    try{ say('The incinerator lever is dead — the elevator panel needs all 3 gears.', 2.6); }catch(e){}
    return;
  }
  S.burned = true; S.state = 'burning'; S.burnT = 0; S.cryT = 0;
  S.stareT = 0; S.handsT = 0; S.handsEventT = 0; S.moveAmt = 0;
  try{ window.Achievements && window.Achievements.unlock && window.Achievements.unlock('burnt_place'); }catch(e){}
  retractCameraHands(true);
  S.handsEventT = 0;
  if(a && a.setBurnDoorLock) a.setBurnDoorLock(true);
  if(a && a.setMapBoardBurned) a.setMapBoardBurned(true);
  createCharOverlay();
  buildBurnFx();
  sndLever(); sndBurn(); sndSnap();
  try{ say('You pull the incinerator lever. The doors seal — fire sweeps the floor.', 3.0); }catch(e){}
}
function finishBurn(){
  S.state = 'crying'; S.cryT = 0; S.tearPhase = 0;
  const a = sf();
  if(a && a.setBurnDoorLock) a.setBurnDoorLock(false);
  S.path = [];
}

/* ---------- main follower update ---------- */
function updateFollower(dt){
  if(!S.active) return;
  if(!S.mesh || !S.rig) return;
  const prevPX = S.lastPX, prevPY = S.lastPY;
  const looked = gazeAtFollower();
  const approaching = prevPX == null ? false : playerApproaching(prevPX, prevPY);
  S.lastPX = player.x; S.lastPY = player.y;
  const dxP = player.x - S.x, dyP = player.y - S.y;
  const dPlayer = Math.hypot(dxP, dyP);
  recordTrail();

  if(S.state === 'burning'){
    S.burnT += dt;
    updateBurnFx(dt);
    updateVisualFromState(dt);
    if(S.burnT >= CFG.BURN_TIME) finishBurn();
    return;
  }
  if(S.state === 'crying'){
    S.cryT += dt;
    updateBurnFx(dt);
    if(S.cryT > 0.9) removeBurnFx();
    updateVisualFromState(dt);
    if(clock - S.lastCrySfx > 1.15 && S.cryT < CFG.CRY_HOLD + CFG.CRY_FADE * 0.6){
      S.lastCrySfx = clock; sndCry();
    }
    if(S.cryT >= CFG.CRY_HOLD + CFG.CRY_FADE){
      S.state = 'gone'; S.mesh.visible = false; S.moveAmt = 0;
    }
    return;
  }
  if(S.state === 'gone'){
    updateVisualFromState(dt);
    return;
  }

  S.floorT += dt;
  const handsDue = S.floorT >= CFG.FLOOR_TIMEOUT;
  if(handsDue && S.state !== 'timeout' && S.state !== 'crazed' && S.state !== 'hands'){
    enterCrazed(true);
  }

  if(S.state === 'hands'){
    S.handsEventT += dt;
    // It presses in close behind the player while the hands grip the screen.
    const behind = findBehindPoint(1.0, false);
    if(behind){
      const bx = behind.x - S.x, by = behind.y - S.y, bd = Math.hypot(bx, by);
      if(bd > 0.05){
        const step = Math.min(bd, 2.6 * dt);
        S.x += bx / bd * step; S.y += by / bd * step;
        S.moveAmt = 0.3;
      }
    }
    S.yaw = Math.atan2(player.x - S.x, player.y - S.y);
    if(looked && S.handsEventT > 0.16){
      escapeHands();
      try{ say('You catch it — the hands slip away into the dark.', 1.9); }catch(e){}
    }else if(S.handsEventT >= CFG.HANDS_GRACE){
      sndSnap();
      try{ die('follower_hands'); }catch(e){}
      retractCameraHands(true);
      return;
    }
    updateVisualFromState(dt);
    return;
  }

  if(S.state === 'timeout' || S.state === 'crazed'){
    if(S.state === 'crazed' && S.floorT >= CFG.FLOOR_TIMEOUT) S.state = 'timeout';
    const sp = S.state === 'timeout' ? CFG.TIMEOUT_SPEED : CFG.CRAZED_SPEED;
    S.moveAmt = 0;
    moveTowardGoal(player.x, player.y, dt, sp, false);
    faceDir(player.x - S.x, player.y - S.y);
    updateVisualFromState(dt);
    if(dPlayer < CFG.KILL_DIST && !dead){
      sndSnap();
      try{ die(S.state === 'timeout' ? 'follower_timeout' : 'follower_snap'); }catch(e){}
    }
    return;
  }

  // Staring builds toward crazed; looking away cools it down.
  if(looked && S.state !== 'zip') S.stareT += dt; else S.stareT = Math.max(0, S.stareT - dt * CFG.STARE_DECAY);
  if(S.stareT >= CFG.STARE_LIMIT){ enterCrazed(false); return; }

  // 30-second screen-hands event.
  S.handsT += dt;
  if(S.handsT >= CFG.HANDS_DELAY && S.state !== 'zip'){
    enterHands();
    return;
  }

  if(S.state === 'zip'){
    S.zipT += dt;
    S.moveAmt = Math.min(S.moveAmt, 0.6);
    const tgt = S.zipTarget || findBehindPoint(CFG.FOLLOW_GAP, false) || followStartPoint();
    const moved = moveTowardGoal(tgt.x, tgt.y, dt, CFG.ZIP_SPEED, true);
    if(moved > 0.001) faceDir(S.lastMoveX, S.lastMoveY);
    const atTgt = Math.hypot(tgt.x - S.x, tgt.y - S.y) < 0.32;
    if(atTgt || S.zipT > 1.35){
      S.state = 'follow'; S.zipT = 0; S.zipTarget = null; S.stareT = 0;
      S.path = []; S.repathT = 0; S.pathGoal = null;
    }
    updateVisualFromState(dt);
    return;
  }

  if(looked || approaching){
    if(S.state !== 'retreat'){
      S.state = 'retreat';
      sndRetreat();
      S.path = []; S.repathT = 0; S.pathGoal = null;
    }
    S.moveAmt = 0;
    const home = followStartPoint();
    moveTowardGoal(home.x, home.y, dt, CFG.RETREAT_SPEED, true);
    faceDir(player.x - S.x, player.y - S.y);
    updateVisualFromState(dt);
    return;
  }

  // FOLLOW — trail the player along their breadcrumb path, keeping a gap.
  if(S.state !== 'follow'){
    S.state = 'follow';
    S.path = []; S.repathT = 0; S.pathGoal = null;
  }
  if(dPlayer < CFG.MIN_GAP) moveAwayFromPlayer(dt, CFG.FOLLOW_SPEED, CFG.MIN_GAP);
  if(dPlayer > CFG.FOLLOW_GAP + 0.55){
    S.moveAmt = 0;
    let trailLen = 0;
    for(let i = S.trail.length - 1; i > 0; i--){
      trailLen += Math.hypot(S.trail[i].x - S.trail[i - 1].x, S.trail[i].y - S.trail[i - 1].y);
    }
    let tgt = trailPointBehind(CFG.FOLLOW_GAP);
    if(trailLen < CFG.FOLLOW_GAP * 0.9){
      tgt = findBehindPoint(CFG.FOLLOW_GAP, false) || tgt;
    }
    const moved = moveTowardGoal(tgt.x, tgt.y, dt, CFG.FOLLOW_SPEED, true);
    if(moved > 0.001) faceDir(S.lastMoveX, S.lastMoveY);
  }else{
    S.moveAmt = Math.max(0, S.moveAmt - dt * 6);
    faceDir(player.x - S.x, player.y - S.y);
  }
  updateVisualFromState(dt);
  // Soft footstep / breathing cues while it is near.
  if(S.moveAmt > 0.25 && dPlayer < 8 && clock - S.lastStepSfx > 0.46){
    S.lastStepSfx = clock; sndStep(clamp(1.2 - dPlayer / 8, 0.25, 1));
  }
}

/* ---------- vignette + panic audio ---------- */
function ensureVignette(){
  if(S.vigEl) return S.vigEl;
  try{
    const d = document.createElement('div');
    d.id = 'follower-vignette';
    d.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:35;opacity:0;' +
      'transition:opacity .16s linear;background:radial-gradient(ellipse at center,' +
      'rgba(0,0,0,0) 38%,rgba(0,0,0,.72) 78%,rgba(0,0,0,.94) 100%);';
    document.body.appendChild(d);
    S.vigEl = d;
  }catch(e){ S.vigEl = null; }
  return S.vigEl;
}
function updateVignette(dt){
  let op = 0;
  if(S.active && started && !dead && !menuOn && !paused && !intro.on && followerRoomNow()){
    if(S.state === 'hands') op = 0.62 + 0.2 * clamp(S.handsEventT / CFG.HANDS_GRACE, 0, 1);
    else if(S.state === 'crazed') op = 0.46;
    else if(S.state === 'timeout') op = 0.65;
    else if(S.state === 'burning') op = 0.35;
    else if(S.state === 'crying') op = 0.22;
  }
  const v = ensureVignette();
  if(v){
    v.style.opacity = op.toFixed(3);
    v.style.display = op > 0.01 ? 'block' : 'none';
  }
  if((S.state === 'hands' || S.state === 'crazed' || S.state === 'timeout') && !dead){
    const interval = S.state === 'hands' ? 0.42 : 0.34;
    if(clock - S.lastHeartSfx > interval){
      S.lastHeartSfx = clock;
      sndHeart(S.state === 'timeout' ? 1.0 : 0.8);
    }
  }
}
function hideVignette(){
  if(S.vigEl){ S.vigEl.style.display = 'none'; S.vigEl.style.opacity = '0'; }
}

/* ---------- state / world lifecycle ---------- */
function resetFollowerState(roomNo){
  S.active = false; S.room = roomNo == null ? -1 : roomNo; S.state = 'idle';
  const sp0 = followStartPoint();
  S.x = sp0.x; S.y = sp0.y; S.yaw = 0; S.moveAngle = 0;
  S.floorT = 0; S.stareT = 0; S.handsT = 0; S.handsEventT = 0; S.zipT = 0; S.cryT = 0; S.burnT = 0;
  S.floorNo = 0; S.walkPhase = 0; S.moveAmt = 0; S.looked = false;
  S.lastPX = null; S.lastPY = null; S.lastMoveX = 0; S.lastMoveY = 0;
  S.trail = []; S.path = []; S.pathGoal = null; S.repathT = 0; S.zipTarget = null;
  S.mesh = null; S.rig = null; S.eyeMat = null; S.bodyMat = null; S.tearMat = null;
  S.burned = false; S.burnFx = null; S.charMesh = null;
  S.lever = null; S.leverPull = 0; S.leverShown = false;
  S.lastStepSfx = 0; S.lastHeartSfx = 0; S.lastCrySfx = 0; S.tearPhase = 0;
  if(S.handAnim){ S.handAnim.visible = false; S.handAnim.retract = false; S.handAnim.t = 0; }
  if(S.camHands) S.camHands.group.visible = false;
  hideVignette();
}
function cleanupFollowerObjects(){
  retractCameraHands(true);
  if(S.mesh){ removeWorldObject(S.mesh); S.mesh = null; S.rig = null; }
  if(S.lever && S.lever.group){ removeWorldObject(S.lever.group); }
  S.lever = null; S.leverShown = false;
  removeBurnFx();
  removeCharOverlay();
  if(S.camHands) S.camHands.group.visible = false;
  if(S.handAnim){ S.handAnim.visible = false; S.handAnim.retract = false; S.handAnim.t = 0; }
  hideVignette();
}
function spawnFollowerMesh(){
  if(S.mesh || S.state === 'gone') return;
  const root = buildFollowerMesh();
  S.mesh = root; S.rig = root.userData.rig;
  S.bodyMat = S.rig.mats.body; S.tearMat = S.rig.mats.tear; S.eyeMat = S.rig.mats.eye;
  const gy = surfaceGround(S.x, S.y);
  root.position.set(S.x, gy == null ? 0 : gy, S.y);
  root.rotation.y = S.yaw;
  if(S.state === 'crying'){
    const fade = clamp(1 - (S.cryT - CFG.CRY_HOLD) / CFG.CRY_FADE, 0, 1);
    setFollowerOpacity(fade);
    if(fade <= 0.004) root.visible = false;
  }
  world.add(root);
}
function prepareFloorVisuals(){
  if(!followerRoomNow()) return;
  S.active = true;
  if(stairFloorRoom(room)){
    ensureLever();
    if(S.burned){
      createCharOverlay();
      if(S.state === 'burning') buildBurnFx();
    }
  }
  if(S.state !== 'gone') spawnFollowerMesh();
  updateVisualFromState(0);
}

/* ---------- additive monkey-patches ---------- */
const _prevBuildWorld = buildWorld;
buildWorld = function(){
  _prevBuildWorld.apply(this, arguments);
  if(preloading) return;
  // The previous room's world was cleared; drop stale references without
  // disturbing persistent Follower state.
  S.mesh = null; S.rig = null; S.lever = null; S.leverShown = false;
  S.burnFx = null; S.charMesh = null; S.eyeMat = null; S.bodyMat = null; S.tearMat = null;

  if(!followerRoomNow()){
    if(S.room !== room || S.active) resetFollowerState(room);
    else { S.room = room; S.active = false; hideVignette(); }
    return;
  }
  if(S.room !== room){
    resetFollowerState(room);
    S.active = true; S.state = 'follow';
    S.floorNo = stairFloorRoom(room) ? (stairFloorNo(room) || 1) : 0;
    const sp = followStartPoint();
    S.x = sp.x; S.y = sp.y; S.yaw = 0;
    S.lastPX = null; S.lastPY = null;
    S.trail = [{x: player.x, y: player.y}];
  }else{
    S.active = true;
    if(S.state === 'idle') S.state = 'follow';
  }
  prepareFloorVisuals();
};

const _prevNear = near;
near = function(){
  const base = _prevNear();
  if(stairFloorRoom(room) && S.lever && floorPowered() && !S.burned &&
     S.state !== 'burning' && S.state !== 'crying' && S.state !== 'gone'){
    const d = Math.hypot(LEVER_POS.x - player.x, LEVER_POS.y - player.y);
    const inCabin = player.x > ELEV_DOOR_X + 0.25;
    if(inCabin && d < CFG.LEVER_RANGE){
      if(!base || d < Math.hypot(base.x - player.x, base.y - player.y)){
        return {type: 'fireLever', x: LEVER_POS.x, y: LEVER_POS.y};
      }
    }
  }
  return base;
};

const _prevInteract = interact;
interact = function(){
  if(dead) return;
  if(stairFloorRoom(room)){
    const n = near();
    if(n && n.type === 'fireLever'){ startIncinerator(); return; }
  }
  return _prevInteract.apply(this, arguments);
};

const _prevUpdate = update;
update = function(dt){
  if(chaosStalkT > 0) chaosStalkT = Math.max(0, chaosStalkT - dt);
  _prevUpdate.apply(this, arguments);

  if(!followerRoomNow()){
    if(S.active || S.mesh){
      cleanupFollowerObjects();
      resetFollowerState(room);
    }
    if(S.camHands) S.camHands.group.visible = false;
    hideVignette();
    return;
  }
  if(preloading) return;

  // Override the prompt text that 35's floorPrompt() leaves blank for our lever.
  if(stairFloorRoom(room) && !dead && started && !menuOn && !paused && !intro.on && !window.r3Cutscene &&
     msgT <= 0 && !hidden && !(sf() && sf().isRiding && sf().isRiding())){
    const n = near();
    if(n && n.type === 'fireLever'){
      const m = $('msg');
      if(m){ m.style.display = 'block'; m.textContent = 'E — Pull incinerator lever'; }
    }
  }

  if(dead){
    if(S.camHands) S.camHands.group.visible = false;
    if(S.handAnim){ S.handAnim.visible = false; S.handAnim.retract = false; }
    hideVignette();
    return;
  }
  if(!started || intro.on || window.r3Cutscene){ hideVignette(); return; }
  if(menuOn || paused){
    if(S.camHands) S.camHands.group.visible = S.handAnim.visible;
    return;
  }
  if(!S.active && followerRoomNow()){
    if(S.room !== room){
      S.room = room; S.active = true; S.state = 'follow'; S.burned = false;
      S.floorT = 0; S.stareT = 0; S.handsT = 0; S.handsEventT = 0;
      S.floorNo = stairFloorRoom(room) ? (stairFloorNo(room) || 1) : 0;
      const sp = followStartPoint(); S.x = sp.x; S.y = sp.y;
      S.trail = [{x: player.x, y: player.y}]; S.lastPX = null; S.lastPY = null;
      prepareFloorVisuals();
    }else{
      S.active = true;
      if(S.state === 'idle') S.state = 'follow';
      prepareFloorVisuals();
    }
  }
  if(!S.active) return;
  if(S.room !== room){
    // Safety net if buildWorld was skipped for some reason.
    S.room = room; S.active = true; S.state = 'follow'; S.burned = false;
    S.floorT = 0; S.stareT = 0; S.handsT = 0; S.handsEventT = 0;
    S.floorNo = stairFloorRoom(room) ? (stairFloorNo(room) || 1) : 0;
    const sp = followStartPoint(); S.x = sp.x; S.y = sp.y;
    S.trail = [{x: player.x, y: player.y}]; S.lastPX = null; S.lastPY = null;
    prepareFloorVisuals();
  }
  if(stairFloorRoom(room)) ensureLever();
  if(!S.mesh && S.state !== 'gone') spawnFollowerMesh();

  updateCameraHands(dt);
  updateFollower(dt);
  updateLever(dt);
  updateVignette(dt);
};

const _prevRestart = restart;
restart = function(){
  chaosStalkT = 0;
  const r = _prevRestart.apply(this, arguments);
  cleanupFollowerObjects();
  resetFollowerState(room);
  return r;
};

/* ---------- public debug/test hook ---------- */
window.FollowerEntity = {
  config: CFG,
  get state(){ return S.state; },
  get active(){ return S.active; },
  get room(){ return S.room; },
  get position(){ return {x: S.x, y: S.y}; },
  get stats(){
    return {
      state: S.state, floorT: S.floorT, handsT: S.handsT, handsEventT: S.handsEventT,
      stareT: S.stareT, zipT: S.zipT, burnT: S.burnT, cryT: S.cryT,
      burned: S.burned, floorNo: S.floorNo, distance: Math.hypot(S.x - player.x, S.y - player.y)
    };
  },
  get _state(){ return S; },
  chaosAttack: function(mode){
    try{
      if(dead || !started || menuOn || paused) return false;
      if(!stairFlightNow() && !stairFloorRoom(room)) return false;
      if(stairFloorRoom(room) && S.burned) return false;
      if(S.state === 'burning' || S.state === 'crying' || S.state === 'gone') return false;
      if(stairFlightNow() && !stairFollowNow()) chaosStalkT = Math.max(chaosStalkT, 14);
      if(!followerRoomNow()) return false;
      if(!S.active || S.room !== room){
        cleanupFollowerObjects();
        resetFollowerState(room);
        S.active = true; S.state = 'follow';
        S.floorNo = stairFloorRoom(room) ? (stairFloorNo(room) || 1) : 0;
        const sp = followStartPoint();
        S.x = sp.x; S.y = sp.y;
        S.trail = [{x: player.x, y: player.y}];
        prepareFloorVisuals();
      }
      if(!S.mesh) spawnFollowerMesh();
      if(mode === 'hunt'){ enterCrazed(true); return true; }
      if(mode === 'crazed'){ enterCrazed(false); return true; }
      if(S.state === 'hands') return false;
      enterHands();
      return true;
    }catch(e){ return false; }
  },
  triggerHands: function(){ if(S.active) enterHands(); },
  triggerCrazed: function(){ if(S.active) enterCrazed(false); },
  triggerTimeout: function(){ if(S.active) enterCrazed(true); },
  startBurn: function(){ if(S.active) startIncinerator(); },
  teleport: function(x, y){ S.x = x; S.y = y; S.path = []; S.repathT = 0; S.mesh = S.mesh; },
  resetFloor: function(){ if(followerRoomNow()){ cleanupFollowerObjects(); resetFollowerState(room); S.active = true; S.state = 'follow'; S.floorNo = stairFloorRoom(room) ? (stairFloorNo(room) || 1) : 0; const sp = followStartPoint(); S.x = sp.x; S.y = sp.y; S.trail = [{x: player.x, y: player.y}]; prepareFloorVisuals(); } }
};
})();
