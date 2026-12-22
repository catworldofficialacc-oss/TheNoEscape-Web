/* The No Escape - R3STR1CT3D in Room 100 (native Three.js, no GLB room geometry) */
(()=>{
  const S = 8.97498893737793; // authoring room scale in RESTRICTEDENTRANCEANIMATION.glb
  const END_HOLE = (window.END_HOLE)||{x0:14.6,x1:17.6,y0:9.0,y1:12.0};
  const HOLE_CX = (END_HOLE.x0+END_HOLE.x1)/2;
  const HOLE_CZ = (END_HOLE.y0+END_HOLE.y1)/2;
  const FILES = {
    entrance: 'assets/models/r3str1ct3d/NewEntranceAnimation.glb',
    walk: 'assets/models/r3str1ct3d/Walking.glb',
    jumpscare: 'assets/models/r3str1ct3d/R3STR1CT3DJumpscare.glb',
    electrocuted: 'assets/models/r3str1ct3d/eletrocuted.glb'
  };

  const state = {
    ready:false, loading:false, failed:false,
    roomActive:false, triggered:false, mode:'idle', // idle|entrance|stalk|chase|jumpscare|electrocuted|down
    group:null, mixer:null, actions:{}, clips:{}, model:null,
    clock:new THREE.Clock(false),
    base:null, // base transform for room 100
    lastT:0,
    chaseCooldown:0,
    seenPlayer:false,
    water:null, wire:null, wireConnected:false, electrocuted:false,
    playerSpot:0,
    spawnPos:new THREE.Vector3(HOLE_CX, (window.UPPER_H||3.4)+.1, HOLE_CZ),
    tmpV:new THREE.Vector3(), tmpV2:new THREE.Vector3(), tmpQ:new THREE.Quaternion(), tmpM:new THREE.Matrix4(),
  };
  window.R3STR1CT3D = state; state.updateCutsceneCamera=updateCutsceneCamera; state.endEntranceCutscene=endEntranceCutscene;

  function log(...a){ try{ console.log('[R3STR1CT3D]',...a); }catch{} }
  function saySafe(msg,t){ try{ if(typeof say==='function') say(msg,t); }catch{} }
  const R3_VER='v142';
  setTimeout(()=>{ try{ if(typeof say==='function' && window.room===100) say('R3 script '+R3_VER+' ready',1.2); }catch{} }, 800);

  function disposeObj(obj){
    if(!obj) return;
    obj.traverse?.(o=>{
      if(o.isMesh){
        o.geometry?.dispose?.();
        const ms = Array.isArray(o.material)?o.material:[o.material];
        for(const m of ms){ if(!m) continue; for(const k in m){ const v=m[k]; if(v&&v.isTexture) v.dispose?.(); } m.dispose?.(); }
      }
    });
  }

  function clearGroup(){
    if(state.group){
      try{ state.group.parent?.remove(state.group); }catch{}
      disposeObj(state.group);
    }
    state.group=null; state.mixer=null; state.actions={}; state.model=null;
  }

  function cloneSkinned(source){
    // source is Object3D containing skinned mesh/bones
    const clone = source.clone(true);
    const srcSkinned=[]; const cloneSkinned=[];
    source.traverse(o=>{ if(o.isSkinnedMesh) srcSkinned.push(o); });
    clone.traverse(o=>{ if(o.isSkinnedMesh) cloneSkinned.push(o); });
    const srcBones=[]; const cloneBones=[];
    source.traverse(o=>{ if(o.isBone) srcBones.push(o); });
    clone.traverse(o=>{ if(o.isBone) cloneBones.push(o); });
    const boneMap = new Map();
    for(let i=0;i<srcBones.length;i++) boneMap.set(srcBones[i], cloneBones[i]);
    for(let i=0;i<srcSkinned.length;i++){
      const s=srcSkinned[i], c=cloneSkinned[i];
      const srcSkeleton=s.skeleton;
      const bones = srcSkeleton.bones.map(b=>boneMap.get(b)||cloneBones.find(cb=>cb.name===b.name)||b);
      const boneInverses = srcSkeleton.boneInverses.map(m=>m.clone());
      c.bind(new THREE.Skeleton(bones,boneInverses), c.bindMatrix.clone());
    }
    return clone;
  }

  function findCharacterRoot(gltf){
    // Prefer R3STR1CT3D_RigReady mesh or any skinned mesh
    let meshNode=null;
    gltf.scene.traverse(o=>{ if(!meshNode && o.isSkinnedMesh) meshNode=o; });
    // climb to armature/root that contains skeleton
    if(!meshNode) return gltf.scene;
    let root = meshNode;
    while(root.parent && root.parent !== gltf.scene) root=root.parent;
    // if root is armature with just character, keep it; else use scene
    return root || gltf.scene;
  }

  function normalizeEntrance(root, gltf){
    // Align authored entrance room to in-game Room 100 so camera/animation are proportional.
    // NewEntranceAnimation.glb floor bounds local ~[0,-0.198,0]-[20,3.438,20], scale S.
    const wrap = new THREE.Group();
    wrap.name='R3STR1CT3D_wrap';
    wrap.add(root);
    wrap.scale.setScalar(1/S);
    wrap.position.set(0,0,0);
    wrap.updateMatrixWorld(true);
    // Prefer floor-based alignment for room proportionality.
    let floorNode=null;
    wrap.traverse(o=>{ if(!floorNode && /^Floor$/i.test(o.name||'')) floorNode=o; });
    if(floorNode){
      const fb=new THREE.Box3().setFromObject(floorNode);
      const fmin=fb.min, fmax=fb.max;
      // Map GLB floor to Room 100 upper floor. Center 20x20 authored room in 24x21 game room.
      const gameMinX=(24-20)/2, gameMinZ=(21-20)/2;
      const gameY=(window.UPPER_H||3.4);
      wrap.position.x += gameMinX - fmin.x;
      wrap.position.z += gameMinZ - fmin.z;
      wrap.position.y += gameY - fmin.y; // place floor base at upper floor
    } else {
      // Fallback: armature-to-hole alignment
      let arm=null;
      wrap.traverse(o=>{ if(!arm && /Armature\.002$|^Armature\.002$/i.test(o.name||'')) arm=o; });
      if(!arm) wrap.traverse(o=>{ if(!arm && /Armature/i.test(o.name||'')) arm=o; });
      const src=new THREE.Vector3();
      if(arm) arm.getWorldPosition(src); else { const b=new THREE.Box3().setFromObject(wrap); b.getCenter(src); }
      const dst=new THREE.Vector3(HOLE_CX,(window.UPPER_H||3.4)+2.35,HOLE_CZ);
      wrap.position.copy(dst).sub(src);
    }
    wrap.updateMatrixWorld(true);
    return wrap;
  }

  function normalizeSimple(root){
    // walk/jumpscare/electrocuted are character only; authored around similar scale?
    // These files show mesh bounds large in walking/jumpscare; inspect by bounding box and fit to ~2m height.
    const wrap = new THREE.Group();
    wrap.add(root);
    const box = new THREE.Box3().setFromObject(wrap);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    if(size.y>0.001){
      const targetH = 2.45;
      const s = targetH/size.y;
      wrap.scale.setScalar(s);
      wrap.updateMatrixWorld(true);
      const b2=new THREE.Box3().setFromObject(wrap);
      const c2=b2.getCenter(new THREE.Vector3());
      wrap.position.sub(c2);
      wrap.position.y += (b2.getSize(new THREE.Vector3()).y/2);
    }
    return wrap;
  }

  function pickClip(gltf, preferredNames=[]){
    const clips = gltf.animations||[];
    for(const n of preferredNames){ const c=clips.find(x=>x.name===n || (x.name||'').toLowerCase().includes(n.toLowerCase())); if(c) return c; }
    return clips[0]||null;
  }

  async function loadAll(){
    if(state.loading||state.ready) return;
    if(typeof THREE==='undefined' || !THREE.GLTFLoader){ state.failed=true; log('GLTFLoader missing'); return; }
    state.loading=true;
    const loader = new THREE.GLTFLoader();
    const load = (url)=>new Promise((res,rej)=>loader.load(url,res,undefined,rej));
    try{
      const [entrance, walk, jumpscare, electrocuted] = await Promise.all([
        load(FILES.entrance), load(FILES.walk), load(FILES.jumpscare), load(FILES.electrocuted)
      ]);
      state.gltfs = {entrance, walk, jumpscare, electrocuted};
      // prepare clips
      // Untitled.glb entrance animation: use the character rig clip plus the
      // R3STR1CT3D_RigReady transform clip. Ignore CameraAction/WallAction so
      // no GLB room/camera objects are added in-game.
      state.clips.entranceRig = pickClip(entrance, ['Armature.002Action']);
      state.clips.entranceBody = pickClip(entrance, ['FullBody_RigAction']);
      state.clips.entranceNode = pickClip(entrance, ['R3STR1CT3D_RigReadyAction']);
      state.clips.entranceCam = pickClip(entrance, ['CameraAction']);
      const entranceTracks=[];
      let entranceDuration=0;
      for(const c of [state.clips.entranceRig, state.clips.entranceNode, state.clips.entranceCam]){
        if(!c) continue;
        entranceDuration=Math.max(entranceDuration, c.duration||0);
        for(const tr of (c.tracks||[])) entranceTracks.push(tr.clone ? tr.clone() : tr);
      }
      state.clips.entrance = new THREE.AnimationClip('UntitledEntrance', entranceDuration, entranceTracks);
      state.clips.walk = pickClip(walk, ['Armature.001Action','Walk']);
      state.clips.jumpscare = pickClip(jumpscare, ['Armature.001Action','Jumpscare']);
      state.clips.electrocuted = pickClip(electrocuted, ['Armature.002Action','electrocuted']);
      // Build entrance from full GLB scene so CameraAction/rig actions bind correctly.
      const entrRoot = entrance.scene;
      // Remove player-model rigs; keep R3 Armature.002 + camera.
      try{
        const toRemove=[];
        entrRoot.traverse(o=>{ if(/^(Headless_Rig|FullBody_Rig)$/i.test(o.name||'')) toRemove.push(o); });
        toRemove.forEach(o=>{ try{o.parent?.remove(o);}catch{} });
      }catch{}
      // Hide room/environment meshes and static non-skinned R3 placeholder mesh.
      const hideNames = /^(Wall|Floor|Ceiling|Book|BrownBook|Code\d+|Cube|MetalBody|MetalDark|MetalTrim|Paper|Plane|Light\.?\d*|Speaker\.?\d*)$/i;
      entrRoot.traverse(o=>{
        if(o.isMesh){
          const n=o.name||'';
          if(hideNames.test(n) || /^(wall|floor|ceiling|book|code\d*|metal|paper|plane)$/i.test(n) || /^Cube$/i.test(n) || /^R3STR1CT3D_RigReady$/i.test(n)){
            o.visible=false; o.userData._r3hide=true;
          }
        }
      });
      const entrWrap = normalizeEntrance(entrRoot, entrance);
      entrWrap.visible = false;
      entrWrap.traverse(o=>{ o.frustumCulled=false; if(o.isMesh && !o.userData._r3hide){ o.castShadow=false; o.receiveShadow=true; o.visible=true; if(o.material){ const ms=Array.isArray(o.material)?o.material:[o.material]; ms.forEach(m=>{ try{ m.transparent=false; m.opacity=1; m.depthWrite=true; m.side=THREE.DoubleSide; if('emissive' in m){ m.emissive=m.emissive||new THREE.Color(0x222222); m.emissiveIntensity=Math.max(m.emissiveIntensity||0,0.35); } m.needsUpdate=true; }catch{} }); }} });
      // Inject skinned R3 mesh from walk GLB and bind to entrance Armature.002 skeleton.
      try{
        const skinnedSrc = walk.scene;
        let srcMesh=null; skinnedSrc.traverse(o=>{ if(!srcMesh && o.isSkinnedMesh && /R3STR1CT3D/i.test(o.name||'')) srcMesh=o; });
        if(!srcMesh) skinnedSrc.traverse(o=>{ if(!srcMesh && o.isSkinnedMesh) srcMesh=o; });
        if(srcMesh){
          const mesh = srcMesh.clone(false);
          mesh.name='R3STR1CT3D_RigReady_Injected';
          mesh.frustumCulled=false; mesh.castShadow=false; mesh.receiveShadow=true; mesh.visible=true;
          const mat=mesh.material; const ms=Array.isArray(mat)?mat:[mat];
          ms.forEach(m=>{ try{ m.transparent=false; m.opacity=1; m.depthWrite=true; m.side=THREE.DoubleSide; if('emissive' in m){ m.emissive=m.emissive||new THREE.Color(0x222222); m.emissiveIntensity=Math.max(m.emissiveIntensity||0,0.35); } m.needsUpdate=true; }catch{} });
          // Find entrance Armature.002 bones
          const boneByName=new Map();
          entrWrap.traverse(o=>{ if(o.isBone) boneByName.set(o.name,o); });
          const srcSk = srcMesh.skeleton;
          const bones = srcSk.bones.map(b=>boneByName.get(b.name)||null).filter(Boolean);
          if(bones.length === srcSk.bones.length){
            mesh.bind(new THREE.Skeleton(bones, srcSk.boneInverses.map(m=>m.clone())), mesh.bindMatrix.clone());
            // Attach to same parent as Armature.002 or to entrWrap
            let arm=null; entrWrap.traverse(o=>{ if(!arm && /^Armature\.002$/i.test(o.name||'')) arm=o; });
            (arm?.parent || entrWrap).add(mesh);
            console.log('[R3STR1CT3D] injected skinned R3 mesh bound to entrance skeleton');
          } else {
            console.warn('[R3STR1CT3D] could not bind injected mesh, bone match', bones.length, '/', srcSk.bones.length);
          }
        }
      }catch(e){ console.warn('[R3STR1CT3D] inject failed', e); }
      state.group = new THREE.Group();
      state.group.name = 'R3STR1CT3D';
      state.group.visible = false;
      state.base = entrWrap;
      state.group.add(entrWrap);
      // prebuild alt models for clip compatibility (different skeleton names sometimes)
      function prepAlt(gltf,key){
        const root=findCharacterRoot(gltf);
        const wrap=normalizeSimple(root);
        wrap.visible=false;
        wrap.userData.key=key;
        wrap.traverse(o=>{ o.frustumCulled=false; if(o.isMesh){ o.castShadow=false; o.receiveShadow=true; o.visible=true; if(o.material){ const ms=Array.isArray(o.material)?o.material:[o.material]; ms.forEach(m=>{ try{ m.transparent=false; m.opacity=1; m.depthWrite=true; m.side=THREE.DoubleSide; if('emissive' in m){ m.emissive=m.emissive||new THREE.Color(0x222222); m.emissiveIntensity=Math.max(m.emissiveIntensity||0,0.35); } m.needsUpdate=true; }catch{} }); }} });
        state.group.add(wrap);
        return wrap;
      }
      state.alt = {
        walk: prepAlt(walk,'walk'),
        jumpscare: prepAlt(jumpscare,'jumpscare'),
        electrocuted: prepAlt(electrocuted,'electrocuted')
      };
      // mixers/actions per visible model
      state.mixers = {};
      function makeMixer(key, wrap, clip){
        const m = new THREE.AnimationMixer(wrap);
        const a = clip ? m.clipAction(clip) : null;
        if(a){
          a.clampWhenFinished=true; a.enabled=true;
          // Log binding issues for entrance
          if(key==='entrance'){
            try{
              const bindings = a.getRoot ? null : null;
              let unbound=0;
              for(const tr of (clip.tracks||[])){
                const nodeName = (tr.name||'').split('.')[0];
                let found=false;
                wrap.traverse(o=>{ if(!found && o.name===nodeName) found=true; });
                if(!found) unbound++;
              }
              console.log('[R3STR1CT3D] entrance tracks', clip.tracks.length, 'unboundNodes', unbound);
            }catch(e){}
          }
        }
        state.mixers[key] = {mixer:m, action:a, wrap};
      }
      makeMixer('entrance', entrWrap, state.clips.entrance);
      makeMixer('walk', state.alt.walk, state.clips.walk);
      makeMixer('jumpscare', state.alt.jumpscare, state.clips.jumpscare);
      makeMixer('electrocuted', state.alt.electrocuted, state.clips.electrocuted);
      // Capture GLB camera for entrance cutscene
      try{
        let camNode=null;
        entrWrap.traverse(o=>{ if(o.isCamera) camNode=o; });
        if(!camNode) entrWrap.traverse(o=>{ if(!camNode && /^Camera(\.\d+)?$/i.test(o.name||'')) camNode=o; });
        state.cutsceneCamNode = camNode;
        console.log('[R3STR1CT3D] cutscene cam node', !!camNode, camNode?.name, camNode?.isCamera);
      }catch(e){ console.warn('[R3STR1CT3D] cam capture failed', e); }
      // add to world later
      state.ready=true; state.loading=false;
      log('loaded');
      if(state.roomActive) attachToWorld();
      try{ if(window.room===100) saySafe('R3STR1CT3D assets loaded.',1.2); }catch{}
    }catch(err){
      console.error('[R3STR1CT3D] load failed', err);
      state.failed=true; state.loading=false;
    }
  }

  function getWorldRoot(){ return window.world || window.scene || null; }
  function attachToWorld(){
    if(!state.ready || !state.group) return;
    const w = getWorldRoot() || window.scene;
    if(w && state.group.parent !== w){
      try{ state.group.parent?.remove(state.group); }catch{}
      w.add(state.group);
    }
    // Fallback: if world exists but not in scene graph, add to scene
    try{
      const sc = window.scene;
      if(sc && w && w!==sc && !w.parent) sc.add(w);
      if(sc && !state.group.parent) sc.add(state.group);
    }catch{}
  }

  function hideAllModels(){
    if(state.base) state.base.visible=false;
    for(const k in (state.alt||{})) state.alt[k].visible=false;
  }

  function setMode(mode){
    if(!state.ready) return;
    state.mode = mode;
    hideAllModels();
    const m = state.mixers[mode] || state.mixers.entrance;
    if(!m) return;
    m.wrap.visible = true;
    // align alt models to current group position/rotation in room
    if(mode!=='entrance'){
      // place at state.worldPos
      const p = state.worldPos || new THREE.Vector3(HOLE_CX, window.UPPER_H||3.4, HOLE_CZ+0.8);
      state.worldPos = p.clone();
      m.wrap.position.copy(p);
      m.wrap.rotation.y = state.yaw || 0;
      m.wrap.visible = true;
      // alt wraps were normalized around origin; lift to floor
      // normalizedSimple already centered on ground
    }
    // reset/play action
    for(const k in state.mixers){ const mm=state.mixers[k]; if(mm.action){ mm.action.stop(); } }
    if(m.action){
      m.action.reset();
      m.action.paused=false;
      m.action.setLoop(mode==='walk'||mode==='stalk'||mode==='chase' ? THREE.LoopRepeat : THREE.LoopOnce, mode==='walk'||mode==='stalk'||mode==='chase'?Infinity:1);
      m.action.clampWhenFinished = (mode!=='walk'&&mode!=='stalk'&&mode!=='chase');
      m.action.fadeIn?.(0.1);
      m.action.play();
    }
    state.activeMixer = m;
  }

  function ensureWaterAndWire(){
    if(!state.roomActive || state.water) return;
    const w = window.world || window.scene; if(!w) return;
    // puddle near stairs/lower area from hole drop
    const puddle = new THREE.Group();
    puddle.name='R3STR1CT3D_puddle';
    const mat = new THREE.MeshBasicMaterial({color:0x3a78c8, transparent:true, opacity:0.45});
    const geo = new THREE.CircleGeometry(0.85, 24);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI/2;
    mesh.position.set(HOLE_CX-1.2, (window.UPPER_H||3.4)+0.02, HOLE_CZ+0.8);
    puddle.add(mesh);
    w.add(puddle);
    state.water = {group:puddle, mesh, pos:mesh.position.clone(), r:0.9, electrified:false};

    // wire pickup on lower floor
    const wire = new THREE.Group();
    wire.name='R3STR1CT3D_wire';
    const cableMat = (THREE.MeshStandardMaterial ? new THREE.MeshStandardMaterial({color:0x222222, metalness:0.2, roughness:0.8}) : new THREE.MeshLambertMaterial({color:0x222222}));
    const plugMat = (THREE.MeshStandardMaterial ? new THREE.MeshStandardMaterial({color:0xb33a2a, metalness:0.1, roughness:0.6}) : new THREE.MeshLambertMaterial({color:0xb33a2a}));
    for(let i=0;i<8;i++){
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.03,0.03,0.32,8), cableMat);
      seg.rotation.z = Math.PI/2;
      seg.position.set(3.5 + i*0.28, 0.06, 6.5 + Math.sin(i*0.8)*0.08);
      seg.rotation.y = Math.sin(i*0.6)*0.5;
      wire.add(seg);
    }
    const plug = new THREE.Mesh(new THREE.BoxGeometry(0.18,0.08,0.12), plugMat);
    plug.position.set(5.8,0.07,6.5); wire.add(plug);
    w.add(wire);
    state.wire = {group:wire, pos:new THREE.Vector3(4.7,0.2,6.5), taken:false, connected:false};
  }

  function cleanupRoom(){
    state.roomActive=false; state.triggered=false; state.mode='idle'; state.electrocuted=false; state.wireConnected=false;
    if(state.group){ state.group.visible=false; hideAllModels(); }
    for(const k in state.mixers){ try{ state.mixers[k].action?.stop(); }catch{} }
    if(state.water?.group){ try{ state.water.group.parent?.remove(state.water.group); }catch{} disposeObj(state.water.group); }
    if(state.wire?.group){ try{ state.wire.group.parent?.remove(state.wire.group); }catch{} disposeObj(state.wire.group); }
    state.water=null; state.wire=null; state.worldPos=null;
  }

  function startEntranceCutscene(){
    state.cutscene=true;
    try{
      const cam = window.camera;
      if(cam){
        state.savedCam = {pos:cam.position.clone(), quat:cam.quaternion.clone(), fov:cam.fov};
      }
      // Lock controls and prevent death during cutscene
      window.r3Cutscene=true;
    }catch(e){ console.warn('[R3STR1CT3D] cutscene start err',e); }
  }
  function endEntranceCutscene(){
    if(!state.cutscene) return;
    state.cutscene=false;
    try{ window.r3Cutscene=false; }catch{}
    try{
      const cam = window.camera;
      if(cam && state.savedCam){
        cam.position.copy(state.savedCam.pos);
        cam.quaternion.copy(state.savedCam.quat);
        if(typeof state.savedCam.fov==='number'){ cam.fov=state.savedCam.fov; cam.updateProjectionMatrix(); }
      }
      state.savedCam=null;
    }catch(e){ console.warn('[R3STR1CT3D] cutscene end err',e); }
  }
  function updateCutsceneCamera(){
    if(!state.cutscene) return;
    const cam = window.camera;
    const node = state.cutsceneCamNode;
    if(!cam || !node) return;
    try{
      node.updateMatrixWorld(true);
      const wp=new THREE.Vector3(), wq=new THREE.Quaternion(), ws=new THREE.Vector3();
      node.matrixWorld.decompose(wp,wq,ws);
      cam.position.copy(wp);
      cam.quaternion.copy(wq);
      // Many GLB cameras export as PerspectiveCamera; copy FOV if present.
      const srcCam = node.isCamera ? node : (node.children||[]).find(c=>c.isCamera);
      if(srcCam && typeof srcCam.fov==='number'){
        if(Math.abs(cam.fov-srcCam.fov)>0.01){ cam.fov=srcCam.fov; cam.updateProjectionMatrix(); }
      }
      cam.updateMatrixWorld(true);
    }catch(e){}
  }

  function startEntrance(opts={}){
    if(!state.ready || state.triggered || !state.roomActive) { log('startEntrance skip',{ready:state.ready,triggered:state.triggered,roomActive:state.roomActive}); try{saySafe('R3 spawn skip: '+(!state.ready?'loading':state.triggered?'already':'not active'),1.8)}catch{} return; }
    attachToWorld();
    state.triggered=true;
    state.group.visible=true;
    state.worldPos = new THREE.Vector3(HOLE_CX, window.UPPER_H||3.4, HOLE_CZ);
    state.yaw = Math.PI; // facing into room roughly
    setMode('entrance');
    startEntranceCutscene();
    log('entrance started');
    try{ saySafe('R3STR1CT3D entrance started.', 1.6); }catch{}
    // when entrance finishes, switch to stalk on upper floor then drop/chase behavior
    const m = state.mixers.entrance;
    if(m?.mixer){
      const onFinish = (e)=>{
        if(e.action !== m.action) return;
        m.mixer.removeEventListener('finished', onFinish);
        endEntranceCutscene();
        // after entrance, place at upper floor near hole
        state.worldPos = new THREE.Vector3(HOLE_CX, window.UPPER_H||3.4, HOLE_CZ+0.8);
        state.yaw = Math.PI;
        setMode('walk');
        state.mode='stalk';
        saySafe('Something came out of the hole...', 2.6);
      };
      m.mixer.addEventListener('finished', onFinish);
    } else {
      endEntranceCutscene();
    }
  }

  function distToPlayer(){
    const p = window.player; if(!p || !state.worldPos) return Infinity;
    const py = (p.level===1?(window.UPPER_H||3.4):0) + 0.9;
    return Math.hypot((p.x-state.worldPos.x), ((p.level===1?(window.UPPER_H||3.4):0)-state.worldPos.y), (p.y-state.worldPos.z));
  }

  function update(dt){
    updateWander(dt);
    if(!state.ready || !state.roomActive || !state.group) return;
    attachToWorld();
    if(state.triggered) state.group.visible = true;
    // Tick mixer during fuse view too so entrance cutscene plays.
    if(state.activeMixer?.mixer) try{ state.activeMixer.mixer.update(dt); }catch{}
    if(state.cutscene) updateCutsceneCamera();
    if(state.mode!=='entrance' && state.activeMixer?.wrap && state.worldPos){
      state.activeMixer.wrap.position.copy(state.worldPos);
      state.activeMixer.wrap.rotation.y = state.yaw||0;
      state.activeMixer.wrap.visible=true;
    }
    if(state.triggered && state.group && state.mode!=='entrance'){
      const gp=new THREE.Vector3(); try{state.group.getWorldPosition(gp);}catch{}
      if(gp.lengthSq()<0.01 && window.player){
        const p=window.player, ang=(p.yaw||0);
        state.worldPos=new THREE.Vector3(p.x+Math.sin(ang)*3.5,(p.level===1?(window.UPPER_H||3.4):0),p.y+Math.cos(ang)*3.5);
        state.yaw=ang+Math.PI;
        if(state.activeMixer?.wrap){ state.activeMixer.wrap.position.copy(state.worldPos); state.activeMixer.wrap.rotation.y=state.yaw; }
        console.log('[R3STR1CT3D] snapped from origin to player front', state.worldPos.toArray());
      }
    }
    if(window.fuseOpen) return; // keep visible, pause AI progression
    if(state.mode==='entrance') return;
    if(state.electrocuted || state.mode==='electrocuted' || state.mode==='down') return;
    const p = window.player; if(!p) return;
    const pPos = new THREE.Vector3(p.x, (p.level===1?(window.UPPER_H||3.4):0), p.y);
    const toP = pPos.clone().sub(state.worldPos);
    const dist = toP.length();
    // nearsighted: only notices when close or player making noise/moving very close
    const sees = dist < 3.2 && (p.level===1 ? state.worldPos.y > 1 : state.worldPos.y < 1.5);
    if(sees) state.seenPlayer = true;
    const speed = sees ? 2.6 : 0.7;
    if(dist>0.001){
      toP.y = 0; if(toP.length()>0.001) toP.normalize();
      state.yaw = Math.atan2(toP.x, toP.z);
      if(sees || state.seenPlayer){
        state.worldPos.addScaledVector(toP, speed*dt);
        if(state.mode!=='chase'){ setMode('walk'); state.mode='chase'; }
      } else {
        // idle stalk/wander small
        if(state.mode!=='stalk'){ setMode('walk'); state.mode='stalk'; }
      }
    }
    // jumpscare proximity
    if(dist < 1.15 && !window.dead){
      setMode('jumpscare');
      state.mode='jumpscare';
      saySafe('R3STR1CT3D caught you.', 1.5);
      setTimeout(()=>{ try{ if(typeof die==='function') die('r3str1ct3d'); }catch{} }, 650);
    }

    // wire/water interaction
    if(state.wire && !state.wire.taken && !state.wireConnected){
      const wd = Math.hypot(p.x-state.wire.pos.x, p.y-state.wire.pos.z);
      if(wd<1.4 && !state._wireHinted){ state._wireHinted=true; saySafe('Press E to pick up the wire.',1.6); }
      if(wd<1.4 && window.keys && (window.keys.e||window.keys.E)){
        state.wire.taken=true; state.wire.group.visible=false; saySafe('Picked up electrical wire. Connect it to the water puddle.',2.6); window.keys.e=false; window.keys.E=false;
      }
    }
    if(state.wire?.taken && state.water && !state.wireConnected){
      const wd = Math.hypot(p.x-state.water.pos.x, p.y-state.water.pos.z);
      if(wd<1.5 && !state._puddleHinted){ state._puddleHinted=true; saySafe('Press E to connect the wire to the water.',1.6); }
      if(wd<1.5 && window.keys && (window.keys.e||window.keys.E)){
        state.wireConnected=true; state.water.electrified=true; state.water.mesh.material.opacity=0.75; state.water.mesh.material.color.setHex(0x8fd3ff);
        saySafe('Wire connected. Lure R3STR1CT3D into the water!',2.8); window.keys.e=false; window.keys.E=false;
      }
    }
    if(state.water?.electrified && !state.electrocuted){
      const ed = Math.hypot(state.worldPos.x-state.water.pos.x, state.worldPos.z-state.water.pos.z);
      if(ed < state.water.r+0.5 && Math.abs(state.worldPos.y - state.water.pos.y) < 1.2){
        state.electrocuted=true;
        state.worldPos.x = state.water.pos.x; state.worldPos.z = state.water.pos.z; state.worldPos.y = (window.UPPER_H||3.4);
        setMode('electrocuted');
        state.mode='electrocuted';
        saySafe('R3STR1CT3D is electrocuted! Digitizer is safe.',3.0);
        const em = state.mixers.electrocuted;
        if(em?.mixer){
          const onFin=(e)=>{ if(e.action!==em.action) return; em.mixer.removeEventListener('finished',onFin); state.mode='down'; };
          em.mixer.addEventListener('finished', onFin);
        }
      }
    }
  }

  // hooks
  const _buildWorld = window.buildWorld;
  window.buildWorld = function(){
    const r = _buildWorld ? _buildWorld.apply(this, arguments) : undefined;
    try{
      if(window.room===100){
        state.roomActive=true;
        ensureWaterAndWire();
        loadAll();
        if(state.ready) attachToWorld();
        if(state.group && state.triggered && !window.fuseOpen) state.group.visible=true;
      } else {
        cleanupRoom();
      }
    }catch(e){ console.error(e); }
    return r;
  };

  const _enterRoom = window.enterRoom;
  window.enterRoom = function(n, fromBack){
    const r = _enterRoom ? _enterRoom.apply(this, arguments) : undefined;
    try{
      if(n===100){ state.roomActive=true; loadAll(); ensureWaterAndWire(); }
      else cleanupRoom();
    }catch(e){ console.error(e); }
    return r;
  };

  const _draw3D = window.draw3D;
  window.draw3D = function(dt){
    try{ update(typeof dt==='number'?dt:0.016); }catch(e){}
    const r = _draw3D ? _draw3D.apply(this, arguments) : undefined;
    return r;
  };

  function isFuseView(){ try{ return !!window.fuseOpen; }catch{ return false; } }
  function allCodesCollected(){
    try{
      const st = window.room100Puzzle?.state?.();
      if(!st) return false;
      const found = Array.isArray(st.found) ? st.found : [];
      // 6 real code slots 0-5
      const slots = new Set(found.map(f=>f && f.slot));
      for(let i=0;i<6;i++) if(!slots.has(i)) return false;
      return true;
    }catch{ return false; }
  }
  function touchingDigitizerWall(){
    try{
      const p = window.player; if(!p) return false;
      if(window.room!==100 || (p.level||0)!==1) return false;
      // 2nd floor wall near digitizer/screen. Be generous: near right/east wall panel area.
      const sx = (window.FUSE_SCR_POS && window.FUSE_SCR_POS.x) ? window.FUSE_SCR_POS.x : 18.96;
      const sz = (window.FUSE_SCR_POS && window.FUSE_SCR_POS.z) ? window.FUSE_SCR_POS.z : 12.6;
      const dx = Math.abs(p.x - sx);
      const dz = Math.abs(p.y - sz);
      const nearPanel = dx < 2.4 && dz < 2.6;
      const nearEastWall = p.x > 17.0 && p.y > 10.5 && p.y < 15.0;
      return nearPanel || nearEastWall;
    }catch{ return false; }
  }

  function canTriggerSpawn(){
    try{
      return window.room===100 && state.roomActive && !state.triggered;
    }catch{ return false; }
  }

  // Spawn instantly when entering the Room 100 digitizer/fuse UI.
  const _openFuseLock = window.openFuseLock;
  window.openFuseLock = function(){
    const r = _openFuseLock ? _openFuseLock.apply(this, arguments) : undefined;
    try{
      if(window.room===100){
        state.roomActive=true;
        loadAll();
        attachToWorld();
        if(!state.triggered){
          // Start entrance immediately on digitizer entry.
          const tryStart = ()=>{ if(!state.triggered && window.room===100){ startEntrance(); } };
          if(state.ready) tryStart();
          else {
            const iv = setInterval(()=>{ if(state.ready||state.failed){ clearInterval(iv); if(state.ready) tryStart(); } }, 100);
            setTimeout(()=>clearInterval(iv), 8000);
          }
        }
      }
    }catch(e){ console.error(e); }
    return r;
  };

  // Keep visibility sane; do not re-trigger from wall touch anymore.
  setInterval(()=>{
    try{
      if(window.room!==100 || !state.roomActive) return;
      if(!state.ready) { loadAll(); return; }
      if(isFuseView()){
        // Digitizer entry spawns him; keep him visible in world state, but gameplay is paused.
        if(state.group && state.triggered) state.group.visible = true;
        return;
      }
      if(state.group && state.triggered) state.group.visible = true;
    }catch{}
  }, 250);

  // block digitizer interaction while active and not electrocuted
  const _interact = window.interact;
  window.interact = function(){
    try{
      if(window.room===100 && state.triggered && !state.electrocuted && !state.wire?.taken){
        const p=window.player; if(p && Math.hypot(p.x-(state.wire?.pos.x||4.7), p.y-(state.wire?.pos.z||6.5))<1.6){
          state.wire.taken=true; state.wire.group.visible=false; saySafe('Picked up electrical wire. Connect it to the water puddle.',2.6); return;
        }
      }
      if(window.room===100 && state.triggered && !state.electrocuted && state.wire?.taken && !state.wireConnected){
        const p=window.player; if(p && Math.hypot(p.x-state.water.pos.x, p.y-state.water.pos.z)<1.6){
          state.wireConnected=true; state.water.electrified=true; state.water.mesh.material.opacity=0.75; state.water.mesh.material.color.setHex(0x8fd3ff);
          saySafe('Wire connected. Lure R3STR1CT3D into the water!',2.8); return;
        }
      }
      // No digitizer block here by default; appearance is triggered by touching the digitizer wall with all codes.
    }catch(e){}
    return _interact ? _interact.apply(this, arguments) : undefined;
  };

  async function startRoom100Fight(){
    try{
      if(typeof dead!=='undefined') dead=false;
      if(typeof caveEnding!=='undefined') caveEnding=false;
      if(typeof intro!=='undefined' && intro){ intro.on=false; intro.onScene=false; }
      if(typeof introSeen!=='undefined') introSeen=true;

      // Enter Room 100 normally so room/caches/items/cabinets are built.
      if(typeof room!=='undefined' && room!==100 && typeof enterRoom==='function'){
        enterRoom(100,false);
      } else {
        window.room=100;
        if(typeof generate==='function') generate();
        if(typeof scheduleEncounters==='function') scheduleEncounters();
      }
      if(typeof intro!=='undefined' && intro){ intro.on=false; intro.onScene=false; }
      if(typeof renderCurrent==='function') renderCurrent();
      else if(typeof buildWorld==='function') buildWorld();

      state.roomActive=true;
      ensureWaterAndWire();
      loadAll();
      attachToWorld();

      // Place player on upper floor near digitizer; do not force level 0.
      if(window.player){
        window.player.x=17.4; window.player.y=12.6;
        window.player.level=1; window.player.floorH=(window.UPPER_H||3.4);
      }
      if(typeof camera!=='undefined' && camera){ camera.position.y = (window.player?.floorH||0)+1.62; }

      const t0=Date.now();
      while(!state.ready && !state.failed && Date.now()-t0<8000){ await new Promise(r=>setTimeout(r,50)); }
      if(state.ready) {
        // Admin fight: play entrance cutscene from the hole, as requested.
        state.roomActive=true;
        state.triggered=false; // allow startEntrance to run cleanly
        attachToWorld();
        try{ if(window.fuseOpen && typeof window.closeFuseLock==='function') window.closeFuseLock(); }catch{}
        try{ window.fuseOpen=false; }catch{}
        startEntrance();
        if(state.group){ state.group.visible=true; attachToWorld(); }
        console.log('[R3STR1CT3D] admin fight entrance', {mode:state.mode, hasEntr:!!state.mixers?.entrance, groupParent:!!state.group?.parent});
      } else {
        try{ if(typeof say==='function') say('R3STR1CT3D failed to load: '+(state.failed?'load error':'timeout'),3); }catch{}
      }
      try{ if(typeof say==='function'){ const wp=new THREE.Vector3(); const lp=new THREE.Vector3(); try{state.group?.getWorldPosition(wp);}catch{} try{state.activeMixer?.wrap?.getWorldPosition(lp);}catch{} say('R3 '+R3_VER+' ready='+state.ready+' trig='+state.triggered+' mode='+state.mode+' vis='+!!(state.group&&state.group.visible)+' g='+wp.x.toFixed(1)+','+wp.y.toFixed(1)+','+wp.z.toFixed(1)+' w='+lp.x.toFixed(1)+','+lp.y.toFixed(1)+','+lp.z.toFixed(1),5); } }catch{}
      return !!state.ready;
    }catch(e){ console.error(e); return false; }
  }

  // --- Simple wandering spawn (admin/debug) ---
  const wander = {group:null,mixer:null,action:null,active:false,t:0,dir:Math.random()*Math.PI*2,speed:1.4,change:0};
  state.wander=wander;
  function ensureWander(){
    if(wander.group || !state.ready) return;
    const src = state.alt?.walk || state.base;
    if(!src) return;
    const g = src.clone(true);
    // clone skinned meshes properly
    const srcSkinned=[]; src.traverse(o=>{if(o.isSkinnedMesh)srcSkinned.push(o)});
    const dstSkinned=[]; g.traverse(o=>{if(o.isSkinnedMesh)dstSkinned.push(o)});
    const srcBones=[]; src.traverse(o=>{if(o.isBone)srcBones.push(o)});
    const dstBones=[]; g.traverse(o=>{if(o.isBone)dstBones.push(o)});
    const map=new Map(); srcBones.forEach((b,i)=>map.set(b,dstBones[i]));
    for(let i=0;i<srcSkinned.length;i++){
      const s=srcSkinned[i], d=dstSkinned[i]; const sk=s.skeleton;
      const bones=sk.bones.map(b=>map.get(b)||dstBones.find(x=>x.name===b.name)||b);
      d.bind(new THREE.Skeleton(bones, sk.boneInverses.map(m=>m.clone())), d.bindMatrix.clone());
    }
    g.visible=false;
    g.traverse(o=>{ o.frustumCulled=false; if(o.isMesh){ o.castShadow=false; o.receiveShadow=true; o.visible=true; if(o.material){ const ms=Array.isArray(o.material)?o.material:[o.material]; ms.forEach(m=>{m.transparent=false;m.opacity=1;m.depthWrite=true;}); }} });
    wander.group=g;
    (window.world||window.scene)?.add(g);
    wander.mixer = new THREE.AnimationMixer(g);
    if(state.clips.walk){ wander.action=wander.mixer.clipAction(state.clips.walk); wander.action.setLoop(THREE.LoopRepeat,Infinity); wander.action.play(); }
  }
  function spawnWanderer(){
    loadAll();
    const start=()=>{
      ensureWander();
      if(!wander.group){ saySafe('R3STR1CT3D not loaded yet.',1.5); return; }
      const p=window.player; if(!p) return;
      const ang=(p.yaw||0)+Math.PI;
      const dist=4.5;
      wander.group.position.set(p.x+Math.cos(ang)*dist, (p.level===1?(window.UPPER_H||3.4):0), p.y+Math.sin(ang)*dist);
      wander.dir=Math.random()*Math.PI*2; wander.change=0; wander.active=true; wander.group.visible=true;
      if(wander.group.parent!== (window.world||window.scene)) (window.world||window.scene)?.add(wander.group);
      saySafe('RESTRICTED spawned.',1.5);
    };
    if(state.ready) start();
    else { const iv=setInterval(()=>{ if(state.ready||state.failed){clearInterval(iv); if(state.ready) start(); else saySafe('R3STR1CT3D failed to load.',2);} },100); setTimeout(()=>clearInterval(iv),8000); }
  }
  function updateWander(dt){
    if(!wander.active||!wander.group||!wander.group.visible) return;
    if(wander.mixer) try{wander.mixer.update(dt);}catch{}
    wander.change-=dt;
    if(wander.change<=0){ wander.dir += (Math.random()-0.5)*1.8; wander.change=1+Math.random()*2.5; }
    const p=window.player;
    if(p){
      const toP=new THREE.Vector3(p.x-wander.group.position.x,0,p.y-wander.group.position.z);
      const d=toP.length();
      if(d<6){ wander.dir=Math.atan2(toP.x,toP.z); }
      if(d<1.2 && !window.dead){ try{ if(typeof die==='function') die('r3str1ct3d'); }catch{} }
    }
    wander.group.position.x += Math.sin(wander.dir)*wander.speed*dt;
    wander.group.position.z += Math.cos(wander.dir)*wander.speed*dt;
    wander.group.rotation.y = wander.dir;
    // keep on same floor as player roughly
    if(p) wander.group.position.y = (p.level===1?(window.UPPER_H||3.4):0);
  }
  window.spawnRestricted = spawnWanderer;

  window.startRoom100R3Fight = startRoom100Fight;

  // expose for debug
  state.startEntrance=startEntrance; state.cleanupRoom=cleanupRoom; state.loadAll=loadAll; state.startRoom100Fight=startRoom100Fight;
  state.debug = ()=>({ready:state.ready,loading:state.loading,failed:state.failed,roomActive:state.roomActive,triggered:state.triggered,mode:state.mode,allCodes:allCodesCollected(),touchWall:touchingDigitizerWall(),fuseOpen:!!window.fuseOpen,room:window.room,player:window.player?{x:window.player.x,y:window.player.y,level:window.player.level}:null});
})();
