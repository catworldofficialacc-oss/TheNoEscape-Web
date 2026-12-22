/* The No Escape — standalone .replays player.
   This file intentionally shares no game state, networking, saves, or UI logic.
   It only draws recorded frames with the same procedural model style. */
const REPLAYS_MAGIC="TNE-REPLAYS-1\n";
const BASE_FOV=camera.fov;
const TNE_STAIRS={x0:2.2,x1:5.8,y0:3.2,y1:5.6};

let world=new THREE.Group();scene.add(world);
let cineSet100=null,cineSetCave=null;
let replayData=null,frames=[],rooms=new Map(),playhead=0,playing=false,lastTs=0;
let currentSnapKey="",currentRoom=1;
let cameraMode="first",freeYaw=0,freePitch=0,dragging=false,lastMouseX=0,lastMouseY=0;
const freePos=new THREE.Vector3(),viewKeys={};
let dims={cols:40,rows:21,cy:10,upper:0,wallH:3.2};
let itemViews=[],trailViews=[],cratViews=[];
let playerRig,avatarHead,rigArms=[],rigHands=[],rigLegs=[],rigShoes=[],rigTorso,avatarSkirt,flashView;
let rushView,ambView,giantView,roomLabelTex=null;

function clearWorld(){
  while(world.children.length)world.remove(world.children[0]);
  itemViews=[];trailViews=[];cratViews=[];
}
function mat(color,opts){return new THREE.MeshLambertMaterial(Object.assign({color},opts||{}))}
function basic(color,opts){return new THREE.MeshBasicMaterial(Object.assign({color},opts||{}))}

function labelTexture(n,locked,keyCount,keysNeed){
  if(!roomLabelTex){
    const c=document.createElement("canvas");c.width=256;c.height=96;
    roomLabelTex=new THREE.CanvasTexture(c);roomLabelTex.encoding=THREE.sRGBEncoding;
  }
  const x=roomLabelTex.image.getContext("2d");
  x.clearRect(0,0,256,96);x.textAlign="center";x.fillStyle="#fff";x.font="bold 58px Arial";
  x.fillText(String(n).padStart(3,"0"),128,60);
  if(locked&&keyCount<keysNeed){x.fillStyle="#ff8b7a";x.font="bold 22px Arial";x.fillText("LOCKED "+keyCount+"/"+keysNeed,128,88)}
  roomLabelTex.needsUpdate=true;return roomLabelTex;
}

