/* The Jurassic Escape — the surface: 25 crossings of jungle (280 ft each,
   7,000 ft total), grass, trees, hide tables, a boundary wall, a centre pole
   that points at the next room, and a compass that points at the next room
   too. Frank is a legless sky dinosaur who hunts every 30–60 seconds: when
   he growls, get under a table or his hand will grab you from above.
   This chapter is copied from The Underneath, then this script replaces the
   room/cave pipeline with the outdoor crossing pipeline. */
(function(){
  'use strict';

  const J = {
    cols: 50,
    rows: 50,
    minX: 2,
    maxX: 48,
    minZ: 2,
    maxZ: 48,
    centerX: 25,
    centerZ: 25,
    spawnX: 25,
    spawnZ: 36,
    treeCount: 28,
    tablesPerRoom: 8,
    franksPerRoom: 3,
    crossings: 25,
    feetPerCrossing: 280,
    totalFeet: 7000,
    // Frank hunts every 30–60 seconds; his growl is your warning.
    attackMin: 30,
    attackMax: 60,
    growlDur: 4.2,
    strikeDur: 0.95,
    leaveDur: 1.6,
    // The arena is 50 world units across and represents one 280 ft crossing.
    feetPerUnit: 5.6
  };
  const CX = J.centerX, CZ = J.centerZ;

  // 0 = N, 1 = E, 2 = S, 3 = W.
  const DIRS = [
    {key:'N', bearing:0},
    {key:'E', bearing:90},
    {key:'S', bearing:180},
    {key:'W', bearing:270}
  ];

  let jActive = true;
  let jBuilt = false;
  let jColliders = [];
  let jBlockers = [];
  let jSun = null, jHemi = null;
  let jGrassTex = null;
  let jMats = null, jGeo = null;
  let jCross = 1;          // current crossing, 1..25
  let jExit = 0;           // direction of the gate to the next crossing
  let jPrevExit = -1;      // direction we travelled to get here
  let jDone = false;
  let jPole = null;
  let jGate = null;
  let jFranks = [];
  let jTables = [];
  let jTreeCount = 0;
  let jHudTick = 0;
  let jAttack = {state:'cooldown', t:45, frank:null, from:null, hit:false, done:false};
  let jPickup = null;
  let jCaught = false, jCaughtT = 0, jCaughtBy = '';
  let jGrowlNodes = null;
  let jOverlayReady = false;

  /* The blind giant: appears at one of crossings 7–9, chases the player every
     crossing, and trips at crossing 15 where it is left behind. Frank is
     paused while the giant is chasing. */
  const GIANT = {
    firstCross: 7,
    lastStartCross: 9,
    tripCross: 15,
    speed: 4.15,
    catchDist: 1.75,
    grace: 1.15,
    spawnGrace: 2.0,
    spawnOff: 3.0,
    bodyRadius: 0.95,
    stepInterval: 0.52,
    tripMin: 3.2,
    tripMax: 5.2,
    tripFall: 0.55,
    tripImpact: 0.3,
    caughtHold: 2.6,
    scale: 1.55,
    lieLift: 1.12
  };
  let jGiant = {
    spawnCross: 0,
    state: 'idle',          // idle | chase | tripped | done
    cross: 0,
    x: 0, z: 0, yaw: 0,
    grace: 0, tripT: 0, tripArmed: false,
    walkT: 0, stepT: 0,
    tripAnim: 0, tripImpacted: false, tripSide: 1, trippedAt: 0,
    restorePending: false, pendingPlace: false,
    justSpawned: false, justFinished: false, shakeOwned: false,
    group: null, tilt: null, legN: null, legS: null,
    eyeGlowMat: null, headMat: null, auraMat: null, ringMat: null,
    aura: null, ring: null
  };

  function jInitLights(){
    if(!jSun){
      jSun = new THREE.DirectionalLight(0xfff1c9, 1.0);
      jSun.position.set(-38, 72, -28);
      scene.add(jSun);
    }
    if(!jHemi){
      jHemi = new THREE.HemisphereLight(0xcfe9ff, 0x2e4b23, 0.95);
      scene.add(jHemi);
    }
  }

  function jInitAssets(){
    if(jGrassTex) return;
    jGrassTex = makeTex(256, (x,n)=>{
      x.fillStyle = '#4c7f35';
      x.fillRect(0,0,n,n);
      const grass = ['#5d9842','#43742e','#6aa84d','#3b6828','#7bb55b'];
      for(let i=0;i<1800;i++){
        x.globalAlpha = 0.22 + Math.random()*0.5;
        x.fillStyle = grass[(Math.random()*grass.length)|0];
        x.fillRect(Math.random()*n, Math.random()*n, 1+Math.random()*2, 2+Math.random()*4);
      }
      x.globalAlpha = 1;
      for(let i=0;i<70;i++){
        x.fillStyle = 'rgba(0,0,0,' + (0.03+Math.random()*0.05) + ')';
        x.beginPath();
        x.arc(Math.random()*n, Math.random()*n, 4+Math.random()*18, 0, 7);
        x.fill();
      }
    });
    jGrassTex.wrapS = jGrassTex.wrapT = THREE.RepeatWrapping;
    jGrassTex.repeat.set(28,28);

    jMats = {
      trunk: new THREE.MeshLambertMaterial({color:0x5a3b22}),
      trunkDark: new THREE.MeshLambertMaterial({color:0x3f2a18}),
      leaf: [0x2f7d32,0x3f9a3a,0x246b2b,0x4c9a3a].map(c=>new THREE.MeshLambertMaterial({color:c})),
      fern: new THREE.MeshLambertMaterial({color:0x3f8f3a}),
      rock: new THREE.MeshLambertMaterial({color:0x6f6f66}),
      rockDark: new THREE.MeshLambertMaterial({color:0x4c4c45}),
      stone: new THREE.MeshLambertMaterial({color:0x6a6a63}),
      stoneDark: new THREE.MeshLambertMaterial({color:0x4b4b45}),
      hedge: new THREE.MeshLambertMaterial({color:0x24552a}),
      hedgeLight: new THREE.MeshLambertMaterial({color:0x2f6b33}),
      dirt: new THREE.MeshLambertMaterial({color:0x6b5132}),
      concrete: new THREE.MeshLambertMaterial({color:0x77756d}),
      metal: new THREE.MeshLambertMaterial({color:0x4b5258}),
      wood: new THREE.MeshLambertMaterial({color:0x6b4a2b}),
      woodDark: new THREE.MeshLambertMaterial({color:0x4a321c}),
      arrow: new THREE.MeshBasicMaterial({color:0xb6f26a}),
      arrowGlow: new THREE.MeshBasicMaterial({color:0xd8ff9a, transparent:true, opacity:.5, depthWrite:false}),
      gateGlow: new THREE.MeshBasicMaterial({color:0x9be05a, transparent:true, opacity:.5, depthWrite:false, side:THREE.DoubleSide}),
      dino: new THREE.MeshLambertMaterial({color:0x2f5a33}),
      dinoDark: new THREE.MeshLambertMaterial({color:0x24462a}),
      dinoBelly: new THREE.MeshLambertMaterial({color:0x4d7a45}),
      claw: new THREE.MeshLambertMaterial({color:0xe9e2c2}),
      dinoEye: new THREE.MeshBasicMaterial({color:0xffdf6b}),
      tableTop: new THREE.MeshLambertMaterial({color:0x9c6b3a}),
      tableCloth: new THREE.MeshLambertMaterial({color:0xd9b97c}),
      tableLeg: new THREE.MeshLambertMaterial({color:0x4a321c})
    };
    jGeo = {
      trunk: new THREE.CylinderGeometry(0.22,0.34,3.2,7),
      leaf: new THREE.ConeGeometry(1.45,2.7,7),
      leaf2: new THREE.ConeGeometry(1.15,2.2,7),
      fern: new THREE.ConeGeometry(0.45,0.9,5),
      rock: new THREE.DodecahedronGeometry(0.55,0),
      bush: new THREE.SphereGeometry(0.7,8,6)
    };
  }

  /* ------------------------------------------------------------- directions */
  function jHash(i){
    let h = Math.imul(i + 17, 2654435761) >>> 0;
    h ^= h >>> 13;
    h = Math.imul(h, 2246822519) >>> 0;
    return (h ^ (h >>> 16)) >>> 0;
  }
  function jExitFor(cross, prev){
    let d = jHash(cross) % 4;
    if(prev >= 0){
      const back = (prev + 2) % 4;
      let guard = 0;
      while((d === prev || d === back) && guard++ < 8) d = (d + 1 + (jHash(cross + guard) % 3)) % 4;
      if(d === prev || d === back) d = (prev + 1) % 4;
    }
    return d;
  }
  function jGatePoint(dir){
    if(dir === 0) return {x:CX, z:J.minZ};
    if(dir === 1) return {x:J.maxX, z:CZ};
    if(dir === 2) return {x:CX, z:J.maxZ};
    return {x:J.minX, z:CZ};
  }
  function jEntrySide(){
    return jPrevExit >= 0 ? (jPrevExit + 2) % 4 : 2; // first crossing enters from the south
  }
  function jEntrySpawn(){
    const side = jEntrySide();
    if(side === 0) return {x:CX, z:J.minZ + 5, yaw:Math.PI/2};
    if(side === 1) return {x:J.maxX - 5, z:CZ, yaw:Math.PI};
    if(side === 2){
      // The first crossing's stairwell sits on the south wall, so keep the
      // retry spawn in front of it instead of inside its blocker.
      if(jCross === 1) return {x:J.spawnX, z:J.spawnZ, yaw:-Math.PI/2};
      return {x:CX, z:J.maxZ - 5, yaw:-Math.PI/2};
    }
    return {x:J.minX + 5, z:CZ, yaw:0};
  }

  function jSignTexture(title, sub, arrow){
    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const x = c.getContext('2d');
    x.fillStyle = '#1b2f1b'; x.fillRect(0,0,c.width,c.height);
    x.strokeStyle = '#b6f26a'; x.lineWidth = 10; x.strokeRect(8,8,c.width-16,c.height-16);
    x.fillStyle = '#d8ff9a'; x.textAlign = 'center';
    x.font = 'bold 66px Arial';
    x.fillText(title, c.width/2, 108);
    if(sub){
      x.fillStyle = '#a8c99b'; x.font = 'bold 38px Arial';
      x.fillText(sub, c.width/2, 170);
    }
    if(arrow){
      x.fillStyle = '#b6f26a';
      x.beginPath();
      x.moveTo(236, 214); x.lineTo(276, 214); x.lineTo(276, 196); x.lineTo(310, 222);
      x.lineTo(276, 248); x.lineTo(276, 230); x.lineTo(236, 230); x.closePath();
      x.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    return t;
  }
  function jLabelSprite(text, sub, color){
    const c = document.createElement('canvas');
    c.width = 512; c.height = 160;
    const x = c.getContext('2d');
    x.clearRect(0,0,c.width,c.height);
    x.textAlign = 'center';
    x.fillStyle = color || '#d8ff9a';
    x.font = 'bold 76px Arial';
    x.fillText(text, c.width/2, 86);
    if(sub){
      x.fillStyle = 'rgba(220,240,205,.8)';
      x.font = 'bold 34px Arial';
      x.fillText(sub, c.width/2, 132);
    }
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    const m = new THREE.SpriteMaterial({map:t, transparent:true, depthWrite:false});
    const s = new THREE.Sprite(m);
    s.scale.set(2.8, 0.9, 1);
    return s;
  }

  /* ---------------------------------------------------------------- geometry */
  function jTree(x,z,s,rot){
    const g = new THREE.Group();
    g.position.set(x,0,z);
    g.rotation.y = rot || 0;
    g.scale.setScalar(s);

    const trunk = new THREE.Mesh(jGeo.trunk, Math.random()<0.35 ? jMats.trunkDark : jMats.trunk);
    trunk.position.y = 1.6;
    g.add(trunk);

    for(let i=0;i<3;i++){
      const leaf = new THREE.Mesh(i===0 ? jGeo.leaf : jGeo.leaf2, jMats.leaf[(i + ((Math.random()*4)|0)) % jMats.leaf.length]);
      leaf.position.y = 3.45 + i*0.68;
      leaf.scale.setScalar(1 - i*0.11);
      leaf.rotation.y = Math.random()*Math.PI;
      g.add(leaf);
    }

    world.add(g);
    jColliders.push({x, z, r: 0.34*s});
  }

  function jFern(x,z,s){
    const g = new THREE.Group();
    g.position.set(x,0,z);
    g.scale.setScalar(s);
    for(let i=0;i<4;i++){
      const f = new THREE.Mesh(jGeo.fern, jMats.fern);
      const a = i*Math.PI/2 + Math.random()*0.4;
      f.position.set(Math.cos(a)*0.16, 0.32, Math.sin(a)*0.16);
      f.rotation.z = Math.cos(a)*0.38;
      f.rotation.x = Math.sin(a)*0.38;
      g.add(f);
    }
    world.add(g);
  }

  function jRock(x,z,s){
    const m = new THREE.Mesh(jGeo.rock, Math.random()<0.4 ? jMats.rockDark : jMats.rock);
    m.position.set(x, 0.18*s, z);
    m.scale.set(s, s*0.55, s);
    m.rotation.set(Math.random()*2, Math.random()*2, Math.random()*2);
    world.add(m);
  }

  function jBoundaryWall(){
    const h = 4.6, seg = (J.maxX - J.minX) / 23;
    for(let x=J.minX; x<=J.maxX; x+=seg){
      for(const z of [J.minZ, J.maxZ]){
        box(jMats.stone, x, 1.15, z, seg+0.15, 2.3, 1.45);
        box(jMats.hedge, x, 3.15, z, seg+0.2, 2.1, 1.55);
        if(Math.random()<0.55){
          const lump = new THREE.Mesh(jGeo.bush, Math.random()<0.5 ? jMats.hedge : jMats.hedgeLight);
          lump.position.set(x + (Math.random()-0.5)*2.4, 4.15 + Math.random()*0.4, z);
          lump.scale.set(1.3+Math.random()*0.8, 0.9+Math.random()*0.6, 1.3+Math.random()*0.8);
          world.add(lump);
        }
      }
    }
    for(let z=J.minZ; z<=J.maxZ; z+=seg){
      for(const x of [J.minX, J.maxX]){
        box(jMats.stone, x, 1.15, z, 1.45, 2.3, seg+0.15);
        box(jMats.hedge, x, 3.15, z, 1.55, 2.1, seg+0.2);
        if(Math.random()<0.55){
          const lump = new THREE.Mesh(jGeo.bush, Math.random()<0.5 ? jMats.hedge : jMats.hedgeLight);
          lump.position.set(x, 4.15 + Math.random()*0.4, z + (Math.random()-0.5)*2.4);
          lump.scale.set(1.3+Math.random()*0.8, 0.9+Math.random()*0.6, 1.3+Math.random()*0.8);
          world.add(lump);
        }
      }
    }
    // Big corner posts make the boundary read as a deliberate wall.
    for(const [x,z] of [[J.minX,J.minZ],[J.minX,J.maxZ],[J.maxX,J.minZ],[J.maxX,J.maxZ]]){
      box(jMats.stoneDark, x, 2.4, z, 2.4, 4.8, 2.4);
      const cap = new THREE.Mesh(jGeo.bush, jMats.hedge);
      cap.position.set(x, 5.0, z);
      cap.scale.set(2.1,1.1,2.1);
      world.add(cap);
    }
  }

  function jBuildGate(dir){
    const p = jGatePoint(dir);
    const horizontal = (dir === 0 || dir === 2); // gate on the north/south wall
    const w = horizontal ? 7.2 : 1.0;
    const d = horizontal ? 1.0 : 7.2;
    const frameW = horizontal ? 9.2 : 1.6;
    const frameD = horizontal ? 1.6 : 9.2;

    // Two stone pillars and a lintel around a dark opening.
    const ox = horizontal ? 4.9 : 0;
    const oz = horizontal ? 0 : 4.9;
    for(const s of [-1,1]){
      box(jMats.stoneDark, p.x + ox*s, 2.6, p.z + oz*s, frameW, 5.2, frameD);
    }
    box(jMats.stone, p.x, 5.5, p.z, frameW, 0.8, frameD);
    const cap = new THREE.Mesh(jGeo.bush, jMats.hedgeLight);
    cap.position.set(p.x, 6.1, p.z);
    cap.scale.set(horizontal?2.6:1.2, 0.9, horizontal?1.2:2.6);
    world.add(cap);

    // The threshold itself: a dark gap with a green shimmer.
    box(M.black, p.x, 2.0, p.z, w, 4.0, d);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(horizontal?6.0:0.9, 3.5), jMats.gateGlow);
    glow.position.set(p.x, 2.0, p.z);
    if(horizontal){
      glow.rotation.y = 0;
      glow.position.z += (dir === 0 ? 0.08 : -0.08);
    }else{
      glow.rotation.y = Math.PI/2;
      glow.position.x += (dir === 1 ? -0.08 : 0.08);
    }
    world.add(glow);

    // Sign over the gate.
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8, 1.35),
      new THREE.MeshBasicMaterial({map:jSignTexture('NEXT ROOM', (jCross < J.crossings ? '280 FT' : 'THE OUTSIDE'), true), fog:false, side:THREE.DoubleSide})
    );
    sign.position.set(p.x, 4.75, p.z);
    if(horizontal){
      sign.rotation.y = dir === 0 ? 0 : Math.PI;
      sign.position.z += dir === 0 ? 0.86 : -0.86;
    }else{
      sign.rotation.y = dir === 1 ? -Math.PI/2 : Math.PI/2;
      sign.position.x += dir === 1 ? -0.86 : 0.86;
    }
    world.add(sign);

    // Small lamps on the pillars.
    for(const s of [-1,1]){
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.18,8,6), jMats.arrowGlow);
      lamp.position.set(p.x + ox*s, 4.2, p.z + oz*s);
      world.add(lamp);
    }

    jGate = {x:p.x, z:p.z, dir:dir};
    jBlockers.push({x0:p.x - (horizontal?4.4:1.2), x1:p.x + (horizontal?4.4:1.2), z0:p.z - (horizontal?1.2:4.4), z1:p.z + (horizontal?1.2:4.4)});
  }

  function jTrail(x0,z0,x1,z1,width){
    const dx = x1-x0, dz = z1-z0;
    const len = Math.hypot(dx,dz);
    if(len < 0.01) return;
    const m = new THREE.Mesh(new THREE.BoxGeometry(width, 0.02, len), jMats.dirt);
    m.position.set((x0+x1)/2, 0.012, (z0+z1)/2);
    m.rotation.y = Math.atan2(dx, dz);
    world.add(m);
  }

  function jStairwellHead(){
    const x = J.spawnX, z = J.maxZ - 4;
    box(jMats.concrete, x, 0.06, z, 9, 0.12, 8);
    box(jMats.stoneDark, x, 0.08, z, 3.6, 0.1, 3.6);
    box(jMats.concrete, x-3.4, 0.65, z, 0.5, 1.3, 6.6);
    box(jMats.concrete, x+3.4, 0.65, z, 0.5, 1.3, 6.6);
    box(jMats.concrete, x, 0.65, z+3.0, 7.3, 1.3, 0.5);
    box(jMats.metal, x, 0.12, z, 3.2, 0.08, 3.2);
    for(let i=0;i<5;i++){
      box(jMats.concrete, x, 0.03 - i*0.12, z+1.35-i*0.42, 2.6, 0.12, 0.45);
    }
    for(const dx of [-1.9,1.9]){
      box(jMats.metal, x+dx, 0.95, z-0.1, 0.08, 1.5, 0.08);
      box(jMats.metal, x+dx, 1.7, z-0.1, 0.08, 0.08, 3.2);
    }
    box(jMats.concrete, x, 2.4, z+3.55, 7.6, 4.8, 0.5);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.8,1.4), new THREE.MeshBasicMaterial({map:jSignTexture('STAIRWELL','SURFACE EXIT'), fog:false}));
    sign.position.set(x, 2.8, z+3.28);
    sign.rotation.y = Math.PI;
    world.add(sign);
    jBlockers.push({x0:x-4.2, x1:x+4.2, z0:z-2.8, z1:z+4.0});
  }

  /* ------------------------------------------------------- the centre pole */
  function jBuildPole(){
    const p = jGatePoint(jExit);
    const dx = p.x - CX, dz = p.z - CZ;
    const len = Math.hypot(dx, dz) || 1;
    const ux = dx/len, uz = dz/len;
    const angle = Math.atan2(-dz, dx); // local +X -> direction of the gate

    const g = new THREE.Group();
    g.position.set(CX, 0, CZ);
    world.add(g);

    // Base and tall pole.
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.85,1.05,0.5,10), jMats.stoneDark);
    base.position.y = 0.25;
    g.add(base);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16,0.22,7.2,8), jMats.wood);
    pole.position.y = 3.7;
    g.add(pole);
    const poleBand = new THREE.Mesh(new THREE.CylinderGeometry(0.2,0.2,0.22,8), jMats.metal);
    poleBand.position.y = 6.5;
    g.add(poleBand);

    // 3D arrow at the top, pointing at the next room's gate.
    const arrow = new THREE.Group();
    arrow.position.y = 6.9;
    arrow.rotation.y = angle;
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 0.34), jMats.arrow);
    shaft.position.x = 0.55;
    arrow.add(shaft);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.1, 4), jMats.arrow);
    head.rotation.z = -Math.PI/2;
    head.position.x = 2.05;
    arrow.add(head);
    g.add(arrow);

    // Glow behind the arrow.
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.62, 10, 8), jMats.arrowGlow);
    glow.position.y = 6.9;
    g.add(glow);

    // Billboard sign that always faces the player.
    const label = jLabelSprite('NEXT ROOM', '280 FT · ' + DIRS[jExit].key, '#d8ff9a');
    label.position.set(CX, 8.15, CZ);
    world.add(label);

    // Flat arrow on the ground at the pole's foot.
    const gArrow = new THREE.Group();
    gArrow.position.set(CX, 0.06, CZ);
    gArrow.rotation.y = angle;
    const gShaft = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.04, 0.7), jMats.arrow);
    gShaft.position.x = 2.1;
    gArrow.add(gShaft);
    const gHead = new THREE.Mesh(new THREE.ConeGeometry(0.95, 2.0, 3), jMats.arrow);
    gHead.rotation.z = -Math.PI/2;
    gHead.position.x = 5.0;
    gArrow.add(gHead);
    world.add(gArrow);

    // Dirt path from the pole toward the gate.
    const trailEnd = Math.max(4, len - 4);
    jTrail(CX, CZ, CX + ux*trailEnd, CZ + uz*trailEnd, 2.6);

    jColliders.push({x:CX, z:CZ, r:1.1});
    jPole = {x:CX, z:CZ, dir:jExit, angle:angle};
  }

  /* --------------------------------------------------------------- tables */
  function jTable(x, z, rot){
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rot || 0;

    const top = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.16, 1.9), jMats.tableTop);
    top.position.y = 1.62;
    g.add(top);
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.03, 2.0), jMats.tableCloth);
    cloth.position.y = 1.715;
    g.add(cloth);
    for(const sx of [-1, 1]) for(const sz of [-1, 1]){
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.56, 0.16), jMats.tableLeg);
      leg.position.set(sx*1.22, 0.78, sz*0.72);
      g.add(leg);
    }
    const brace = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.1, 0.12), jMats.tableLeg);
    brace.position.y = 0.52;
    g.add(brace);

    world.add(g);
    jTables.push({x, z, rot: rot || 0, group: g, topY: 1.73});
  }

  function jNearestTable(maxD){
    let best = null, bd = maxD;
    for(const t of jTables){
      const d = Math.hypot(t.x - player.x, t.z - player.y);
      if(d < bd){ bd = d; best = t; }
    }
    return best;
  }

  function jHideUnderTable(t){
    if(!t) return;
    hideYaw = player.yaw;
    hidePitch = player.pitch;
    hideLookYaw = 0;
    hideLookPitch = 0;
    // The base hidden object uses x/y for the floor position.
    hidden = {x: t.x, y: t.z, level: 0, frontYaw: player.yaw, camYaw: player.yaw, __jTable: true, table: t};
    player.x = t.x;
    player.y = t.z;
    if(typeof clickSnd === 'function') clickSnd(true);
    say('Hidden under the table. Stay put until Frank leaves — press E or move to come out.', 2.4);
    try{ if(document.exitPointerLock && document.pointerLockElement) document.exitPointerLock(); }catch(e){}
  }

  function jLeaveTable(){
    stepOutOfCloset('You slip out from under the table.');
  }

  /* ------------------------------------------------------- crucifix pickup */
  function jBuildPickup(x, z){
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.86, 0.34, 10), jMats.stone);
    base.position.y = 0.17;
    g.add(base);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.14, 0.68), jMats.stoneDark);
    slab.position.y = 0.41;
    g.add(slab);
    const cross = makeWorldCross(1.6);
    cross.position.set(0, 1.28, 0);
    cross.rotation.y = 0.35;
    g.add(cross);
    const glow = new THREE.Mesh(
      new THREE.CircleGeometry(1.15, 24),
      new THREE.MeshBasicMaterial({color:0xffdd66, transparent:true, opacity:0.35, side:THREE.DoubleSide, depthWrite:false, blending:THREE.AdditiveBlending, fog:false})
    );
    glow.rotation.x = -Math.PI/2;
    glow.position.y = 0.03;
    g.add(glow);
    const label = jLabelSprite('CRUCIFIX', 'E — TAKE IT', '#ffe58a');
    label.position.set(0, 2.65, 0);
    g.add(label);
    world.add(g);
    jColliders.push({x, z, r:0.72});
    return {x, z, group:g, cross, glow, label, taken:false};
  }

  function jTickPickup(dt){
    if(!jPickup || jPickup.taken || !jPickup.group.visible) return;
    const t = clock;
    jPickup.cross.rotation.y = t * 0.9;
    jPickup.cross.position.y = 1.28 + Math.sin(t * 2.2) * 0.07;
    jPickup.glow.material.opacity = 0.26 + 0.14 * Math.sin(t * 3.1);
    jPickup.label.position.y = 2.65 + Math.sin(t * 1.8) * 0.06;
  }

  /* ---------------------------------------------------------- Frank (dino) */
  // Frank has no legs: a hovering body, tail, neck, head, and long grabbing
  // arms with clawed hands that reach down from the sky.
  function jFrank(x, z, s, rot){
    const baseY = rand(11.5, 15.5);
    const g = new THREE.Group();
    g.position.set(x, baseY, z);
    g.rotation.y = rot || 0;
    g.scale.setScalar(s);

    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), jMats.dino);
    body.scale.set(2.2, 1.05, 1.05);
    body.position.y = 2.4;
    g.add(body);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), jMats.dinoBelly);
    belly.scale.set(1.6, .62, .82);
    belly.position.set(-0.2, 2.0, 0);
    g.add(belly);

    // Neck and head.
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.52, 3.4, 8), jMats.dino);
    neck.position.set(1.5, 4.1, 0);
    neck.rotation.z = -0.5;
    g.add(neck);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.56, 10, 8), jMats.dino);
    head.position.set(2.5, 5.7, 0);
    head.scale.set(1.25, .9, .95);
    g.add(head);
    for(const side of [-1, 1]){
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), jMats.dinoEye);
      eye.position.set(2.86, 5.86, side*0.3);
      g.add(eye);
    }
    // Mouth: a dark slot with little white teeth so he reads as dangerous.
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.62), jMats.tableLeg);
    mouth.position.set(2.86, 5.5, 0);
    g.add(mouth);
    for(let i = -2; i <= 2; i++){
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 5), jMats.claw);
      tooth.position.set(2.95, 5.42, i*0.12);
      tooth.rotation.x = Math.PI;
      g.add(tooth);
    }

    // Tail.
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.62, 3.4, 8), jMats.dinoDark);
    tail.rotation.z = Math.PI/2 - 0.22;
    tail.position.set(-3.0, 2.5, 0);
    g.add(tail);

    // Long grabbing arms (no legs at all).
    function jArm(side, len){
      const pivot = new THREE.Group();
      pivot.position.set(1.25, 1.5, side*0.46);
      pivot.rotation.x = side*0.2;
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 1.9, 7), jMats.dino);
      upper.position.y = -0.95;
      pivot.add(upper);
      const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), jMats.dinoDark);
      elbow.position.y = -1.9;
      pivot.add(elbow);
      const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 1.7, 7), jMats.dinoDark);
      fore.position.y = -2.75;
      pivot.add(fore);
      const hand = new THREE.Group();
      hand.position.y = -3.6;
      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), jMats.dino);
      palm.scale.set(1, .72, 1.05);
      hand.add(palm);
      for(const [fx, fz] of [[0.05, -0.3], [0.05, 0.3], [-0.28, -0.12], [-0.28, 0.12], [0.3, 0]]){
        const claw = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.66, 5), jMats.claw);
        claw.position.set(fx, -0.52, fz);
        claw.rotation.x = Math.PI;
        claw.rotation.z = fx < 0 ? 0.35 : -0.12;
        hand.add(claw);
      }
      pivot.add(hand);
      pivot.scale.y = len;
      g.add(pivot);
      return pivot;
    }
    const arm = jArm(1, 0.9);
    const arm2 = jArm(-1, 0.72);

    world.add(g);

    const label = jLabelSprite('FRANK', '', '#ffc6a8');
    label.scale.set(2.4, 0.78, 1);
    label.position.set(x, baseY + 5.8*s, z);
    world.add(label);

    jFranks.push({group: g, label, arm, arm2, baseX: x, baseZ: z, baseY: baseY, phase: rand(0, 6.28), s, rot: rot || 0});
  }

  /* ------------------------------------------------------- Frank attacks */
  function jFrankMul(mode){ return mode < 0 ? .55 : (mode > 0 ? 1.8 : 1); }
  function jRollAttackCycle(){
    const m = (window.TNEMods && TNEMods.get().frankMode) || 0;
    const f = jFrankMul(m);
    return rand(J.attackMin * f, J.attackMax * f);
  }
  function jResetAttack(){
    jAttack.frank = null;
    jAttack.state = 'cooldown';
    jAttack.t = jRollAttackCycle();
    jAttack.from = null;
    jAttack.hit = false;
    jAttack.done = false;
    jAttack.cycle = 0;
    jGrowlStop();
    document.body.classList.remove('frankWarn');
  }

  function jGrowlStop(){
    if(jGrowlNodes){
      const n = jGrowlNodes;
      jGrowlNodes = null;
      try{ n.osc.stop(); }catch(e){}
      try{ n.trem.stop(); }catch(e){}
      try{ n.out.disconnect(); }catch(e){}
    }
  }

  function jGrowlPlay(dur){
    try{
      if(AC.state === 'suspended') AC.resume();
      jGrowlStop();
      const now = AC.currentTime, d = Math.max(1, +dur || 4);
      const out = AC.createGain();
      out.gain.setValueAtTime(.0001, now);
      out.gain.exponentialRampToValueAtTime(.34, now + .35);
      out.gain.setValueAtTime(.34, now + d * .55);
      out.gain.exponentialRampToValueAtTime(.0001, now + d);
      out.connect(masterGain);

      const osc = AC.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(68, now);
      osc.frequency.linearRampToValueAtTime(44, now + d * .5);
      osc.frequency.linearRampToValueAtTime(58, now + d);
      const lp = AC.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(420, now);
      lp.frequency.linearRampToValueAtTime(240, now + d);
      lp.Q.value = 5;
      osc.connect(lp);
      lp.connect(out);

      // Growl tremolo: fast flutter that slows as the growl falls.
      const trem = AC.createOscillator();
      trem.type = 'sine';
      trem.frequency.setValueAtTime(17, now);
      trem.frequency.linearRampToValueAtTime(7, now + d);
      const tg = AC.createGain();
      tg.gain.value = .14;
      trem.connect(tg);
      tg.connect(out.gain);

      osc.start(now); osc.stop(now + d + .05);
      trem.start(now); trem.stop(now + d + .05);
      jGrowlNodes = {osc, trem, out};
    }catch(e){}
  }

  function jEnsureOverlay(){
    if(jOverlayReady) return;
    jOverlayReady = true;
    if(!document.getElementById('jCaught')){
      const d = document.createElement('div');
      d.id = 'jCaught';
      d.setAttribute('aria-hidden', 'true');
      d.innerHTML = '<div class="jcCard"><div class="jcTitle">FRANK GOT YOU</div>' +
        '<div class="jcText">He reached down from the sky and grabbed you with his hand. ' +
        'When you hear his growl, hide under a table and stay still until he leaves.</div></div>';
      document.body.appendChild(d);
    }
  }

  function jSetCaughtOverlay(title, text){
    jEnsureOverlay();
    const ov = document.getElementById('jCaught');
    if(!ov) return;
    const t = ov.querySelector('.jcTitle');
    const x = ov.querySelector('.jcText');
    if(t) t.textContent = title;
    if(x) x.textContent = text;
    ov.style.display = 'flex';
  }

  function jGrabbed(){
    if(jCaught || jDone) return;
    jCaught = true;
    jCaughtT = 0;
    jCaughtBy = 'frank';
    jGrowlStop();
    hidden = null;
    moving = false;
    try{ stepSnd(false); }catch(e){}
    // Bite/thud sting.
    try{
      if(AC.state === 'suspended') AC.resume();
      const now = AC.currentTime, o = AC.createOscillator(), gg = AC.createGain();
      o.type = 'square';
      o.frequency.setValueAtTime(170, now);
      o.frequency.exponentialRampToValueAtTime(36, now + .38);
      gg.gain.setValueAtTime(.27, now);
      gg.gain.exponentialRampToValueAtTime(.0001, now + .5);
      o.connect(gg); gg.connect(masterGain);
      o.start(now); o.stop(now + .55);
    }catch(e){}
    jSetCaughtOverlay('FRANK GOT YOU',
      'He reached down from the sky and grabbed you with his hand. ' +
      'When you hear his growl, hide under a table and stay still until he leaves.');
    document.body.classList.remove('frankWarn');
    say('Frank grabbed you from the sky!', 2.2);
  }

  function jGrabbedByGiant(){
    if(jCaught || jDone) return;
    jCaught = true;
    jCaughtT = 0;
    jCaughtBy = 'giant';
    hidden = null;
    moving = false;
    try{ stepSnd(false); }catch(e){}
    jGiantCatchSound();
    jSetCaughtOverlay('THE BLIND GIANT GOT YOU',
      'It barrelled into you in the dark. You scramble back to the start of the crossing — ' +
      'it is still behind you. Sprint with Shift to stay ahead of it.');
    document.body.classList.remove('frankWarn');
    say('The blind giant caught you!', 2.2);
  }

  function jTickCaught(dt){
    jCaughtT += dt;
    if(jCaughtT < GIANT.caughtHold) return;
    const by = jCaughtBy || 'frank';
    jCaught = false;
    jCaughtT = 0;
    jCaughtBy = '';
    const ov = document.getElementById('jCaught');
    if(ov) ov.style.display = 'none';
    const spawn = jEntrySpawn();
    player.x = spawn.x;
    player.y = spawn.z;
    player.yaw = spawn.yaw;
    player.pitch = 0;
    player.level = 0;
    player.floorH = 0;
    player.vy = 0;
    trail = [{x:player.x, y:player.y, level:0, t:clock}];
    lpx = player.x; lpy = player.y;
    hidden = null;
    if(by === 'giant'){
      if(jGiant.state === 'chase'){
        jGiantPlaceAtEntry(GIANT.grace + 0.35);
        if(jCross === GIANT.tripCross){
          jGiantArmTripIfNeeded();
          if(jGiant.tripArmed) jGiant.tripT = Math.max(jGiant.tripT, rand(2.8, 4.2));
        }
      }
      say('The blind giant threw you back to the start of the crossing. Keep running — it is still coming!', 4.5);
    }else{
      jResetAttack();
      say('Frank flung you back to the edge of the crossing. When you hear him growl, hide under a table.', 4.5);
    }
    hud();
  }

  function jFrankStatus(){
    if(jCaught) return jCaughtBy === 'giant' ? 'THE BLIND GIANT GOT YOU' : 'FRANK GOT YOU';
    if(jGiant.state === 'chase') return 'BLIND GIANT CHASING — RUN!';
    if(jGiant.state === 'tripped' && jCross <= GIANT.tripCross) return 'THE BLIND GIANT TRIPPED!';
    if(jGiantPausesFrank()) return 'Frank is quiet';
    if(jAttack.state === 'cooldown') return 'Frank in ' + Math.max(1, Math.ceil(jAttack.t)) + 's';
    if(jAttack.state === 'growl') return 'FRANK GROWLING — HIDE UNDER A TABLE!';
    if(jAttack.state === 'strike') return 'FRANK IS GRABBING!';
    return 'Frank is leaving';
  }

  function jStartGrowl(){
    let best = null, bd = Infinity;
    for(const f of jFranks){
      if(f.banished) continue;
      const d = Math.hypot(f.group.position.x - player.x, f.group.position.z - player.y);
      if(d < bd){ bd = d; best = f; }
    }
    if(!best){
      if(!jFranks.length){
        jFrank(player.x + rand(-10, 10), player.y + rand(-10, 10), 1.0, rand(0, 6.28));
        best = jFranks[jFranks.length - 1];
      }else{
        const alive = jFranks.filter(f=>!f.banished);
        if(!alive.length){ jResetAttack(); return; }
        best = alive[0];
      }
    }
    jAttack.frank = best;
    jAttack.state = 'growl';
    jAttack.t = J.growlDur;
    // Arrival-to-arrival spacing is 30–60 s: the cooldown after he leaves is
    // the remainder of this cycle once growl, strike and leave are subtracted.
    jAttack.cycle = jRollAttackCycle();
    jAttack.from = {x: best.group.position.x, y: best.group.position.y, z: best.group.position.z};
    jAttack.hit = false;
    jAttack.done = false;
    jGrowlPlay(J.growlDur);
    document.body.classList.add('frankWarn');
    say('You hear Frank growl from the sky — HIDE UNDER A TABLE!', J.growlDur);
  }

  function jCarryAttack(){
    const A = jAttack;
    if(A.state === 'cooldown') return; // room changes never restart the clock
    const f = (A.frank && !A.frank.banished && jFranks.includes(A.frank))
      ? A.frank
      : jFranks.find(fr=>!fr.banished);
    if(!f){ jResetAttack(); return; }
    A.frank = f;
    A.from = {x: f.group.position.x, y: f.group.position.y, z: f.group.position.z};
    if(A.state === 'strike'){
      f.group.position.set(player.x, 5.8, player.y);
      f.arm.scale.y = A.hit ? 1.55 : 1.45;
      f.arm2.scale.y = f.arm.scale.y * 0.82;
    }
    document.body.classList.toggle('frankWarn', A.state === 'growl');
  }

  function jFrankCrucifyTarget(f){
    if(!f || f.banished) return null;
    return {
      kind:'Frank',
      x:f.group.position.x,
      y:f.group.position.z,
      level:0,
      ref:f,
      onStart:function(){
        f.banished = true;
        f.group.visible = false;
        f.label.visible = false;
        jResetAttack();
        try{ say('Frank is crucified — banished from the sky!', 3.0); }catch(e){}
      }
    };
  }

  function jTickFranks(dt){
    if(!jBuilt || jDone || dead || !started || menuOn || paused) return;
    if(typeof intro !== 'undefined' && intro && intro.on) return;
    const time = clock;
    const A = jAttack, f = A.frank;
    if(f && f.banished){ jResetAttack(); return; }
    // The blind giant takes over the hunt while it is chasing: freeze Frank's
    // attack clock and cancel any growl that was already in progress.
    const giantPause = jGiantPausesFrank();
    if(giantPause){
      if(A.state !== 'cooldown' || A.frank || A.hit) jResetAttack();
      else jGrowlStop();
      document.body.classList.remove('frankWarn');
    }else{
      document.body.classList.toggle('frankWarn', A.state === 'growl');
    }

    // Every Frank who is not the current attacker keeps circling high above.
    for(const fr of jFranks){
      const g = fr.group;
      if(fr.banished){ g.visible = false; fr.label.visible = false; continue; }
      if(fr !== f || A.state === 'cooldown'){
        const ang = fr.phase + time * 0.16;
        g.position.set(fr.baseX + Math.cos(ang) * 3.2,
                       fr.baseY + Math.sin(time * 0.9 + fr.phase) * .6,
                       fr.baseZ + Math.sin(ang) * 3.2);
        g.rotation.y = -ang - Math.PI/2;
        g.rotation.z = Math.sin(time * 1.1 + fr.phase) * .08;
        fr.arm.scale.y += (0.95 - fr.arm.scale.y) * Math.min(1, dt * 3);
        fr.arm2.scale.y = fr.arm.scale.y * 0.8;
      }
      fr.label.position.set(g.position.x, g.position.y + 5.8 * fr.s, g.position.z);
      fr.label.visible = true;
    }
    if(giantPause) return;

    if(A.state === 'cooldown'){
      A.t -= dt;
      if(A.t <= 0) jStartGrowl();
      return;
    }
    if(!f){ A.state = 'cooldown'; A.t = jRollAttackCycle(); return; }

    const g = f.group;
    const dx = player.x - g.position.x, dz = player.y - g.position.z;
    if(Math.hypot(dx, dz) > 0.01) g.rotation.y = Math.atan2(-dz, dx);
    g.rotation.z = 0;

    if(A.state === 'growl'){
      A.t -= dt;
      const k = clamp(1 - A.t / J.growlDur, 0, 1);
      const e = k * k * (3 - 2 * k);
      const hoverY = 6.4 + Math.sin(time * 6) * .18;
      g.position.x = A.from.x + (player.x - A.from.x) * e;
      g.position.y = A.from.y + (hoverY - A.from.y) * e;
      g.position.z = A.from.z + (player.y - A.from.z) * e;
      f.arm.scale.y = 0.95 + e * 0.2 + Math.sin(time * 9) * .1;
      f.arm2.scale.y = f.arm.scale.y * 0.8;
      if(A.t <= 0){
        A.state = 'strike';
        A.t = J.strikeDur;
        A.hit = !hidden; // table saves you
        A.done = false;
        if(A.hit) say('Frank reaches down from the sky!', 0.9);
        else say('Frank\u2019s hand swipes under the table — he cannot reach you!', 1.8);
      }
      return;
    }

    if(A.state === 'strike'){
      A.t -= dt;
      g.position.x = player.x;
      g.position.z = player.y;
      g.position.y += (5.8 - g.position.y) * Math.min(1, dt * 12);
      const reach = A.hit ? 1.55 : 1.45;
      f.arm.scale.y += (reach - f.arm.scale.y) * Math.min(1, dt * 14);
      f.arm2.scale.y = f.arm.scale.y * 0.82;
      if(A.hit && !A.done && A.t <= 0.5){
        A.done = true;
        // Hold-only: raising the held crucifix is automatic right before the
        // grab lands. Growl/proximity never triggers it.
        const target = jFrankCrucifyTarget(f);
        if(!target || !holdCross(target)) jGrabbed();
      }
      if(A.t <= 0){
        A.state = 'leave';
        A.t = J.leaveDur;
        jGrowlStop();
        if(!A.hit){
          try{ window.Achievements && window.Achievements.unlock && window.Achievements.unlock('frank_survive'); }catch(e){}
          say('Frank cannot reach you under the table. Stay hidden until he leaves.', 2.4);
        }
      }
      return;
    }

    if(A.state === 'leave'){
      A.t -= dt;
      g.position.x += (f.baseX - g.position.x) * Math.min(1, dt * 2.2);
      g.position.z += (f.baseZ - g.position.z) * Math.min(1, dt * 2.2);
      g.position.y += ((f.baseY + 9) - g.position.y) * Math.min(1, dt * 2.4);
      f.arm.scale.y += (0.95 - f.arm.scale.y) * Math.min(1, dt * 4);
      f.arm2.scale.y = f.arm.scale.y * 0.8;
      if(A.t <= 0){
        jGrowlStop();
        A.state = 'cooldown';
        const cycle = A.cycle || jRollAttackCycle();
        A.t = Math.max(1, cycle - J.growlDur - J.strikeDur - J.leaveDur);
        A.frank = null;
        A.cycle = 0;
        f.group.position.y = f.baseY;
      }
    }
  }

  function jDistToSegment(px, pz, x0, z0, x1, z1){
    const dx = x1-x0, dz = z1-z0;
    const l2 = dx*dx + dz*dz;
    let t = l2 ? ((px-x0)*dx + (pz-z0)*dz)/l2 : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px-(x0+dx*t), pz-(z0+dz*t));
  }

  /* ------------------------------------------------------ the blind giant */
  let jGiantNoiseBuf = null;

  function jGiantPickSpawn(){
    jGiant.spawnCross = GIANT.firstCross + Math.floor(Math.random() * (GIANT.lastStartCross - GIANT.firstCross + 1));
  }

  function jGiantEnsureMesh(){
    if(jGiant.group) return jGiant.group;
    const black = new THREE.MeshLambertMaterial({color:0x101014, emissive:0x050507});
    const blackDark = new THREE.MeshLambertMaterial({color:0x08080b, emissive:0x020203});
    const eyeMat = new THREE.MeshBasicMaterial({color:0xffffff, fog:false});
    const eyeGlowMat = new THREE.MeshBasicMaterial({color:0xffffff, transparent:true, opacity:.35, depthWrite:false, blending:THREE.AdditiveBlending, fog:false});
    const bandage = new THREE.MeshBasicMaterial({color:0xe3d8be, fog:false});
    const auraMat = new THREE.MeshBasicMaterial({color:0xff2a18, transparent:true, opacity:0, depthWrite:false, side:THREE.BackSide, fog:false});
    const ringMat = new THREE.MeshBasicMaterial({color:0xff3a20, transparent:true, opacity:.35, depthWrite:false, fog:false});

    const g = new THREE.Group();
    const tilt = new THREE.Group();
    g.add(tilt);

    // Red aura and ground ring flare up when the giant hears and locks onto you.
    const aura = sph(auraMat, 0, 1.02, 0, 1.35, g);
    aura.visible = false;
    aura.renderOrder = -1;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, .06, 6, 32), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = .07;
    ring.renderOrder = 2;
    ring.visible = false;
    g.add(ring);

    // Giant round cat head with oversized cone ears and burning white eyes.
    const head = sph(black, 0, 1.08, 0, 1, tilt);
    head.scale.set(1.15, 1, .98);
    for(const z of [-.68, .68]){
      const ear = new THREE.Mesh(coneG, black);
      ear.scale.set(2.3, 1.9, 2.3);
      ear.position.set(-.05, 1.9, z);
      ear.rotation.x = z > 0 ? .3 : -.3;
      tilt.add(ear);
    }
    for(const z of [-.46, .46]){
      const halo = sph(eyeGlowMat, .98, 1.14, z, .38, tilt);
      halo.renderOrder = 2;
      const eyeball = sph(eyeMat, 1.02, 1.14, z, .27, tilt);
      eyeball.renderOrder = 3;
      const pupil = box(blackDark, 1.245, 1.14, z, .05, .30, .085, tilt);
      pupil.renderOrder = 4;
    }
    const wrap = box(bandage, .84, 1.66, 0, .09, .17, 1.25, tilt);
    wrap.renderOrder = 3;

    // Heavy little body, swinging arms and stomping feet.
    const body = sph(black, -.12, .42, 0, 1, tilt);
    body.scale.set(.9, .78, .8);
    const legN = new THREE.Group();
    legN.position.set(-.12, 0, .48);
    tilt.add(legN);
    box(blackDark, 0, .16, 0, .56, .44, .46, legN);
    const legS = new THREE.Group();
    legS.position.set(-.12, 0, -.48);
    tilt.add(legS);
    box(blackDark, 0, .16, 0, .56, .44, .46, legS);

    g.scale.setScalar(GIANT.scale);
    g.visible = false;
    jGiant.group = g;
    jGiant.tilt = tilt;
    jGiant.legN = legN;
    jGiant.legS = legS;
    jGiant.eyeGlowMat = eyeGlowMat;
    jGiant.headMat = black;
    jGiant.auraMat = auraMat;
    jGiant.ringMat = ringMat;
    jGiant.aura = aura;
    jGiant.ring = ring;
    return g;
  }

  function jGiantAttach(){
    const g = jGiantEnsureMesh();
    if(g.parent !== world) world.add(g);
    g.visible = true;
  }

  function jGiantDetach(){
    const g = jGiant.group;
    if(!g) return;
    g.visible = false;
    if(g.parent) g.parent.remove(g);
  }

  function jGiantSetShake(v){
    try{ under150ShakeLevel = Math.max(0, v || 0); }catch(e){}
    jGiant.shakeOwned = (v || 0) > 0.0001;
  }
  function jGiantClearShake(){
    if(jGiant.shakeOwned || (typeof under150ShakeLevel === 'number' && under150ShakeLevel > 0)){
      try{ under150ShakeLevel = 0; }catch(e){}
    }
    jGiant.shakeOwned = false;
  }

  function jGiantTone(f0, f1, dur, vol, type, delay){
    try{
      if(AC.state === 'suspended') AC.resume();
      const now = AC.currentTime + (delay || 0);
      const o = AC.createOscillator(), g = AC.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(Math.max(1, f0), now);
      if(f1 != null) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), now + dur);
      g.gain.setValueAtTime(.0001, now);
      g.gain.exponentialRampToValueAtTime(Math.max(.0002, vol), now + Math.min(.05, dur * .2));
      g.gain.exponentialRampToValueAtTime(.0001, now + dur);
      o.connect(g); g.connect(masterGain);
      o.start(now); o.stop(now + dur + .05);
    }catch(e){}
  }
  function jGiantNoise(dur, vol, cutoff, delay){
    try{
      if(AC.state === 'suspended') AC.resume();
      if(!jGiantNoiseBuf){
        const sr = AC.sampleRate, len = Math.max(1, Math.floor(sr));
        jGiantNoiseBuf = AC.createBuffer(1, len, sr);
        const d = jGiantNoiseBuf.getChannelData(0);
        let last = 0;
        for(let i = 0; i < len; i++){
          last = last + .18 * (Math.random() * 2 - 1);
          d[i] = last * .85;
        }
      }
      const now = AC.currentTime + (delay || 0);
      const src = AC.createBufferSource();
      src.buffer = jGiantNoiseBuf;
      const lp = AC.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = cutoff || 240;
      const g = AC.createGain();
      g.gain.setValueAtTime(.0001, now);
      g.gain.exponentialRampToValueAtTime(Math.max(.0002, vol), now + Math.min(.05, dur * .25));
      g.gain.exponentialRampToValueAtTime(.0001, now + dur);
      src.connect(lp); lp.connect(g); g.connect(masterGain);
      src.start(now, Math.random() * .25);
      src.stop(now + dur + .05);
    }catch(e){}
  }
  function jGiantSpawnSound(){
    jGiantTone(88, 36, 1.15, .34, 'sawtooth');
    jGiantTone(52, 28, 1.4, .26, 'sine', .05);
    jGiantNoise(1.25, .30, 190);
  }
  function jGiantStepSound(){
    jGiantTone(58, 29, .32, .17, 'sine');
    jGiantNoise(.20, .09, 180);
  }
  function jGiantCrashSound(){
    jGiantTone(96, 24, .6, .30, 'square');
    jGiantTone(46, 22, .8, .32, 'sine', .04);
    jGiantNoise(.7, .45, 480);
  }
  function jGiantCatchSound(){
    jGiantTone(175, 38, .45, .28, 'square');
    jGiantTone(54, 26, .5, .25, 'sine');
    jGiantNoise(.36, .22, 300);
  }

  function jGiantPlaceAtEntry(grace){
    const side = jEntrySide();
    let x, z;
    if(side === 0){ x = CX; z = J.minZ + GIANT.spawnOff; }
    else if(side === 1){ x = J.maxX - GIANT.spawnOff; z = CZ; }
    else if(side === 2){ x = CX; z = J.maxZ - GIANT.spawnOff; }
    else { x = J.minX + GIANT.spawnOff; z = CZ; }
    // Keep the giant's spawn clear of a collider if one happens to sit there.
    for(let i = 0; i < 10 && jGiantBlocked(x, z); i++){
      x += (CX - x) * .12;
      z += (CZ - z) * .12;
    }
    jGiant.x = x;
    jGiant.z = z;
    const dx = (typeof player !== 'undefined' ? player.x : CX) - x;
    const dz = (typeof player !== 'undefined' ? player.y : CZ) - z;
    if(Math.abs(dx) + Math.abs(dz) > .001) jGiant.yaw = Math.atan2(-dz, dx);
    jGiant.grace = Math.max(0, grace || 0);
    jGiant.stepT = 0;
  }

  function jGiantArmTripIfNeeded(){
    if(jCross === GIANT.tripCross && jGiant.state === 'chase' && !jGiant.tripArmed){
      jGiant.tripT = rand(GIANT.tripMin, GIANT.tripMax);
      jGiant.tripArmed = true;
    }
  }

  function jGiantPausesFrank(){
    return jGiant.state === 'chase' ||
      (jGiant.state === 'tripped' && jCross <= GIANT.tripCross);
  }
  function jGiantPauseFranksForGiant(){
    if(jAttack.state !== 'cooldown' || jAttack.frank || jAttack.hit){
      jResetAttack();
    }else{
      jGrowlStop();
    }
    document.body.classList.remove('frankWarn');
  }

  function jSyncGiantUi(){
    const on = (jGiant.state === 'chase' ||
      (jGiant.state === 'tripped' && jCross <= GIANT.tripCross)) &&
      typeof started !== 'undefined' && started && !menuOn && !paused && !dead && typeof jDone !== 'undefined' && !jDone;
    try{ document.body.classList.toggle('giantChase', !!on); }catch(e){}
  }

  function jAngleLerp(a, b, t){
    let d = b - a;
    while(d > Math.PI) d -= Math.PI * 2;
    while(d < -Math.PI) d += Math.PI * 2;
    return a + d * Math.min(1, Math.max(0, t));
  }

  function jGiantBlocked(x, z){
    const r = GIANT.bodyRadius;
    if(x < J.minX + r || x > J.maxX - r || z < J.minZ + r || z > J.maxZ - r) return true;
    for(const b of jBlockers){
      const pad = r * .55;
      if(x > b.x0 - pad && x < b.x1 + pad && z > b.z0 - pad && z < b.z1 + pad) return true;
    }
    for(const c of jColliders){
      if(Math.hypot(x - c.x, z - c.z) < c.r + r * .6) return true;
    }
    return false;
  }

  function jGiantTryStep(dx, dz, step){
    if(step <= .0001) return {moved:false, ux:dx, uz:dz};
    const angles = [0, .35, -.35, .7, -.7, 1.05, -1.05, 1.4, -1.4, 1.8, -1.8];
    for(const a of angles){
      const ca = Math.cos(a), sa = Math.sin(a);
      const ux = dx * ca - dz * sa;
      const uz = dx * sa + dz * ca;
      const nx = jGiant.x + ux * step, nz = jGiant.z + uz * step;
      if(!jGiantBlocked(nx, nz)){
        jGiant.x = nx; jGiant.z = nz;
        return {moved:true, ux, uz};
      }
    }
    // Try sliding along one axis before giving up this frame.
    if(!jGiantBlocked(jGiant.x + dx * step, jGiant.z)){
      jGiant.x += dx * step;
      return {moved:true, ux:1, uz:0};
    }
    if(!jGiantBlocked(jGiant.x, jGiant.z + dz * step)){
      jGiant.z += dz * step;
      return {moved:true, ux:0, uz:1};
    }
    return {moved:false, ux:dx, uz:dz};
  }

  function jGiantUpdateVisual(dt, snap){
    const g = jGiant, root = g.group, tilt = g.tilt;
    if(!root || !tilt) return;
    root.position.set(g.x, 0, g.z);
    root.rotation.y = g.yaw;
    if(g.state === 'tripped'){
      const k = clamp(g.tripAnim / GIANT.tripFall, 0, 1);
      const e = k * k * (3 - 2 * k);
      let bounce = 0;
      if(g.tripImpacted && g.tripAnim > GIANT.tripFall){
        const bt = g.tripAnim - GIANT.tripFall;
        bounce = Math.max(0, Math.sin(bt * 14) * Math.exp(-bt * 6)) * .16;
      }
      tilt.rotation.z = -0.5 * Math.PI * g.tripSide * e;
      tilt.rotation.x = 0;
      tilt.position.y = GIANT.lieLift * e + bounce;
      if(g.legN){ g.legN.position.x = -.12 - .25 * e; g.legN.position.y = .10 * e; }
      if(g.legS){ g.legS.position.x = -.12 + .25 * e; g.legS.position.y = .10 * e; }
    }else{
      const ph = g.walkT;
      tilt.rotation.z = 0;
      tilt.rotation.x = Math.sin(ph) * .06;
      tilt.position.y = Math.abs(Math.sin(ph)) * .07;
      if(g.legN){
        const n = Math.sin(ph);
        g.legN.position.x = -.12 + n * .22;
        g.legN.position.y = Math.max(0, n) * .12;
      }
      if(g.legS){
        const s = Math.sin(ph + Math.PI);
        g.legS.position.x = -.12 + s * .22;
        g.legS.position.y = Math.max(0, s) * .12;
      }
    }
    if(g.eyeGlowMat) g.eyeGlowMat.opacity = .30 + .12 * Math.sin(clock * 7);
    // Red warning glow: dim ring while stalking during the spawn grace, full
    // aura/pulse once it actually hears and chases you.
    const hearing = g.state === 'chase' && g.grace <= 0;
    const pulse = .5 + .5 * Math.sin(clock * 9);
    if(g.aura){
      g.aura.visible = hearing;
      if(g.auraMat) g.auraMat.opacity = hearing ? .34 + .16 * pulse : 0;
    }
    if(g.ring){
      g.ring.visible = g.state === 'chase' || g.state === 'tripped';
      if(g.ringMat) g.ringMat.opacity = hearing ? .60 + .22 * pulse : (g.state === 'tripped' ? Math.max(0, .25 - g.tripAnim * .12) : .28);
    }
    if(g.headMat && g.headMat.emissive) g.headMat.emissive.setHex(hearing ? 0x2a1a18 : 0x050507);
    root.visible = true;
  }

  function jGiantBeginChase(){
    jGiant.state = 'chase';
    jGiant.cross = jCross;
    jGiant.pendingPlace = false;
    jGiant.restorePending = false;
    jGiant.walkT = 0;
    jGiant.stepT = 0;
    jGiant.tripT = 0;
    jGiant.tripArmed = false;
    jGiant.tripAnim = 0;
    jGiant.tripImpacted = false;
    jGiant.tripSide = 1;
    jGiantPlaceAtEntry(jCross === jGiant.spawnCross ? GIANT.spawnGrace : GIANT.grace);
    jGiantAttach();
    jGiantPauseFranksForGiant();
    jGiantArmTripIfNeeded();
    jGiant.justSpawned = true;
    jGiantSpawnSound();
    jGiantSetShake(.45);
    try{ if(typeof underDustBurst === 'function') underDustBurst(jGiant.x, jGiant.z, 34, 2.0, .12, true); }catch(e){}
    jGiantUpdateVisual(0, true);
    jSyncGiantUi();
  }

  function jGiantTrip(){
    if(jGiant.state !== 'chase') return;
    jGiant.state = 'tripped';
    jGiant.tripAnim = 0;
    jGiant.tripImpacted = false;
    jGiant.tripSide = Math.random() < .5 ? -1 : 1;
    jGiant.trippedAt = clock;
    jGiant.tripT = 0;
    jGiant.tripArmed = false;
    jGiant.grace = 0;
    jGiant.walkT = 0;
    say('The blind giant trips over a root behind you and goes down hard!', 4.2);
    jSyncGiantUi();
  }

  function jGiantTickTripped(dt){
    const dtc = dt == null ? .016 : Math.min(.05, dt);
    const g = jGiant;
    g.tripAnim += dtc;
    if(!g.tripImpacted && g.tripAnim >= GIANT.tripImpact){
      g.tripImpacted = true;
      jGiantCrashSound();
      try{ if(typeof underDustBurst === 'function') underDustBurst(g.x, g.z, 56, 2.6, .12, true); }catch(e){}
      jGiantSetShake(.95);
    }
    if(g.tripImpacted){
      const cur = typeof under150ShakeLevel === 'number' ? under150ShakeLevel : 0;
      jGiantSetShake(Math.max(0, cur - dtc * 1.8));
    }else{
      jGiantSetShake(Math.min(.45, g.tripAnim * 1.4));
    }
    jGiantUpdateVisual(dtc, false);
  }

  function jGiantFinish(){
    const wasChasing = jGiant.state === 'chase' || jGiant.state === 'tripped';
    const fromTrip = jGiant.cross === GIANT.tripCross && jCross === GIANT.tripCross + 1;
    jGiant.state = 'done';
    jGiant.cross = jCross;
    jGiant.tripArmed = false;
    jGiant.grace = 0;
    jGiant.pendingPlace = false;
    jGiant.restorePending = false;
    jGiant.justSpawned = false;
    jGiant.justFinished = !!(wasChasing && fromTrip);
    if(jGiant.justFinished){
      try{ window.Achievements && window.Achievements.unlock && window.Achievements.unlock('jurassic_giant_win'); }catch(e){}
    }
    jGiantDetach();
    jGiantClearShake();
    jSyncGiantUi();
    if(wasChasing) jResetAttack();
  }

  function jGiantResetRun(pick){
    jGiantDetach();
    jGiantClearShake();
    jGiant.state = 'idle';
    jGiant.cross = 0;
    jGiant.spawnCross = 0;
    jGiant.x = 0; jGiant.z = 0; jGiant.yaw = 0;
    jGiant.grace = 0; jGiant.tripT = 0; jGiant.tripArmed = false;
    jGiant.walkT = 0; jGiant.stepT = 0;
    jGiant.tripAnim = 0; jGiant.tripImpacted = false;
    jGiant.tripSide = 1; jGiant.trippedAt = 0;
    jGiant.restorePending = false;
    jGiant.pendingPlace = false;
    jGiant.justSpawned = false;
    jGiant.justFinished = false;
    if(pick) jGiantPickSpawn();
    jSyncGiantUi();
  }

  function jGiantSaveData(){
    return {
      spawnCross: jGiant.spawnCross,
      state: jGiant.state,
      cross: jGiant.cross,
      x: jGiant.x, z: jGiant.z, yaw: jGiant.yaw,
      grace: jGiant.grace,
      tripT: jGiant.tripT, tripArmed: jGiant.tripArmed,
      tripAnim: jGiant.tripAnim, tripImpacted: jGiant.tripImpacted, tripSide: jGiant.tripSide
    };
  }

  function jGiantLoadData(gd){
    jGiantResetRun(false);
    if(gd){
      const sc = Math.round(+gd.spawnCross || 0);
      if(sc >= GIANT.firstCross && sc <= GIANT.lastStartCross) jGiant.spawnCross = sc;
      jGiant.state = (gd.state === 'chase' || gd.state === 'tripped' || gd.state === 'done') ? gd.state : 'idle';
      if(jGiant.state === 'chase' || jGiant.state === 'tripped'){
        const x = +gd.x, z = +gd.z;
        if(isFinite(x) && isFinite(z) && x > J.minX && x < J.maxX && z > J.minZ && z < J.maxZ){
          jGiant.x = x; jGiant.z = z;
          jGiant.yaw = isFinite(+gd.yaw) ? +gd.yaw : 0;
        }
        jGiant.grace = Math.max(.8, isFinite(+gd.grace) ? +gd.grace : GIANT.grace);
        jGiant.tripT = isFinite(+gd.tripT) ? +gd.tripT : 0;
        jGiant.tripArmed = !!gd.tripArmed;
        jGiant.tripAnim = isFinite(+gd.tripAnim) ? +gd.tripAnim : 0;
        jGiant.tripImpacted = !!gd.tripImpacted || jGiant.tripAnim >= GIANT.tripImpact;
        jGiant.tripSide = gd.tripSide === -1 ? -1 : 1;
        jGiant.cross = (gd.cross != null && isFinite(+gd.cross)) ? +gd.cross : jCross;
        jGiant.restorePending = true;
      }
    }
    if(!jGiant.spawnCross) jGiantPickSpawn();
  }

  function jGiantSyncForCrossing(){
    if(!jActive) return;
    if(jGiant.restorePending){
      jGiant.restorePending = false;
      if(jCross > GIANT.tripCross || (jGiant.state === 'tripped' && jCross !== GIANT.tripCross)){
        jGiantFinish();
        return;
      }
      if(jGiant.state === 'chase' || jGiant.state === 'tripped'){
        if(!isFinite(jGiant.x) || jGiant.x <= J.minX || jGiant.x >= J.maxX ||
           !isFinite(jGiant.z) || jGiant.z <= J.minZ || jGiant.z >= J.maxZ){
          jGiantPlaceAtEntry(GIANT.grace);
        }
        jGiant.cross = jCross;
        jGiantAttach();
        if(jGiant.state === 'chase'){
          jGiantPauseFranksForGiant();
          jGiantArmTripIfNeeded();
        }
        jGiantUpdateVisual(0, true);
        jSyncGiantUi();
      }else if(jGiant.state === 'done'){
        jGiantDetach();
        jGiantClearShake();
        jSyncGiantUi();
      }else if(jCross >= jGiant.spawnCross && jCross <= GIANT.tripCross){
        jGiantBeginChase();
      }
      return;
    }
    if(jCross > GIANT.tripCross){
      if(jGiant.state !== 'done') jGiantFinish();
      else {
        jGiantDetach();
        jGiantClearShake();
        jSyncGiantUi();
      }
      return;
    }
    if(jGiant.state === 'done'){
      jGiantDetach();
      jGiantClearShake();
      jSyncGiantUi();
      return;
    }
    if(jGiant.state === 'idle'){
      if(jCross >= jGiant.spawnCross && jCross <= GIANT.tripCross) jGiantBeginChase();
      else { jGiantDetach(); jSyncGiantUi(); }
      return;
    }
    if(jGiant.state === 'tripped'){
      if(jCross !== GIANT.tripCross){ jGiantFinish(); return; }
      jGiantAttach();
      jGiantUpdateVisual(0, true);
      jSyncGiantUi();
      return;
    }
    if(jGiant.state === 'chase'){
      if(jGiant.cross !== jCross || jGiant.pendingPlace){
        jGiant.cross = jCross;
        jGiant.pendingPlace = false;
        jGiantPlaceAtEntry(jCross === jGiant.spawnCross ? GIANT.spawnGrace : GIANT.grace);
      }
      jGiantAttach();
      jGiantPauseFranksForGiant();
      jGiantArmTripIfNeeded();
      jGiantUpdateVisual(0, true);
      jSyncGiantUi();
    }
  }

  function jTickGiant(dt){
    if(!jBuilt || jDone || dead || !started || menuOn || paused || jCaught ||
       jGiant.state === 'idle' || jGiant.state === 'done'){
      jGiantClearShake();
      jSyncGiantUi();
      return;
    }
    if(typeof intro !== 'undefined' && intro && intro.on){ jGiantClearShake(); jSyncGiantUi(); return; }
    if(typeof replay !== 'undefined' && replay){ jGiantClearShake(); jSyncGiantUi(); return; }
    if(typeof freeCam !== 'undefined' && freeCam){ jGiantClearShake(); jSyncGiantUi(); return; }
    if(jGiant.state === 'tripped'){
      jGiantTickTripped(dt);
      jSyncGiantUi();
      return;
    }
    if(jGiant.state !== 'chase'){ jSyncGiantUi(); return; }

    const dtc = dt == null ? .016 : Math.min(.05, dt);
    const g = jGiant;
    if(jCross === GIANT.tripCross && g.tripArmed){
      g.tripT -= dtc;
      if(g.tripT <= 0){
        jGiantTrip();
        return;
      }
    }

    const dx = player.x - g.x, dz = player.y - g.z;
    const dist0 = Math.hypot(dx, dz) || .0001;
    g.grace = Math.max(0, g.grace - dtc);
    let movingNow = false;
    const wantYaw = Math.atan2(-dz, dx);
    if(g.grace <= 0){
      if(dist0 > .08){
        const step = Math.min(GIANT.speed * dtc, dist0);
        const res = jGiantTryStep(dx / dist0, dz / dist0, step);
        movingNow = res.moved;
        if(movingNow){
          g.yaw = jAngleLerp(g.yaw, Math.atan2(-res.uz, res.ux), dtc * 9);
        }else{
          g.yaw = jAngleLerp(g.yaw, wantYaw, dtc * 5);
        }
      }else{
        g.yaw = jAngleLerp(g.yaw, wantYaw, dtc * 6);
      }
      const dist = Math.hypot(player.x - g.x, player.y - g.z);
      if(dist < GIANT.catchDist && g.grace <= 0){
        jGrabbedByGiant();
        jGiantClearShake();
        jSyncGiantUi();
        return;
      }
    }else{
      g.yaw = jAngleLerp(g.yaw, wantYaw, dtc * 4);
    }

    if(movingNow){
      g.walkT += dtc * 5.2;
      g.stepT -= dtc;
      if(g.stepT <= 0){
        g.stepT = GIANT.stepInterval;
        jGiantStepSound();
        try{ if(typeof underDustBurst === 'function') underDustBurst(g.x, g.z, 6, .9, .05, false); }catch(e){}
      }
    }else{
      g.walkT += dtc * 1.2;
      g.stepT = Math.min(g.stepT, .2);
    }
    const distNow = Math.hypot(player.x - g.x, player.y - g.z);
    jGiantSetShake(.10 + .30 * clamp(1 - distNow / 24, 0, 1));
    jGiantUpdateVisual(dtc, false);
    jSyncGiantUi();
  }

  /* ------------------------------------------------------------- build room */
  function jBuildJungle(){
    jInitLights();
    jInitAssets();
    clearWorld();
    clearAdjacent();
    jColliders = [];
    jBlockers = [];
    jFranks = [];
    jTables = [];
    jTreeCount = 0;
    jPole = null;
    jGate = null;
    jPickup = null;
    if(world.position && (world.position.x || world.position.y || world.position.z)) world.position.set(0,0,0);

    COLS = J.cols; ROWS = J.rows; CY = Math.floor(ROWS/2); UPPER_H = 0; WALL_H = 8;
    entryY = J.spawnZ; frontY = J.spawnZ;
    roomShape = 'I';
    roomPath = [{x:J.minX,y:J.spawnZ},{x:J.maxX,y:J.spawnZ}];
    branchSpots = [];
    map = Array.from({length:ROWS}, () => Array(COLS).fill('.'));

    const grassMat = new THREE.MeshLambertMaterial({color:0xffffff, map:jGrassTex});
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(COLS,ROWS), grassMat);
    ground.rotation.x = -Math.PI/2;
    ground.position.set(COLS/2, 0, ROWS/2);
    world.add(ground);

    jBoundaryWall();
    jBuildGate(jExit);
    jBuildPole();

    const spawn = jCross === 1 ? {x:J.spawnX, z:J.spawnZ} : jEntrySpawn();
    if(jCross === 1) jStairwellHead();
    jTrail(spawn.x, spawn.z, CX, CZ, 2.4);

    // A crucifix waits on a small stone stand near every entry point. Pick it
    // up with E and hold it in slot 2 — it triggers automatically when Frank
    // (or another entity) strikes.
    const spawnDist = Math.hypot(CX - spawn.x, CZ - spawn.z) || 1;
    const spUx = (CX - spawn.x) / spawnDist, spUz = (CZ - spawn.z) / spawnDist;
    jPickup = jBuildPickup(
      spawn.x + spUx * 3.0 - spUz * 2.0,
      spawn.z + spUz * 3.0 + spUx * 2.0
    );

    const gateP = jGatePoint(jExit);

    // Tables scattered everywhere: when Frank growls, run to one and hide.
    let tc = 0, tguard = 0;
    while(tc < J.tablesPerRoom && tguard++ < 900){
      const x = rand(J.minX+4, J.maxX-4);
      const z = rand(J.minZ+4, J.maxZ-4);
      if(Math.hypot(x-CX, z-CZ) < 3.5) continue;
      if(Math.hypot(x-gateP.x, z-gateP.z) < 5.5) continue;
      if(Math.hypot(x-spawn.x, z-spawn.z) < 4.5) continue;
      if(jCross === 1 && Math.abs(x-J.spawnX) < 6 && z > J.maxZ - 9) continue;
      if(jDistToSegment(x, z, CX, CZ, gateP.x, gateP.z) < 2.1) continue;
      if(jDistToSegment(x, z, spawn.x, spawn.z, CX, CZ) < 2.1) continue;
      if(jColliders.some(c=>Math.hypot(c.x-x,c.z-z) < 1.6)) continue;
      if(jTables.some(t=>Math.hypot(t.x-x,t.z-z) < 3.4)) continue;
      jTable(x, z, rand(-0.5, 0.5));
      tc++;
    }

    // Scatter trees, keeping the pole, gate approach, entry and tables clear.
    let tries = 0;
    while(jTreeCount < J.treeCount && tries < J.treeCount*60){
      tries++;
      const x = rand(J.minX+1.5, J.maxX-1.5);
      const z = rand(J.minZ+1.5, J.maxZ-1.5);
      if(Math.hypot(x-CX, z-CZ) < 5) continue;
      if(Math.hypot(x-gateP.x, z-gateP.z) < 7) continue;
      if(Math.hypot(x-spawn.x, z-spawn.z) < 6) continue;
      if(jCross === 1 && Math.abs(x-J.spawnX) < 6 && z > J.maxZ - 9) continue;
      if(jDistToSegment(x, z, CX, CZ, gateP.x, gateP.z) < 2.6) continue;
      if(jDistToSegment(x, z, spawn.x, spawn.z, CX, CZ) < 2.6) continue;
      if(jColliders.some(c=>Math.hypot(c.x-x,c.z-z) < 1.5)) continue;
      if(jTables.some(t=>Math.hypot(t.x-x,t.z-z) < 1.9)) continue;
      const s = rand(0.75,1.65);
      jTree(x, z, s, Math.random()*Math.PI*2);
      jTreeCount++;
    }

    // Ferns, small rocks and ground detail.
    for(let i=0;i<50;i++){
      const x = rand(J.minX+1, J.maxX-1);
      const z = rand(J.minZ+1, J.maxZ-1);
      if(Math.hypot(x-CX, z-CZ) < 4) continue;
      if(jCross === 1 && Math.abs(x-J.spawnX) < 5 && z > J.maxZ - 8.5) continue;
      if(jColliders.some(c=>Math.hypot(c.x-x,c.z-z) < 0.6)) continue;
      if(jTables.some(t=>Math.hypot(t.x-x,t.z-z) < 1.1)) continue;
      jFern(x, z, rand(0.7,1.5));
    }
    for(let i=0;i<14;i++){
      const x = rand(J.minX+1, J.maxX-1);
      const z = rand(J.minZ+1, J.maxZ-1);
      if(Math.hypot(x-CX, z-CZ) < 3.5) continue;
      if(jCross === 1 && Math.abs(x-J.spawnX) < 5 && z > J.maxZ - 8.5) continue;
      if(jTables.some(t=>Math.hypot(t.x-x,t.z-z) < 1.2)) continue;
      if(jColliders.some(c=>Math.hypot(c.x-x,c.z-z) < 0.8)) continue;
      jRock(x, z, rand(0.45,1.25));
    }

    // Three Franks circle high above each crossing.
    let franks = 0, ftries = 0;
    while(franks < J.franksPerRoom && ftries < 300){
      ftries++;
      const x = rand(J.minX+5, J.maxX-5);
      const z = rand(J.minZ+5, J.maxZ-5);
      if(Math.hypot(x-CX, z-CZ) < 8) continue;
      if(Math.hypot(x-gateP.x, z-gateP.z) < 7.5) continue;
      if(Math.hypot(x-spawn.x, z-spawn.z) < 7) continue;
      if(jDistToSegment(x, z, CX, CZ, gateP.x, gateP.z) < 4) continue;
      if(jFranks.some(fr=>Math.hypot(fr.baseX-x, fr.baseZ-z) < 5)) continue;
      jFrank(x, z, rand(0.8,1.15), Math.random()*Math.PI*2);
      franks++;
    }

    // A few distant ridge shapes above the wall for depth.
    for(let i=0;i<10;i++){
      const m = new THREE.Mesh(jGeo.rock, jMats.stoneDark);
      const x = rand(J.minX, J.maxX);
      const z = Math.random()<0.5 ? J.minZ-1.2 : J.maxZ+1.2;
      m.position.set(x, rand(2.5,4.5), z);
      m.scale.set(rand(3,7), rand(2,4), rand(2.5,5));
      m.rotation.y = Math.random()*Math.PI;
      world.add(m);
    }

    // Carry any hunt in progress across a room rebuild: the countdown keeps
    // running and the hunting Frank follows you into the new crossing.
    jCarryAttack();
    jBuilt = true;
    jGiantSyncForCrossing();
  }

  /* ---------------------------------------------------------------- compass */
  function jBearing(){
    return (Math.atan2(Math.cos(player.yaw), -Math.sin(player.yaw))*180/Math.PI + 360) % 360;
  }
  function jDirName(bearing){
    const dirs = ['N','NE','E','SE','S','SW','W','NW'];
    return dirs[Math.round(((bearing%360)+360)%360/45) % 8];
  }
  function jDirection(){ return jDirName(jBearing()); }

  function jNextInfo(){
    const p = jGatePoint(jExit);
    const dx = p.x - player.x;
    const dz = p.z - player.y;
    const bearing = (Math.atan2(dx, -dz)*180/Math.PI + 360) % 360;
    const dist = Math.hypot(dx, dz);
    return {x:p.x, z:p.z, bearing, dist, feet:dist*J.feetPerUnit, dir:jDirName(bearing)};
  }
  function jFeetLeft(){
    const n = jNextInfo();
    return Math.max(0, Math.round((J.crossings - jCross)*J.feetPerCrossing + n.feet));
  }

  function jUpdateCompass(dt){
    jHudTick += dt || 0;
    const el = document.getElementById('compass');
    if(!el) return;
    const show = !!(typeof started !== 'undefined' && started && !menuOn && !paused && !dead && !jDone && !jCaught &&
                    !(typeof intro !== 'undefined' && intro && intro.on));
    el.style.display = show ? 'flex' : 'none';
    if(!show) return;

    const facing = jBearing();
    const n = jNextInfo();
    const needle = document.getElementById('compassNeedle');
    const rose = document.getElementById('compassRose');
    // Rose shows true cardinal headings as the player turns; the red needle
    // points at the gate to the next room.
    if(rose) rose.style.transform = 'rotate(' + (-facing).toFixed(1) + 'deg)';
    if(needle) needle.style.transform = 'rotate(' + (n.bearing - facing).toFixed(1) + 'deg)';
    const label = document.getElementById('compassDir');
    if(label && label.textContent !== n.dir) label.textContent = n.dir;
    const deg = document.getElementById('compassDeg');
    if(deg) deg.textContent = Math.round(n.feet) + ' ft';

    if(jHudTick > 0.15){
      jHudTick = 0;
      const st = document.getElementById('stats');
      if(st){
        st.textContent = 'The Jurassic Escape  |  Crossing ' + jCross + '/' + J.crossings +
          '  |  ' + jFeetLeft().toLocaleString() + ' ft to the outside' +
          '  |  Facing ' + jDirection() + '  |  Next room ' + n.dir + ' ' + Math.round(n.feet) + ' ft' +
          '  |  ' + jFrankStatus() +
          (crouching ? '  |  Crouch: ON' : '');
      }
    }
  }

  /* --------------------------------------------------------------- crossing */
  function jAdvanceCrossing(){
    if(jDone) return;
    if(jCross >= J.crossings){ jFinish(); return; }
    const exited = jExit;
    jCross++;
    jPrevExit = exited;
    jExit = jExitFor(jCross, exited);

    const spawn = jEntrySpawn();
    player.x = spawn.x;
    player.y = spawn.z;
    player.yaw = spawn.yaw;
    player.pitch = 0;
    player.level = 0;
    player.floorH = 0;
    player.vy = 0;
    trail = [{x:player.x, y:player.y, level:0, t:clock}];
    lpx = player.x; lpy = player.y;
    hidden = null;
    jCaught = false; jCaughtT = 0; jCaughtBy = '';
    const cov = document.getElementById('jCaught');
    if(cov) cov.style.display = 'none';

    jBuildJungle();
    room = 400 + jCross;
    minRoom = room;
    hud();
    // The last crossing is the finale (js/37-jurassic-ending.js).
    if(jCross >= J.crossings && window.JurassicEnding && typeof window.JurassicEnding.begin === 'function'){
      window.JurassicEnding.begin();
      return;
    }
    if(jGiant.justFinished){
      jGiant.justFinished = false;
      say('Crossing ' + jCross + ' of ' + J.crossings + '. The blind giant is gone — Frank is back. The pole points ' + DIRS[jExit].key + '.', 5.0);
      return;
    }
    say('Crossing ' + jCross + ' of ' + J.crossings + '. The pole points ' + DIRS[jExit].key + '. Eight tables to hide under when Frank growls.', 4.5);
  }

  function jFinish(){
    if(jDone) return;
    jDone = true;
    paused = true;
    jGrowlStop();
    jCaught = false; jCaughtBy = '';
    jResetAttack();
    jGiantDetach();
    jGiantClearShake();
    try{ document.body.classList.remove('giantChase', 'frankWarn'); }catch(e){}
    const cov = document.getElementById('jCaught');
    if(cov) cov.style.display = 'none';
    try{ if(document.exitPointerLock && document.pointerLockElement) document.exitPointerLock(); }catch(e){}
    try{ if(typeof stopCrucifixAudio === 'function') stopCrucifixAudio(.08); }catch(e){}
    try{ window.Achievements && window.Achievements.unlock && window.Achievements.unlock('jurassic_win'); }catch(e){}
    try{ markSeriesComplete('jurassic'); }catch(e){}
    const ov = $('endOv');
    const h = ov && ov.querySelector('h1');
    const et = $('endText');
    const cont = $('endContinueBtn');
    if(cont) cont.style.display = 'none';
    const ask = ov && ov.querySelector('.endAsk');
    if(ask) ask.style.display = 'none';
    if(h) h.textContent = 'THE OUTSIDE';
    if(et) et.textContent = 'Twenty-five crossings. Seven thousand feet of jungle. You step through the last gate and there is nothing left to cross — you are outside everything.';
    if(ov){ ov.style.display = 'flex'; ov.classList.remove('closing'); }
    const comp = document.getElementById('compass');
    if(comp) comp.style.display = 'none';
  }

  function jCheckGate(){
    if(!jBuilt || jDone || dead || !started || menuOn || paused || jCaught) return;
    const p = jGatePoint(jExit);
    if(Math.hypot(player.x - p.x, player.y - p.z) < 2.4){
      jAdvanceCrossing();
    }
  }

  /* --------------------------------------------------------------- generate */
  function jGenerate(){
    jActive = true;
    jDone = false;
    room = 400 + jCross;
    minRoom = room;
    started = true;
    dead = false;
    hidden = null;
    paused = false;
    menuOn = false;
    locked = false; keysNeed = 0; keyCount = 0; darkRoom = false;
    items = []; lights = []; doors = []; roomDoors = []; mainDoors = []; fx = [];
    spikeHazards = []; fixtureData = [];
    crats = []; cratViews = []; rushTrail = [];
    rush = {state:'wait', t:1e9, x:-3, y:entryY, d:0, dir:1};
    amb = {state:'wait', t:1e9, x:-3, y:entryY, d:0, dir:1, passes:0, total:0};
    jCaught = false; jCaughtT = 0; jCaughtBy = '';
    jEnsureOverlay();
    const cov = document.getElementById('jCaught');
    if(cov) cov.style.display = 'none';
    if(jCross === 1 && !jGiant.spawnCross && jGiant.state === 'idle') jGiantPickSpawn();
    if(jGiant.state === 'chase' && !jGiant.restorePending) jGiant.pendingPlace = true;
    jResetAttack();

    const spawn = jCross === 1 ? {x:J.spawnX, z:J.spawnZ, yaw:-Math.PI/2} : jEntrySpawn();
    player.x = spawn.x;
    player.y = spawn.z;
    player.yaw = spawn.yaw;
    player.pitch = 0;
    player.level = 0;
    player.floorH = 0;
    player.vy = 0;
    trail = [{x:player.x, y:player.y, level:0, t:clock}];
    lpx = player.x; lpy = player.y;

    jBuildJungle();
    hud();
    if(jCross === 1) say('You climb out of the stairwell. Follow your compass and the centre pole. When Frank growls, hide under a table.', 5.5);
    else say('Crossing ' + jCross + ' of ' + J.crossings + '. The pole points ' + DIRS[jExit].key + '. Eight tables to hide under when Frank growls.', 4.5);
  }

  /* ------------------------------------------------------- pipeline overrides */
  const _jPrevGenerate = generate;
  generate = function(){
    if(jActive) return jGenerate();
    return _jPrevGenerate.apply(this, arguments);
  };

  const _jPrevBuildWorld = buildWorld;
  buildWorld = function(){
    if(jActive){ jBuildJungle(); return; }
    return _jPrevBuildWorld.apply(this, arguments);
  };

  const _jPrevRenderCurrent = renderCurrent;
  renderCurrent = function(){
    if(jActive){ clearAdjacent(); jBuildJungle(); return; }
    return _jPrevRenderCurrent.apply(this, arguments);
  };

  const _jPrevRestart = restart;
  restart = function(){
    jActive = true;
    jDone = false;
    jCross = 1;
    jPrevExit = -1;
    jExit = jExitFor(1, -1);
    jCaught = false; jCaughtT = 0; jCaughtBy = '';
    jGiantResetRun(true);
    document.body.classList.remove('frankWarn', 'giantChase');
    const cov = document.getElementById('jCaught');
    if(cov) cov.style.display = 'none';
    jResetAttack();
    return _jPrevRestart.apply(this, arguments);
  };

  const _jPrevSchedule = scheduleEncounters;
  scheduleEncounters = function(){
    if(jActive){
      rush = {state:'wait', t:1e9, x:-3, y:entryY, d:0, dir:1};
      amb = {state:'wait', t:1e9, x:-3, y:entryY, d:0, dir:1, passes:0, total:0};
      crats = [];
      return;
    }
    return _jPrevSchedule.apply(this, arguments);
  };

  const _jPrevPrecache = precacheNext;
  precacheNext = function(){
    if(jActive) return;
    return _jPrevPrecache.apply(this, arguments);
  };

  const _jPrevEnterRoom = enterRoom;
  enterRoom = function(n){
    if(jActive){
      if(jDone) return;
      // Base room transitions (buddy paths, edge pushes) must not skip
      // crossings: the only way forward is the gate the pole points at.
      const p = jGatePoint(jExit);
      if(Math.hypot(player.x - p.x, player.y - p.z) < 3.2) jAdvanceCrossing();
      return;
    }
    return _jPrevEnterRoom.apply(this, arguments);
  };

  const _jPrevUpdateFloor = updateFloor;
  updateFloor = function(){
    if(jActive){ player.floorH = 0; player.vy = 0; player.level = 0; return; }
    return _jPrevUpdateFloor.apply(this, arguments);
  };

  const _jPrevCanMove = canMove;
  canMove = function(nx,ny){
    if(jActive){
      if(jDone) return false;
      const r = player.r || 0.28;
      if(nx < J.minX+r || nx > J.maxX-r || ny < J.minZ+r || ny > J.maxZ-r) return false;
      for(const b of jBlockers){
        if(nx > b.x0-r && nx < b.x1+r && ny > b.z0-r && ny < b.z1+r) return false;
      }
      for(const c of jColliders){
        if(Math.hypot(nx-c.x, ny-c.z) < c.r+r) return false;
      }
      return true;
    }
    return _jPrevCanMove.apply(this, arguments);
  };

  const _jPrevNear = near;
  near = function(){
    if(jActive) return null;
    return _jPrevNear.apply(this, arguments);
  };

  const _jPrevInteract = interact;
  interact = function(){
    if(jActive){
      if(dead || jDone || jCaught) return;
      if(hidden){ jLeaveTable(); return; }
      if(jPickup && !jPickup.taken && Math.hypot(player.x - jPickup.x, player.y - jPickup.z) < 3.2){
        if(hasCross){
          say('You already carry a crucifix.', 1.8);
          return;
        }
        jPickup.taken = true;
        jPickup.group.visible = false;
        hasCross = true; held = 'cross'; hud();
        try{ if(typeof clickSnd === 'function') clickSnd(true); }catch(e){}
        say('You take the crucifix. It is in your hand — it triggers automatically when Frank strikes.', 4.5);
        return;
      }
      const p = jGatePoint(jExit);
      if(Math.hypot(player.x-p.x, player.y-p.z) < 4.2){
        jAdvanceCrossing();
        return;
      }
      const t = jNearestTable(3.1);
      if(t){ jHideUnderTable(t); return; }
      if(Math.hypot(player.x-CX, player.y-CZ) < 4.5){
        say('The pole points ' + DIRS[jExit].key + ' — the next room is 280 ft that way.', 2.8);
        return;
      }
      say('Follow the compass. When Frank growls, press E at a table to hide under it.', 2.2);
      return;
    }
    return _jPrevInteract.apply(this, arguments);
  };

  function jTickTablesHint(){
    const el = document.getElementById('msg');
    if(!el) return;
    if(hidden){
      if(hidden.__jTable && msgT <= 0){
        el.style.display = 'block';
        el.textContent = 'HIDDEN UNDER TABLE — Frank cannot reach you. E or move to come out';
      }
      return;
    }
    if(jPickup && !jPickup.taken && !hasCross && Math.hypot(player.x - jPickup.x, player.y - jPickup.z) < 3.4){
      el.style.display = 'block';
      el.textContent = 'E — Take the crucifix';
      return;
    }
    if(msgT > 0) return;
    const t = jNearestTable(3.1);
    if(t){
      el.style.display = 'block';
      el.textContent = 'E — Hide under the table';
    }else{
      el.style.display = 'none';
    }
  }

  const _jPrevUpdate = update;
  update = function(dt){
    if(jActive){
      if(jDone){ stepSnd(false); moving = false; return; }
      jTickPickup(dt);
      if(jCaught){
        jTickCaught(dt);
        jTickFranks(dt);
        jTickGiant(dt);
        jUpdateCompass(dt);
        return;
      }
      _jPrevUpdate(dt);
      jTickTablesHint();
      jTickFranks(dt);
      jTickGiant(dt);
      jCheckGate();
      jUpdateCompass(dt);
      return;
    }
    return _jPrevUpdate.apply(this, arguments);
  };

  // The base draw3D sets the cave background/fog right before rendering, so
  // apply the surface sky just before each render via the scene's own hook.
  scene.onBeforeRender = function(){
    if(!jActive) return;
    scene.background.setHex(0x93c6e8);
    scene.fog.color.setHex(0xbcdccb);
    scene.fog.density = 0.0085;
    ambient.intensity = 0.6;
    if(jSun) jSun.intensity = 1.05;
    if(jHemi) jHemi.intensity = 0.95;
    // Daylight: kill the cave flashlight beam so it does not wash out the view.
    try{ flashLight.intensity = 0; beam.intensity = 0; }catch(e){}
    if(typeof flashView !== 'undefined') flashView.visible = false;
    const dark = document.getElementById('dark');
    if(dark) dark.style.opacity = '0';
  };

  const _jPrevDraw3D = draw3D;
  draw3D = function(dt){
    return _jPrevDraw3D.apply(this, arguments);
  };

  const _jPrevHud = hud;
  hud = function(){
    if(jActive){
      const st = document.getElementById('stats');
      const n = jNextInfo();
      if(st){
        st.textContent = 'The Jurassic Escape  |  Crossing ' + jCross + '/' + J.crossings +
          '  |  ' + jFeetLeft().toLocaleString() + ' ft to the outside' +
          '  |  Facing ' + jDirection() + '  |  Next room ' + n.dir + ' ' + Math.round(n.feet) + ' ft' +
          '  |  ' + jFrankStatus() +
          (crouching ? '  |  Crouch: ON' : '');
      }
      try{ slotbar(); }catch(e){}
      jUpdateCompass(0);
      return;
    }
    return _jPrevHud.apply(this, arguments);
  };

  const _jPrevQuit = quitToMenu;
  quitToMenu = function(){
    jGrowlStop();
    jCaught = false; jCaughtT = 0; jCaughtBy = '';
    jResetAttack();
    const cov = document.getElementById('jCaught');
    if(cov) cov.style.display = 'none';
    const r = _jPrevQuit.apply(this, arguments);
    jGiantDetach();
    jGiantClearShake();
    try{ document.body.classList.remove('giantChase', 'frankWarn'); }catch(e){}
    jUpdateCompass(0);
    return r;
  };

  const _jPrevNewSession = newSession;
  newSession = function(){
    if(jActive){
      const r = _jPrevNewSession.apply(this, arguments);
      say('You climb out of the stairwell. Follow your compass and the centre pole. When Frank growls, hide under a table.', 5.5);
      return r;
    }
    return _jPrevNewSession.apply(this, arguments);
  };

  const _jPrevSnapshot = snapshotRoom;
  snapshotRoom = function(keepLoot){
    if(jActive){
      return {
        __jurassic: true, cross: jCross, exit: jExit, prevExit: jPrevExit, done: jDone,
        giant: jGiantSaveData(),
        map: map.map(r=>r.slice()),
        items: [], lights: [], doors: [], roomDoors: [], keysNeed: 0, locked: false,
        keyCount: 0, darkRoom: false, backState: 'intact',
        cols: COLS, rows: ROWS, cy: CY, upper: 0, wallH: WALL_H,
        stairs: {...STAIRS}, shape: roomShape, frontY, entryY,
        path: roomPath.map(p=>({...p})), branches: []
      };
    }
    return _jPrevSnapshot.apply(this, arguments);
  };

  const _jPrevRestore = restoreRoom;
  restoreRoom = function(s){
    if(s && s.__jurassic){
      jActive = true;
      jCross = clamp(+s.cross || 1, 1, J.crossings);
      jExit = (s.exit == null ? jExitFor(jCross, -1) : +s.exit) % 4;
      jPrevExit = (s.prevExit == null ? -1 : +s.prevExit);
      jDone = !!s.done;
      jCaught = false; jCaughtT = 0; jCaughtBy = '';
      jGiantLoadData(s.giant || null);
      jGenerate();
      return;
    }
    return _jPrevRestore.apply(this, arguments);
  };

  const _jPrevApplyState = applyState;
  applyState = function(s){
    const js = s && s.jurassic;
    if(js && js.active){
      jActive = true;
      jCross = clamp(+js.cross || 1, 1, J.crossings);
      jExit = (js.exit == null ? jExitFor(jCross, -1) : +js.exit) % 4;
      jPrevExit = (js.prevExit == null ? -1 : +js.prevExit);
      jDone = !!js.done;
      jCaught = false; jCaughtT = 0; jCaughtBy = '';
      jGiantLoadData(js.giant || null);
      document.body.classList.remove('frankWarn', 'giantChase');
    }
    const r = _jPrevApplyState.apply(this, arguments);
    if(s && js && js.active && s.player){
      const px = +s.player.x, py = +s.player.y;
      if(isFinite(px) && isFinite(py) &&
         px > J.minX+0.5 && px < J.maxX-0.5 && py > J.minZ+0.5 && py < J.maxZ-0.5){
        player.x = px; player.y = py;
        if(isFinite(s.player.yaw)) player.yaw = s.player.yaw;
        if(isFinite(s.player.pitch)) player.pitch = s.player.pitch;
      }
      player.level = 0; player.floorH = 0;
      if(!jBuilt) jGenerate();
      hud();
    }
    return r;
  };

  const _jPrevSerialize = serializeState;
  serializeState = function(){
    const s = _jPrevSerialize.apply(this, arguments);
    s.jurassic = { active: jActive, cross: jCross, exit: jExit, prevExit: jPrevExit, done: jDone,
      giant: jGiantSaveData() };
    return s;
  };

  window.Jurassic = {
    get active(){ return jActive; },
    get built(){ return jBuilt; },
    get trees(){ return jTreeCount; },
    get crossing(){ return jCross; },
    get crossings(){ return J.crossings; },
    get exitDir(){ return DIRS[jExit].key; },
    get done(){ return jDone; },
    setDone: function(v){ jDone = !!v; },
    setFranksVisible: function(v){ for(const fr of jFranks){ const show = !!v && !fr.banished; fr.group.visible = show; fr.label.visible = show; } },
    crucifyTargets: function(){
      if(!jBuilt || jDone || jCaught || dead || !started) return [];
      const A = jAttack;
      if(A.state !== 'strike' || !A.hit || A.done || A.t > 0.5) return [];
      const t = jFrankCrucifyTarget(A.frank);
      return t ? [t] : [];
    },
    get caught(){ return jCaught; },
    get caughtBy(){ return jCaughtBy; },
    get giant(){
      return {
        spawnCross: jGiant.spawnCross,
        state: jGiant.state,
        cross: jGiant.cross,
        x: jGiant.x, z: jGiant.z, yaw: jGiant.yaw,
        grace: jGiant.grace,
        tripT: jGiant.tripT,
        tripArmed: jGiant.tripArmed,
        tripAnim: jGiant.tripAnim,
        tripImpacted: jGiant.tripImpacted,
        visible: !!(jGiant.group && jGiant.group.visible && jGiant.group.parent === world),
        pausesFrank: jGiantPausesFrank(),
        caughtBy: jCaughtBy
      };
    },
    setGiantSpawnCross: function(n){
      n = Math.round(+n);
      if(n >= GIANT.firstCross && n <= GIANT.lastStartCross) jGiant.spawnCross = n;
      return jGiant.spawnCross;
    },
    placeGiant: function(x, z, grace){
      if(jGiant.state !== 'chase') return false;
      const nx = +x, nz = +z;
      if(!isFinite(nx) || !isFinite(nz) || jGiantBlocked(nx, nz)) return false;
      jGiant.x = nx; jGiant.z = nz;
      jGiant.grace = Math.max(0, +grace || 0);
      jGiant.pendingPlace = false;
      jGiantUpdateVisual(0, true);
      return true;
    },
    forceGiantTrip: function(){
      if(jGiant.state === 'chase'){ jGiantTrip(); return true; }
      return false;
    },
    chaosGiant: function(){
      try{
        if(!jBuilt || jDone || jCaught || dead || !started || menuOn || paused) return false;
        if(jCross < 1 || jCross > GIANT.tripCross) return false;
        if(jGiant.state === 'chase' || jGiant.state === 'tripped') return false;
        if(typeof window.JurassicEnding !== 'undefined' && window.JurassicEnding &&
           window.JurassicEnding.stage && window.JurassicEnding.stage !== 'idle') return false;
        if(jGiant.state === 'done') jGiantResetRun(false);
        jGiant.spawnCross = (jCross >= GIANT.firstCross && jCross <= GIANT.lastStartCross) ? jCross : GIANT.firstCross;
        jGiantBeginChase();
        return true;
      }catch(e){ return false; }
    },
    get attack(){ return {state:jAttack.state, t:jAttack.t, hit:jAttack.hit, cycle:jAttack.cycle || 0, frank:jAttack.frank ? jFranks.indexOf(jAttack.frank) : -1}; },
    get tables(){ return jTables.map(t=>({x:t.x, z:t.z})); },
    get franks(){ return jFranks.map(f=>({x:f.group.position.x, y:f.group.position.y, z:f.group.position.z, baseY:f.baseY})); },
    get hiding(){ return !!(hidden && hidden.__jTable); },
    get nextAttackIn(){ return jAttack.state === 'cooldown' ? jAttack.t : 0; },
    forceAttack: jStartGrowl,
    hideNearest: function(){ const t = jNearestTable(999); if(t) jHideUnderTable(t); return !!t; },
    leaveTable: jLeaveTable,
    spawn: {x:J.spawnX, z:J.spawnZ},
    bounds: {minX:J.minX, maxX:J.maxX, minZ:J.minZ, maxZ:J.maxZ},
    feetPerCrossing: J.feetPerCrossing,
    totalFeet: J.totalFeet,
    direction: jDirection,
    bearing: jBearing,
    next: jNextInfo,
    advance: jAdvanceCrossing,
    rebuild: jGenerate
  };

  window.TNEChaosActive = function(){
    try{
      return !!(jActive && jBuilt && started && !dead && !menuOn && !paused && !jDone && !jCaught &&
        !(typeof intro !== 'undefined' && intro && intro.on) &&
        !(window.JurassicEnding && window.JurassicEnding.stage && window.JurassicEnding.stage !== 'idle'));
    }catch(e){ return false; }
  };

  jExit = jExitFor(1, -1);
  try{ if(typeof hud === 'function') hud(); }catch(e){}
  try{
    if(window.TNEMods && TNEMods.onChange){
      TNEMods.onChange(function(m, prev){
        if(!prev || m.frankMode === prev.frankMode) return;
        const r = jFrankMul(m.frankMode) / jFrankMul(prev.frankMode);
        if(jAttack && typeof jAttack.t === 'number' && isFinite(jAttack.t)){
          if(jAttack.state === 'cooldown') jAttack.t *= r;
          if(jAttack.cycle) jAttack.cycle *= r;
        }
      });
    }
  }catch(e){}
})();
