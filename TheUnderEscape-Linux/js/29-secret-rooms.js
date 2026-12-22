/* The No Escape - Secret rooms/passages (67 + troll). Kept separate from normal room generation. */
(function(){
  const S = {
    active:false,
    kind:null, // 'hall67' | '67' | 'troll'
    returnPos:null,
    timer:0,
    troll:null,
    msgCooldown:0,
    built:null,
    gate:null,
    markerRoom:-1,
    marker:null,
    // Trolios boss fight in NORMAL hallway (not secret 67 hallway / not custom room)
    normalFight:null,
  };

  function ensureStateGlobals(){ window.__secretRoomState = S; }
  function isRoom67(){ try { return typeof room!=='undefined' && room===67; } catch { return false; } }
  function clamp(v,a,b){ return Math.max(a, Math.min(b,v)); }

  function clearNormalFight(){
    const f=S.normalFight;
    if(f){
      try{ if(f.group && f.group.parent) f.group.parent.remove(f.group); }catch{}
    }
    S.normalFight=null;
  }

  function startNormalTrollFight(){
    if(S.normalFight || S.active) return;
    // Fight happens in the NORMAL hallway of the current room (not 67 hallway / not custom room)
    const g = new THREE.Group();
    g.name='troliosNormalFight';
    const hy = (typeof hallY==='function' ? hallY() : ((typeof entryY!=='undefined'?entryY:10.5)));
    const cx = clamp((typeof player!=='undefined'?player.x:10.5), 3, Math.max(3,(typeof COLS!=='undefined'?COLS:24)-3));
    const wireX = clamp(cx + ( (typeof player!=='undefined' && player.x < ((typeof COLS!=='undefined'?COLS:24)/2)) ? 2.8 : -2.8 ), 2.5, Math.max(2.5,(typeof COLS!=='undefined'?COLS:24)-2.5));

    // Middle wire in normal hallway
    const wire = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.2, 3.2), new THREE.MeshBasicMaterial({color:0xaaffaa, transparent:true, opacity:0.85}));
    wire.position.set(wireX, 1.1, hy); g.add(wire);
    const wireGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 3.4), new THREE.MeshBasicMaterial({color:0x66ff88, transparent:true, opacity:0.12, side:THREE.DoubleSide}));
    wireGlow.rotation.x = -Math.PI/2; wireGlow.position.set(wireX, 0.03, hy); g.add(wireGlow);

    function makeChaser(color){
      const cg = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 12), new THREE.MeshBasicMaterial({color}));
      body.position.y = 0.7; cg.add(body);
      const eye1 = new THREE.Mesh(new THREE.SphereGeometry(0.08,10,8), new THREE.MeshBasicMaterial({color:0xffffff}));
      eye1.position.set(0.18,0.82,0.42); cg.add(eye1);
      const eye2 = eye1.clone(); eye2.position.x = -0.18; cg.add(eye2);
      return cg;
    }
    const rushMesh = makeChaser(0x222222);
    const ambMesh = makeChaser(0x88dd88);
    g.add(rushMesh); g.add(ambMesh);

    (typeof world!=='undefined' && world ? world : (typeof scene!=='undefined'?scene:null))?.add(g);

    // Spawn NEAR PLAYER (not near wire) so it's not easy
    const px=(typeof player!=='undefined'?player.x:10.5);
    const py=(typeof player!=='undefined'?player.y:hy);
    const rx = clamp(px + 1.2, 1.5, Math.max(1.5,(typeof COLS!=='undefined'?COLS:24)-1.5));
    const ry = clamp(py + 0.8, 1.5, Math.max(1.5,(typeof ROWS!=='undefined'?ROWS:21)-1.5));
    const ax = clamp(px - 1.3, 1.5, Math.max(1.5,(typeof COLS!=='undefined'?COLS:24)-1.5));
    const ay = clamp(py - 0.6, 1.5, Math.max(1.5,(typeof ROWS!=='undefined'?ROWS:21)-1.5));

    S.normalFight = {
      group:g, wireX, hy,
      rush:{x:rx,y:ry,alive:true,mesh:rushMesh},
      amb:{x:ax,y:ay,alive:true,mesh:ambMesh},
      t:25,
      hitCd:0,
      roomAt:(typeof room!=='undefined'?room:1)
    };
    try{ say('TROLL FIGHT: lure them into the wire!', 2.2); }catch{}
  }

  function updateNormalFight(dt){
    const f=S.normalFight;
    if(!f) return;
    // cancel if room changed / dead / in secret
    if(S.active || (typeof dead!=='undefined' && dead) || (typeof room!=='undefined'?1:room)!==f.roomAt){
      clearNormalFight();
      return;
    }
    f.t -= dt;
    f.hitCd = Math.max(0,(f.hitCd||0)-dt);
    const px=(typeof player!=='undefined'?player.x:10.5);
    const py=(typeof player!=='undefined'?player.y:10.5);

    function stepEnt(ent,spd){
      if(!ent.alive) return;
      const dx=px-ent.x, dy=py-ent.y; const d=Math.max(0.001,Math.hypot(dx,dy));
      ent.x += (dx/d)*spd*dt; ent.y += (dy/d)*spd*dt;
      // bounds
      ent.x = clamp(ent.x, 1.2, Math.max(1.2,(typeof COLS!=='undefined'?COLS:24)-1.2));
      ent.y = clamp(ent.y, 1.2, Math.max(1.2,(typeof ROWS!=='undefined'?ROWS:21)-1.2));
      // hit wire
      if(Math.abs(ent.x - f.wireX) < 0.22 && Math.abs(ent.y - f.hy) < 1.8){
        ent.alive=false;
        try{ say('It hit the wire!', 1.0); }catch{}
      }
      // catch player
      if(ent.alive && Math.hypot(ent.x-px, ent.y-py) < 0.85 && f.hitCd<=0){
        f.hitCd=1.0;
        clearNormalFight();
        try{ if(typeof die==='function' && !dead) die('rush'); }catch{}
        return;
      }
      if(ent.mesh){ ent.mesh.position.set(ent.x,0,ent.y); ent.mesh.visible=!!ent.alive; }
    }

    stepEnt(f.rush, 3.9);
    if(!S.normalFight) return; // died
    stepEnt(f.amb, 4.1);
    if(!S.normalFight) return;

    if(!f.rush.alive && !f.amb.alive){
      clearNormalFight();
      try{ window.Achievements && window.Achievements.unlock && window.Achievements.unlock('trolios_unlock'); }catch{}
      try{ window.BuddyUnlocks && window.BuddyUnlocks.grantUnlock && window.BuddyUnlocks.grantUnlock('trolios','Trolios Buddy','Unlocked by surviving the troll room.'); }catch{}
      try{ say('You survived the troll room. Trolios unlocked.', 2.5); }catch{}
      return;
    }
    if(f.t<=0){
      clearNormalFight();
      try{ say('Too slow. The troll wins.',1.5);}catch{}
      try{ if(typeof die==='function' && !dead) die('rush'); }catch{}
    }
  }

  // Pick a hidden passage point in a subroom (branch) of room 67, without touching walls/doors.
  function getRoom67Passage(){
    if(!isRoom67()) return null;
    const b = (Array.isArray(branchSpots) && branchSpots.length) ? branchSpots[0] : null;
    if(b){
      return {x: clamp((b.x||10.5) + 0.15, 2.0, (COLS||24)-2.0), y: clamp((b.y||10.5) + 0.15, 2.0, (ROWS||21)-2.0), r:0.85};
    }
    try{
      if(typeof map!=='undefined' && map && map.length){
        const cols=(typeof COLS!=='undefined'?COLS:(map[0].length||24));
        const rows=(typeof ROWS!=='undefined'?ROWS:map.length);
        const ey = (typeof entryY!=='undefined'?entryY:Math.floor(rows/2)+0.5);
        for(let y=2;y<rows-2;y++){
          for(let x=2;x<cols-2;x++){
            const row=map[y]; const ch = row && row[x];
            if(ch!=='.') continue;
            if(Math.abs((y+0.5)-ey) < 2.2) continue;
            if(x > cols-5) continue;
            return {x:x+0.5, y:y+0.5, r:0.85};
          }
        }
      }
    }catch{}
    return {x: (COLS||24)-5.5, y: (entryY||10.5) + 4.5, r:0.85};
  }

  function clearSecretBuild(){
    if(S.built && S.built.group){
      try{ if(S.built.group.parent) S.built.group.parent.remove(S.built.group); }catch{}
    }
    S.built = null;
  }

  function removeMarker(){
    if(S.marker && S.marker.parent){ try{ S.marker.parent.remove(S.marker); }catch{} }
    S.marker = null;
    S.markerRoom = -1;
  }

  function ensureRoom67Marker(){
    if(!isRoom67() || S.active){ removeMarker(); return; }
    const p = getRoom67Passage();
    if(!p){ removeMarker(); return; }
    // Recreate if missing or removed by world rebuild
    if(S.marker && S.markerRoom===67 && S.marker.parent){
      S.marker.position.set(p.x, 0, p.y);
      return;
    }
    removeMarker();
    const g = new THREE.Group();
    g.name = 'secret67HallMarker';
    g.position.set(p.x, 0, p.y);

    // Visible tiny hallway entrance (a little passage mouth) in the subroom.
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.6), new THREE.MeshBasicMaterial({color:0x050507}));
    floor.rotation.x = -Math.PI/2;
    floor.position.set(0, 0.02, 0);
    g.add(floor);

    const wallMat = new THREE.MeshBasicMaterial({color:0x1f1f24});
    const left = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.0, 2.6), wallMat);
    left.position.set(-0.82, 1.0, 0); g.add(left);
    const right = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.0, 2.6), wallMat);
    right.position.set(0.82, 1.0, 0); g.add(right);
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.14, 2.6), wallMat);
    top.position.set(0, 2.0, 0); g.add(top);

    // dark inner void / hallway depth
    const voidBack = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.8), new THREE.MeshBasicMaterial({color:0x000000}));
    voidBack.position.set(0, 0.9, -1.25);
    g.add(voidBack);
    const innerFloor = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2), new THREE.MeshBasicMaterial({color:0x080808}));
    innerFloor.rotation.x = -Math.PI/2; innerFloor.position.set(0,0.021,-0.65); g.add(innerFloor);

    // subtle "67" label above entrance
    const c=document.createElement('canvas'); c.width=256; c.height=96; const x=c.getContext('2d');
    x.clearRect(0,0,256,96); x.fillStyle='#ff3b3b'; x.font='bold 52px Arial'; x.textAlign='center'; x.textBaseline='middle';
    x.fillText('67',128,52);
    const tex=new THREE.CanvasTexture(c);
    const label = new THREE.Sprite(new THREE.SpriteMaterial({map:tex, transparent:true, opacity:0.85}));
    label.scale.set(1.0,0.38,1); label.position.set(0,1.45,-0.2);
    g.add(label);

    const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.3,2.0), new THREE.MeshBasicMaterial({color:0x330000, transparent:true, opacity:0.22}));
    glow.rotation.x = -Math.PI/2; glow.position.set(0,0.03,0.1); g.add(glow);

    // Add to room world (so it sits in room space) but fall back to scene.
    (typeof world!=='undefined' && world ? world : (typeof scene!=='undefined'?scene:null))?.add(g);
    S.marker = g;
    S.markerRoom = 67;
  }

  function mkMat(color, opts={}){ return new THREE.MeshBasicMaterial(Object.assign({color}, opts)); }

  function buildHall67(){
    clearSecretBuild();
    const g = new THREE.Group();
    g.name = 'secretHall67';
    // far away so it doesn't touch normal rooms/subrooms
    g.position.set(1500, 0, 1500);
    const wallMat = mkMat(0x17171c);
    const floorMat = mkMat(0x0b0b0f);
    const ceilMat = mkMat(0x050507);

    // Tiny hallway: 3 wide x 16 long (same room used for hallway + Trolios boss fight)
    const W=3, L=16, H=2.6;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W,L), floorMat);
    floor.rotation.x = -Math.PI/2; floor.position.set(1.5,0,8); g.add(floor);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W,L), ceilMat);
    ceil.rotation.x = Math.PI/2; ceil.position.set(1.5,H,8); g.add(ceil);

    const mkWall=(x,y,z,w,h,d)=>{ const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d), wallMat); m.position.set(x,y,z); g.add(m); return m; };
    mkWall(1.5,H/2,0, W,H,0.2);        // back wall (entrance behind player)
    mkWall(1.5,H/2,L, W,H,0.2);        // far wall
    mkWall(0,H/2,L/2, 0.2,H,L);        // left
    mkWall(W,H/2,L/2, 0.2,H,L);        // right

    // dim red lights
    for(const z of [3,7,11,14]){
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.5,0.06,0.2), mkMat(0xff5555));
      bulb.position.set(1.5,H-0.05,z); g.add(bulb);
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.2,1.2), new THREE.MeshBasicMaterial({color:0xff2222,transparent:true,opacity:0.08}));
      glow.rotation.x = -Math.PI/2; glow.position.set(1.5,0.03,z); g.add(glow);
    }

    // "67" markings on walls
    function wallText(txt, x,y,z, ry){
      const c=document.createElement('canvas'); c.width=256; c.height=128; const ctx=c.getContext('2d');
      ctx.clearRect(0,0,256,128); ctx.fillStyle='#ff4444'; ctx.font='bold 72px Arial'; ctx.textAlign='center'; ctx.textBaseline='middle';
      ctx.fillText(txt,128,64);
      const t=new THREE.CanvasTexture(c);
      const m=new THREE.Mesh(new THREE.PlaneGeometry(0.9,0.45), new THREE.MeshBasicMaterial({map:t,transparent:true,opacity:0.55}));
      m.position.set(x,y,z); m.rotation.y = ry; g.add(m);
      return m;
    }
    wallText('67', 0.11,1.4,5, Math.PI/2);
    wallText('67', 2.89,1.4,9, -Math.PI/2);
    wallText('67', 0.11,1.2,13, Math.PI/2);

    // Secret marker inside hallway (triggers Trolios boss fight in this SAME hallway room)
    const seam = new THREE.Mesh(new THREE.PlaneGeometry(0.8,1.8), new THREE.MeshBasicMaterial({color:0x050505, transparent:true, opacity:0.95}));
    seam.position.set(2.89,1.0,6.2); seam.rotation.y = -Math.PI/2; g.add(seam);
    const seamGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.9,0.25), new THREE.MeshBasicMaterial({color:0x44ff88, transparent:true, opacity:0.18}));
    seamGlow.position.set(2.88,0.2,6.2); seamGlow.rotation.y = -Math.PI/2; g.add(seamGlow);

    // Portal frame at end leading to 67 god room
    const frameMat = mkMat(0x2a1111);
    mkWall(1.5,1.25,15.7, 1.8,2.5,0.15).material = frameMat;
    const portal = new THREE.Mesh(new THREE.PlaneGeometry(1.4,2.1), new THREE.MeshBasicMaterial({color:0x220000, transparent:true, opacity:0.9}));
    portal.position.set(1.5,1.05,15.6); g.add(portal);
    wallText('67', 1.5,2.0,15.55, 0);

    // Boss-fight props (hidden until triggered) - in the SAME hallway room
    const wire = new THREE.Mesh(new THREE.BoxGeometry(2.6,0.12,0.12), new THREE.MeshBasicMaterial({color:0xaaffaa, transparent:true, opacity:0.85}));
    wire.position.set(1.5,0.35,9.5); wire.visible=false; g.add(wire);
    const wireGlow = new THREE.Mesh(new THREE.PlaneGeometry(2.6,0.8), new THREE.MeshBasicMaterial({color:0x66ff88, transparent:true, opacity:0.12}));
    wireGlow.rotation.x=-Math.PI/2; wireGlow.position.set(1.5,0.03,9.5); wireGlow.visible=false; g.add(wireGlow);

    const troll = new THREE.Group(); troll.position.set(1.5,1.1,11.5); troll.visible=false;
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.55,16,12), mkMat(0x6ea58a)); troll.add(face);
    for(const sx of [-0.18,0.18]){ const e=new THREE.Mesh(new THREE.SphereGeometry(0.08,10,8), mkMat(0xffffff)); e.position.set(sx,0.12,0.46); troll.add(e); const p=new THREE.Mesh(new THREE.SphereGeometry(0.035,10,8), mkMat(0x111)); p.position.set(sx,0.11,0.52); troll.add(p);} 
    const grin = new THREE.Mesh(new THREE.TorusGeometry(0.22,0.04,10,24,Math.PI), mkMat(0x111)); grin.position.set(0,-0.08,0.48); grin.rotation.z=Math.PI; troll.add(grin);
    g.add(troll);

    const ambMesh = new THREE.Mesh(new THREE.SphereGeometry(0.45,14,12), new THREE.MeshBasicMaterial({color:0x88dd88}));
    ambMesh.position.set(1.5,0.5,13.5); ambMesh.visible=false; g.add(ambMesh);

    (typeof scene!=='undefined' && scene ? scene : null)?.add(g);
    S.built = {group:g, kind:'hall67', portal, seam, wire, wireGlow, troll, ambMesh};
    return S.built;
  }

  function build67Room(){
    clearSecretBuild();
    const g = new THREE.Group();
    g.name = 'secret67Room';
    // place far away so it doesn't touch normal room/subrooms
    g.position.set(1000, 0, 1000);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(20,20), mkMat(0x101014));
    floor.rotation.x = -Math.PI/2; floor.position.set(10,0,10); g.add(floor);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(20,20), mkMat(0x050507));
    ceil.rotation.x = Math.PI/2; ceil.position.set(10,4,10); g.add(ceil);
    // walls
    const wallMat = mkMat(0x1a1a22);
    const mkWall=(x,y,z,w,h,d)=>{ const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d), wallMat); m.position.set(x,y,z); g.add(m); return m; };
    mkWall(10,2,0,20,4,0.4); mkWall(10,2,20,20,4,0.4); mkWall(0,2,10,0.4,4,20); mkWall(20,2,10,0.4,4,20);

    // big "67" god
    const god = new THREE.Group();
    god.position.set(10,0,7);
    // body/sign
    const canvas=document.createElement('canvas'); canvas.width=512; canvas.height=256;
    const ctx=canvas.getContext('2d');
    ctx.clearRect(0,0,512,256);
    ctx.fillStyle='#0b0b0f'; ctx.fillRect(0,0,512,256);
    ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.font='900 210px Arial Black, Impact, sans-serif';
    ctx.lineWidth=20; ctx.strokeStyle='#ff2f2f'; ctx.shadowColor='#ff2020'; ctx.shadowBlur=25; ctx.strokeText('67',256,145);
    ctx.fillStyle='#f4f4f4'; ctx.shadowBlur=0; ctx.fillText('67',256,145);
    const tex=new THREE.CanvasTexture(canvas); tex.needsUpdate=true;
    const sign=new THREE.Mesh(new THREE.PlaneGeometry(4.5,2.2), new THREE.MeshBasicMaterial({map:tex, transparent:true}));
    sign.position.set(0,2.1,0); god.add(sign);
    // eyes
    for(const sx of [-0.35,0.35]){
      const eye=new THREE.Mesh(new THREE.SphereGeometry(0.16,12,10), mkMat(0xffffff));
      eye.position.set(sx,2.15,0.12); god.add(eye);
      const p=new THREE.Mesh(new THREE.SphereGeometry(0.07,10,8), mkMat(0x111111));
      p.position.set(sx,2.12,0.28); god.add(p);
    }
    // aura
    const aura=new THREE.Mesh(new THREE.RingGeometry(1.1,1.6,40), new THREE.MeshBasicMaterial({color:0xff3333, transparent:true, opacity:0.45, side:THREE.DoubleSide}));
    aura.rotation.x=-Math.PI/2; aura.position.set(0,0.05,0.4); god.add(aura);
    g.add(god);

    function label(text){
      const c=document.createElement('canvas'); c.width=512; c.height=128; const x=c.getContext('2d');
      x.fillStyle='#fff'; x.font='bold 42px Arial'; x.textAlign='center'; x.textBaseline='middle'; x.fillText(text,256,64);
      const t=new THREE.CanvasTexture(c); const s=new THREE.Sprite(new THREE.SpriteMaterial({map:t,transparent:true}));
      s.scale.set(4,1,1); return s;
    }
    const tip=label('...67...'); tip.position.set(10,3.2,7); g.add(tip);

    (typeof scene!=='undefined' && scene ? scene : null)?.add(g);
    S.built = {group:g, kind:'67', god, aura, tip};
    return S.built;
  }

  function buildTrollRoom(){
    clearSecretBuild();
    const g = new THREE.Group();
    g.name = 'secretTrollRoom';
    g.position.set(2000, 0, 2000);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(22,22), mkMat(0x141414));
    floor.rotation.x = -Math.PI/2; floor.position.set(11,0,11); g.add(floor);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(22,22), mkMat(0x060606));
    ceil.rotation.x = Math.PI/2; ceil.position.set(11,4,11); g.add(ceil);
    const wallMat = mkMat(0x242424);
    const mkWall=(x,y,z,w,h,d)=>{ const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d), wallMat); m.position.set(x,y,z); g.add(m); return m; };
    mkWall(11,2,0,22,4,0.4); mkWall(11,2,22,22,4,0.4); mkWall(0,2,11,0.4,4,22); mkWall(22,2,11,0.4,4,22);

    // middle wire
    const wire = new THREE.Mesh(new THREE.BoxGeometry(0.15,3.2,18), new THREE.MeshBasicMaterial({color:0xaaffaa, transparent:true, opacity:0.7}));
    wire.position.set(11,1.6,11); g.add(wire);

    // troll face
    const troll = new THREE.Group(); troll.position.set(11,2.2,5);
    const face = new THREE.Mesh(new THREE.SphereGeometry(1.1,16,12), mkMat(0x6ea58a)); troll.add(face);
    for(const sx of [-0.35,0.35]){ const e=new THREE.Mesh(new THREE.SphereGeometry(0.14,10,8), mkMat(0xffffff)); e.position.set(sx,0.2,0.95); troll.add(e); const p=new THREE.Mesh(new THREE.SphereGeometry(0.06,10,8), mkMat(0x111)); p.position.set(sx,0.18,1.05); troll.add(p);} 
    const grin = new THREE.Mesh(new THREE.TorusGeometry(0.45,0.08,10,24,Math.PI), mkMat(0x111)); grin.position.set(0,-0.15,0.95); grin.rotation.z=Math.PI; troll.add(grin);
    g.add(troll);

    (typeof scene!=='undefined' && scene ? scene : null)?.add(g);
    S.built = {group:g, kind:'troll', wire, troll};
    return S.built;
  }

  function enterSecret(kind){
    // allow chaining from hall67 -> 67 while preserving original return position
    const wasActive = S.active;
    const prevReturn = S.returnPos;
    if(S.active && (S.kind===kind)) return;
    S.active=true; S.kind=kind; S.msgCooldown=0;
    if(!wasActive || !prevReturn){
      S.returnPos = { room:(typeof room!=='undefined'?room:1), x:player.x, y:player.y, yaw:player.yaw, pitch:player.pitch, level:player.level||0, floorH:player.floorH||0 };
    } else {
      S.returnPos = prevReturn;
    }
    removeMarker();

    if(kind==='hall67'){
      buildHall67();
      // enter at start of hallway
      player.x = 1500 + 1.5; player.y = 1500 + 1.5; player.level=0; player.floorH=0;
      S.timer = 0;
      try{ say('A tiny hidden hallway... keep going.', 2.0); }catch{}
    } else if(kind==='67'){
      build67Room();
      player.x = 1000 + 10; player.y = 1000 + 14; player.level=0; player.floorH=0;
      S.timer = 0;
      try{ say('The 67 god watches you.', 2.0); }catch{}
    } else if(kind==='troll'){
      // Legacy fallback (not used now): keep old room if called directly
      buildTrollRoom();
      player.x = 2000 + 11; player.y = 2000 + 17; player.level=0; player.floorH=0;
      S.timer = 20;
      S.troll = { rush:{x:2000+4,y:2000+6,alive:true}, amb:{x:2000+18,y:2000+16,alive:true}, hitCd:0 };
      try{ say('TROLL ROOM: survive and lure them into the wire!', 2.5); }catch{}
    }
    try{ if(typeof hud==='function') hud(); }catch{}
  }

  function leaveSecret(win){
    const ret=S.returnPos;
    clearSecretBuild();
    const kind=S.kind;
    S.active=false; S.kind=null; S.returnPos=null; S.troll=null; S.timer=0;
    if(ret){
      try{ player.x=ret.x; player.y=ret.y; player.yaw=ret.yaw; player.pitch=ret.pitch; player.level=ret.level||0; player.floorH=ret.floorH||0; }catch{}
    }
    if(kind==='67' && win){
      try{ window.Achievements && window.Achievements.unlock && window.Achievements.unlock('secret_67'); }catch{}
      try{ window.BuddyUnlocks && window.BuddyUnlocks.grantUnlock && window.BuddyUnlocks.grantUnlock('sixSeven','67 Buddy','Unlocked by finding the secret 67 room.'); }catch{}
      try{ say('67 accepts you. Buddy unlocked.', 2.5); }catch{}
    }
    if(kind==='troll' && win){
      try{ window.Achievements && window.Achievements.unlock && window.Achievements.unlock('trolios_unlock'); }catch{}
      try{ window.BuddyUnlocks && window.BuddyUnlocks.grantUnlock && window.BuddyUnlocks.grantUnlock('trolios','Trolios Buddy','Unlocked by surviving the troll room.'); }catch{}
      try{ say('You survived the troll room. Trolios unlocked.', 2.5); }catch{}
    }
  }

  function failSecret(reason){
    const kind=S.kind;
    const ret=S.returnPos;
    clearSecretBuild();
    S.active=false; S.kind=null; S.returnPos=null; S.troll=null; S.timer=0;
    if(ret){ try{ player.x=ret.x; player.y=ret.y; player.yaw=ret.yaw; player.pitch=ret.pitch; player.level=ret.level||0; player.floorH=ret.floorH||0; }catch{} }
    if(kind==='67'){
      try{ say("Uhh... what did you die to? I don't know what that is...", 2.2); }catch{}
      try{ if(typeof die==='function' && !dead) die('sixtyseven'); }catch{}
    } else {
      try{ say(reason||'Trolled.',1.5); }catch{}
      try{ if(typeof die==='function' && !dead) die('rush'); }catch{}
    }
  }

  function updateSecret(dt){
    if(!S.active) return;
    S.msgCooldown = Math.max(0, S.msgCooldown-dt);

    if(S.kind==='hall67'){
      // Secret inside the hallway leads to TROLIOS BOSS FIGHT in the NORMAL hallway (not 67 hallway / not custom room)
      if(!S.normalFight && player.x > 1500 + 2.2 && player.y > 1500 + 5.4 && player.y < 1500 + 7.0){
        // leave secret hallway back to normal room, then start fight there
        const ret = S.returnPos;
        clearSecretBuild();
        S.active=false; S.kind=null; S.returnPos=null; S.troll=null; S.timer=0;
        if(ret){
          try{ player.x=ret.x; player.y=ret.y; player.yaw=ret.yaw; player.pitch=ret.pitch; player.level=ret.level||0; player.floorH=ret.floorH||0; }catch{}
        }
        startNormalTrollFight();
        return;
      }

      // End of tiny hallway leads to 67 god room
      if(player.y > 1500 + 14.8){
        enterSecret('67');
        return;
      }
      // keep inside hallway bounds
      player.x = clamp(player.x, 1500+0.45, 1500+2.55);
      player.y = clamp(player.y, 1500+0.45, 1500+15.7);
      return;
    }

    if(S.kind==='67' && S.built && S.built.god){
      // bob god
      S.built.god.position.y = Math.sin((typeof clock!=='undefined'?clock:performance.now()/1000)*2)*0.08;
      if(S.built.aura){ S.built.aura.rotation.z += dt*0.8; S.built.aura.material.opacity = 0.35 + Math.sin((typeof clock!=='undefined'?clock:0)*4)*0.1; }
      // touch god -> death but unlock 67
      const gx=1000+10, gy=1000+7.4;
      if(Math.hypot(player.x-gx, player.y-gy) < 1.2){
        try{ window.Achievements && window.Achievements.unlock && window.Achievements.unlock('secret_67'); }catch{}
        try{ window.BuddyUnlocks && window.BuddyUnlocks.grantUnlock && window.BuddyUnlocks.grantUnlock('sixSeven','67 Buddy','Unlocked by finding the secret 67 room.'); }catch{}
        failSecret();
        return;
      }
      player.x = clamp(player.x, 1000+1.2, 1000+18.8);
      player.y = clamp(player.y, 1000+1.2, 1000+18.8);
      return;
    }

    if(S.kind==='troll' && S.troll && S.built){
      S.timer -= dt;
      const t=S.troll;
      t.hitCd = Math.max(0,t.hitCd-dt);
      const px=player.x, py=player.y;
      // chase player
      function stepEnt(ent,spd){
        if(!ent.alive) return;
        const dx=px-ent.x, dy=py-ent.y; const d=Math.max(0.001,Math.hypot(dx,dy));
        ent.x += (dx/d)*spd*dt; ent.y += (dy/d)*spd*dt;
        // wire in middle at x = 2000+11
        if(Math.abs(ent.x - (2000+11)) < 0.22){ ent.alive=false; try{ say('It hit the wire!',1.0);}catch{} }
        if(ent.alive && Math.hypot(ent.x-px, ent.y-py) < 0.9 && t.hitCd<=0){ t.hitCd=1.0; failSecret('Caught by the troll room.'); }
      }
      stepEnt(t.rush, 4.0);
      stepEnt(t.amb, 4.2);
      // keep player in bounds
      player.x = clamp(player.x, 2000+1.2, 2000+20.8);
      player.y = clamp(player.y, 2000+1.2, 2000+20.8);
      // if both enemies are gone (lured into wire), you win
      if(t.rush.alive===false && t.amb.alive===false){
        leaveSecret(true); return;
      }
      if(S.timer<=0){
        failSecret('Too slow. The troll wins.');
        return;
      }
    }
  }

  function checkRoom67SecretEntry(){
    if(S.active || !isRoom67() || dead || (typeof intro!=='undefined' && intro && intro.on)) return;
    ensureRoom67Marker();
    const p=getRoom67Passage(); if(!p) return;
    if(Math.hypot(player.x - p.x, player.y - p.y) < p.r){
      enterSecret('hall67');
    }
  }

  window.SecretRooms = {
    tick(dt){
      try{ if(isRoom67() && !S.active) ensureRoom67Marker(); else if(!isRoom67()) removeMarker(); }catch{}
      updateNormalFight(dt);
      updateSecret(dt);
      checkRoom67SecretEntry();
    },
    isActive(){ return !!S.active; },
    getKind(){ return S.kind; },
    debugEnter67(){ enterSecret('hall67'); },
  };
  ensureStateGlobals();
})();