function buildCine100(){
  if(cineSet100)return cineSet100;
  const g=new THREE.Group();
  box(M.metalWall,0,2.6,-6.4,60,40,.4,g);
  for(let i=-28;i<=28;i+=4)box(M.metalDark,i,2.6,-6.17,.08,40,.05,g);
  for(let y=-16;y<=20;y+=4)box(M.metalDark,0,y,-6.17,60,.08,.05,g);
  const plate=new THREE.Mesh(new THREE.CircleGeometry(3.45,48),M.metalTrim);
  plate.position.set(0,2.6,-5.8);g.add(plate);
  for(const r of [1.35,2.3,3.05]){
    const ring=new THREE.Mesh(new THREE.TorusGeometry(r,.035,6,48),M.metalDark);
    ring.position.set(0,2.6,-5.62);g.add(ring);
  }
  for(let i=0;i<12;i++){
    const a=i/12*Math.PI*2;
    sph(M.metalDark,Math.cos(a)*3.15,2.6+Math.sin(a)*3.15,-5.58,.11,g);
  }
  g.visible=false;scene.add(g);cineSet100=g;return g;
}
function buildCineCave(){
  if(cineSetCave)return cineSetCave;
  const g=new THREE.Group();
  const rock=mat(0x4a4d55),dark=mat(0x20232a),floorMat=mat(0x282b31);
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(42,42),floorMat);
  floor.rotation.x=-Math.PI/2;g.add(floor);
  for(let i=0;i<110;i++){
    const a=i*2.399963,r=1.5+(i*17%100)/100*17,s=.35+(i*29%100)/100*1.5;
    const m=new THREE.Mesh(new THREE.DodecahedronGeometry(s,0),i%3?rock:dark);
    m.position.set(Math.cos(a)*r,s*.35,Math.sin(a)*r);
    m.rotation.set(i*.37,i*.61,i*.23);m.scale.y=.6+(i%13)/13*1.5;g.add(m);
  }
  for(let i=0;i<42;i++){
    const a=i/42*Math.PI*2,r=16+(i%7)*.3;
    const m=new THREE.Mesh(new THREE.ConeGeometry(.55+(i%5)*.16,3+(i%9)*.55,5),dark);
    m.position.set(Math.cos(a)*r,2+(i%5)*.4,Math.sin(a)*r);
    m.rotation.z=(i%7-3)*.03;g.add(m);
  }
  for(let i=0;i<24;i++){
    const a=i/24*Math.PI*2,r=(i*13%100)/100*12;
    const m=new THREE.Mesh(new THREE.ConeGeometry(.22+(i%4)*.1,1.5+(i%11)*.27,5),dark);
    m.position.set(Math.cos(a)*r,7.5,Math.sin(a)*r);m.rotation.x=Math.PI;g.add(m);
  }
  g.visible=false;scene.add(g);cineSetCave=g;return g;
}
function buildRoom(snap,room){
  clearWorld();
  if(cineSet100)cineSet100.visible=false;
  if(cineSetCave)cineSetCave.visible=false;
  dims={cols:+snap.cols||40,rows:+snap.rows||21,cy:+snap.cy||10,upper:+snap.upper||0,wallH:+snap.wallH||3.2};
  currentRoom=room;
  const {cols,rows,cy,upper,wallH}=dims;
  const steel=room===100;
  const floorMat=steel?M.metalFloor:M.floor,ceilMat=steel?M.metalCeil:M.ceil;
  const wallMat=steel?M.metalWall:M.wall,darkMat=steel?M.metalDark:M.dark;
  const woodMat=steel?M.metalWall:M.wood,trimMat=steel?M.metalTrim:M.metal;

  const floor=new THREE.Mesh(new THREE.PlaneGeometry(cols,rows),floorMat);
  floor.rotation.x=-Math.PI/2;floor.position.set(cols/2,0,rows/2);world.add(floor);
  const ceil=new THREE.Mesh(new THREE.PlaneGeometry(cols,rows),ceilMat);
  ceil.rotation.x=Math.PI/2;ceil.position.set(cols/2,wallH,rows/2);world.add(ceil);

  const grid=snap.map||[];
  const cells=[];
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
    const c=grid[y]&&grid[y][x];
    if(c==="#"&&((y>0&&grid[y-1][x]===".")||(y<rows-1&&grid[y+1][x]===".")||(x>0&&grid[y][x-1]===".")||(x<cols-1&&grid[y][x+1]==="."))){
      if(!(x===cols-1&&room===100&&y===cy)&&!(x===cols-1&&room<100&&y>=cy-1&&y<=cy+1)&&!(x===0&&room>1&&y>=cy-1&&y<=cy+1))cells.push([x,y]);
    }
  }
  if(cells.length){
    const dummy=new THREE.Object3D();
    const walls=new THREE.InstancedMesh(new THREE.BoxGeometry(1,wallH,1),wallMat,cells.length);
    const base=new THREE.InstancedMesh(new THREE.BoxGeometry(1.02,.18,1.02),darkMat,cells.length);
    cells.forEach(([x,y],i)=>{
      dummy.position.set(x+.5,wallH/2,y+.5);dummy.updateMatrix();walls.setMatrixAt(i,dummy.matrix);
      dummy.position.set(x+.5,.09,y+.5);dummy.updateMatrix();base.setMatrixAt(i,dummy.matrix);
    });
    walls.instanceMatrix.needsUpdate=base.instanceMatrix.needsUpdate=true;world.add(walls,base);
    if(room===100&&upper){
      const upperBase=new THREE.InstancedMesh(new THREE.BoxGeometry(1.02,.18,1.02),darkMat,cells.length);
      cells.forEach(([x,y],i)=>{dummy.position.set(x+.5,upper+.09,y+.5);dummy.updateMatrix();upperBase.setMatrixAt(i,dummy.matrix)});
      upperBase.instanceMatrix.needsUpdate=true;world.add(upperBase);
    }
  }
  if(room===100&&upper){
    const st=snap.stairs||TNE_STAIRS,s0=st.x0-.6,s1=st.x1+.6,hy=upper-.09;
    box(floorMat,s0/2,hy,rows/2,s0,.18,rows,world);
    box(floorMat,(s1+cols)/2,hy,rows/2,cols-s1,.18,rows,world);
    box(floorMat,(s0+s1)/2,hy,st.y0/2,s1-s0,.18,st.y0,world);
    box(floorMat,(s0+s1)/2,hy,(st.y1+rows)/2,s1-s0,.18,rows-st.y1,world);
    const dx=st.x1-st.x0,ry=(st.y0+st.y1)/2,rw=st.y1-st.y0;
    const ramp=new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(dx,upper)+.2,.16,rw),floorMat);
    ramp.rotation.z=Math.atan2(upper,dx);ramp.position.set((st.x0+st.x1)/2,upper/2-.08,ry);world.add(ramp);
  }

  for(const l of (snap.lights||[])){
    const lh=l.level?upper:0;
    box(darkMat,l.x,lh+3.16,l.y,.72,.08,.3,world);
    box(M.light,l.x,lh+3.1,l.y,.52,.025,.16,world);
  }
  for(const d of (snap.roomDoors||[])){
    const z=d.y-d.s*.48;
    const pivot=new THREE.Group();pivot.position.set(d.x-.85,0,z);
    const leaf=new THREE.Group();leaf.position.set(.85,0,0);
    box(woodMat,0,1.2,0,1.7,2.4,.09,leaf);
    sph(trimMat,.55,1.05,.07,.035,leaf);sph(trimMat,.55,1.05,-.07,.035,leaf);
    pivot.add(leaf);world.add(pivot);
    box(darkMat,d.x-.93,1.2,z,.14,2.4,.12,world);box(darkMat,d.x+.93,1.2,z,.14,2.4,.12,world);
    box(wallMat,d.x,2.8,d.y,2,.8,1,world);
  }
  for(const o of (snap.items||[]))buildItem(o,woodMat,trimMat,darkMat);

  const front=new THREE.Mesh(new THREE.PlaneGeometry(1.05,.4),new THREE.MeshBasicMaterial({map:labelTexture(currentRoom,!!snap.locked,snap.keyCount||0,snap.keysNeed||0),transparent:true,fog:false}));
  front.position.set(cols-1.14,2.32,cy+.5);front.rotation.y=-Math.PI/2;world.add(front);

  const lights=(snap.lights||[]).slice(0,fixtureLights.length);
  fixtureLights.forEach((l,i)=>{
    const src=lights[i];
    if(src){l.position.set(src.x,(src.level?upper:0)+2.92,src.y);l.intensity=snap.darkRoom?2:4;l.distance=7.5}
    else l.intensity=0;
  });
  if(giantView&&giantView.parent!==world)world.add(giantView);
}

