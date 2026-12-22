/* The No Escape - Critling Buddy (in-game camera-attached buddy). */
(()=>{
  const critlingVariants = new Set(['default','blind','67']);
  const rushVariants = new Set(['rush','rash','crash']);
  function normCrit(v){ return critlingVariants.has(v) ? v : 'default'; }
  function normRush(v){ return rushVariants.has(v) ? v : 'rush'; }
  function normType(v){ return (v==='rush'||v==='trolios'||v==='restricted') ? v : 'critling'; }

  const state = {
    type: normType(window.buddyType || localStorage.getItem('tne_buddy_type') || 'critling'),
    raised:false,
    facing:'user', // user|forward
    busy:false,
    critlingVariant: normCrit(window.critlingBuddyVariant || localStorage.getItem('tne_buddy_variant') || 'default'),
    rushVariant: normRush(window.rushBuddyVariant || localStorage.getItem('tne_rush_buddy_variant') || 'rush'),
  };
  // Respect unlocks on load (default to Rush if Critling not unlocked yet)
  try{
    if(window.BuddyUnlocks){
      if(state.type==='critling' && !window.BuddyUnlocks.canUseBuddyType('critling')) state.type='rush';
      if(state.type==='trolios' && !window.BuddyUnlocks.canUseBuddyType('trolios')) state.type = (window.BuddyUnlocks.canUseBuddyType('critling') ? 'critling' : 'rush');
      if(state.type==='critling' && !window.BuddyUnlocks.canUseCritlingVariant(state.critlingVariant)){
        if(window.BuddyUnlocks.canUseCritlingVariant('default')) state.critlingVariant='default';
        else if(window.BuddyUnlocks.canUseCritlingVariant('blind')) state.critlingVariant='blind';
        else if(window.BuddyUnlocks.canUseCritlingVariant('67')) state.critlingVariant='67';
        else state.type='rush';
      }
    }
  }catch{}
  window.buddyType = state.type;
  window.critlingBuddyVariant = state.critlingVariant;
  window.rushBuddyVariant = state.rushVariant;

  let dock, root;
  let critlingGroup, sixSevenGroup;
  let rushGroup;
  let head, pupils=[], redGlow;
  let handL, handR, digitGroup;
  let rushBody, rushEyeL, rushEyeR, rushMouth, rushSmile, rushAura=[];
  let restrictedGroup=null, restrictedMixer=null, restrictedIdleAction=null, restrictedInspectAction=null, restrictedModelReady=false;
  let raf=0, lastT=0;
  let shakeT=0, biteT=0, turnT=0, turnFrom=0, turnTo=0, inspectT=0;
  let mountedToCamera=false;
  let rushBounceT=0, rushBounceSeed=0;
  let restrictedIdleFlipT=0;
  // Trolios projectile + troll jail state
  let troliosShot=null; // {x,y,z,vx,vz,phase,roll,targetId}
  let trollState=null; // local jail/challenge state

  // In-game (world) buddy placement. Follows player in the room (real scene object, not HUD/popup).
  const BASE = { side:0.85, yHidden:-2.0, yShown:0.95, forward:1.35, scale:0.55 };

  function saveVariant(){
    try{
      localStorage.setItem('tne_buddy_type', state.type);
      localStorage.setItem('tne_buddy_variant', state.critlingVariant);
      localStorage.setItem('tne_rush_buddy_variant', state.rushVariant);
    }catch{}
    try{
      window.buddyType = state.type;
      window.critlingBuddyVariant = state.critlingVariant;
      window.rushBuddyVariant = state.rushVariant;
      if(typeof saveMeta==='function') saveMeta();
    }catch{}
  }

  function currentVariant(){ return state.type==='rush' ? state.rushVariant : state.critlingVariant; }
  function currentLabel(){
    if(state.type==='restricted') return 'Restricted';
    if(state.type==='trolios') return 'Trolios';
    if(state.type==='rush') return state.rushVariant==='rash' ? 'Rash' : (state.rushVariant==='crash' ? 'Crash' : 'Rush');
    return state.critlingVariant==='67' ? '6 7' : (state.critlingVariant==='blind' ? 'Blind Critling' : 'Critling');
  }
  function sleep(ms){ return new Promise(r=>setTimeout(r,ms)); }
  function elDock(){ return document.getElementById('critlingBuddyDock'); }

  function ensureUI(){
    if(elDock()) { syncClasses(); return; }
    dock = document.createElement('div');
    dock.id = 'critlingBuddyDock';
    dock.innerHTML = `<div id="critlingBuddyHit" aria-label="Critling Buddy" title="Critling Buddy"></div>`;
    document.body.appendChild(dock);

    // No click target needed; input is handled globally (like flashlight/mouse actions).

    setupThree();
    syncClasses();
    startLoop();
  }

  function setupThree(){
    if(typeof THREE==='undefined') return;
    root = new THREE.Group();
    root.name = 'critlingBuddyRoot';
    root.scale.setScalar(BASE.scale);
    root.visible = false;

    buildCritling();
    buildSixSeven();
    buildRush();
    buildRestricted();
    applyLook();
    // In-game world object (normal depth) so it's literally in the room.
    root.traverse(o=>{ if(o.isMesh) o.frustumCulled = false; });
    // start near player so it's not lost at origin
    const b = worldBase();
    root.position.set(b.x, b.yHidden, b.z);
    tryMount();
  }

  function buildRestricted(){
    restrictedGroup = new THREE.Group();
    restrictedGroup.name = 'restrictedBuddyGroup';
    restrictedGroup.visible = false;
    root.add(restrictedGroup);

    // simple placeholder so it's visible even if GLB fails
    const ph = new THREE.Mesh(new THREE.BoxGeometry(0.4,0.8,0.25), new THREE.MeshStandardMaterial({color:0x444444, roughness:0.8}));
    ph.position.y = 0.45;
    ph.name = 'restrictedPlaceholder';
    restrictedGroup.add(ph);

    if(typeof THREE==='undefined' || !THREE.GLTFLoader) return;
    const loader = new THREE.GLTFLoader();
    const basePath = 'assets/models/buddies/';
    const idleUrl = basePath + 'RestrictedBuddyIdle.glb';
    const inspectUrl = basePath + 'RestrictedBuddyInspect.glb';

    const load = (url)=> new Promise((resolve,reject)=> loader.load(url, resolve, undefined, reject));
    Promise.all([load(idleUrl), load(inspectUrl)]).then(([idleGltf, inspectGltf])=>{
      if(!restrictedGroup) return;
      // clear placeholder
      const phObj = restrictedGroup.getObjectByName('restrictedPlaceholder');
      if(phObj) restrictedGroup.remove(phObj);

      const model = idleGltf.scene || (idleGltf.scenes && idleGltf.scenes[0]);
      if(!model) return;
      model.traverse(o=>{ if(o.isMesh){ o.frustumCulled=false; o.castShadow=false; o.receiveShadow=false; }});
      // normalize size/pose a bit
      model.position.set(0,0,0);
      // Keep model local rotation neutral; root yaw handles facing.
      model.rotation.set(0, 0, 0);
      model.scale.setScalar(1.0);
      // auto-fit to buddy size
      try{
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3(); box.getSize(size);
        const center = new THREE.Vector3(); box.getCenter(center);
        const maxDim = Math.max(size.x,size.y,size.z, 0.001);
        const target = 7.0; // Restricted buddy 4x bigger
        const s = target / maxDim;
        model.scale.setScalar(s);
        // recenter on ground
        box.setFromObject(model); box.getCenter(center); box.getSize(size);
        model.position.x += -center.x;
        model.position.y += -box.min.y;
        model.position.z += -center.z;
      }catch{}
      restrictedGroup.add(model);

      restrictedMixer = new THREE.AnimationMixer(model);
      const idleClip = (idleGltf.animations && idleGltf.animations[0]) || null;
      const inspectClip = (inspectGltf.animations && inspectGltf.animations[0]) || null;
      if(idleClip){
        restrictedIdleAction = restrictedMixer.clipAction(idleClip);
        restrictedIdleAction.setLoop(THREE.LoopRepeat, Infinity);
        restrictedIdleAction.enabled = true;
        restrictedIdleAction.play();
      }
      if(inspectClip){
        restrictedInspectAction = restrictedMixer.clipAction(inspectClip);
        restrictedInspectAction.setLoop(THREE.LoopOnce, 1);
        restrictedInspectAction.clampWhenFinished = true;
        restrictedInspectAction.enabled = true;
      }
      restrictedModelReady = true;
      syncClasses();
    }).catch((err)=>{
      console.warn('[Buddy] Restricted GLB load failed', err);
    });
  }

  function tryMount(){
    if(!root) return;
    const sc = window.scene || (typeof scene!=='undefined' ? scene : null);
    if(sc && typeof sc.add === 'function'){
      if(root.parent !== sc){
        try{ if(root.parent) root.parent.remove(root); }catch{}
        sc.add(root);
      }
      mountedToCamera = true; // means "mounted"
      return;
    }
    setTimeout(tryMount, 250);
  }

  function matStd(color, opts={}){
    return new THREE.MeshStandardMaterial({color, roughness:opts.roughness ?? 0.55, metalness:opts.metalness ?? 0.08});
  }

  function buildCritling(){
    // Exact same shape as in-game cratling (makeCratView), but as a screen buddy.
    critlingGroup = new THREE.Group();
    root.add(critlingGroup);

    const black = new THREE.MeshBasicMaterial({color:0x000000});
    const white = new THREE.MeshBasicMaterial({color:0xffffff});
    const redMat = new THREE.MeshBasicMaterial({color:0xff2a2a, transparent:true, opacity:0});

    // Head
    head = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 12), black.clone());
    head.scale.set(.78,.72,.7);
    head.position.set(0,0,0);
    head.userData.part='body';
    critlingGroup.add(head);

    // Ears (same as makeCratView)
    for(const z of [-.42,.42]){
      const ear = new THREE.Mesh(new THREE.ConeGeometry(.14,.55,5), black.clone());
      ear.scale.set(1.5,1.2,1.5);
      ear.position.set(-.05,.82,z);
      ear.rotation.x = z>0 ? .3 : -.3;
      ear.userData.part='body';
      critlingGroup.add(ear);
    }

    // Eyes + pupils (same placement/shape as makeCratView)
    pupils = [];
    for(const z of [-.34,.34]){
      const eye = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 12), white.clone());
      eye.position.set(.62,.12,z);
      eye.scale.setScalar(.17);
      eye.userData.part='eyeWhite';
      critlingGroup.add(eye);

      const pupil = new THREE.Mesh(new THREE.BoxGeometry(1,1,1), black.clone());
      pupil.position.set(.8,.12,z);
      pupil.scale.set(.025,.2,.035);
      pupil.userData.baseZ = z;
      pupil.userData.part='pupil';
      critlingGroup.add(pupil);
      pupils.push(pupil);
    }

    // Red glow (same as makeCratView; used for inspect bite)
    redGlow = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 12), redMat);
    redGlow.position.set(0,.1,0);
    redGlow.scale.setScalar(1.3);
    critlingGroup.add(redGlow);

    // Face the player (+X local face rotated toward +Z camera-local)
    critlingGroup.rotation.y = 0;
    critlingGroup.position.y = 0.05;
  }

  function buildSixSeven(){
    sixSevenGroup = new THREE.Group();
    root.add(sixSevenGroup);

    const darkMat = new THREE.MeshBasicMaterial({color:0x222222});
    const skinMat = matStd(0xf0d2b0, {roughness:0.75});

    digitGroup = new THREE.Group();
    sixSevenGroup.add(digitGroup);

    // Clean "67" (canvas texture) instead of many rectangles
    function make67Texture(){
      const c=document.createElement('canvas'); c.width=512; c.height=256;
      const ctx=c.getContext('2d');
      ctx.clearRect(0,0,c.width,c.height);
      ctx.textAlign='center';
      ctx.textBaseline='middle';
      ctx.lineJoin='round';
      ctx.miterLimit=2;
      // soft shadow
      ctx.shadowColor='rgba(0,0,0,0.35)';
      ctx.shadowBlur=10;
      ctx.shadowOffsetX=6;
      ctx.shadowOffsetY=6;
      // outline
      ctx.font='900 220px Arial Black, Impact, sans-serif';
      ctx.lineWidth=22;
      ctx.strokeStyle='#1a1a1a';
      ctx.strokeText('67', 256, 140);
      // fill
      ctx.shadowColor='transparent';
      const g=ctx.createLinearGradient(0,40,0,220);
      g.addColorStop(0,'#ffffff');
      g.addColorStop(1,'#d9d9d9');
      ctx.fillStyle=g;
      ctx.fillText('67', 256, 140);
      const t=new THREE.CanvasTexture(c);
      if(t) t.needsUpdate=true;
      return t;
    }

    const tex = make67Texture();
    const signMat = new THREE.MeshBasicMaterial({map:tex, transparent:true, side:THREE.DoubleSide});
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 0.95), signMat);
    sign.position.set(0, 0.52, 0.02);
    sign.userData.part = '67sign';
    digitGroup.add(sign);

    // subtle backing for depth/readability
    const back = new THREE.Mesh(
      new THREE.PlaneGeometry(1.75, 0.88),
      new THREE.MeshBasicMaterial({color:0x0f0f10, transparent:true, opacity:0.12, side:THREE.DoubleSide})
    );
    back.position.set(0.02, 0.50, -0.01);
    digitGroup.add(back);

    // Eyes in the middle
    for(const side of [-1,1]){
      const eyeWhite = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 12), new THREE.MeshBasicMaterial({color:0xffffff}));
      eyeWhite.position.set(side*0.09, 0.56, 0.10);
      digitGroup.add(eyeWhite);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), darkMat.clone());
      pupil.position.set(side*0.09, 0.55, 0.15);
      pupil.userData.baseX = side*0.09;
      pupil.userData.part = '67pupil';
      digitGroup.add(pupil);
    }

    // Hands (67 meme motion on inspect)
    function makeHand(signDir){
      const g = new THREE.Group();
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.16), skinMat);
      g.add(palm);
      for(let i=0;i<3;i++){
        const finger = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.05), skinMat);
        finger.position.set(-0.07 + i*0.07, 0.16, 0);
        g.add(finger);
      }
      const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.05), skinMat);
      thumb.position.set(signDir*0.14, 0.02, 0);
      thumb.rotation.z = signDir*-0.5;
      g.add(thumb);
      g.position.set(signDir*0.95, -0.05, 0.25);
      g.rotation.z = signDir*-0.15;
      g.userData.baseY = -0.05;
      g.userData.baseRot = signDir*-0.15;
      g.userData.sign = signDir;
      sixSevenGroup.add(g);
      return g;
    }
    handL = makeHand(-1);
    handR = makeHand(1);

    sixSevenGroup.position.y = 0.0;
  }

  function buildRush(){
    // Rush-like buddy: based on in-game rushView (black sphere + cyan glow eyes), with variants.
    rushGroup = new THREE.Group();
    root.add(rushGroup);

    const bodyMat = new THREE.MeshBasicMaterial({color:0x000000});
    rushBody = new THREE.Mesh(new THREE.SphereGeometry(0.78, 18, 14), bodyMat.clone());
    rushBody.position.set(0, 0.1, 0);
    rushBody.userData.part='rushBody';
    rushGroup.add(rushBody);

    // Smoky aura bits (kept subtle so it still reads as Rush)
    rushAura = [];
    for(let i=0;i<14;i++){
      const bit = new THREE.Mesh(new THREE.SphereGeometry(0.10+Math.random()*0.10, 10, 10), new THREE.MeshBasicMaterial({color:0x111114, transparent:true, opacity:0.45}));
      bit.position.set((Math.random()-.5)*1.2, (Math.random()-.2)*0.9, (Math.random()-.8)*0.9);
      bit.userData.base = bit.position.clone();
      bit.userData.phase = Math.random()*Math.PI*2;
      rushGroup.add(bit);
      rushAura.push(bit);
    }

    function makeEye(z){
      const g=new THREE.Group();
      g.position.set(0.58, 0.18, z);
      const core=new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), new THREE.MeshBasicMaterial({color:0x00e5ff}));
      core.userData.part='rushEyeCore';
      g.add(core);
      const glow=new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), new THREE.MeshBasicMaterial({color:0x00cfe8, transparent:true, opacity:0.45}));
      glow.userData.part='rushEyeGlow';
      g.add(glow);
      rushGroup.add(g);
      return {g,core,glow};
    }
    const e1=makeEye(-0.19), e2=makeEye(0.19);
    rushEyeL=e1.core; rushEyeR=e2.core;
    rushEyeL.userData.glow=e1.glow; rushEyeR.userData.glow=e2.glow;
    rushEyeL.userData.group=e1.g; rushEyeR.userData.group=e2.g;

    // Rash big smile (red variant) - placed on +X face side (same as eyes)
    rushSmile = new THREE.Group();
    const smileMat = new THREE.MeshBasicMaterial({color:0xffffff});
    for(let i=0;i<8;i++){
      const tth = new THREE.Mesh(new THREE.BoxGeometry(0.02,0.11,0.06), smileMat);
      tth.position.set(0.72, -0.14, -0.21 + i*0.06);
      rushSmile.add(tth);
    }
    const grin = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.045, 10, 28, Math.PI), new THREE.MeshBasicMaterial({color:0x101010}));
    grin.position.set(0.70,-0.04,0);
    grin.rotation.y = Math.PI/2;
    grin.rotation.z = Math.PI;
    rushSmile.add(grin);
    rushGroup.add(rushSmile);

    // no grim mouth for base Rush (game Rush is just eyes); keep hidden placeholder
    rushMouth = new THREE.Group();
    rushMouth.visible = false;
    rushGroup.add(rushMouth);

    rushGroup.position.y = 0.05;
  }

  function applyLook(){
    if(!root) return;
    const isTrolios = state.type === 'trolios';
    const isCrit = state.type === 'critling' || isTrolios;
    const is67 = state.type==='critling' && state.critlingVariant === '67';
    const isRestricted = state.type === 'restricted';
    if(critlingGroup) critlingGroup.visible = isCrit && !is67 && !isRestricted;
    if(sixSevenGroup) sixSevenGroup.visible = state.type==='critling' && is67;
    if(rushGroup) rushGroup.visible = state.type === 'rush';
    if(restrictedGroup) restrictedGroup.visible = isRestricted;

    if(critlingGroup && isCrit && !is67){
      const blind = state.type==='critling' && state.critlingVariant==='blind';
      const bodyColor = isTrolios ? 0x6ea58a : (blind ? 0x8f9498 : 0x000000); // Trolios green-ish; cratling black
      const eyeColor = isTrolios ? 0xf2fff7 : 0xffffff;
      const pupilColor = isTrolios ? 0x111111 : (blind ? 0xdde7ef : 0x000000);
      critlingGroup.traverse((o)=>{
        if(!o.isMesh || !o.material) return;
        if(o===redGlow) return;
        const part = o.userData.part;
        if(part==='eyeWhite'){
          o.visible = true;
          if(o.material.color) o.material.color.setHex(eyeColor);
        } else if(part==='pupil'){
          o.visible = true;
          if(o.material.color) o.material.color.setHex(pupilColor);
        } else if(part==='body' || o===head){
          o.visible = true;
          if(o.material.color) o.material.color.setHex(bodyColor);
        }
      });
      if(redGlow) redGlow.visible = true;
      const s = (isTrolios ? 1.05 : (blind ? 1.18 : 1.0));
      critlingGroup.scale.set(s, s, s);
      if(turnT<=0) critlingGroup.rotation.y = 0;
    }

    if(sixSevenGroup && is67){
      sixSevenGroup.scale.setScalar(1.0);
      if(turnT<=0) sixSevenGroup.rotation.y = 0;
    }

    if(rushGroup && !isCrit){
      const rv = state.rushVariant;
      // Match in-game Rush: black body + cyan glow eyes. Rash = red + big smile. Crash = very blue + green eyes.
      const rushCol = rv==='rush' ? 0x000000 : (rv==='rash' ? 0xc41212 : 0x1a4fd6);
      const eyeCoreCol = rv==='crash' ? 0x5dff7a : 0x00e5ff;
      const eyeGlowCol = rv==='crash' ? 0x2dff5a : 0x00cfe8;
      if(rushBody && rushBody.material && rushBody.material.color){
        rushBody.material.color.setHex(rushCol);
        rushBody.material.opacity = 1;
      }
      // aura bits (subtle smoky trail)
      rushAura.forEach((bit,i)=>{
        if(!bit.material || !bit.material.color) return;
        bit.material.color.setHex(rv==='crash' ? (i%2?0x53a8ff:0x1a4fd6) : (rv==='rash' ? (i%2?0xff5a4a:0xb31313) : 0x111114));
        bit.material.opacity = rv==='rush' ? 0.35 : 0.55;
      });
      // eyes (core + glow)
      for(const eye of [rushEyeL, rushEyeR]){
        if(!eye) continue;
        if(eye.material && eye.material.color) eye.material.color.setHex(eyeCoreCol);
        const glow = eye.userData && eye.userData.glow;
        if(glow && glow.material){
          if(glow.material.color) glow.material.color.setHex(eyeGlowCol);
          glow.material.opacity = rv==='crash' ? 0.55 : 0.45;
        }
      }
      if(rushSmile) rushSmile.visible = (rv==='rash'); // Rash has big smile; base Rush matches game (no smile)
      if(rushMouth) rushMouth.visible = false;
      const sRush = rv==='crash' ? 1.0 : 1.0;
      rushGroup.scale.setScalar(sRush);
      if(turnT<=0) rushGroup.rotation.y = 0;
    }
  }


  function syncClasses(){
    const d=elDock(); if(!d) return;
    d.classList.toggle('raised', state.raised);
    applyLook();
    const btn=document.getElementById('buddySlotBtn');
    if(btn){ btn.classList.toggle('active', state.raised); btn.title = currentLabel()+' Buddy (click to show/hide)'; }
    document.querySelectorAll('[data-buddy-type]').forEach(x=>{
      x.classList.toggle('active', x.getAttribute('data-buddy-type')===state.type);
    });
    document.querySelectorAll('[data-buddy-variant]').forEach(x=>{
      x.classList.toggle('active', state.type==='critling' && x.getAttribute('data-buddy-variant')===state.critlingVariant);
    });
    document.querySelectorAll('[data-rush-variant]').forEach(x=>{
      x.classList.toggle('active', state.type==='rush' && x.getAttribute('data-rush-variant')===state.rushVariant);
    });
    const rushRow = document.getElementById('rushVariantRow');
    if(rushRow) rushRow.style.display = state.type==='rush' ? '' : 'none';
    const critRow = document.getElementById('critlingVariantRow');
    if(critRow) critRow.style.display = state.type==='critling' ? '' : 'none';
  }

  function applyVariant(v){
    // backward compat: if called with critling variant string
    if(typeof v==='string'){
      if(critlingVariants.has(v)){ state.type='critling'; state.critlingVariant=normCrit(v); }
      else if(rushVariants.has(v)){ state.type='rush'; state.rushVariant=normRush(v); }
    }
    window.buddyType = state.type;
    window.critlingBuddyVariant = state.critlingVariant;
    window.rushBuddyVariant = state.rushVariant;
    syncClasses();
  }

  function setType(type){
    const t = normType(type);
    try{
      if(window.BuddyUnlocks){
        if(t==='critling' && !window.BuddyUnlocks.canUseBuddyType('critling')){ syncBuddySettingsUI(); return; }
        if(t==='trolios' && !window.BuddyUnlocks.canUseBuddyType('trolios')){ syncBuddySettingsUI(); return; }
      }
    }catch{}
    state.type = t;
    saveVariant(); syncClasses();
  }
  function setCritlingVariant(v){
    const nv = normCrit(v);
    try{ if(window.BuddyUnlocks && !window.BuddyUnlocks.canUseCritlingVariant(nv)){ syncBuddySettingsUI(); return; } }catch{}
    state.type='critling'; state.critlingVariant = nv; saveVariant(); syncClasses();
  }
  function setRushVariant(v){ state.type='rush'; state.rushVariant = normRush(v); saveVariant(); syncClasses(); }

  function setBusy(on){ state.busy=!!on; }

  async function toggleRaise(){
    if(state.busy) return;
    ensureUI();
    tryMount();
    if(!state.raised){
      state.raised = true;
      state.facing = 'user';
      if(root){
        const b = worldBase();
        root.position.set(b.x, b.yShown, b.z);
        root.visible = true;
      }
      try{ if(typeof held!=='undefined') held='buddy'; }catch{}
      setBusy(true);
      syncClasses();
      if(state.type==='critling' && state.critlingVariant==='67'){ shakeT = 0.9; inspectT = 0.2; } // 6 7 shakes/rises
      if(state.type==='rush' && state.rushVariant==='crash'){ shakeT = 0.35; }
      await sleep(900);
      shakeT = 0; inspectT = 0;
      setBusy(false);
      syncClasses();
      try{ if(typeof hud==='function') hud(); else if(typeof slotbar==='function') slotbar(); }catch{}
    } else {
      setBusy(true);
      state.raised = false;
      rushBounceT=0; inspectT=0; shakeT=0; biteT=0;
      try{ if(typeof held!=='undefined' && held==='buddy') held='flash'; }catch{}
      syncClasses();
      await sleep(900);
      if(root && !state.raised) root.visible = false;
      setBusy(false);
      syncClasses();
      try{ if(typeof hud==='function') hud(); else if(typeof slotbar==='function') slotbar(); }catch{}
    }
  }

  async function onLeftClick(){
    if(!state.raised || state.busy) return;
    setBusy(true);
    state.facing = (state.facing==='user') ? 'forward' : 'user';
    turnT = 0.25; // short smoothing window; root yaw lerp handles orientation
    syncClasses();
    await sleep(250);
    turnT = 0;
    setBusy(false);
    syncClasses();
  }

  async function onRightClick(){
    if(!state.raised || state.busy) return;
    setBusy(true);
    inspectT = 1;

    if(state.type==='critling' && state.critlingVariant==='67'){
      // 67 meme motion is the inspect animation
      inspectT = 2.2;
      syncClasses();
      await sleep(2200);
      inspectT = 0;
    } else if(state.type==='critling' || state.type==='trolios') {
      // Default/Blind/Trolios: shakes slowly, tries to bite, red essence shows, stops and fades
      shakeT = 1.3;
      syncClasses();
      await sleep(1300);
      shakeT = 0;
      biteT = 0.9;
      syncClasses();
      await sleep(900);
      biteT = 0;
      inspectT = 0;
    } else if(state.type==='restricted') {
      // Play GLB inspect animation, then return to idle.
      inspectT = 2.0;
      if(restrictedMixer && restrictedInspectAction){
        try{
          if(restrictedIdleAction) restrictedIdleAction.fadeOut(0.12);
          restrictedInspectAction.reset();
          restrictedInspectAction.setLoop(THREE.LoopOnce, 1);
          restrictedInspectAction.clampWhenFinished = true;
          restrictedInspectAction.fadeIn(0.12).play();
        }catch{}
      }
      syncClasses();
      await sleep(2000);
      if(restrictedMixer && restrictedInspectAction){
        try{ restrictedInspectAction.fadeOut(0.15); }catch{}
      }
      if(restrictedIdleAction){
        try{ restrictedIdleAction.reset().fadeIn(0.15).play(); }catch{ try{ restrictedIdleAction.play(); }catch{} }
      }
      inspectT = 0;
    } else {
      // Rush/Rash/Crash inspect: bounce around the room/screen wildly, then roll back and jump to your hand
      rushBounceT = 2.4;
      rushBounceSeed = Math.random()*1000;
      inspectT = 3.4;
      syncClasses();
      await sleep(2400);
      rushBounceT = 0;
      // return + jump to hand
      inspectT = 1.0;
      await sleep(1000);
      inspectT = 0;
    }

    setBusy(false);
    syncClasses();
  }

  function clamp(v,a,b){ return Math.max(a, Math.min(b,v)); }
  function worldBase(){
    // Use actual player/camera globals from game (world coords: X=player.x, Z=player.y, Y=height)
    const p = (typeof player!=='undefined' && player) ? player : (window.player || null);
    const cam = (typeof camera!=='undefined' && camera) ? camera : (window.camera || null);
    const floorH = (p && typeof p.floorH==='number') ? p.floorH : ((p && p.level)?3.4:0);
    const cols = (typeof COLS!=='undefined') ? COLS : (window.COLS||24);
    const rows = (typeof ROWS!=='undefined') ? ROWS : (window.ROWS||21);

    let px = (p && typeof p.x==='number') ? p.x : 2.5;
    let pz = (p && typeof p.y==='number') ? p.y : 10.5;
    let yaw = (p && typeof p.yaw==='number') ? p.yaw : 0;

    // Prefer camera world position/direction when available
    let fx = Math.cos(yaw), fz = Math.sin(yaw);
    if(cam && cam.position){
      if(typeof cam.position.x==='number') px = cam.position.x;
      if(typeof cam.position.z==='number') pz = cam.position.z;
    }
    if(cam && typeof cam.getWorldDirection === 'function'){
      try{
        const dir = new THREE.Vector3();
        cam.getWorldDirection(dir);
        dir.y = 0;
        if(dir.lengthSq() > 0.0001){ dir.normalize(); fx = dir.x; fz = dir.z; }
      }catch{}
    }
    const rx = -fz, rz = fx; // right side

    // In front of player, biased slightly left (about 5% left of center)
    let x = px + fx*1.25 - rx*0.09;
    let z = pz + fz*1.25 - rz*0.09;
    x = clamp(x, 1.2, Math.max(1.2, cols-1.2));
    z = clamp(z, 1.2, Math.max(1.2, rows-1.2));

    return { x, z, yHidden: floorH - 2.0, yShown: floorH + 0.95, floorH, cols, rows, px, py:pz, fx, fz, rx, rz };
  }

  function startLoop(){
    if(raf) return;
    const step = (t)=>{
      raf = requestAnimationFrame(step);
      const dt = Math.min(0.05, lastT ? (t-lastT)/1000 : 0.016); lastT=t;
      if(!root) return;
      tryMount();

      const base = worldBase();
      tryMount();
      const targetY = state.raised ? base.yShown : base.yHidden;
      // keep visible whenever raised and mounted; hide when lowered
      root.visible = !!(mountedToCamera && (state.raised || Math.abs(root.position.y - base.yHidden) > 0.02));

      let tx = base.x;
      let tz = base.z;
      let ty = targetY;
      const bob = (state.raised && !state.busy) ? Math.sin(t*0.0022)*0.012 : 0;

      // Rush inspect: ACTUALLY bounce around the room (world coords), then roll back and jump to your hand.
      if(state.type==='rush' && rushBounceT>0 && state.raised){
        rushBounceT = Math.max(0, rushBounceT-dt);
        const p = rushBounceT/2.4;
        const speed = state.rushVariant==='crash' ? 13 : (state.rushVariant==='rash' ? 9 : 7);
        const minX=1.4, maxX=Math.max(2.4, (base.cols||24)-1.6);
        const minZ=1.4, maxZ=Math.max(2.4, (base.rows||21)-1.6);
        const spanX=Math.max(0.5,(maxX-minX)/2), spanZ=Math.max(0.5,(maxZ-minZ)/2);
        const cx=(minX+maxX)/2, cz=(minZ+maxZ)/2;
        tx = cx + Math.sin(t*0.0016*speed + rushBounceSeed) * spanX * 0.95;
        tz = cz + Math.cos(t*0.00135*speed + rushBounceSeed*0.8) * spanZ * 0.85;
        // bounce height (real hops)
        const hop = Math.abs(Math.sin(t*0.006*speed + rushBounceSeed));
        const hopH = (state.rushVariant==='crash' ? 1.25 : 0.85) * (0.45 + 0.55*hop);
        ty = base.floorH + 0.55 + hopH;
        // squash/stretch on bounce
        const squash = 1 + (1-hop) * (state.rushVariant==='crash'?0.35:0.22);
        root.scale.set(BASE.scale * squash, BASE.scale * (1/(0.85+0.25*squash)), BASE.scale * squash);
        if(root){
          root.rotation.z = Math.sin(t*0.02*speed)*0.45;
          root.rotation.x = Math.sin(t*0.017*speed)*0.18;
          root.rotation.y = Math.sin(t*0.0012*speed + rushBounceSeed) * 1.2;
        }
      } else if(state.type==='rush' && inspectT>0 && state.raised && rushBounceT===0){
        // return + jump to your hand/side
        const jump = Math.max(0, Math.sin((1-Math.min(1,inspectT))*Math.PI));
        tx = base.x;
        tz = base.z;
        ty = base.yShown + jump*0.35;
        root.scale.setScalar(BASE.scale);
        if(root){ root.rotation.z += (0-root.rotation.z)*Math.min(1,dt*8); root.rotation.x += (0-root.rotation.x)*Math.min(1,dt*8); }
      } else {
        root.scale.setScalar(BASE.scale);
        if(root){ root.rotation.x += (0-root.rotation.x)*Math.min(1,dt*8); }
      }

      root.position.x += (tx - root.position.x) * Math.min(1, dt*6);
      root.position.z += (tz - root.position.z) * Math.min(1, dt*6);
      root.position.y += ((ty + bob) - root.position.y) * Math.min(1, dt*6);

      // idle / hover for active group
      if(critlingGroup) critlingGroup.position.y = 0.05 + ((state.type==='critling')?bob:0);
      if(sixSevenGroup) sixSevenGroup.position.y = 0.0 + ((state.type==='critling')?bob:0);
      if(rushGroup) rushGroup.position.y = 0.05 + ((state.type==='rush')?(bob + Math.sin(t*0.006)*0.015):0);
      if(restrictedGroup) restrictedGroup.position.y = 0.1 + ((state.type==='restricted')?bob*0.25:0);

      // Face toward player or away (forward), respecting model front axis.
      if(!(state.type==='rush' && rushBounceT>0) && !troliosShot){
        let dx = base.fx, dz = base.fz; // "away/forward" = same direction player looks
        if(state.facing === 'user'){
          dx = (base.px - root.position.x);
          dz = (base.py - root.position.z);
        }
        const len = Math.hypot(dx,dz) || 1;
        dx /= len; dz /= len;

        // Front-axis: geometry-built buddies (critling/rush/trolios eyes) face +X.
        // 67 sign/plane faces +Z. Restricted GLB uses +Z as front (common GLB export).
        const frontIsZ = (state.type==='critling' && state.critlingVariant==='67') || state.type==='restricted';
        const wantYaw = frontIsZ ? Math.atan2(dx, dz) : Math.atan2(-dz, dx);

        // shortest-angle lerp
        let dy = wantYaw - root.rotation.y;
        dy = ((dy + Math.PI) % (Math.PI*2));
        if(dy < 0) dy += Math.PI*2;
        dy -= Math.PI;
        const k = turnT > 0 ? 10 : 6;
        root.rotation.y += dy * Math.min(1, dt*k);
      }

      // GLB animation update (Restricted buddy)
      if(restrictedMixer && restrictedGroup && restrictedGroup.visible){
        try{ restrictedMixer.update(dt); }catch{}
        // idle "flip" when not moving/inspecting (visual flourish)
        if(state.raised && !state.busy && inspectT<=0 && !troliosShot){
          restrictedIdleFlipT -= dt;
          if(restrictedIdleFlipT <= 0){
            restrictedIdleFlipT = 2.2 + Math.random()*1.8;
            restrictedGroup.userData.flipT = 0.55;
          }
        } else {
          restrictedGroup.userData.flipT = 0;
          restrictedGroup.rotation.z += (0-restrictedGroup.rotation.z)*Math.min(1,dt*10);
        }
        if(restrictedGroup.userData.flipT > 0){
          restrictedGroup.userData.flipT = Math.max(0, restrictedGroup.userData.flipT - dt);
          const p = 1 - (restrictedGroup.userData.flipT/0.55);
          restrictedGroup.rotation.z = Math.sin(p*Math.PI*2) * 0.9;
        }
      }

      // turning timer (root handles actual yaw)
      if(turnT>0 && !troliosShot){ turnT = Math.max(0, turnT-dt); }

      // shake (critling inspect / 67 rise / crash idle)
      const extraCrash = (state.type==='rush' && state.rushVariant==='crash' && state.raised && !state.busy) ? 1 : 0;
      if(shakeT>0 || extraCrash){
        if(shakeT>0) shakeT = Math.max(0, shakeT-dt);
        const amt = extraCrash ? 0.025 : 0.05;
        root.rotation.z += Math.sin(t*0.08*(extraCrash?2.2:1))*amt*0.25;
        root.position.x += Math.sin(t*0.06*(extraCrash?2.4:1))*amt*0.15;
      } else {
        root.rotation.z += (0-root.rotation.z)*Math.min(1,dt*10);
      }

      // 67 inspect motion
      if(state.type==='critling' && state.critlingVariant==='67' && inspectT>0 && state.raised){
        const phase = t*0.012;
        if(handL){ handL.position.y = handL.userData.baseY + (Math.sin(phase)*0.28 + 0.28); handL.rotation.z = handL.userData.baseRot + Math.sin(phase)*0.18; }
        if(handR){ handR.position.y = handR.userData.baseY + (Math.sin(phase + Math.PI)*0.28 + 0.28); handR.rotation.z = handR.userData.baseRot + Math.sin(phase+Math.PI)*0.18; }
        if(digitGroup){ digitGroup.rotation.z = Math.sin(phase*0.8)*0.05; digitGroup.position.x = Math.sin(phase*0.6)*0.03; }
      } else {
        if(handL){ handL.position.y += (handL.userData.baseY-handL.position.y)*Math.min(1,dt*8); handL.rotation.z += (handL.userData.baseRot-handL.rotation.z)*Math.min(1,dt*8); }
        if(handR){ handR.position.y += (handR.userData.baseY-handR.position.y)*Math.min(1,dt*8); handR.rotation.z += (handR.userData.baseRot-handR.rotation.z)*Math.min(1,dt*8); }
        if(digitGroup){ digitGroup.rotation.z += (0-digitGroup.rotation.z)*Math.min(1,dt*8); digitGroup.position.x += (0-digitGroup.position.x)*Math.min(1,dt*8); }
      }

      // Rush ambient motion / particles
      if(rushGroup && rushGroup.visible){
        const hyper = (state.rushVariant==='crash') ? 2.2 : (state.rushVariant==='rash' ? 1.2 : 1.0);
        rushAura.forEach((bit,i)=>{
          const b=bit.userData.base, ph=bit.userData.phase;
          bit.position.x = b.x + Math.sin(t*0.004*hyper + ph)*0.12*hyper;
          bit.position.y = b.y + Math.cos(t*0.005*hyper + ph)*0.10*hyper;
          bit.position.z = b.z + Math.sin(t*0.003*hyper + ph*1.3)*0.08*hyper;
          bit.scale.setScalar(0.8 + 0.3*Math.sin(t*0.01 + ph));
        });
        if(rushMouth) rushMouth.position.y = -0.08 + Math.sin(t*0.01)*0.01;
      }

      // Trolios projectile (falls down then rolls/follows target; curves as target moves)
      if(troliosShot && root){
        if(troliosShot.phase==='fly' || troliosShot.phase==='roll'){
          // fall to floor
          const floorY = (base.floorH||0) + 0.55;
          if(troliosShot.y > floorY){ troliosShot.y = Math.max(floorY, troliosShot.y - dt*3.5); }
          else { troliosShot.phase='roll'; troliosShot.y = floorY; }
          // Home toward target's CURRENT position (curves if target moves)
          let tx = troliosShot.x + troliosShot.vx*10, tz = troliosShot.z + troliosShot.vz*10;
          let hasTarget=false;
          try{
            if(troliosShot.targetKind==='entity'){
              const ent = troliosShot.entRef;
              if(troliosShot.entKind==='cratling' && ent && typeof crats!=='undefined' && Array.isArray(crats) && crats.includes(ent) && !ent.banishing){ tx=ent.x; tz=ent.y; hasTarget=true; }
              else if(troliosShot.entKind==='rush' && typeof rush!=='undefined' && rush && ent===rush && (rush.state==='go'||rush.state==='warn') && !rush.banishing && !rush.gone){ tx=rush.x; tz=(rush.y!=null?rush.y:(typeof entryY!=='undefined'?entryY:10.5)); hasTarget=true; }
              else if(troliosShot.entKind==='ambush' && typeof amb!=='undefined' && amb && ent===amb && (amb.state==='go'||amb.state==='warn') && !amb.banishing && !amb.gone){ tx=amb.x; tz=(amb.y!=null?amb.y:(typeof entryY!=='undefined'?entryY:10.5)); hasTarget=true; }
            } else {
              if(window.peers && troliosShot.targetId && window.peers.get(troliosShot.targetId)){
                const d=window.peers.get(troliosShot.targetId).d;
                if(d && d.room===(typeof room!=='undefined'?room:1)){ tx=d.x; tz=d.y; hasTarget=true; }
              }
            }
          }catch{}
          const pSpeed = (typeof player!=='undefined' && player && player.speed) ? player.speed : 3.2;
          const spd = pSpeed * 0.9; // 0.9x slower than player
          if(hasTarget){
            const dx = tx - troliosShot.x, dz = tz - troliosShot.z;
            const d = Math.max(0.001, Math.hypot(dx,dz));
            troliosShot.vx = (dx/d)*spd;
            troliosShot.vz = (dz/d)*spd;
          } // if target gone, keep last direction
          troliosShot.x += troliosShot.vx*dt;
          troliosShot.z += troliosShot.vz*dt;
          troliosShot.roll += spd*dt*2.2;
          troliosShot.life = (typeof troliosShot.life==='number' ? troliosShot.life : 5.0) - dt;
          // render Trolios as rolling critling in world while shot is active
          root.visible = true;
          root.position.set(troliosShot.x, troliosShot.y + Math.abs(Math.sin(troliosShot.roll*2))*0.08, troliosShot.z);
          root.rotation.z = troliosShot.roll;
          root.rotation.x = 0;
          root.rotation.y = Math.atan2(troliosShot.vz, troliosShot.vx);
          // hit target (entities or players)
          let hit=false;
          try{
            if(troliosShot.targetKind==='entity'){
              const ent = troliosShot.entRef;
              let ex=null, ey=null, alive=false;
              if(troliosShot.entKind==='cratling' && ent && typeof crats!=='undefined' && Array.isArray(crats) && crats.includes(ent) && !ent.banishing){ ex=ent.x; ey=ent.y; alive=true; }
              if(troliosShot.entKind==='rush' && typeof rush!=='undefined' && rush && ent===rush && (rush.state==='go'||rush.state==='warn') && !rush.banishing && !rush.gone){ ex=rush.x; ey=(rush.y!=null?rush.y:(typeof entryY!=='undefined'?entryY:10.5)); alive=true; }
              if(troliosShot.entKind==='ambush' && typeof amb!=='undefined' && amb && ent===amb && (amb.state==='go'||amb.state==='warn') && !amb.banishing && !amb.gone){ ex=amb.x; ey=(amb.y!=null?amb.y:(typeof entryY!=='undefined'?entryY:10.5)); alive=true; }
              if(alive && Math.hypot((ex||0)-troliosShot.x, (ey||0)-troliosShot.z) < 0.95){
                hit=true;
                killEntityTarget({kind:troliosShot.entKind, ref:ent, x:ex, y:ey});
              } else if(!alive){
                // target gone/despawned
                troliosShot=null;
              }
            } else {
              const tp = window.peers && troliosShot.targetId ? window.peers.get(troliosShot.targetId) : null;
              const td = tp && tp.d;
              if(td && td.room===(typeof room!=='undefined'?room:1)){
                if(Math.hypot(td.x-troliosShot.x, td.y-troliosShot.z) < 0.8) hit=true;
              }
              if(hit){
                try{ if(window.mpSend) mpSend({type:'trolios_hit', targetId:troliosShot.targetId, fromName:(typeof myName!=='undefined'?myName:'Player')}); }catch{}
              }
            }
          }catch{}
          if(hit && troliosShot){
            troliosShot=null;
            // return local buddy to normal follow position next frame
          }
          // despawn if it missed and went too far / too long
          if(troliosShot){
            const maxX=(typeof COLS!=='undefined'?COLS:24), maxZ=(typeof ROWS!=='undefined'?ROWS:21);
            if((troliosShot.life!=null && troliosShot.life<=0) || troliosShot.x < -2 || troliosShot.z < -2 || troliosShot.x > maxX+2 || troliosShot.z > maxZ+2){
              troliosShot=null;
            }
          }
        }
      }

      // local troll jail/challenge overlay update
      try{ ensureTrollOverlay(); updateTroll(dt); }catch{}

      // Hide face parts when turned away so body looks solid (eyes don't show through head)
      if(critlingGroup && critlingGroup.visible){
        // Compute world-facing direction so this works both in camera and in-room modes.
        const q = critlingGroup.getWorldQuaternion ? critlingGroup.getWorldQuaternion(new THREE.Quaternion()) : new THREE.Quaternion();
        const faceDir = new THREE.Vector3(1,0,0).applyQuaternion(q); // critling face (+X local)
        const base = worldBase();
        const toPlayer = new THREE.Vector3((base.px||0) - root.position.x, 0, (base.py||0) - root.position.z);
        if(toPlayer.lengthSq() < 0.0001) toPlayer.set(-faceDir.x,0,-faceDir.z);
        toPlayer.normalize();
        faceDir.y = 0; if(faceDir.lengthSq() < 0.0001) faceDir.set(1,0,0); faceDir.normalize();
        const facingPlayer = faceDir.dot(toPlayer) > 0.15;
        critlingGroup.traverse((o)=>{
          if(!o.isMesh) return;
          const part=o.userData.part;
          if(part==='eyeWhite' || part==='pupil') o.visible = facingPlayer;
        });
        if(redGlow) redGlow.visible = facingPlayer || biteT>0;
      }

      // bite + red essence (default/blind/trolios - same critling-style inspect)
      if(biteT>0 && (state.type==='critling' || state.type==='trolios') && !(state.type==='critling' && state.critlingVariant==='67') && critlingGroup){
        biteT = Math.max(0, biteT-dt);
        const p = 1 - (biteT/0.9);
        const lunge = p<0.35 ? (p/0.35) : (p<0.7 ? 1 : (1-(p-0.7)/0.3));
        critlingGroup.position.z = lunge * 0.28;
        const base = (state.critlingVariant==='blind'?1.18:1.0);
        critlingGroup.scale.setScalar(base * (1 + lunge*0.06));
        if(redGlow && redGlow.material){
          redGlow.material.opacity = Math.max(0, Math.sin(Math.PI*p) * 0.9);
          redGlow.scale.setScalar(1.1 + lunge*0.8);
        }
      } else if(critlingGroup) {
        critlingGroup.position.z += (0-critlingGroup.position.z)*Math.min(1,dt*8);
        const base = (state.critlingVariant==='blind'?1.18:1.0);
        const s = critlingGroup.scale.x + (base-critlingGroup.scale.x)*Math.min(1,dt*8);
        critlingGroup.scale.setScalar(s);
        if(redGlow && redGlow.material){ redGlow.material.opacity += (0-redGlow.material.opacity)*Math.min(1,dt*6); }
      }
    };
    raf = requestAnimationFrame(step);
  }

  function getNetState(){
    return {
      type: state.type,
      critlingVariant: state.critlingVariant,
      rushVariant: state.rushVariant,
      raised: !!state.raised,
      facing: state.facing,
      busy: !!state.busy,
      inspect: inspectT>0,
      bounce: rushBounceT>0,
      troliosShot: !!troliosShot
    };
  }

  function nearestOtherPlayer(){
    if(!(window.multiplayer)) return null;
    const myRoom = (typeof room!=='undefined') ? room : 1;
    let best=null, bestD=1e9;
    try{
      for(const [id,p] of (window.peers||new Map())){
        const d=p && p.d; if(!d || d.room!==myRoom || d.dead) continue;
        const px=(typeof player!=='undefined'&&player)?player.x:2.5;
        const py=(typeof player!=='undefined'&&player)?player.y:10.5;
        const dx=(d.x||0)-px, dy=(d.y||0)-py;
        const dist=Math.hypot(dx,dy);
        if(dist<bestD){ bestD=dist; best={id, name:d.name||id, x:d.x, y:d.y, level:d.level||0, dist}; }
      }
    }catch{}
    return best;
  }

  function isBossEntity(obj, kind=''){
    try{
      if(!obj) return false;
      if(kind==='restricted' || kind==='r3str1ct3d' || kind==='blindgiant') return true;
      if(obj === window.R3STR1CT3D) return true;
      if(obj.boss || obj.isBoss) return true;
      const k = String(kind||obj.kind||obj.type||obj.name||'').toLowerCase();
      if(k.includes('restricted') || k.includes('r3str')) return true;
      if(k.includes('blind') && (k.includes('giant') || k.includes('crat'))) return true; // blind cratling / blind giant
      if(obj.blind === true && (k.includes('crat') || k.includes('giant') || k==='blind')) return true;
    }catch{}
    return false;
  }

  function nearestAttackableEntity(){
    const px=(typeof player!=='undefined'&&player)?player.x:2.5;
    const py=(typeof player!=='undefined'&&player)?player.y:10.5;
    const out=[];
    try{
      // Rush (normal entity)
      if(typeof rush!=='undefined' && rush && (rush.state==='go' || rush.state==='warn') && !rush.banishing && !rush.gone && !isBossEntity(rush,'rush')){
        const d=Math.hypot((rush.x||0)-px,(rush.y||py)-py);
        out.push({kind:'rush', ref:rush, x:rush.x||0, y:rush.y||py, d});
      }
      // Ambush (normal entity)
      if(typeof amb!=='undefined' && amb && (amb.state==='go' || amb.state==='warn') && !amb.banishing && !amb.gone && !isBossEntity(amb,'ambush')){
        const d=Math.hypot((amb.x||0)-px,(amb.y||py)-py);
        out.push({kind:'ambush', ref:amb, x:amb.x||0, y:amb.y||py, d});
      }
      // Cratlings / other simple entities in crats list (exclude boss entities like blind cratling)
      if(typeof crats!=='undefined' && Array.isArray(crats)){
        for(const c of crats){
          if(!c || c.banishing || c.dead || c.gone) continue;
          const kind = String(c.kind||c.type||'cratling').toLowerCase();
          if(isBossEntity(c, kind)) continue;
          // extra explicit guard
          if(c.blind || kind==='blind' || kind==='blindcratling' || kind==='blind_cratling') continue;
          out.push({kind:'cratling', ref:c, x:c.x||0, y:c.y||0, d:Math.hypot((c.x||0)-px,(c.y||0)-py), label:c.label||c.name||kind});
        }
      }
      // Explicitly DO NOT target Restricted / R3STR1CT3D or any boss entities.
    }catch{}
    out.sort((a,b)=>a.d-b.d);
    return out[0]||null; // single entity
  }

  function killEntityTarget(t){
    if(!t) return;
    try{
      if(t.kind==='cratling'){
        if(typeof crats!=='undefined' || !Array.isArray(crats)) return;
        const c=t.ref;
        if(c && c.view){ try{ c.view.banishing=false; c.view.sink=3.8; }catch{} }
        // remove immediately
        try{ if(c && c.view && c.view.g && c.view.g.parent) c.view.g.parent.remove(c.view.g); }catch{}
        try{ crats = crats.filter(x=>x!==c); }catch{}
        try{ if(typeof cratViews!=='undefined' && Array.isArray(cratViews) && c && c.view) { /* cratViews cleaned by game systems */ } }catch{}
        try{ if(typeof say==='function') say('Trolios smashed a Cratling!',1.2);}catch{}
        return;
      }
      if(t.kind==='rush' && typeof rush!=='undefined' && rush){
        if(typeof startBanish==='function'){
          startBanish({kind:'Rush', ref:rush, x:rush.x||0, y:rush.y||0, level:(typeof player!=='undefined'&&player)?(player.level||0):0});
        } else {
          rush.banishing=true; rush.sink=0; rush.d=pathLen(roomPath)+1; rush.x=COLS+5; try{whoopStop&&whoopStop();}catch{}
        }
        try{ if(typeof say==='function') say('Trolios attacked Rush!',1.2);}catch{}
        return;
      }
      if(t.kind==='ambush' && typeof amb!=='undefined' && amb){
        if(typeof startBanish==='function'){
          startBanish({kind:'Ambush', ref:amb, x:amb.x||0, y:amb.y||0, level:(typeof player!=='undefined'&&player)?(player.level||0):0});
        } else {
          amb.banishing=true; amb.sink=0; amb.passes=amb.total-1; amb.d=amb.dir>0?pathLen(roomPath)+1:-1; try{ambStop&&ambStop();}catch{}
        }
        try{ if(typeof say==='function') say('Trolios attacked Ambush!',1.2);}catch{}
        return;
      }
    }catch(e){ console.warn('Trolios killEntityTarget failed', e); }
  }

  function shootTrolios(){
    if(state.type!=='trolios' || !state.raised || troliosShot) return;
    ensureUI(); tryMount();
    // Attack any single nearby entity (except boss entities like Restricted / Blind Cratling). Fallback to player.
    const entTarget = nearestAttackableEntity();
    const playerTarget = nearestOtherPlayer();
    const target = entTarget ? {kind:'entity', ent:entTarget, x:entTarget.x, y:entTarget.y, name:entTarget.label || entTarget.kind}
                 : (playerTarget ? {kind:'player', player:playerTarget, x:playerTarget.x, y:playerTarget.y, name:playerTarget.name, targetId:playerTarget.id} : null);
    if(!target){ try{ if(typeof say==='function') say('Trolios: no target nearby.',1.4);}catch{} return; }
    const base = worldBase();
    const sx = root ? root.position.x : base.x;
    const sz = root ? root.position.z : base.z;
    const sy = (base.floorH||0) + 0.9;
    const dx = target.x - sx, dz = target.y - sz;
    const dist = Math.max(0.001, Math.hypot(dx,dz));
    const pSpeed = (typeof player!=='undefined' && player && player.speed) ? player.speed : 3.2;
    const speed = pSpeed * 0.9; // 0.9x slower than player
    troliosShot = {
      x:sx,y:sy,z:sz,vx:(dx/dist)*speed,vz:(dz/dist)*speed,phase:'fly',roll:0,
      targetKind: target.kind,
      targetId: target.targetId || null,
      targetName: target.name || 'target',
      entKind: target.ent ? target.ent.kind : null,
      entRef: target.ent ? target.ent.ref : null
    };
    // message/effect
    try{ if(target.kind==='player' && window.mpSend) mpSend({type:'trolios_shot', targetId:target.targetId, fromName:(typeof myName!=='undefined'?myName:'Player')}); }catch{}
    try{ if(typeof say==='function') say(target.kind==='entity' ? ('Trolios attacks '+target.name+'!') : 'Trolios launched!',1.2);}catch{}
  }

  function startTrollJail(fromName){
    if(trollState) return;
    // Save return spot (friend/previous location)
    const ret = {
      room: (typeof room!=='undefined'?room:1),
      x: (typeof player!=='undefined'?player.x:2.5),
      y: (typeof player!=='undefined'?player.y:10.5),
      yaw: (typeof player!=='undefined'?player.yaw:0),
      pitch: (typeof player!=='undefined'?player.pitch:0),
      level: (typeof player!=='undefined'?player.level:0),
      floorH: (typeof player!=='undefined'?player.floorH:0)
    };
    trollState = {phase:'jail', t:60, fromName:fromName||'Trolios', ret, wireCooldown:0, hitCooldown:0};
    try{ if(typeof say==='function') say('YOU ARE TROLLED XD',2.5); }catch{}
  }

  function enterTrollChallenge(){
    if(!trollState) return;
    trollState.phase='challenge';
    trollState.rush = {x:3, y:3, vx:2.2, vz:1.8};
    trollState.amb = {x:18, y:16, vx:-2.1, vz:1.9};
    // Move player into a separate challenge arena (isolated room space)
    try{
      if(typeof hidden!=='undefined') hidden=null;
      if(typeof player!=='undefined'){
        player.x = 10.5; player.y = 16.5; player.level=0; player.floorH=0;
      }
    }catch{}
    try{ if(typeof say==='function') say('UNFAIR DEATH: survive Rush + Ambush!',2.5);}catch{}
  }

  function endTrollSurvived(){
    if(!trollState) return;
    const ret = trollState.ret;
    trollState = null;
    try{
      if(ret && typeof room!=='undefined'){
        // teleport back to friends/previous spot
        if(typeof enterRoom==='function' && ret.room!==room){ enterRoom(ret.room, false); }
      }
      if(typeof player!=='undefined' && ret){
        player.x=ret.x; player.y=ret.y; player.yaw=ret.yaw||0; player.pitch=ret.pitch||0; player.level=ret.level||0; player.floorH=ret.floorH||0;
      }
      if(typeof say==='function') say('You survived. Back to your friends.',2.0);
    }catch{}
  }

  function failTroll(){
    if(!trollState) return;
    trollState=null;
    try{ if(typeof die==='function' && !dead) die('rush'); }catch{}
  }

  function updateTroll(dt){
    if(!trollState) return;
    if(trollState.phase==='jail'){
      trollState.t -= dt;
      // keep player locked in jail area
      if(typeof player!=='undefined'){
        // jail room bounds around center
        player.x = Math.max(8.5, Math.min(12.5, player.x));
        player.y = Math.max(8.5, Math.min(12.5, player.y));
      }
      // overlay text
      const el = document.getElementById('trollJailMsg');
      if(el) el.innerHTML = '<div style="font:900 42px Arial;color:#7CFF7C;text-shadow:0 0 16px #000">YOU ARE TROLLED XD</div><div style="margin-top:8px;font:700 22px Arial;color:#fff">'+Math.ceil(Math.max(0,trollState.t))+'s</div>';
      if(trollState.t<=0){ enterTrollChallenge(); const el2=document.getElementById('trollJailMsg'); if(el2) el2.innerHTML=''; }
      return;
    }
    if(trollState.phase==='challenge'){
      trollState.wireCooldown = Math.max(0,(trollState.wireCooldown||0)-dt);
      trollState.hitCooldown = Math.max(0,(trollState.hitCooldown||0)-dt);
      const p = (typeof player!=='undefined') ? player : {x:10.5,y:10.5};
      // wire in middle (a line) that makes them bounce out of existence
      const wireX = 10.5;
      function stepEnt(ent, speedMul){
        // chase player (can see/follow)
        let dx = p.x - ent.x, dz = p.y - ent.y;
        const d = Math.max(0.001, Math.hypot(dx,dz));
        dx/=d; dz/=d;
        const spd = 3.2 * 1.15 * speedMul; // faster than normal feel
        ent.x += dx*spd*dt;
        ent.y += dz*spd*dt;
        // bounce off room bounds
        if(ent.x<1.5||ent.x>((typeof COLS!=='undefined'?COLS:24)-1.5)) ent.vx*=-1;
        if(ent.y<1.5||ent.y>((typeof ROWS!=='undefined'?ROWS:21)-1.5)) ent.vz*=-1;
        ent.x = Math.max(1.2, Math.min((typeof COLS!=='undefined'?COLS:24)-1.2, ent.x));
        ent.y = Math.max(1.2, Math.min((typeof ROWS!=='undefined'?ROWS:21)-1.2, ent.y));
        // hit wire => bounce out of existence
        if(Math.abs(ent.x - wireX) < 0.22 && !ent.gone){
          ent.gone = true;
          try{ if(typeof say==='function') say('It hit the wire and bounced out of existence!',1.2);}catch{}
        }
        // catch player
        if(!ent.gone && Math.hypot(ent.x-p.x, ent.y-p.y) < 0.9 && trollState.hitCooldown<=0){
          trollState.hitCooldown=1.0;
          failTroll();
        }
      }
      if(trollState.rush && !trollState.rush.gone) stepEnt(trollState.rush,1.0);
      if(trollState.amb && !trollState.amb.gone) stepEnt(trollState.amb,1.03);

      // draw simple overlay wire/hint
      const el = document.getElementById('trollJailMsg');
      if(el) el.innerHTML = '<div style="font:800 18px Arial;color:#fff">UNFAIR DEATH: survive Rush + Ambush. Lure them into the middle wire.</div>';

      if((!trollState.rush || trollState.rush.gone) && (!trollState.amb || trollState.amb.gone)){
        endTrollSurvived();
        const el2=document.getElementById('trollJailMsg'); if(el2) el2.innerHTML='';
      }
    }
  }

  function ensureTrollOverlay(){
    let el=document.getElementById('trollJailMsg');
    if(!el){ el=document.createElement('div'); el.id='trollJailMsg'; el.style.cssText='position:fixed;left:50%;top:10%;transform:translateX(-50%);z-index:9999;text-align:center;pointer-events:none'; document.body.appendChild(el); }
    return el;
  }


  function makeRemoteBuddy(){
    // lightweight remote buddy view (same shapes as local)
    if(typeof THREE==='undefined') return null;
    const g = new THREE.Group();
    g.name='remoteBuddy';
    g.visible=false;
    g.scale.setScalar(0.55);
    // critling
    const crit = new THREE.Group(); g.add(crit);
    const black = new THREE.MeshBasicMaterial({color:0x000000});
    const white = new THREE.MeshBasicMaterial({color:0xffffff});
    const headM = new THREE.Mesh(new THREE.SphereGeometry(1,14,12), black.clone()); headM.scale.set(.78,.72,.7); crit.add(headM);
    for(const z of [-.42,.42]){ const ear=new THREE.Mesh(new THREE.ConeGeometry(.14,.55,5), black.clone()); ear.scale.set(1.5,1.2,1.5); ear.position.set(-.05,.82,z); ear.rotation.x=z>0?.3:-.3; crit.add(ear); }
    const pupils=[];
    for(const z of [-.34,.34]){ const eye=new THREE.Mesh(new THREE.SphereGeometry(1,14,12), white.clone()); eye.position.set(.62,.12,z); eye.scale.setScalar(.17); eye.userData.part='eyeWhite'; crit.add(eye); const pupil=new THREE.Mesh(new THREE.BoxGeometry(1,1,1), black.clone()); pupil.position.set(.8,.12,z); pupil.scale.set(.09,.09,.09); pupil.userData.part='pupil'; crit.add(pupil); pupils.push(pupil);} 
    const redGlowM=new THREE.Mesh(new THREE.SphereGeometry(.28,12,10), new THREE.MeshBasicMaterial({color:0xff2a2a, transparent:true, opacity:0})); redGlowM.position.set(.72,-.02,0); crit.add(redGlowM);
    crit.rotation.y = 0;
    // 67
    const sixSeven=new THREE.Group(); g.add(sixSeven); sixSeven.visible=false;
    function make67Texture(){ const c=document.createElement('canvas'); c.width=512; c.height=256; const ctx=c.getContext('2d'); ctx.clearRect(0,0,c.width,c.height); ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.lineJoin='round'; ctx.font='900 220px Arial Black, Impact, sans-serif'; ctx.lineWidth=22; ctx.strokeStyle='#1a1a1a'; ctx.strokeText('67',256,140); const grad=ctx.createLinearGradient(0,40,0,220); grad.addColorStop(0,'#ffffff'); grad.addColorStop(1,'#d9d9d9'); ctx.fillStyle=grad; ctx.fillText('67',256,140); const t=new THREE.CanvasTexture(c); t.needsUpdate=true; return t; }
    const sign=new THREE.Mesh(new THREE.PlaneGeometry(1.85,0.95), new THREE.MeshBasicMaterial({map:make67Texture(), transparent:true, side:THREE.DoubleSide})); sign.position.set(0,0.52,0.02); sixSeven.add(sign);
    for(const side of [-1,1]){ const eyeWhite=new THREE.Mesh(new THREE.SphereGeometry(0.075,14,12), new THREE.MeshBasicMaterial({color:0xffffff})); eyeWhite.position.set(side*0.09,0.56,0.10); sixSeven.add(eyeWhite); const pupil=new THREE.Mesh(new THREE.SphereGeometry(0.032,12,10), new THREE.MeshBasicMaterial({color:0x222222})); pupil.position.set(side*0.09,0.55,0.15); sixSeven.add(pupil); }
    // rush
    const rush=new THREE.Group(); g.add(rush); rush.visible=false;
    const rBody=new THREE.Mesh(new THREE.SphereGeometry(0.78,18,14), new THREE.MeshBasicMaterial({color:0x000000})); rBody.position.set(0,0.1,0); rush.add(rBody);
    function mkEye(z){ const eg=new THREE.Group(); eg.position.set(0.58,0.18,z); const core=new THREE.Mesh(new THREE.SphereGeometry(0.12,12,10), new THREE.MeshBasicMaterial({color:0x00e5ff})); const glow=new THREE.Mesh(new THREE.SphereGeometry(0.26,12,10), new THREE.MeshBasicMaterial({color:0x00cfe8, transparent:true, opacity:0.45})); eg.add(core); eg.add(glow); rush.add(eg); return {core,glow}; }
    const re1=mkEye(-0.19), re2=mkEye(0.19);
    const smile=new THREE.Group(); smile.visible=false; rush.add(smile);
    for(let i=0;i<8;i++){ const tth=new THREE.Mesh(new THREE.BoxGeometry(0.02,0.11,0.06), new THREE.MeshBasicMaterial({color:0xffffff})); tth.position.set(0.72, -0.14, -0.21 + i*0.06); smile.add(tth); }
    const grin=new THREE.Mesh(new THREE.TorusGeometry(0.24,0.045,10,28,Math.PI), new THREE.MeshBasicMaterial({color:0x101010})); grin.position.set(0.70,-0.04,0); grin.rotation.y=Math.PI/2; grin.rotation.z=Math.PI; smile.add(grin);

    // restricted (simple remote placeholder)
    const restricted=new THREE.Group(); g.add(restricted); restricted.visible=false;
    const rBody2=new THREE.Mesh(new THREE.CapsuleGeometry(0.28,0.7,4,8), new THREE.MeshBasicMaterial({color:0x7f8791}));
    rBody2.position.y=0.75; restricted.add(rBody2);
    const rHead=new THREE.Mesh(new THREE.SphereGeometry(0.28,12,10), new THREE.MeshBasicMaterial({color:0xcfd5dc}));
    rHead.position.y=1.35; restricted.add(rHead);
    const rEye1=new THREE.Mesh(new THREE.BoxGeometry(0.06,0.06,0.02), new THREE.MeshBasicMaterial({color:0x111111})); rEye1.position.set(-0.08,1.37,0.26); restricted.add(rEye1);
    const rEye2=rEye1.clone(); rEye2.position.x=0.08; restricted.add(rEye2);

    g.userData.crit=crit; g.userData.sixSeven=sixSeven; g.userData.rush=rush; g.userData.restricted=restricted;
    g.userData.head=headM; g.userData.pupils=pupils; g.userData.redGlow=redGlowM;
    g.userData.rBody=rBody; g.userData.re=[re1,re2]; g.userData.smile=smile;

    g.userData.apply = function(net){
      const type = net && (net.type==='rush'||net.type==='restricted'||net.type==='trolios'||net.type==='critling') ? net.type : 'critling';
      const cv = (net && net.critlingVariant) || 'default';
      const rv = (net && net.rushVariant) || 'rush';
      const raised = !!(net && net.raised);
      g.visible = raised;
      crit.visible = (type==='critling' || type==='trolios') && cv!=='67';
      sixSeven.visible = type==='critling' && cv==='67';
      rush.visible = type==='rush';
      restricted.visible = type==='restricted';
      g.position.y = 0.95;
      g.position.x = -0.85; // left side relative to avatar
      g.position.z = 0.55;
      if(crit.visible){
        const isTrolios = type==='trolios';
        const blind=!isTrolios && cv==='blind';
        const bodyCol = isTrolios ? 0x6ea58a : (blind?0x8f9498:0x000000);
        headM.material.color.setHex(bodyCol);
        crit.children.forEach(o=>{ if(o.isMesh && o.geometry && o.geometry.type==='ConeGeometry' && o.material.color) o.material.color.setHex(bodyCol); });
        crit.scale.setScalar(isTrolios ? 1.05 : (blind?1.18:1.0));
        crit.rotation.y = (net && net.facing==='forward') ? -Math.PI/2 : Math.PI/2;
      }
      if(rush.visible){
        const rushCol = rv==='rush'?0x000000:(rv==='rash'?0xc41212:0x1a4fd6);
        const eyeCol = rv==='crash'?0x5dff7a:0x00e5ff;
        const glowCol = rv==='crash'?0x2dff5a:0x00cfe8;
        rBody.material.color.setHex(rushCol);
        re1.core.material.color.setHex(eyeCol); re2.core.material.color.setHex(eyeCol);
        re1.glow.material.color.setHex(glowCol); re2.glow.material.color.setHex(glowCol);
        smile.visible = (rv==='rash');
        rush.rotation.y = (net && net.facing==='forward') ? -Math.PI/2 : Math.PI/2;
      }
      if(sixSeven.visible){ sixSeven.rotation.y = (net && net.facing==='forward') ? Math.PI : 0; }
      if(restricted.visible){ restricted.rotation.y = (net && net.facing==='forward') ? -Math.PI/2 : Math.PI/2; }
    };
    return g;
  }

  // Public API / settings hook
  window.CritlingBuddy = {
    mount: ensureUI,
    setVariant(v){ applyVariant(v); saveVariant(); }, // compat
    getVariant(){ return state.type==='critling' ? state.critlingVariant : state.rushVariant; },
    setType,
    getType(){ return state.type; },
    setCritlingVariant,
    setRushVariant,
    toggle: toggleRaise,
    isRaised(){ return !!state.raised; },
    inspect(){ onRightClick(); },
    turn(){ onLeftClick(); },
    shootTrolios,
    getNetState,
    makeRemoteBuddy,
    handleNetMessage(msg){
      try{
        if(!msg) return;
        if(msg.type==='trolios_hit' && msg.targetId && typeof myID!=='undefined' && msg.targetId===myID){
          ensureTrollOverlay();
          startTrollJail(msg.fromName||'Trolios');
        }
      }catch{}
    }
  };

  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', ensureUI, {once:true});
  else ensureUI();
})();