function addLootView(g,o){
  const p=new THREE.Group();p.position.set(0,.2,0);g.add(p);
  if(o.loot==="gold"){
    for(let i=0;i<2;i++){const c=new THREE.Mesh(coinG,M.gold);c.scale.setScalar(.62);c.position.set((i-.5)*.05,.015+i*.028,0);p.add(c)}
  }else if(o.loot==="key"){
    const ring=new THREE.Mesh(keyRingG,M.key);ring.scale.setScalar(.62);ring.rotation.x=-Math.PI/2;ring.position.set(-.05,.03,0);p.add(ring);
    box(M.key,.035,.03,0,.16,.02,.02,p);box(M.key,.1,.03,0,.022,.022,.045,p);
  }else if(o.loot==="battery"){
    const b=new THREE.Mesh(battG,M.battery);b.scale.setScalar(.48);b.position.set(0,.055,0);p.add(b);
  }else if(o.loot==="cross"){
    box(M.wood,0,.055,0,.022,.18,.022,p);box(M.wood,0,.085,0,.1,.022,.022,p);
  }
  return p;
}
function buildItem(o,woodMat,trimMat,darkMat){
  const g=new THREE.Group();g.position.set(o.x,o.level?dims.upper:0,o.y);g.rotation.y=o.y<dims.cy+.5?0:Math.PI;
  const parts=[];let slide=null,lootView=null,doors=null;
  if(o.type==="gold"){
    for(let i=0;i<3;i++){const c=new THREE.Mesh(coinG,M.gold);c.position.set((i-1)*.035,.035+i*.032,(i%2)*.02);g.add(c);parts.push(c)}
  }else if(o.type==="key"){
    const ring=new THREE.Mesh(keyRingG,M.key);ring.position.set(-.08,.22,0);ring.rotation.x=-Math.PI/2;g.add(ring);
    parts.push(ring,box(M.key,.11,.22,0,.28,.035,.035,g),box(M.key,.23,.22,0,.045,.04,.1,g));
  }else if(o.type==="battery"){
    const body=new THREE.Mesh(battG,M.battery);body.position.set(0,.24,0);g.add(body);
    box(trimMat,0,.48,0,.13,.05,.13,g);box(trimMat,0,.52,0,.07,.03,.07,g);parts.push(body);
  }else if(o.type==="wardrobe"){
    box(woodMat,0,1.2,0,1.15,2.4,.62,g);
    doors=[box(woodMat,-.28,1.2,.32,.52,2.2,.05,g),box(woodMat,.28,1.2,.32,.52,2.2,.05,g)];
    parts.push(...doors);
    sph(trimMat,-.06,1.2,.36,.028,g);sph(trimMat,.06,1.2,.36,.028,g);
  }else if(o.type==="bookshelf"){
    box(M.dark,0,1.18,-.18,2.2,2.35,.42,g);
    box(woodMat,-1.06,1.18,0,.14,2.35,.55,g);box(woodMat,1.06,1.18,0,.14,2.35,.55,g);
    for(const sy of [.18,1.05,1.92])box(woodMat,0,sy,.02,2.2,.12,.58,g);
    const colors=[0x49c6ff,0xffd45e,0xff6b4a,0xc58cff,0xe4e9ff];
    for(const sy of [.42,1.29,2.16])for(let i=0;i<6;i++){
      const b=new THREE.Mesh(boxG,mat(colors[(i+Math.floor(sy*3))%colors.length]));
      b.position.set(-.85+i*.34,sy,.09);b.scale.set(.2,.48,.22);g.add(b);
    }
  }else if(o.type==="libraryNote"){
    const sheet=new THREE.Mesh(new THREE.PlaneGeometry(.56,.4),new THREE.MeshLambertMaterial({color:0xf0e2b8,side:THREE.DoubleSide}));
    sheet.rotation.x=-Math.PI/2;sheet.position.y=.055;g.add(sheet);parts.push(sheet);
    for(let i=0;i<4;i++)box(M.dark,-.1,.062,-.11+i*.075,.28,.006,.014,g);
  }else if(o.type==="libraryBook"){
    const cover=mat(0x888888);
    box(woodMat,0,.07,0,.56,.1,.4,g);box(cover,0,.125,0,.5,.018,.34,g);
    const icon=new THREE.Mesh(new THREE.CircleGeometry(.11,18),basic(0xffffff,{side:THREE.DoubleSide}));
    icon.rotation.x=-Math.PI/2;icon.position.y=.136;g.add(icon);parts.push(icon);
  }else{
    box(woodMat,0,.425,-.3,1.22,.85,.06,g);
    box(woodMat,-.58,.425,0,.06,.85,.62,g);box(woodMat,.58,.425,0,.06,.85,.62,g);
    box(woodMat,0,.85,0,1.22,.06,.62,g);box(woodMat,0,.03,0,1.22,.06,.62,g);
    slide=new THREE.Group();g.add(slide);
    box(woodMat,0,.12,0,1.095,.05,.52,slide);
    box(woodMat,-.512,.47,0,.04,.56,.44,slide);box(woodMat,.512,.47,0,.04,.56,.44,slide);
    box(woodMat,0,.47,-.21,1.015,.56,.04,slide);box(woodMat,0,.47,.21,1.015,.56,.04,slide);
    g.scale.setScalar(.9/.88);lootView=addLootView(slide,o);
  }
  world.add(g);itemViews.push({g,o,parts,slide,lootView,doors,a:0,doorA:0,targetOpen:0,targetDoor:0});
}

function buildPlayerRig(){
  const skin=mat(0xffd447),shirt=mat(0x0f78c4),pants=mat(0x2ba84a),shoe=mat(0x15181c),face=basic(0x0a0a0a),hair=mat(0x241a14);
  playerRig=new THREE.Group();scene.add(playerRig);
  rigShoes=[box(shoe,-.14,.09,0,.24,.14,.34,playerRig),box(shoe,.14,.09,0,.24,.14,.34,playerRig)];
  rigTorso=box(shirt,0,1.05,0,.62,.68,.34,playerRig);
  avatarSkirt=box(pants,0,.74,0,.68,.24,.4,playerRig);avatarSkirt.visible=false;
  for(const s of [-1,1]){
    rigArms.push(box(shirt,s*.42,1.275,.375,.22,.6,.26,playerRig));
    rigHands.push(box(skin,s*.42,1.2,.75,.22,.2,.26,playerRig));
    rigLegs.push(box(pants,s*.14,.43,0,.24,.62,.26,playerRig));
  }
  avatarHead=new THREE.Group();playerRig.add(avatarHead);
  box(skin,0,1.58,0,.52,.52,.52,avatarHead);
  box(face,-.13,1.64,.271,.075,.095,.02,avatarHead);box(face,.13,1.64,.271,.075,.095,.02,avatarHead);
  box(face,0,1.47,.271,.24,.035,.02,avatarHead);
  const hairG=new THREE.Group();avatarHead.add(hairG);hairG.visible=false;
  box(hair,0,1.87,0,.56,.12,.56,hairG);box(hair,0,1.68,-.285,.56,.4,.08,hairG);
  box(hair,-.285,1.68,-.02,.08,.4,.52,hairG);box(hair,.285,1.68,-.02,.08,.4,.52,hairG);

  flashView=new THREE.Group();playerRig.add(flashView);
  const body=new THREE.Mesh(new THREE.CylinderGeometry(.075,.085,.5,12),mat(0x5a6066));body.rotation.x=Math.PI/2;flashView.add(body);
  const head=new THREE.Mesh(new THREE.CylinderGeometry(.13,.13,.16,16),mat(0x2a2e33));head.rotation.x=Math.PI/2;head.position.z=-.3;flashView.add(head);
  const lens=new THREE.Mesh(new THREE.CircleGeometry(.105,16),basic(0xfff2c0,{side:THREE.DoubleSide}));lens.position.z=-.385;flashView.add(lens);
  flashView.position.set(.42,1.2,.8);flashView.rotation.y=Math.PI;
  crossView.position.set(.3,-.29,-.62);crossView.rotation.set(-.16,.24,.18);crossView.visible=false;camera.add(crossView);
}
function buildEntities(){
  if(!playerRig)buildPlayerRig();
  if(!rushView){
    rushView=new THREE.Group();
    sph(M.cat,0,0,0,.78,rushView);
    for(const z of [-.19,.19]){sph(M.glowCyan,.66,.1,z,.12,rushView);sph(M.tealGlow,.66,.1,z,.26,rushView)}
    scene.add(rushView);
  }
  if(!ambView){
    ambView=new THREE.Group();
    const tex=new THREE.TextureLoader().load("assets/Ambush.png?v=1");tex.encoding=THREE.sRGBEncoding;
    const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthWrite:false,fog:false}));
    sprite.scale.set(5.2,5.2,1);ambView.add(sprite);scene.add(ambView);
  }
  if(!giantView){
    giantView=new THREE.Group();
    const skin=basic(0x000000),eye=basic(0xffffff),dark=basic(0x050505),bandage=basic(0xe8dcc0);
    sph(skin,0,1.08,0,1,giantView).scale.set(1.15,1,.98);
    for(const z of [-.68,.68]){const ear=new THREE.Mesh(coneG,skin);ear.scale.set(2.3,1.9,2.3);ear.position.set(-.05,1.9,z);ear.rotation.x=z>0?.3:-.3;giantView.add(ear)}
    for(const z of [-.46,.46]){sph(basic(0xffffff,{transparent:true,opacity:.35}),.98,1.14,z,.38,giantView);sph(eye,.98,1.14,z,.27,giantView);box(dark,1.2,1.14,z,.04,.3,.075,giantView)}
    box(bandage,.8,1.65,0,.07,.18,1.25,giantView);
    sph(skin,-.17,.42,0,1,giantView).scale.set(.9,.78,.8);
    for(const z of [-.48,.48])box(skin,-.12,.15,z,.56,.44,.46,giantView);
    giantView.scale.setScalar(1.55);world.add(giantView);
  }
}

function itemKey(o){return [o.type,o.x,o.y,o.level||0].map(v=>String(v)).join("|")}
function syncCrats(list){
  while(cratViews.length>list.length){const v=cratViews.pop();world.remove(v.g)}
  while(cratViews.length<list.length)cratViews.push(makeCratView({}));
  list.forEach((c,i)=>{
    const v=cratViews[i];
    v.g.position.set(c.x,(c.level?dims.upper:0)+.72,c.y);
    v.g.rotation.y=(c.ph||0)*.24;
    if(v.e)v.e.visible=!!c.lag;
  });
}
function syncTrail(list){
  while(trailViews.length<list.length){
    const m=sph(basic(0x000000,{transparent:true,opacity:.3,depthWrite:false}),0,0,0,.07,scene);
    trailViews.push(m);
  }
  trailViews.forEach((m,i)=>{
    const p=list[i];m.visible=!!p;
    if(p)m.position.set(p.x,(p.level?dims.upper:0)+.12,p.y);
  });
}
function animateItems(dt){
  for(const v of itemViews){
    if(v.slide){
      v.a+=(v.targetOpen-v.a)*Math.min(1,dt*9);
      v.slide.position.z=v.a*.35;
    }
    if(v.doors){
      v.doorA+=(v.targetDoor-v.doorA)*Math.min(1,dt*11);
      v.doors[0].rotation.y=-.9*v.doorA;
      v.doors[1].rotation.y=.9*v.doorA;
    }
  }
}

function applyFrame(f){
  if(!f)return;
  if(f.snapKey!==currentSnapKey){
    currentSnapKey=f.snapKey;
    const keys=[...rooms.keys()];
    const snap=rooms.get(f.snapKey)||rooms.get(keys.find(k=>k.startsWith("s"+(f.room||1)+"_")))||rooms.get(keys[0]);
    if(snap)buildRoom(snap,f.room||1);
  }
  buildEntities();
  const cineKind=f.cine&&f.cine.kind||"";
  const introCine=cineKind==="room100Intro",caveCine=cineKind==="room100Ending"&&f.cine.phase==="cave";
  world.visible=!introCine&&!caveCine;
  buildCine100();cineSet100.visible=introCine;
  buildCineCave();cineSetCave.visible=caveCine;
  const p=f.p||{},py=p.floorH||0,cy=dims.cy+.5;
  playerRig.visible=!p.hidden;
  playerRig.position.set(p.x||0,py,p.y||cy);
  playerRig.rotation.y=Math.PI/2-(p.yaw||0);
  playerRig.scale.y=f.crouching?.86:1;
  avatarHead.visible=cameraMode==="free";
  rigTorso.visible=cameraMode==="free";
  flashView.visible=f.held==="flash";
  for(let i=0;i<2;i++){
    rigArms[i].rotation.x=-1.37+(i?-.2:.2);
    rigHands[i].position.y=1.2;
  }
  if(f.cine&&f.cine.kind==="library50"){
    const t=f.cine.t||0;
    playerRig.scale.set(1,.88+Math.sin(t*3)*.04,1);
    playerRig.position.y=py-.22;
    playerRig.rotation.y+=Math.sin(t*2.5)*.12;
    for(let i=0;i<2;i++)rigArms[i].rotation.x=-2.25+(i?-.03:.03);
  }else if(f.cine&&f.cine.kind==="room100Ending"&&(f.cine.phase==="fall"||f.cine.phase==="land")){
    const t=f.cine.t||0,fl=Math.sin(t*18),fl2=Math.sin(t*14);
    playerRig.scale.set(1,1,1);
    rigArms[0].rotation.set(-2.35+fl*.45,0,-.55+fl*.25);
    rigArms[1].rotation.set(-2.35-fl*.45,0,.55-fl*.25);
    rigLegs[0].rotation.x=.85+fl2*.55;rigLegs[1].rotation.x=-.85-fl2*.55;
    rigTorso.rotation.x=.2+Math.sin(t*8)*.12;
    if(f.cine.phase==="land"){const k=Math.max(0,1-(f.cine.landT||0)*2.4);playerRig.scale.set(1+k*.14,1-k*.2,1+k*.14)}
  }

  if(cameraMode==="first"&&f.cine&&f.cine.cam&&Array.isArray(f.cine.cam.p)&&Array.isArray(f.cine.cam.q)){
    camera.position.fromArray(f.cine.cam.p);
    camera.quaternion.fromArray(f.cine.cam.q);
    if(camera.fov!==f.cine.cam.fov){camera.fov=f.cine.cam.fov;camera.updateProjectionMatrix()}
  }else{
    if(camera.fov!==BASE_FOV){camera.fov=BASE_FOV;camera.updateProjectionMatrix()}
    if(cameraMode==="first"){
      camera.position.set(p.x||0,py+1.62-(f.crouching?.1:0),p.y||cy);
      camera.rotation.set(p.pitch||0,-p.yaw-Math.PI/2,0,"YXZ");
    }else{
      camera.position.copy(freePos);
      camera.rotation.set(freePitch,freeYaw,0,"YXZ");
    }
  }
  flashLight.position.copy(camera.position);
  const flashOn=!!f.flashOn;
  flashLight.intensity=flashOn?1.5*Math.max(.15,f.flashCharge||1):0;
  beam.intensity=flashOn?1.1*Math.max(.15,f.flashCharge||1):0;
  crossView.visible=!!f.crossOn||f.held==="cross";

  const fItems=f.items||[];
  for(const v of itemViews){
    const m=fItems.find(it=>itemKey(it)===itemKey(v.o));
    v.g.visible=!!m;
    if(!m)continue;
    const hiddenHere=!!(p.hidden&&Math.abs(p.hidden.x-v.o.x)<.02&&Math.abs(p.hidden.y-v.o.y)<.02&&(p.hidden.level||0)===(v.o.level||0));
    v.targetOpen=m.open?1:0;
    v.targetDoor=hiddenHere?1:0;
    if(v.lootView)v.lootView.visible=!!(m.loot&&!m.taken);
  }

  const rs=f.rush||{state:"wait",x:-3};
  rushView.visible=rs.state==="go"||rs.state==="warn";
  rushView.position.set(rs.x,1,cy);
  rushLight.position.copy(rushView.position);
  rushLight.intensity=rs.state==="go"?2.5:rs.state==="warn"?.8:0;

  const am=f.amb||{state:"wait",x:-3};
  ambView.visible=am.state!=="wait"&&am.state!=="done";
  ambView.position.set(am.x,1.8,cy);
  ambLightFx.position.copy(ambView.position);ambLightFx.intensity=ambView.visible?1.8:0;

  syncCrats(f.crats||[]);
  syncTrail(f.trail||[]);
  if(giantView){
    const gi=f.giant;
    giantView.visible=!!(gi&&gi.active&&gi.x!=null);
    if(giantView.visible)giantView.position.set(gi.x,0,gi.y||0);
  }
  ambient.intensity=f.darkRoom?.045:.13;
}
function applyFrameAt(t){
  if(!frames.length)return;
  let lo=0,hi=frames.length-1;
  while(lo<hi){const mid=(lo+hi+1)>>1;if((frames[mid].t||0)<=t)lo=mid;else hi=mid-1}
  applyFrame(frames[lo]);
}
function fmtTime(s){
  s=Math.max(0,s||0);
  const m=Math.floor(s/60),sec=Math.floor(s%60),cs=Math.floor((s%1)*100);
  return String(m).padStart(2,"0")+":"+String(sec).padStart(2,"0")+"."+String(cs).padStart(2,"0");
}
function timeStart(){return frames.length?frames[0].t||0:0}
function timeEnd(){return frames.length?frames[frames.length-1].t||0:0}
function syncUI(){
  const s=timeStart(),e=timeEnd(),d=Math.max(.001,e-s);
  $("timeLabel").textContent=fmtTime(Math.max(0,playhead-s))+" / "+fmtTime(e-s);
  $("timeline").value=String(Math.round(clamp((playhead-s)/d,0,1)*1000));
  $("pauseBtn").textContent=playing?"❚❚ PAUSE":"❚❚ PAUSED";
  $("playBtn").textContent=playing?"▶ PLAYING":"▶ PLAY";
}
function syncCameraUI(){
  $("viewBtn").textContent=cameraMode==="free"?"VIEW: FREECAM":"VIEW: FIRST PERSON";
  $("hint").textContent=cameraMode==="free"
    ?"FREECAM: WASD move · drag mouse look · Space/C up/down · Shift fast · P play/pause"
    :"FIRST PERSON: follows recorded player · drag mouse look in freecam · Space: play/pause";
}
function togglePlayback(){
  if(!frames.length)return;
  if(playing)playing=false;
  else{if(playhead>=timeEnd())playhead=timeStart();playing=true}
  syncUI();
}
function enterFreeCam(){
  if(cameraMode==="free")return;
  freePos.copy(camera.position);
  freeYaw=camera.rotation.y;
  freePitch=camera.rotation.x;
  cameraMode="free";
  syncCameraUI();
  applyFrameAt(playhead);
}
function enterFirstPerson(){
  if(cameraMode==="first")return;
  cameraMode="first";
  syncCameraUI();
  applyFrameAt(playhead);
}
function updateFreeCam(dt){
  if(cameraMode!=="free"||!dt)return;
  const speed=(viewKeys.shift?9:3.4)*dt;
  const cp=Math.cos(freePitch),sp=Math.sin(freePitch);
  const fwd=new THREE.Vector3(-Math.sin(freeYaw)*cp,sp,-Math.cos(freeYaw)*cp);
  const right=new THREE.Vector3(Math.cos(freeYaw),0,-Math.sin(freeYaw));
  if(viewKeys.w)freePos.addScaledVector(fwd,speed);
  if(viewKeys.s)freePos.addScaledVector(fwd,-speed);
  if(viewKeys.d)freePos.addScaledVector(right,speed);
  if(viewKeys.a)freePos.addScaledVector(right,-speed);
  if(viewKeys[" "]||viewKeys.e)freePos.y+=speed;
  if(viewKeys.c||viewKeys.q)freePos.y-=speed;
  camera.position.copy(freePos);
  camera.rotation.set(freePitch,freeYaw,0,"YXZ");
  flashLight.position.copy(camera.position);
}
async function loadReplayText(text,name){
  if(!text.startsWith(REPLAYS_MAGIC))throw new Error("That is not a The No Escape replay file.");
  const data=JSON.parse(text.slice(REPLAYS_MAGIC.length));
  if(data.format!=="TNE-REPLAYS/1"||!Array.isArray(data.frames)||!data.frames.length)throw new Error("This replay file has no playable frames.");
  replayData=data;frames=data.frames;rooms=new Map(Object.entries(data.rooms||{}));
  playhead=timeStart();playing=true;currentSnapKey="";
  $("drop").style.display="none";$("app").hidden=false;
  $("replayName").textContent=name||"replay";
  applyFrameAt(playhead);syncUI();
}
async function loadReplayFile(file){
  await loadReplayText(await file.text(),file.name);
}
function tick(ts){
  requestAnimationFrame(tick);
  const dt=lastTs?Math.min(.1,(ts-lastTs)/1000):0;lastTs=ts;
  if(playing&&frames.length){
    playhead+=dt;
    if(playhead>=timeEnd()){playhead=timeEnd();playing=false}
    applyFrameAt(playhead);syncUI();
  }
  updateFreeCam(dt);
  animateItems(dt);
  renderer.render(scene,camera);
}

$("drop").addEventListener("click",()=>$("file").click());
$("openBtn").addEventListener("click",()=>$("file").click());
$("file").addEventListener("change",e=>{
  const f=e.target.files&&e.target.files[0];
  if(f)loadReplayFile(f).catch(err=>{alert(String(err.message||err));$("drop").style.display="flex"});
});
$("drop").addEventListener("dragover",e=>{e.preventDefault();$("drop").classList.add("drag")});
$("drop").addEventListener("dragleave",()=>$("drop").classList.remove("drag"));
$("drop").addEventListener("drop",e=>{
  e.preventDefault();$("drop").classList.remove("drag");
  const f=e.dataTransfer.files&&e.dataTransfer.files[0];
  if(f)loadReplayFile(f).catch(err=>alert(String(err.message||err)));
});
$("timeline").addEventListener("input",e=>{
  if(!frames.length)return;
  const s=timeStart(),d=Math.max(.001,timeEnd()-s);
  playhead=s+(+e.target.value/1000)*d;
  applyFrameAt(playhead);syncUI();
});
$("pauseBtn").addEventListener("click",()=>{playing=false;syncUI()});
$("playBtn").addEventListener("click",togglePlayback);
$("viewBtn").addEventListener("click",()=>{
  if(cameraMode==="free")enterFirstPerson();else enterFreeCam();
});
addEventListener("keydown",e=>{
  if(e.target.tagName==="INPUT"||e.target.tagName==="BUTTON")return;
  const k=e.key.toLowerCase();
  if(cameraMode==="free"){
    if(["w","a","s","d","q","e","c","shift"," "].includes(k)){viewKeys[k]=true;e.preventDefault();return}
    if(k==="p"){e.preventDefault();togglePlayback()}
    return;
  }
  if(e.code==="Space"){e.preventDefault();togglePlayback()}
});
addEventListener("keyup",e=>{viewKeys[e.key.toLowerCase()]=false});
addEventListener("blur",()=>{for(const k of Object.keys(viewKeys))viewKeys[k]=false;dragging=false});
renderer.domElement.addEventListener("pointerdown",e=>{
  if(cameraMode!=="free")return;
  dragging=true;lastMouseX=e.clientX;lastMouseY=e.clientY;
  try{renderer.domElement.setPointerCapture(e.pointerId)}catch(err){}
});
renderer.domElement.addEventListener("pointermove",e=>{
  if(!dragging||cameraMode!=="free")return;
  freeYaw-=(e.clientX-lastMouseX)*.003;
  freePitch=clamp(freePitch-(e.clientY-lastMouseY)*.003,-1.45,1.45);
  lastMouseX=e.clientX;lastMouseY=e.clientY;
});
renderer.domElement.addEventListener("pointerup",e=>{
  dragging=false;
  try{renderer.domElement.releasePointerCapture(e.pointerId)}catch(err){}
});
addEventListener("resize",()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)});
syncCameraUI();
// replaytne passes the chosen file straight to this standalone viewer.
if(window.tneReplayHost){
  window.tneReplayHost.onLoad(data=>{
    loadReplayText(data.text,data.name).catch(err=>alert(String(err.message||err)));
  });
  window.tneReplayHost.ready();
}
requestAnimationFrame(tick);
