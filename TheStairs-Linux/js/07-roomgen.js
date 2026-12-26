/* The Stairs — Room generation, world building, doors, Ambush, adjacent rooms */
function makeLabelTexture(){
  const c=document.createElement("canvas");c.width=256;c.height=96;
  const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;return t;
}
function paintLabel(tex,n,lk,kc,kn){
  const x=tex.image.getContext("2d");x.clearRect(0,0,256,96);
  x.textAlign="center";x.fillStyle="#fff";x.font="bold 58px Arial";
  x.fillText(String(n).padStart(3,"0"),128,60);
  if(lk&&kc<kn){x.fillStyle="#ff8b7a";x.font="bold 22px Arial";x.fillText("LOCKED "+kc+"/"+kn,128,88)}
  tex.needsUpdate=true;
}
let labelTex=makeLabelTexture();
function drawLabel(){paintLabel(labelTex,room+1,locked,keyCount,keysNeed)}

// ===== GAME STATE =====
const TILE=1;let COLS=24,ROWS=21,CY=10,UPPER_H=0,WALL_H=3.2;
// Room layout type (I / L / T / +), the west door / east door heights, and the
// walking path Rush and Ambush follow through the room.
let roomShape="I",frontY=CY+.5,entryY=CY+.5,roomPath=[],branchSpots=[];
// Centre line of the main hallway, used to decide which way furniture faces.
// Rooms 50 and 100 keep their original centrelines.
function hallY(){return entryY}
function pathLen(p){
  let n=0;
  for(let i=1;i<p.length;i++)n+=Math.hypot(p[i].x-p[i-1].x,p[i].y-p[i-1].y);
  return n;
}
function pathPos(p,d){
  if(!p||!p.length)return{x:2.5,y:CY+.5,heading:0};
  if(d<=0){const b=p[0],a=p[1]||p[0];return{x:b.x,y:b.y,heading:Math.atan2(a.y-b.y,a.x-b.x)}}
  let rem=d;
  for(let i=0;i<p.length-1;i++){
    const a=p[i],b=p[i+1],seg=Math.hypot(b.x-a.x,b.y-a.y);
    if(rem<=seg||i===p.length-2){
      const t=seg>1e-6?Math.min(1,rem/seg):0;
      return{x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,heading:Math.atan2(b.y-a.y,b.x-a.x)};
    }
    rem-=seg;
  }
  const b=p[p.length-1],a=p[p.length-2]||b;
  return{x:b.x,y:b.y,heading:Math.atan2(b.y-a.y,b.x-a.x)};
}
const STAIRS={x0:2.2,x1:5.8,y0:3.2,y1:5.6};
const END_HOLE={x0:14.6,x1:17.6,y0:9.0,y1:12.0};
/* The Stairs — the Switchback Stairwell: 200 flights, grouped into 100
   landings. Every room is exactly one flight: you enter on a landing, climb
   the flight, and step through the opening at the top into the next room,
   which is the return flight on the other lane. Every landing is therefore a
   180° turn. The previous flight is unloaded behind you and regenerated when
   you walk back down. */
const STAIR_FIRST=201,STAIR_STEPS=12,STAIR_LANDINGS=100;
const STAIR_X0=7.0,STAIR_X1=17.0;            // west edge / east edge of the flight
const STAIR_Z0=6.0,STAIR_Z1=15.0;            // hall interior z (walls at 6 and 15)
const STAIR_RUN=(STAIR_X1-STAIR_X0)/STAIR_STEPS;
const STAIR_LANE_N={z0:6.65,z1:10.05,c:8.35}; // north lane
const STAIR_LANE_S={z0:10.95,z1:14.35,c:12.65}; // south lane
/* Every 5-10 landings the stairwell opens onto a service floor room. The
   schedule is deterministic so saves and the room numbering stay stable. */
const STAIR_FLOOR_LANDINGS=(function(){
  const out=[];let seed=0x51A1F100;
  const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
  let L=5+Math.floor(rnd()*6);
  while(L<=95){out.push(L);L+=5+Math.floor(rnd()*6)}
  return out;
})();
const STAIR_SCHEDULE=(function(){
  const a=[];let floorNo=0;
  for(let L=1;L<=STAIR_LANDINGS;L++){
    for(let f=1;f<=2;f++)a.push({kind:'stair',landing:L,flight:f,dir:f===1?1:-1,lane:f===1?STAIR_LANE_S:STAIR_LANE_N});
    if(STAIR_FLOOR_LANDINGS.indexOf(L)>=0)a.push({kind:'floor',landing:L,floorNo:++floorNo});
  }
  return a;
})();
const STAIR_LAST=STAIR_FIRST+STAIR_SCHEDULE.length-1;
function stairEntry(n){const r=(n==null?room:n);return STAIR_SCHEDULE[r-STAIR_FIRST]||null}
function stairFloorRoom(n){const e=stairEntry(n);return !!(e&&e.kind==='floor')}
function stairFloorNo(n){const e=stairEntry(n);return e&&e.kind==='floor'?e.floorNo:0}
function stairFloorCount(){return STAIR_FLOOR_LANDINGS.length}
function stairDir(n){const e=stairEntry(n);return e&&e.kind==='stair'?e.dir:1}
function stairFlightLane(n){const e=stairEntry(n);return e&&e.kind==='stair'?e.lane:STAIR_LANE_S}
function stairLanding(n){const e=stairEntry(n);if(e)return e.landing;const r=(n==null?room:n);return Math.max(1,Math.min(STAIR_LANDINGS,Math.ceil((r-STAIR_FIRST+1)/2)))}
function stairFlightNo(n){const e=stairEntry(n);return e&&e.kind==='stair'?e.flight:0}
function stairChapter(n){const r=(n==null?room:n);return r>=STAIR_FIRST&&r<=STAIR_LAST}
const STAIR_STUB=4;                          // visible steps of the neighbouring flight
function stairBase(n){const r=(n==null?room:n);return stairChapter(r)?(r-STAIR_FIRST)*1.7:0}
function stairViewY(){return 0}   // each flight room is built at its own local origin
function setRoomDims(){
  COLS=24;ROWS=21;CY=10;UPPER_H=0;WALL_H=3.2;
  if(stairChapter(room)&&!stairFloorRoom(room)){UPPER_H=3.4;WALL_H=6.8}
}
function inStairs(x,y){return false}
let map=[],items=[],lights=[],doors=[],roomDoors=[],mainDoors=[];
let room=STAIR_FIRST,gold=0,hasKey=false,locked=false,dead=false,started=false,hidden=null;
let minRoom=STAIR_FIRST,preloading=false;let roomCache=new Map();
let paused=false,menuOn=false,menuFromTitle=false,activeSlot=1,autoSaveT=0;
let settingsBack="title",howBack="title",encounterDone=new Set();
let rush={state:"wait",t:0,x:-3,banishing:false,sink:0},msgT=0,clock=0,exitMsgT=0,fx=[],intro={on:false,t:0},introSeen=false,keyCount=0,keysNeed=0,rushRuns=0,ambRuns=0,hasCross=false,cross={on:false,t:0,dur:2.4},crP=0,crTouchT=0,lpx=2.5,lpy=10.5,trail=[{x:2.5,y:10.5,level:0,t:0}],crats=[],amb={state:"wait",t:1e9,x:-3,dir:1,passes:0,total:0,banishing:false,sink:0},nextAmb=112,postRush=false,darkRoom=false,nextRush=111;
const player={x:2.5,y:CY+.5,r:.28,speed:3.2,yaw:0,pitch:0,level:0,floorH:0};
let noclip=false,freeCam=false,freePos=new THREE.Vector3(2.5,1.62,CY+.5),freeYaw=0,freePitch=0;
let recording=false,replay=false,recFrames=[],recRooms=new Map(),recRoomKey="",recAccum=0,replayT=0,replayIdx=0,replayCamFree=true,liveBeforeReplay=null,replaySnapKey="",replayPaused=false,replayLoop=false,replayIn=0,replayOut=0,replayCine=null,recRoom=0,replayCineKind="";
const MP_KEY="doors3d_mp_v1";
function mpRndId(){return Math.random().toString(36).slice(2,8).toUpperCase()}
const myID=mpRndId();
function cleanName(s){return censorText(String(s||"")).replace(/[^A-Za-z0-9 _-]/g,"").trim().slice(0,12)||("P"+myID.slice(0,3))}
let myName="P"+myID.slice(0,3),playerName="";
let multiplayer=false,peers=new Map(),mpChannel=null,mpSendT=0,mpSeq=0,mpUnloadAdded=false;
let ws=null,mpMsgSeq=0,seenMP=new Set(),mpFollowRoom=false,mpLastRoomSync=0,mpRoomSnaps=new Map();
let mqttClient=null,mqttRoom="",onlineMode=false;
const MQTT_BROKER="wss://broker.emqx.io:8084/mqtt";
function setMPFollow(v){mpFollowRoom=!!v;return mpFollowRoom}
let hideYaw=0,hidePitch=0,hideLookYaw=0,hideLookPitch=0;
const HIDE_LOOK_YAW=.28,HIDE_LOOK_PITCH=.18;
const keys={};let moving=false,last=performance.now();
let crouching=false,library=null,libLockOpen=false;
let giant={active:false,x:0,y:0,mode:"patrol",target:null,waypoints:[],waypoint:0,repathT:0,heardT:0,age:0,dx:1,dy:0,view:null};
const cfg={rushSpd:24,ambSpd:30,cratSpd:1,vis:1};
const BATT_SECONDS=55;
const META_KEY="stairscape_meta_v1",SESS_KEY="stairscape_session_v1_";
function rollAdminCode(){const a="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";let s="";for(let i=0;i<7;i++)s+=a[(Math.random()*a.length)|0];return s}
// One hidden master gate for every secret tool. Spaces and dashes are ignored when entered.
let secretUnlocked=false;
const TOUCH_LAYOUT_VERSION=2;
const SMALL_LAYOUT_W=900;
const DEFAULT_TOUCH_LAYOUT={joystick:{left:55.82421875,bottom:141.28125,w:181.83203125,h:172.55078125},E:{right:95.83203125,bottom:135.12109375,w:159.6875,h:159.12890625},LIGHT:{right:247.40625,bottom:79.15625,w:79.453125,h:80.453125},look:{right:1.203125,top:-3.07421875,w:48,h:100,pct:true}};
function responsiveTouchLayout(){
  const W=Math.max(280,innerWidth),bottom=clamp(innerHeight*.11,58,92);
  const jw=clamp(W*.30,100,132),lw=clamp(W*.17,54,72),gap=10;
  return {joystick:{left:16,bottom,w:jw,h:jw},E:{right:16,bottom,w:jw,h:jw},LIGHT:{right:16+jw+gap,bottom:bottom+14,w:lw,h:lw},look:{right:0,top:0,w:48,h:100,pct:true}};
}
const LAYOUT_IDS={joystick:"joyBase",E:"tE",LIGHT:"tF",look:"touchLook"};
let touchLayout=JSON.parse(JSON.stringify(DEFAULT_TOUCH_LAYOUT)),layoutEdit=false;
function normalizeLayout(x){
  const out=JSON.parse(JSON.stringify(DEFAULT_TOUCH_LAYOUT));
  if(!x||typeof x!=="object")return out;
  for(const k of Object.keys(out)){
    const d=out[k],v=x[k];if(!v||typeof v!=="object")continue;
    for(const a of Object.keys(d)){
      if(a==="pct"){d.pct=!!v.pct;continue}
      if(typeof v[a]==="number"&&isFinite(v[a]))d[a]=v[a];
    }
  }
  return out;
}
function effectiveTouchLayout(){return innerWidth<SMALL_LAYOUT_W&&!layoutEdit?responsiveTouchLayout():touchLayout}
function applyTouchLayout(){
  const layout=effectiveTouchLayout();
  for(const k of Object.keys(layout)){
    const el=$(LAYOUT_IDS[k]),s=layout[k];if(!el)continue;
    el.style.left=s.left!=null?s.left+"px":"";
    el.style.right=s.right!=null?s.right+"px":"";
    el.style.top=s.top!=null?s.top+"px":"";
    el.style.bottom=s.bottom!=null?s.bottom+"px":"";
    el.style.width=s.pct?s.w+"%":s.w+"px";
    el.style.height=s.pct?s.h+"%":s.h+"px";
  }
}
let coins=0,slotsUnlocked=3,brightness=1,volume=1,flashColor="#5a6066",avatarGender="male",mobileControls=(navigator.maxTouchPoints>0||matchMedia("(pointer:coarse)").matches),movementLag=true;
try{
  const m=JSON.parse(localStorage.getItem(META_KEY)||"{}");
  coins=Math.max(0,+m.coins||0);slotsUnlocked=Math.max(3,+m.slots||3);
  brightness=clamp(+m.brightness||1,.3,3);volume=clamp(typeof m.volume==="number"?m.volume:1,0,1);flashColor=m.flashColor||"#5a6066";avatarGender=m.avatarGender==="female"?"female":"male";
  playerName=cleanName(m.playerName);myName=playerName;mobileControls=!!m.mobileControls;movementLag=m.movementLag!==false;filmStaticOn=m.filmStatic===true;
  aiProviderChoice=m.aiProvider||"groq";aiModel=typeof m.aiModel==="string"?m.aiModel:"";
  if(/^(llama-3\.3-70b-versatile|llama-3\.1-8b-instant|llama3-70b-8192|llama3-8b-8192)$/.test(aiModel))aiModel="";
  if(typeof m.critlingBuddyVariant==="string") window.critlingBuddyVariant=m.critlingBuddyVariant;
  if(typeof m.buddyType==="string") window.buddyType=m.buddyType;
  if(typeof m.rushBuddyVariant==="string") window.rushBuddyVariant=m.rushBuddyVariant;
  if(m.achievements && typeof m.achievements==="object") window.__achievementsLoaded = m.achievements;
  if(m.unlocks && typeof m.unlocks==="object") window.__buddyUnlocksLoaded = m.unlocks;
  if(m.touchLayoutVersion===TOUCH_LAYOUT_VERSION&&m.touchLayout)touchLayout=normalizeLayout(m.touchLayout);
  else touchLayout=JSON.parse(JSON.stringify(DEFAULT_TOUCH_LAYOUT));
}catch(err){}
function applySettings(){
  cfg.vis=brightness;masterGain.gain.value=volume;
  const c=new THREE.Color(flashColor);flashGreyMat.color.copy(c);flashDarkGreyMat.color.copy(c).multiplyScalar(.48);
  applyAvatarGender();
}
function saveMeta(){try{localStorage.setItem(META_KEY,JSON.stringify({coins,slots:slotsUnlocked,brightness,volume,flashColor,avatarGender,playerName,mobileControls,movementLag,filmStatic:filmStaticOn,aiProvider:aiProviderChoice,aiModel,touchLayout,touchLayoutVersion:TOUCH_LAYOUT_VERSION,critlingBuddyVariant:(window.critlingBuddyVariant||localStorage.getItem('tne_buddy_variant')||'default'),buddyType:(window.buddyType||localStorage.getItem('tne_buddy_type')||'critling'),rushBuddyVariant:(window.rushBuddyVariant||localStorage.getItem('tne_rush_buddy_variant')||'rush'),achievements:(window.Achievements&&window.Achievements._getStore?window.Achievements._getStore():(window.__tneAchievements||{})),unlocks:(window.BuddyUnlocks&&window.BuddyUnlocks._getStore?window.BuddyUnlocks._getStore():(window.__buddyUnlocks||{}))}))}catch(err){}}
function addGold(n){gold+=n;coins+=n;saveMeta();hud()}
applySettings();applyTouchLayout();applyFilmStatic();syncAIButtons();
let flashCharge=1,flashOn=true,flashAnim=0,flashAnimDir=1,lastBattTick=-1,held="flash";
let underDoorMatsCache=null;
const underSignTexCache=new Map();
function underDoorMats(){
  if(underDoorMatsCache)return underDoorMatsCache;
  // Speckled light stone/concrete like the Room 101 cave door.
  const stoneTex=makeTex(256,(x,n)=>{
    x.fillStyle="#9aa1a8";x.fillRect(0,0,n,n);
    for(let i=0;i<4200;i++){
      const v=112+Math.floor(Math.random()*86);
      x.fillStyle="rgba("+v+","+(v+3)+","+(v+8)+","+(.08+Math.random()*.26).toFixed(3)+")";
      x.fillRect(Math.random()*n,Math.random()*n,1+Math.random()*3,1+Math.random()*3);
    }
    for(let i=0;i<18;i++){
      x.strokeStyle="rgba(56,60,66,.16)";x.lineWidth=1;
      x.beginPath();x.moveTo(Math.random()*n,Math.random()*n);
      x.lineTo(Math.random()*n,Math.random()*n);x.stroke();
    }
  });
  underDoorMatsCache={
    stone:new THREE.MeshLambertMaterial({map:stoneTex}),
    stoneLight:new THREE.MeshLambertMaterial({color:0xbdc3ca}),
    stoneMid:new THREE.MeshLambertMaterial({color:0x8c939a}),
    stoneDark:new THREE.MeshLambertMaterial({color:0x565b62}),
    plate:new THREE.MeshLambertMaterial({color:0x4a5057}),
    seam:new THREE.MeshLambertMaterial({color:0x1c1f23}),
    bright:new THREE.MeshBasicMaterial({color:0xe8edf2})
  };
  return underDoorMatsCache;
}
function roomSignTexture(n){
  if(underSignTexCache.has(n))return underSignTexCache.get(n);
  const c=document.createElement("canvas");c.width=256;c.height=88;
  const x=c.getContext("2d");
  x.fillStyle="#0f1216";x.fillRect(0,0,256,88);
  x.strokeStyle="#c9ced6";x.lineWidth=5;x.strokeRect(5,5,246,78);
  x.fillStyle="#eef2f7";x.font='bold 42px "Courier New",monospace';
  x.textAlign="center";x.textBaseline="middle";
  x.fillText("ROOM "+n,128,46);
  const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;
  underSignTexCache.set(n,t);
  return t;
}
function makeEndDoor(x,front,level=0,doorY){
  const z=doorY!=null?doorY:(front?frontY:entryY),h=level?UPPER_H:0;
  const dm=underDoorMats();
  const side=front?-1:1;         // which way faces the room
  const fx=side*.085;            // depth of door-face details
  // Frame: light stone posts and header, like the Room 101 cave door.
  box(dm.stoneMid,x,h+1.6,z-1.02,.26,3.2,.24);
  box(dm.stoneMid,x,h+1.6,z+1.02,.26,3.2,.24);
  box(dm.seam,x,h+3.16,z,.28,.12,2.34);
  box(dm.stoneMid,x,h+2.86,z,.92,.72,2.24);
  box(dm.stoneMid,x,h+2.45,z,.62,.14,2.2);
  // Rough rocks packed around the opening.
  for(let i=0;i<16;i++){
    const rr=new THREE.Mesh(new THREE.DodecahedronGeometry(.22+Math.random()*.5,0), i%3?dm.stoneDark:dm.stoneMid);
    const sd=i<8?-1:1;
    rr.position.set(x+(Math.random()-.5)*.7, .3+Math.random()*3.0, z+sd*(1.15+Math.random()*.5));
    rr.scale.set(.8+Math.random()*.5,.8+Math.random()*1.2,.8+Math.random()*.6);
    rr.rotation.set(Math.random()*2,Math.random()*2,Math.random()*2);
    world.add(rr);
  }
  // Door leaf.
  const pivot=new THREE.Group();pivot.position.set(x,h,z-.85);
  const leaf=new THREE.Group();leaf.position.set(0,0,.85);
  box(dm.stone,0,1.2,0,.15,2.4,1.7,leaf);
  // Broken/jagged left and right edges.
  for(const ez of [-.84,.84]){
    for(const ey of [.32,.86,1.4,1.95,2.28]){
      if(Math.random()<.5)continue;
      const ch=new THREE.Mesh(new THREE.DodecahedronGeometry(.09+Math.random()*.09,0), Math.random()<.5?dm.stoneMid:dm.stone);
      ch.position.set(0,ey,ez);
      ch.scale.set(.7,.8+Math.random(),.5);
      ch.rotation.set(Math.random()*2,Math.random()*2,Math.random()*2);
      leaf.add(ch);
    }
  }
  // Dark horizontal plate under the room sign, with a small tab.
  box(dm.plate,fx,1.82,-.02,.05,.32,.9,leaf);
  box(dm.plate,fx,1.60,-.02,.06,.14,.34,leaf);
  // Light vertical bars on the door face.
  box(dm.stoneLight,fx,1.30,-.58,.05,.74,.13,leaf);
  box(dm.stoneLight,fx,1.30,.50,.05,.74,.13,leaf);
  // Hexagonal stone bolts / rocks.
  const hexes=[
    [-.30,1.20,.13,dm.stoneMid],
    [-.06,1.05,.10,dm.stoneLight],
    [.16,1.18,.12,dm.stoneDark],
    [-.32,.82,.11,dm.stoneDark],
    [.00,.74,.13,dm.stoneMid],
    [.26,.92,.09,dm.bright]
  ];
  for(const hxDef of hexes){
    const hex=new THREE.Mesh(new THREE.CylinderGeometry(hxDef[2],hxDef[2],.045,6),hxDef[3]);
    hex.rotation.z=Math.PI/2;
    hex.position.set(fx,hxDef[1],hxDef[0]);
    leaf.add(hex);
  }
  // Bright dot on the stone.
  const dot=new THREE.Mesh(new THREE.SphereGeometry(.024,8,8),dm.bright);
  dot.position.set(fx,1.05,.03);leaf.add(dot);
  // Dark seam / door edge.
  box(dm.seam,fx,1.2,.74,.05,2.1,.022,leaf);
  // Small dark handle.
  box(dm.seam,fx,1.10,-.62,.05,.09,.15,leaf);
  pivot.add(leaf);world.add(pivot);

  // ROOM sign above the door, mounted on the room-facing header.
  const dest=room+(front?1:-1);
  const signX=x+side*.485;
  const sign=new THREE.Mesh(new THREE.PlaneGeometry(1.12,.36), new THREE.MeshBasicMaterial({map:roomSignTexture(dest),fog:false}));
  sign.position.set(signX,h+2.8,z);
  sign.rotation.y=side<0?-Math.PI/2:Math.PI/2;
  world.add(sign);
  box(dm.seam,x+side*.44,h+2.8,z,.06,.4,1.18);
  // Fill the cut-out wall cells beside the frame so the wall meets the door.
  box(M.metalWall,x,h+1.6,z-1.2,.9,3.2,.7);
  box(M.metalWall,x,h+1.6,z+1.2,.9,3.2,.7);
  let lockG=null;
  if(front){
    lockG=new THREE.Group();lockG.position.set(side*.12,1.2,.42);
    box(M.key,0,0,0,.09,.26,.18,lockG);
    const shackle=new THREE.Mesh(keyRingG,M.key);
    shackle.position.set(0,.22,0);shackle.rotation.y=Math.PI/2;shackle.scale.set(1.7,2.2,1);lockG.add(shackle);
    box(dm.seam,-.05,-.02,0,.012,.06,.035,lockG);
    lockG.visible=locked;leaf.add(lockG);
  }
  mainDoors.push({x,y:z,o:0,view:pivot,front,lock:lockG,level,sealed:false,state:"intact",leaf});
}
function backDoorObj(){return mainDoors.find(d=>!d.front)||null}
function backDoorBlocked(){const d=backDoorObj();return !!(d&&d.state==="broken")}
function makeDoorSplinters(d){
  const g=new THREE.Group();g.position.set(0,0,.85);
  const dm=underDoorMats();
  for(let i=0;i<11;i++){
    const ch=new THREE.Mesh(new THREE.DodecahedronGeometry(.08+Math.random()*.16,0), i%2?dm.stoneDark:dm.stoneMid);
    ch.position.set((Math.random()-.5)*.4,.08+Math.random()*2.3,(Math.random()-.5)*.55);
    ch.rotation.set(Math.random()*2,Math.random()*2,Math.random()*2);
    ch.scale.set(.7+Math.random()*.7,.8+Math.random()*1.3,.6+Math.random()*.7);
    g.add(ch);
  }
  d.view.add(g);d.breakChunks=g;
}
function applyBackDoorState(d){
  if(!d)return;
  if(d.state==="intact"){
    if(d.leaf){d.leaf.visible=true;d.leaf.rotation.set(0,0,0);d.leaf.position.y=0}
    if(d.breakChunks)d.breakChunks.visible=false;
    return;
  }
  // has been smashed at least once
  if(!d.breakChunks)makeDoorSplinters(d);
  d.breakChunks.visible=true;
  if(d.state==="broken"){
    if(d.leaf){d.leaf.visible=true;d.leaf.rotation.set(0,0,.5);d.leaf.rotation.y=0;d.leaf.position.y=-.14}
  }else{ // cleared — hacked away, way back open
    if(d.leaf)d.leaf.visible=false;
  }
}
function breakBackDoor(){
  const d=backDoorObj();
  if(!d||d.state==="broken"||d.state==="cleared")return false;
  d.state="broken";
  applyBackDoorState(d);
  try{doorCreak()}catch(e){}
  say("Rush smashes the door behind you!",2.5);
  return true;
}
function clearBackDoor(d){
  d=d||backDoorObj();
  if(!d||d.state!=="broken")return false;
  d.state="cleared";
  applyBackDoorState(d);
  try{doorCreak()}catch(e){}
  return true;
}
function makeCrackHole(wallMat,darkMat){
  const cx=COLS-.5,cz=CY+.5;
  const raw=[[.12,-.38,.32],[.48,-.47,.42],[.84,-.28,.47],[1.20,-.47,.34],[1.58,-.30,.47],[1.96,-.48,.38],[2.32,-.26,.48],[2.68,-.46,.33],[3.02,-.32,.45],[3.40,-.24,.34],[3.82,-.46,.38],[4.22,-.26,.47],[4.66,-.48,.32],[5.08,-.30,.46],[5.52,-.47,.34],[5.96,-.26,.45],[6.40,-.24,.30]];
  // The crack only exists on the second floor; the first floor is sealed solid.
  const upper=raw.filter(p=>p[0]>=UPPER_H),prev=raw.filter(p=>p[0]<UPPER_H).pop(),first=upper[0];
  const t=(UPPER_H-prev[0])/(first[0]-prev[0]);
  const s=[[UPPER_H,prev[1]+(first[1]-prev[1])*t,prev[2]+(first[2]-prev[2])*t],...upper];
  const bottom=UPPER_H,top=s[s.length-1][0];
  box(wallMat,cx,bottom/2,cz,1,bottom,1);
  box(wallMat,cx,(top+WALL_H)/2,cz,1,WALL_H-top,1);
  for(let i=0;i<s.length-1;i++){
    const a=s[i],b=s[i+1],y0=a[0],y1=b[0],h=y1-y0,yc=(y0+y1)/2;
    const l=(a[1]+b[1])/2,r=(a[2]+b[2])/2;
    box(wallMat,cx,yc,cz+(-.5+l)/2,1,h,l+.5);
    box(wallMat,cx,yc,cz+(.5+r)/2,1,h,.5-r);
    for(const face of [cx-.505,cx+.505]){
      box(darkMat,face,yc,cz+l-.02,.03,h,.04);
      box(darkMat,face,yc,cz+r+.02,.03,h,.04);
    }
  }
}

let world=new THREE.Group();scene.add(world); try{window.world=world;window.scene=scene;}catch{}
let fixtureData=[],cratViews=[],rushView,ambView,introCore,introSet,introBurst=[],rushTrail=[],adjacentGroups=[];
let spikeHazards=[];
function clearWorld(){while(world.children.length)world.remove(world.children[0]);cratViews=[]}

const LIB_SHAPE_COLORS={circle:0x49c6ff,square:0xffd45e,triangle:0xff6b4a,star:0xc58cff,moon:0xe4e9ff};
function makeShapeIcon(shape){
  const mat=new THREE.MeshBasicMaterial({color:LIB_SHAPE_COLORS[shape]||0xffffff,side:THREE.DoubleSide,fog:false});
  let mesh;
  if(shape==="circle")mesh=new THREE.Mesh(new THREE.CircleGeometry(.12,24),mat);
  else if(shape==="square")mesh=new THREE.Mesh(new THREE.PlaneGeometry(.21,.21),mat);
  else if(shape==="triangle"){
    const s=new THREE.Shape();s.moveTo(0,.14);s.lineTo(-.13,-.1);s.lineTo(.13,-.1);s.closePath();
    mesh=new THREE.Mesh(new THREE.ShapeGeometry(s),mat);
  }else if(shape==="star"){
    const s=new THREE.Shape();
    for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,r=i%2?.06:.14;const x=Math.cos(a)*r,y=Math.sin(a)*r;i?s.lineTo(x,y):s.moveTo(x,y)}
    s.closePath();mesh=new THREE.Mesh(new THREE.ShapeGeometry(s),mat);
  }else{
    const s=new THREE.Shape();s.absarc(0,0,.13,0,Math.PI*2,false);
    const hole=new THREE.Path();hole.absarc(.065,.01,.115,0,Math.PI*2,true);s.holes.push(hole);
    mesh=new THREE.Mesh(new THREE.ShapeGeometry(s),mat);
  }
  mesh.rotation.x=-Math.PI/2;
  return mesh;
}

/* ---------- The Stairs: landing numbers and the stairwell itself ---------- */
const _landingTexCache=new Map();
function landingTexture(main,sub){
  const key=main+"|"+sub;
  const hit=_landingTexCache.get(key);
  if(hit)return hit;
  const c=document.createElement("canvas");c.width=512;c.height=256;
  const g=c.getContext("2d");
  g.clearRect(0,0,512,256);
  g.textAlign="center";g.textBaseline="middle";
  g.fillStyle="rgba(5,7,9,.62)";
  const r=34;
  g.beginPath();
  g.moveTo(26+r,18);g.lineTo(512-26-r,18);g.quadraticCurveTo(512-26,18,512-26,18+r);
  g.lineTo(512-26,256-18-r);g.quadraticCurveTo(512-26,256-18,512-26-r,256-18);
  g.lineTo(26+r,256-18);g.quadraticCurveTo(26,256-18,26,256-18-r);
  g.lineTo(26,18+r);g.quadraticCurveTo(26,18,26+r,18);
  g.closePath();g.fill();
  g.strokeStyle="rgba(150,192,222,.5)";g.lineWidth=5;g.stroke();
  g.fillStyle="#e9e6d6";g.font="bold "+(String(main).length>3?112:150)+"px Arial";
  g.fillText(String(main),256,110);
  g.fillStyle="#9fc8e2";g.font="bold 34px Arial";
  g.fillText(String(sub||""),256,208);
  const t=new THREE.CanvasTexture(c);
  t.encoding=THREE.sRGBEncoding;t.anisotropy=4;
  _landingTexCache.set(key,t);
  if(_landingTexCache.size>32){
    const it=_landingTexCache.entries().next().value;
    _landingTexCache.delete(it[0]);
    try{it[1].dispose()}catch(e){}
  }
  return t;
}
function addFloorLabel(main,sub,x,y,z,w,rot){
  const tex=landingTexture(main,sub);
  const face=new THREE.Mesh(new THREE.PlaneGeometry(w,w*.5),new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,fog:false}));
  face.rotation.x=-Math.PI/2;
  const g=new THREE.Group();
  g.position.set(x,y,z);
  g.rotation.y=rot!=null?rot:-Math.PI/2;   // number reads as you walk east, up the flight
  g.add(face);
  world.add(g);
}
const _floorSignCache=new Map();
function floorSignTexture(title,sub){
  const key=title+"|"+sub;
  const hit=_floorSignCache.get(key);
  if(hit)return hit;
  const c=document.createElement("canvas");c.width=512;c.height=160;
  const g=c.getContext("2d");
  g.fillStyle="#0b0f13";g.fillRect(0,0,512,160);
  g.strokeStyle="#5d6b78";g.lineWidth=7;g.strokeRect(6,6,500,148);
  g.strokeStyle="rgba(120,140,158,.35)";g.lineWidth=2;g.strokeRect(15,15,482,130);
  for(const [rx,ry] of [[24,24],[488,24],[24,136],[488,136]]){
    g.fillStyle="#3d4752";g.beginPath();g.arc(rx,ry,5,0,Math.PI*2);g.fill();
  }
  g.textAlign="center";g.textBaseline="middle";
  g.fillStyle="#dfe7ee";g.font="bold "+(String(title).length>11?44:56)+'px Arial,sans-serif';
  g.fillText(String(title),256,64);
  g.fillStyle="#8fb4cf";g.font="bold 23px Arial,sans-serif";
  g.fillText(String(sub||""),256,124);
  const t=new THREE.CanvasTexture(c);
  t.encoding=THREE.sRGBEncoding;t.anisotropy=4;
  _floorSignCache.set(key,t);
  if(_floorSignCache.size>32){
    const it=_floorSignCache.entries().next().value;
    _floorSignCache.delete(it[0]);
    try{it[1].dispose()}catch(e){}
  }
  return t;
}
function addWallSign(title,sub,x,y,z,w,h,ry){
  const tex=floorSignTexture(title,sub);
  const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:tex,fog:false}));
  m.position.set(x,y,z);m.rotation.y=ry;
  world.add(m);
  return m;
}
function stairFloorSign(n){
  const r=(n==null?room:n);
  if(r>STAIR_LAST)return {title:"THE TOP",sub:"100 LANDINGS CLIMBED"};
  const L=stairLanding(r),f=stairFlightNo(r);
  if(r>=STAIR_LAST)return {title:"LANDING "+L,sub:"FLIGHT "+f+" OF 2 · THE TOP"};
  return {title:"LANDING "+L,sub:"FLIGHT "+f+" OF 2 · SWITCHBACK"};
}
function stairFloorDecal(n){
  const r=(n==null?room:n);
  if(r>STAIR_LAST)return {main:"TOP",sub:"THE STAIRS END"};
  const L=stairLanding(r),f=stairFlightNo(r);
  if(r>=STAIR_LAST)return {main:String(L),sub:"FLIGHT "+f+" OF 2 · THE TOP"};
  return {main:String(L),sub:"FLIGHT "+f+" OF 2"};
}
function stairExitSign(n){
  const r=(n==null?room:n);
  if(r>=STAIR_LAST)return {title:"THE TOP",sub:"100 LANDINGS CLIMBED"};
  if(stairFloorRoom(r+1))return {title:"FLOOR "+stairFloorNo(r+1),sub:"SERVICE ROOM · ELEVATOR"};
  const L=stairLanding(r),f=stairFlightNo(r);
  if(f===1)return {title:"LANDING "+L,sub:"TURN AROUND · FLIGHT 2 AHEAD"};
  return {title:"LANDING "+(L+1),sub:"TURN AROUND · NEXT LANDING"};
}
function stairExitDecal(n){
  const r=(n==null?room:n);
  if(r>=STAIR_LAST)return {main:"TOP",sub:"THE STAIRS END"};
  if(stairFloorRoom(r+1))return {main:"F"+stairFloorNo(r+1),sub:"SERVICE FLOOR"};
  const L=stairLanding(r),f=stairFlightNo(r);
  if(f===1)return {main:String(L),sub:"TURN AROUND"};
  return {main:String(L+1),sub:"NEXT LANDING"};
}
let _stairTubeG=null;
function stairTube(mat,ax,ay,az,bx,by,bz,r){
  if(!_stairTubeG)_stairTubeG=new THREE.CylinderGeometry(1,1,1,8);
  const m=new THREE.Mesh(_stairTubeG,mat);
  const dx=bx-ax,dy=by-ay,dz=bz-az,len=Math.sqrt(dx*dx+dy*dy+dz*dz);
  if(len<1e-6)return m;
  m.position.set((ax+bx)*.5,(ay+by)*.5,(az+bz)*.5);
  m.scale.set(r,len,r);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(dx/len,dy/len,dz/len));
  world.add(m);
  return m;
}
function buildStairwell(floorMat,ceilMat,wallMat,darkMat,trimMat){
  const HH=UPPER_H/2,rise=HH/STAIR_STEPS,run=STAIR_RUN;
  const east=stairDir(room)>0,lane=stairFlightLane(room);
  const other=lane===STAIR_LANE_S?STAIR_LANE_N:STAIR_LANE_S;
  const RAIL_H=1.0;
  const zC=(STAIR_Z0+STAIR_Z1)/2,hallD=STAIR_Z1-STAIR_Z0;
  const entryEdge=east?STAIR_X0:STAIR_X1;    // inner edge of the entry landing
  const exitEdge=east?STAIR_X1:STAIR_X0;     // inner edge of the exit landing
  const entryIn=east?1:-1,exitIn=east?-1:1;  // inward direction from each edge
  const entryC=east?(1+STAIR_X0)/2:(STAIR_X1+(COLS-1))/2;
  const exitC=east?(STAIR_X1+(COLS-1))/2:(1+STAIR_X0)/2;

  /* ---------- landing decks ---------- */
  // Entry landing at 0. Everything above the shaft bottom is explicit now.
  box(floorMat,entryC,-.09,zC,east?STAIR_X0-1:(COLS-1)-STAIR_X1,.18,hallD+.04);
  box(trimMat,entryEdge-entryIn*.04,-.12,zC,.1,.26,hallD+.04);
  for(const z of [STAIR_Z0+.16,STAIR_Z1-.16]){
    box(trimMat,entryEdge-entryIn*.18,-HH/2,z,.18,HH,.2);
    box(darkMat,entryEdge-entryIn*.18,-HH+.1,z,.32,.1,.28);
  }
  // Exit landing at half-storey height HH.
  const deckW=east?(COLS-1)-STAIR_X1:STAIR_X0-1;
  box(floorMat,exitC,HH-.09,zC,deckW,.18,hallD+.04);
  box(trimMat,exitEdge+exitIn*.04,HH-.12,zC,.1,.26,hallD+.04);
  for(const x of (east?[18.1,20.5,22.4]:[2.1,4.5,6.1])) box(darkMat,x,HH-.25,zC,.14,.14,hallD);
  for(const z of [STAIR_Z0+.1,STAIR_Z1-.1]){
    const cols=east?[STAIR_X1+.15,COLS-1-.1]:[1.1,STAIR_X0-.15];
    for(const x of cols){
      box(trimMat,x,HH/2,z,.18,HH,.2);
      box(darkMat,x,.04,z,.32,.08,.28);
      box(darkMat,x,HH-.22,z,.32,.07,.28);
    }
  }

  /* ---------- this room's flight: entry landing (0) -> exit landing (HH) ---------- */
  {
    const z0=lane.z0+.03,z1=lane.z1-.03,zc=(z0+z1)/2,zw=z1-z0;
    for(let i=0;i<STAIR_STEPS;i++){
      const xa=east?STAIR_X0+i*run:STAIR_X1-(i+1)*run;
      const xb=xa+run,h=(i+1)*rise;
      box(M.stairTread,(xa+xb)/2,h-.035,zc,run+.035,.07,zw);
      box(darkMat,east?xa+.06:xb-.06,h+.004,zc,.105,.022,zw+.01); // dark nosing
      box(wallMat,east?xa+.02:xb-.02,h-rise/2,zc,.04,rise+.02,zw); // steel riser
    }
    const sLen=Math.hypot(STAIR_X1-STAIR_X0,HH)+.28;
    const sAng=(east?1:-1)*Math.atan2(HH,STAIR_X1-STAIR_X0);
    for(const z of [lane.z0+.08,lane.z1-.08]){
      const st=box(trimMat,(STAIR_X0+STAIR_X1)/2,HH*.5-.15,z,sLen,.26,.12);st.rotation.z=sAng;
      const sf=box(darkMat,(STAIR_X0+STAIR_X1)/2,HH*.5-.30,z,sLen,.06,.17);sf.rotation.z=sAng;
    }
  }

  /* ---------- steel wall ribs, stringers, rivets and ceiling joists ---------- */
  const wallX0=1.0,wallX1=COLS-1,wallZ0=STAIR_Z0,wallZ1=STAIR_Z1;
  for(const x of [1.5,4.2,6.7,9.2,11.7,14.2,16.7,19.2,21.8]){
    for(const [zw,s] of [[wallZ0,1],[wallZ1,-1]]){
      box(darkMat,x,WALL_H/2,zw+s*.04,.34,WALL_H,.08);
      box(trimMat,x,WALL_H/2,zw+s*.105,.12,WALL_H,.09);
      for(let k=0;k<7;k++) box(darkMat,x,.6+k*.94,zw+s*.155,.06,.06,.03);
    }
  }
  for(const y of [.22,HH+1.6,WALL_H-.52]){
    for(const [zw,s] of [[wallZ0,1],[wallZ1,-1]]){
      box(trimMat,12,y,zw+s*.07,COLS-2,.16,.09);
      for(let k=0;k<12;k++) box(darkMat,1.9+k*1.75,y,zw+s*.125,.055,.055,.03);
    }
  }
  for(const z of [6.45,14.55]){
    box(darkMat,wallX0+.04,WALL_H/2,z,.08,WALL_H,.34);
    box(trimMat,wallX0+.105,WALL_H/2,z,.09,WALL_H,.12);
    for(let k=0;k<7;k++) box(darkMat,wallX0+.155,.6+k*.94,z,.03,.06,.06);
    box(darkMat,wallX1-.04,WALL_H/2,z,.08,WALL_H,.34);
    box(trimMat,wallX1-.105,WALL_H/2,z,.09,WALL_H,.12);
    for(let k=0;k<7;k++) box(darkMat,wallX1-.155,.6+k*.94,z,.03,.06,.06);
  }
  for(const x of [1.6,6.0,8.8,11.6,15.0,18.2,21.8]){
    box(darkMat,x,WALL_H-.15,zC,.26,.3,hallD);
    box(trimMat,x,WALL_H-.325,zC,.4,.06,hallD);
  }

  /* ---------- tubular steel balustrades ---------- */
  const railInset=.09;
  const inZ=l=>l===STAIR_LANE_S?l.z0+railInset:l.z1-railInset;
  const outZ=l=>l===STAIR_LANE_S?l.z1-railInset:l.z0+railInset;
  function railPost(x,baseY,topY,z,thick){
    stairTube(trimMat,x,baseY,z,x,topY,z,thick);
    const bp=thick>.033?.17:.12;
    box(darkMat,x,baseY+.018,z,bp,.036,bp);
  }
  function slopeRail(xa,ha,xb,hb,z){
    for(const f of [1,.66,.34]) stairTube(trimMat,xa,ha+RAIL_H*f,z,xb,hb+RAIL_H*f,z,f===1?.038:.022);
    railPost(xa,ha,ha+RAIL_H,z,.04);
    railPost(xb,hb,hb+RAIL_H,z,.04);
    const line=x=>ha+(hb-ha)*(x-xa)/(xb-xa);
    for(const idx of [1,4,7,10]){
      const px=east?STAIR_X0+(idx+.5)*run:STAIR_X1-(idx+.5)*run;
      const baseY=(idx+1)*rise;
      railPost(px,baseY,line(px)+RAIL_H,z,.03);
    }
  }
  for(const z of [inZ(lane),outZ(lane)]) slopeRail(east?STAIR_X0:STAIR_X1,0,east?STAIR_X1:STAIR_X0,HH,z);
  function railSeg(ax,az,bx,bz,baseY){
    const len=Math.hypot(bx-ax,bz-az);if(len<.06)return;
    for(const f of [1,.66,.34]) stairTube(trimMat,ax,baseY+RAIL_H*f,az,bx,baseY+RAIL_H*f,bz,f===1?.038:.022);
    const n=Math.max(1,Math.round(len/1.55));
    for(let i=0;i<=n;i++){
      const t=i/n,px=ax+(bx-ax)*t,pz=az+(bz-az)*t;
      railPost(px,baseY,baseY+RAIL_H,pz,i===0||i===n?.036:.03);
    }
  }

  /* ---------- landing edge rails ---------- */
  const gz0=STAIR_Z0+.05,gz1=STAIR_Z1-.05;
  function landingEdge(x,baseY,openLanes){
    const zs=[...openLanes].sort((a,b)=>a.z0-b.z0);
    let z=gz0;
    for(const l of zs){ railSeg(x,z,x,Math.max(z,l.z0),baseY); z=Math.max(z,l.z1); }
    railSeg(x,z,x,gz1,baseY);
  }

  /* ---------- the neighbouring flights, visible either side of the landing ---------- */
  // A switchback landing shows the complete flight you just came up and the
  // complete flight you are about to climb. Build both in full (and the landing
  // at the bottom of the next flight) so no barrier ever opens onto a void.
  function flightRun(edge,dir,baseH,ln,rising){
    const z0=ln.z0+.03,z1=ln.z1-.03,zc=(z0+z1)/2,zw=z1-z0;
    for(let k=0;k<STAIR_STEPS;k++){
      const xa=edge+dir*k*run,xb=edge+dir*(k+1)*run;
      const h=rising?baseH+(k+1)*rise:baseH-k*rise;
      box(M.stairTread,(xa+xb)/2,h-.035,zc,run+.035,.07,zw);
      box(darkMat,(xa+xb)/2,h+.004,zc,run+.005,.022,zw+.01);
      box(wallMat,(xa+xb)/2,h-rise/2,zc,.04,rise+.02,zw);
    }
    const endX=edge+dir*STAIR_STEPS*run;
    const endH=rising?baseH+STAIR_STEPS*rise:baseH-(STAIR_STEPS-1)*rise;
    for(const z of [ln.z0+.08,ln.z1-.08]){
      for(const f of [1,.66]) stairTube(trimMat,edge,baseH+RAIL_H*f,z,endX,endH+RAIL_H*f,z,f===1?.034:.02);
      railPost(edge,baseH,baseH+RAIL_H,z,.038);
      railPost(endX,endH,endH+RAIL_H,z,.038);
    }
    return {endX,endH};
  }
  const nextIsFloor=room<STAIR_LAST&&stairFloorRoom(room+1);
  const prevIsFloor=room>STAIR_FIRST&&stairFloorRoom(room-1);
  if(room<STAIR_LAST){
    if(nextIsFloor){
      // The exit landing opens into a service floor room instead of another
      // flight. Put an elevator-style doorway on the outer wall.
      const wx=east?COLS-1-.08:1.08;
      const lampX=east?COLS-1-.18:1.18;
      for(const dz of [-1.18,1.18]){
        box(trimMat,wx,HH+1.22,zC+dz,.2,2.44,.18);
        box(darkMat,wx,HH+2.48,zC+dz,.28,.12,.24);
      }
      box(trimMat,wx,HH+2.48,zC,.2,.16,2.56);
      box(darkMat,wx,HH+1.18,zC,.1,2.32,2.06);
      box(new THREE.MeshBasicMaterial({color:0x7dff9a,fog:false}),lampX,HH+2.66,zC,.06,.12,.56);
      box(new THREE.MeshBasicMaterial({color:0x7dff9a,fog:false}),lampX,HH+1.05,zC,.06,1.9,.07);
    }else{
      // The flight that leaves this exit landing climbs to the next landing.
      flightRun(exitEdge,exitIn,HH,other,true);
      const topY=HH*2;
      // The next landing itself: the deck the following room climbs to.
      const topW=east?STAIR_X0-1:(COLS-1)-STAIR_X1;
      box(floorMat,entryC,topY-.09,zC,topW,.18,hallD+.04);
      box(trimMat,entryEdge-entryIn*.04,topY-.12,zC,.1,.26,hallD+.04);
      // Keep the shaft full: the flight the room two ahead owns leaves this next
      // landing on our own lane and climbs back over the exit side. Without it the
      // landing above reads as a blank wall until the room swaps.
      const hasNextNext=room+2<=STAIR_LAST&&!stairFloorRoom(room+2);
      landingEdge(entryEdge,topY,hasNextNext?[other,lane]:[other]);
      if(hasNextNext){
        flightRun(entryEdge,entryIn,topY,lane,true);
        const top2=topY+HH;
        box(floorMat,exitC,top2-.09,zC,deckW,.18,hallD+.04);
        box(trimMat,exitEdge+exitIn*.04,top2-.12,zC,.1,.26,hallD+.04);
        for(const x of (east?[18.1,20.5,22.4]:[2.1,4.5,6.1])) box(darkMat,x,top2-.25,zC,.14,.14,hallD);
        for(const z of [STAIR_Z0+.1,STAIR_Z1-.1]){
          for(const x of (east?[STAIR_X1+.15,COLS-1-.1]:[1.1,STAIR_X0-.15]))
            box(trimMat,x,top2-HH/2,z,.18,HH,.2);
        }
        landingEdge(exitEdge,top2,[lane]);
      }
      // The landing sign above, matching the next room's own exit sign.
      const nx=stairExitSign(room+1);
      addWallSign(nx.title,nx.sub,east?.14:COLS-1-.14,topY+2.05,zC,4.2,1.16,east?Math.PI/2:-Math.PI/2);
    }
  }
  if(room>STAIR_FIRST&&!prevIsFloor){
    // The flight from the previous landing tops out on this entry landing; it
    // is visible and walkable down to the floor of the storey below.
    flightRun(entryEdge,entryIn,0,other,false);
  }

  /* ---------- this room's landing edge rails ---------- */
  landingEdge(entryEdge,0,(room>STAIR_FIRST&&!prevIsFloor)?[lane,other]:[lane]);
  landingEdge(exitEdge,HH,(room<STAIR_LAST&&!nextIsFloor)?[lane,other]:[lane]);

  /* ---------- landing numbers on the walls ---------- */
  const low=stairFloorSign(room),high=stairExitSign(room);
  const highY=nextIsFloor?HH+3.06:HH+2.05;
  const highH=nextIsFloor?.86:1.16;
  addWallSign(low.title,low.sub,east?.14:COLS-1-.14,2.05,zC,4.2,1.16,east?Math.PI/2:-Math.PI/2);
  addWallSign(high.title,high.sub,east?COLS-1-.14:.14,highY,zC,nextIsFloor?3.4:4.2,highH,east?-Math.PI/2:Math.PI/2);
  addWallSign(low.title,low.sub,entryC,2.05,STAIR_Z0+.18,3.4,1.0,0);
  addWallSign(high.title,high.sub,exitC,highY,STAIR_Z0+.18,nextIsFloor?3.2:3.4,highH,0);
  const ld=stairFloorDecal(room),hd=stairExitDecal(room);
  addFloorLabel(ld.main,ld.sub,entryC,.026,zC,3.8,east?-Math.PI/2:Math.PI/2);
  addFloorLabel(hd.main,hd.sub,exitC,HH+.026,zC,3.8,east?-Math.PI/2:Math.PI/2);
}
function buildWorld(){
  clearWorld();
  const steel=room===100;
  const stairs=stairChapter();
  // The Stairs uses the steel palette too, with specular Phong steel
  // materials so the stairwell reads as an industrial shaft, not a cave.
  const floorMat=steel?M.metalFloor:(stairs?M.stairFloor:M.floor),ceilMat=steel?M.metalCeil:(stairs?M.stairCeil:M.ceil),wallMat=steel?M.metalWall:(stairs?M.stairWall:M.wall),darkMat=steel?M.metalDark:(stairs?M.stairDark:M.dark),woodMat=steel?M.metalWall:M.wood,trimMat=steel?M.metalTrim:(stairs?M.stairTrim:M.metal);
  // Every stair flight room is self-contained around its own local origin:
  // the entry landing is y=0 and the exit landing is y=HH. Keeping the world
  // group at the origin means a room swap is visually continuous (the camera
  // and the geometry always use the same local heights).
  world.position.y=0;
  const HH=stairs?UPPER_H/2:0;
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(COLS,ROWS),floorMat);
  // In the stairwell the generic floor is the shaft bottom, one flight below
  // the entry landing. The landings and flights are built on top of it.
  floor.rotation.x=-Math.PI/2;floor.position.set(COLS/2,stairs?-HH:0,ROWS/2);world.add(floor);
  const ceil=new THREE.Mesh(new THREE.PlaneGeometry(COLS,ROWS),ceilMat);
  ceil.rotation.x=Math.PI/2;ceil.position.set(COLS/2,WALL_H,ROWS/2);world.add(ceil);

  const fy=Math.floor(frontY),ey=Math.floor(entryY);
  const arena=room===150;
  const cells=[];
  for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++)if(map[y][x]==="#"&&(
    (y>0&&map[y-1][x]===".")||(y<ROWS-1&&map[y+1][x]===".")||
    (x>0&&map[y][x-1]===".")||(x<COLS-1&&map[y][x+1]===".")||
    (arena&&x>1&&x<COLS-2&&y>1&&y<ROWS-2))&&
    !(x===COLS-1&&room===100&&y===CY)&&
    !(!stairs&&x===COLS-1&&y>=fy-1&&y<=fy+1)&&
    !(!stairs&&x===0&&room>1&&room!==100&&y>=ey-1&&y<=ey+1))cells.push([x,y]);
  const dummy=new THREE.Object3D();
  const base=new THREE.InstancedMesh(new THREE.BoxGeometry(1.02,.18,1.02),darkMat,cells.length);
  cells.forEach(([x,y],i)=>{
    dummy.position.set(x+.5,(stairs?-HH:0)+.09,y+.5);dummy.updateMatrix();base.setMatrixAt(i,dummy.matrix);
  });
  base.instanceMatrix.needsUpdate=true;world.add(base);

  // Jagged cave walls (like the room-100 rocky cave ending hallway)
  // Keep a solid backing wall so there are no see-through holes; add jagged rocks on the room side.
  for(const [x,y] of cells){
    const cx=x+.5, cz=y+.5;
    // Room 150: internal wall cells are laser-tag style partition panels,
    // not the jagged cave rock used everywhere else.
    if(arena&&x>1&&x<COLS-2&&y>1&&y<ROWS-2){
      if(typeof u150CaveCell==="function")u150CaveCell(x,y,cx,cz);
      else box(wallMat,cx,WALL_H/2,cz,1.02,WALL_H,1.02);
      continue;
    }
    // solid backing (prevents holes)
    if(stairs){
      // The shaft walls reach down to the pit below the entry landing.
      box(wallMat,cx,(WALL_H-HH)/2,cz,1.02,WALL_H+HH,1.02);
    }else{
      box(wallMat,cx,WALL_H/2,cz,1.02,WALL_H,1.02);
    }
    // Steel stairwell: clean panelled walls only — no jagged cave rock,
    // inward spikes, stalactites or rubble.
    if(stairs) continue;

    const inwardX = (x===0?1:(x===COLS-1?-1:(map[y][x-1]==='.'? -1 : (map[y][x+1]==='.'?1:0))));
    const inwardZ = (y===0?1:(y===ROWS-1?-1:(map[y-1][x]==='.'? -1 : (map[y+1][x]==='.'?1:0))));

    const mainH = 2.2 + Math.random()*1.3;
    const mainW = .75 + Math.random()*.35;
    const mainD = .75 + Math.random()*.35;
    const rock = new THREE.Mesh(new THREE.BoxGeometry(mainW, mainH, mainD), Math.random()<.35?darkMat:wallMat);
    rock.position.set(cx + inwardX*(.18+Math.random()*.18) + (Math.random()-.5)*.12, mainH/2 - .05, cz + inwardZ*(.18+Math.random()*.18) + (Math.random()-.5)*.12);
    rock.rotation.y = (Math.random()-.5)*.35;
    rock.rotation.z = (Math.random()-.5)*.08;
    world.add(rock);

    // top jagged chunk
    const topH = Math.max(.5, WALL_H - mainH + .2 + Math.random()*.6);
    const top = new THREE.Mesh(new THREE.DodecahedronGeometry(.42+Math.random()*.32,0), Math.random()<.5?darkMat:wallMat);
    top.position.set(cx + inwardX*(.12+Math.random()*.2), mainH + topH*.2, cz + inwardZ*(.12+Math.random()*.2));
    top.scale.set(1+Math.random()*.6, topH, 1+Math.random()*.6);
    top.rotation.set(Math.random()*2,Math.random()*2,Math.random()*2);
    world.add(top);

    // occasional inward spike
    if(Math.random()<.45){
      const spike = new THREE.Mesh(new THREE.ConeGeometry(.16+Math.random()*.24, .7+Math.random()*1.1, 5), darkMat);
      spike.position.set(cx + inwardX*(.45+Math.random()*.2), 1.0+Math.random()*1.8, cz + inwardZ*(.45+Math.random()*.2));
      spike.rotation.z = inwardX * (.55 + Math.random()*.35);
      spike.rotation.x = -inwardZ * (.55 + Math.random()*.35);
      world.add(spike);
    }
    // small rubble at base
    if(Math.random()<.35){
      const rub = new THREE.Mesh(new THREE.DodecahedronGeometry(.12+Math.random()*.2,0), Math.random()<.5?darkMat:wallMat);
      rub.position.set(cx + inwardX*(.55+Math.random()*.15), .08, cz + inwardZ*(.55+Math.random()*.15));
      rub.scale.y = .45 + Math.random()*.6;
      rub.rotation.set(Math.random()*2,Math.random()*2,Math.random()*2);
      world.add(rub);
    }
  }

  // Room 150 arena dressing: nothing extra — the partition maze is carved
  // from the same rocky cave material as the rest of the level, with no
  // coloured lighting.

  // extra ceiling stalactites (visual cave detail)
  if(!stairs)for(let i=0;i<10;i++){
    for(let t=0;t<20;t++){
      const x=1.5+Math.random()*(COLS-3), y=1.5+Math.random()*(ROWS-3);
      if(solid(x,y)) continue;
      const hang=new THREE.Mesh(new THREE.ConeGeometry(.14+Math.random()*.22, .8+Math.random()*1.6, 5), darkMat);
      hang.position.set(x, WALL_H-.05, y);
      hang.rotation.x=Math.PI;
      hang.rotation.z=(Math.random()-.5)*.25;
      world.add(hang);
      break;
    }
  }

  // Physical cave spikes (ground rocky spikes / pointy rocks)
  spikeHazards=[];
  const spikeMat = new THREE.MeshLambertMaterial({color:0x4a4f58});
  const spikeDark = new THREE.MeshLambertMaterial({color:0x262a31});
  if(!stairs)for(let i=0;i<18;i++){
    for(let t=0;t<30;t++){
      const x=1.5+Math.random()*(COLS-3);
      const y=1.5+Math.random()*(ROWS-3);
      if(solid(x,y)) continue;
      if(Math.abs(x-player.x)<2.2 && Math.abs(y-player.y)<2.2) continue;
      if(Math.abs(y-frontY)<1.4 || Math.abs(y-entryY)<1.4) continue;
      let ok=true;
      for(const o of items){ if(Math.hypot(o.x-x,o.y-y)<1.1){ok=false;break;} }
      for(const s of spikeHazards){ if(Math.hypot(s.x-x,s.y-y)<1.3){ok=false;break;} }
      if(!ok) continue;
      const h=0.55+Math.random()*1.15;
      const r=0.18+Math.random()*0.28;
      const m=new THREE.Mesh(new THREE.ConeGeometry(r,h,5+Math.floor(Math.random()*3)), Math.random()<.45?spikeDark:spikeMat);
      m.position.set(x,h/2,y);
      m.rotation.y=Math.random()*Math.PI*2;
      m.rotation.x=(Math.random()-.5)*0.25;
      m.rotation.z=(Math.random()-.5)*0.25;
      world.add(m);
      // jagged base rock
      const b=new THREE.Mesh(new THREE.DodecahedronGeometry(r*1.2,0), spikeDark);
      b.position.set(x,r*0.35,y);
      b.scale.set(1.2,0.55,1.2);
      b.rotation.set(Math.random()*2,Math.random()*2,Math.random()*2);
      world.add(b);
      spikeHazards.push({x,y,r:Math.max(.28,r*0.9),h});
      break;
    }
  }
  if(steel){
    makeCrackHole(wallMat,darkMat);
    const hy=UPPER_H-.09;
    const sx0=STAIRS.x0-.6,sx1=STAIRS.x1+.6,sz0=STAIRS.y0,sz1=STAIRS.y1;
    box(floorMat,sx0/2,hy,ROWS/2,sx0,.18,ROWS);
    box(floorMat,(sx1+COLS)/2,hy,ROWS/2,COLS-sx1,.18,ROWS);
    box(floorMat,(sx0+sx1)/2,hy,sz0/2,sx1-sx0,.18,sz0);
    box(floorMat,(sx0+sx1)/2,hy,(sz1+ROWS)/2,sx1-sx0,.18,ROWS-sz1);
    const dx=STAIRS.x1-STAIRS.x0,ry=(STAIRS.y0+STAIRS.y1)/2,rw=STAIRS.y1-STAIRS.y0;
    const ramp=new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(dx,UPPER_H)+.2,.16,rw),floorMat);
    ramp.rotation.z=Math.atan2(UPPER_H,dx);ramp.position.set((STAIRS.x0+STAIRS.x1)/2,UPPER_H/2-.08,ry);world.add(ramp);
  }
  if(stairs&&!stairFloorRoom(room))buildStairwell(floorMat,ceilMat,wallMat,darkMat,trimMat);
  fixtureData=[];
  for(const l of lights){
    const lh=l.h!=null?l.h:(l.level?UPPER_H:0);
    box(darkMat,l.x,lh+3.16,l.y,.72,.08,.3);
    const bulbMat=M.light.clone();
    const bulb=box(bulbMat,l.x,lh+3.1,l.y,.52,.025,.16);
    // Each fixture owns its panel material so it can flicker and die on its own.
    fixtureData.push({x:l.x,y:l.y,level:l.level||0,h:l.h,broken:false,dead:false,bulb:bulb,bulbMat:bulbMat,next:0,flicker:0,on:1,dim:stairs ? (l.dim!=null?l.dim:0.62) : l.dim});
  }
  for(const d of roomDoors){
    const z=d.y-d.s*.48;
    const pivot=new THREE.Group();pivot.position.set(d.x-.85,0,z);
    const leaf=new THREE.Group();leaf.position.set(.85,0,0);
    box(woodMat,0,1.2,0,1.7,2.4,.09,leaf);
    sph(trimMat,.55,1.05,.07,.035,leaf);sph(trimMat,.55,1.05,-.07,.035,leaf);
    pivot.add(leaf);world.add(pivot);
    box(darkMat,d.x-.93,1.2,z,.14,2.4,.12);
    box(darkMat,d.x+.93,1.2,z,.14,2.4,.12);
    box(wallMat,d.x,2.8,d.y,2,.8,1);
    d.view=pivot;
  }
  for(const o of items){
    const g=new THREE.Group();g.position.set(o.x,o.h!=null?o.h:(o.level?UPPER_H:0),o.y);
    g.rotation.y=o.rot!=null?o.rot:(o.y<hallY()?0:Math.PI);
    if(o.type==="gold"){
      const coins=[];
      for(let i=0;i<3;i++){
        const c=new THREE.Mesh(coinG,M.gold);
        c.position.set((i-1)*.035,.035+i*.032,(i%2)*.02);
        g.add(c);coins.push(c);
      }
      o.view=g;o.parts=coins;
    }else if(o.type==="key"){
      const ring=new THREE.Mesh(keyRingG,M.key);ring.position.set(-.08,.22,0);ring.rotation.x=-Math.PI/2;g.add(ring);
      const shaft=box(M.key,.11,.22,0,.28,.035,.035,g);
      const tooth=box(M.key,.23,.22,0,.045,.04,.1,g);
      o.view=g;o.parts=[ring,shaft,tooth];
    }else if(o.type==="battery"){
      const body=new THREE.Mesh(battG,M.battery);body.position.set(0,.24,0);g.add(body);
      box(trimMat,0,.48,0,.13,.05,.13,g);box(trimMat,0,.52,0,.07,.03,.07,g);
      o.view=g;o.body=body;
    }else if(o.type==="wardrobe"){
      box(woodMat,0,1.2,0,1.15,2.4,.62,g);
      const l=box(woodMat,-.28,1.2,.32,.52,2.2,.05,g);
      const r=box(woodMat,.28,1.2,.32,.52,2.2,.05,g);
      sph(trimMat,-.06,1.2,.36,.028,g);sph(trimMat,.06,1.2,.36,.028,g);
      g.rotation.y=o.y<hallY()?0:Math.PI;
      o.view=g;o.doors=[l,r];
    }else if(o.type==="bookshelf"){
      box(M.dark,0,1.18,-.18,2.2,2.35,.42,g);
      box(woodMat,-1.06,1.18,0,.14,2.35,.55,g);
      box(woodMat,1.06,1.18,0,.14,2.35,.55,g);
      for(const sy of [.18,1.05,1.92])box(woodMat,0,sy,.02,2.2,.12,.58,g);
      const spineMats=Object.keys(LIB_SHAPE_COLORS).map(k=>new THREE.MeshLambertMaterial({color:LIB_SHAPE_COLORS[k]}));
      for(const sy of [.42,1.29,2.16])for(let i=0;i<6;i++){
        const b=new THREE.Mesh(boxG,spineMats[(i+Math.floor(sy*3))%spineMats.length]);
        b.position.set(-.85+i*.34,sy,.09);b.scale.set(.2,.48,.22);g.add(b);
      }
      o.view=g;
    }else if(o.type==="libraryNote"){
      const paper=new THREE.MeshLambertMaterial({color:0xf0e2b8,side:THREE.DoubleSide});
      const sheet=new THREE.Mesh(new THREE.PlaneGeometry(.56,.4),paper);
      sheet.rotation.x=-Math.PI/2;sheet.position.y=.055;g.add(sheet);
      for(let i=0;i<4;i++)box(M.dark,-.1,.062,-.11+i*.075,.28,.006,.014,g);
      box(M.dark,.15,.063,.1,.1,.006,.014,g);
      o.view=g;o.parts=[sheet];
    }else if(o.type==="libraryBook"){
      const cover=new THREE.MeshLambertMaterial({color:LIB_SHAPE_COLORS[o.shape]||0x888888});
      box(woodMat,0,.07,0,.56,.1,.4,g);
      box(cover,0,.125,0,.5,.018,.34,g);
      const icon=makeShapeIcon(o.shape);icon.position.y=.136;g.add(icon);
      o.view=g;o.parts=[icon];
    }else if(o.type==="gear"){
      const gm=new THREE.MeshLambertMaterial({color:0xd9a83a});
      const ghi=new THREE.MeshBasicMaterial({color:0xffe27a,fog:false});
      const ring=new THREE.Mesh(new THREE.TorusGeometry(.2,.062,8,20),gm);
      ring.rotation.x=Math.PI/2;ring.position.y=.3;g.add(ring);
      const teeth=[];
      for(let i=0;i<8;i++){
        const a=i/8*Math.PI*2;
        const tooth=box(gm,Math.cos(a)*.265,.3,Math.sin(a)*.265,.12,.09,.12,g);
        tooth.rotation.y=-a;teeth.push(tooth);
      }
      const hub=new THREE.Mesh(new THREE.CylinderGeometry(.07,.07,.14,10),ghi);hub.position.y=.3;g.add(hub);
      const halo=new THREE.Mesh(new THREE.TorusGeometry(.36,.018,6,24),new THREE.MeshBasicMaterial({color:0xffe27a,transparent:true,opacity:.6,fog:false}));
      halo.rotation.x=Math.PI/2;halo.position.y=.06;g.add(halo);
      o.view=g;o.parts=[ring,hub,halo];
    }else if(o.type==="gearPanel"){
      box(trimMat,0,1.25,.08,1.9,1.55,.18,g);
      box(darkMat,0,1.25,.18,1.62,1.28,.08,g);
      const socketMats=[],gearMeshes=[];
      for(let i=0;i<3;i++){
        const sx=(i-1)*.5;
        const sm=new THREE.MeshBasicMaterial({color:0x20262e,fog:false});
        const ring=new THREE.Mesh(new THREE.TorusGeometry(.17,.05,8,18),sm);
        ring.position.set(sx,1.42,.23);g.add(ring);socketMats.push(sm);
        const gm=new THREE.Mesh(new THREE.TorusGeometry(.13,.04,6,16),new THREE.MeshBasicMaterial({color:0xffd45e,fog:false}));
        gm.position.set(sx,1.42,.24);gm.visible=false;g.add(gm);gearMeshes.push(gm);
      }
      const lampMat=new THREE.MeshBasicMaterial({color:0xff3b30,fog:false});
      box(lampMat,0,1.94,.23,.34,.1,.05,g);
      box(trimMat,0,.86,.2,1.25,.16,.1,g);
      o.view=g;o.view.userData.panel={socketMats,gearMeshes,lampMat};
    }else if(o.type==="elevator"){
      // Walk-in elevator doorway: frame, header and two sliding leaves. The
      // leaves sit in the doorway plane and retract into the side walls when
      // the panel powers the lift.
      const doorMat=new THREE.MeshLambertMaterial({color:0x3a4550});
      const doorTrim=new THREE.MeshLambertMaterial({color:0x1f262e});
      box(trimMat,-1.04,1.36,.02,.16,2.72,.3,g);
      box(trimMat,1.04,1.36,.02,.16,2.72,.3,g);
      box(trimMat,0,2.62,.02,2.24,.22,.3,g);
      box(darkMat,0,.06,.02,2.0,.12,.26,g);
      const dl=box(doorMat,-.5,1.24,.02,.98,2.46,.12,g);
      const dr=box(doorMat,.5,1.24,.02,.98,2.46,.12,g);
      box(doorTrim,-.5,1.24,.09,.06,2.46,.03,g);
      box(doorTrim,.5,1.24,.09,.06,2.46,.03,g);
      const lampMat=new THREE.MeshBasicMaterial({color:0xff3b30,fog:false});
      box(lampMat,0,2.88,.16,.56,.12,.06,g);
      o.view=g;o.view.userData.elev={doorL:dl,doorR:dr,lampMat,open:0};
    }else if(o.type==="elevatorButton"){
      box(trimMat,0,1.32,.04,.36,.68,.1,g);
      box(darkMat,0,1.32,.1,.26,.54,.05,g);
      const btnMat=new THREE.MeshBasicMaterial({color:0x6dff8a,fog:false});
      const btn=box(btnMat,0,1.32,.14,.16,.16,.06,g);
      const lampMat=new THREE.MeshBasicMaterial({color:0x6dff8a,fog:false});
      box(lampMat,0,1.72,.13,.22,.06,.04,g);
      o.view=g;o.view.userData.button={btn,btnMat,lampMat};
    }else{
      // wooden cabinet shell sized to the tray/bin
      box(woodMat,0,.425,-.3,1.22,.85,.06,g);
      box(woodMat,-.58,.425,0,.06,.85,.62,g);
      box(woodMat,.58,.425,0,.06,.85,.62,g);
      box(woodMat,0,.85,0,1.22,.06,.62,g);
      box(woodMat,0,.03,0,1.22,.06,.62,g);
      // tray bottom matches the bin footprint exactly
      const slide=new THREE.Group();g.add(slide);
      box(woodMat,0,.12,0,1.095,.05,.52,slide);
      box(woodMat,0,.5,.28,.12,.03,.025,slide);
      // hollow bin: shorter walls tucked inside the top rim
      box(woodMat,0,.16,0,1.095,.05,.52,slide);
      box(woodMat,-.512,.47,0,.04,.56,.44,slide);
      box(woodMat,.512,.47,0,.04,.56,.44,slide);
      box(woodMat,0,.47,-.21,1.015,.56,.04,slide);
      box(woodMat,0,.47,.21,1.015,.56,.04,slide);
      // top rim of the bin touches the underside of the drawer top
      box(woodMat,0,.79,-.23,1.095,.06,.06,slide);
      box(woodMat,0,.79,.23,1.095,.06,.06,slide);
      box(woodMat,-.518,.79,0,.06,.06,.4,slide);
      box(woodMat,.518,.79,0,.06,.06,.4,slide);
      // half of a 1.8m player = 0.9m tall (built height is 0.88m)
      g.scale.setScalar(.9/.88);
      o.view=g;o.slide=slide;o.a=0;
      addDrawerLootModel(o);
    }
    world.add(g);
  }
  // The Stairs: no doors at all — the stairwell is open at both ends.
  if(!stairs){
    makeEndDoor(COLS-1.02,true,0,frontY);
    if(room>minRoom)makeEndDoor(.02,false,0,entryY);
  }
  drawLabel();

  if(!rushView){
    rushView=new THREE.Group();
    sph(M.cat,0,0,0,.78,rushView);
    for(const z of [-.19,.19]){
      sph(M.glowCyan,.66,.1,z,.12,rushView);
      sph(M.tealGlow,.66,.1,z,.26,rushView);
    }
    scene.add(rushView);
    if(!rushTrail.length)for(let i=0;i<6;i++){
      const m=new THREE.Mesh(new THREE.PlaneGeometry(5.4,3.4),new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:.95-i*.16,depthWrite:false,side:THREE.DoubleSide,fog:false}));
      m.rotation.y=Math.PI/2;m.visible=false;scene.add(m);rushTrail.push(m);
    }
  }
  if(!ambView){
    ambView=new THREE.Group();
    const ambTex=new THREE.TextureLoader().load("assets/Ambush.png");
    ambTex.encoding=THREE.sRGBEncoding;
    const ambSprite=new THREE.Sprite(new THREE.SpriteMaterial({map:ambTex,transparent:true,depthWrite:false,fog:false}));
    ambSprite.scale.set(5.2,5.2,1);ambView.add(ambSprite);
    scene.add(ambView);
  }
  if(!introCore){
    introCore=new THREE.Group();
    const core=sph(new THREE.MeshBasicMaterial({color:0xffffff,fog:false,transparent:true,opacity:1,blending:THREE.AdditiveBlending,depthWrite:false}),0,0,0,1,introCore);
    const ringMat=(c,o)=>new THREE.MeshBasicMaterial({color:c,fog:false,transparent:true,opacity:o,blending:THREE.AdditiveBlending,depthWrite:false});
    const r1=new THREE.Mesh(new THREE.TorusGeometry(1,.05,8,48),ringMat(0x00e5ff,.9));
    const r2=new THREE.Mesh(new THREE.TorusGeometry(1,.04,8,48),ringMat(0x40ff70,.7));
    r1.rotation.x=Math.PI/2;r2.rotation.y=Math.PI/2;
    introCore.add(r1,r2);introCore.userData={core,rings:[r1,r2]};
    introCore.visible=false;scene.add(introCore);
  }
  if(!introSet){
    introSet=new THREE.Group();
    const steel=new THREE.MeshLambertMaterial({color:0x59616a});
    const steelDark=new THREE.MeshLambertMaterial({color:0x242a30});
    const steelEdge=new THREE.MeshBasicMaterial({color:0x8d99a3});
    box(steel,0,2.6,-6.4,60,40,.4,introSet);
    for(let i=-28;i<=28;i+=4)box(steelDark,i,2.6,-6.17,.08,40,.05,introSet);
    for(let y=-16;y<=20;y+=4)box(steelDark,0,y,-6.17,60,.08,.05,introSet);
    const plate=new THREE.Mesh(new THREE.CylinderGeometry(3.4,3.4,.3,48),steel);
    plate.rotation.x=Math.PI/2;plate.position.set(0,2.6,-5.8);introSet.add(plate);
    for(const r of [3.4,2.5,1.5]){
      const ring=new THREE.Mesh(new THREE.TorusGeometry(r,.045,8,64),r===3.4?steelEdge:steelDark);
      ring.position.set(0,2.6,-5.62);introSet.add(ring);
    }
    for(let i=0;i<12;i++){
      const a=i/12*Math.PI*2,bolt=new THREE.Mesh(sphG,steelEdge);
      bolt.scale.setScalar(.11);bolt.position.set(Math.cos(a)*3.15,2.6+Math.sin(a)*3.15,-5.58);introSet.add(bolt);
    }
    introSet.add(introCore);introCore.position.set(0,2.6,-5.2);
    for(let i=0;i<100;i++){
      const c=new THREE.Group();
      sph(M.cat,0,0,0,.3,c);
      sph(M.glowWhite,-.11,.05,.26,.055,c);sph(M.glowWhite,.11,.05,.26,.055,c);
      box(M.cat,-.11,.05,.315,.018,.09,.012,c);box(M.cat,.11,.05,.315,.018,.09,.012,c);
      c.visible=false;introSet.add(c);introBurst.push(c);
    }
    introSet.visible=false;scene.add(introSet);
  }
}
function clearAdjacent(){for(const g of adjacentGroups)scene.remove(g);adjacentGroups=[]}
function buildRoomPreview(snap,n,offsetX,offsetY){
  const g=new THREE.Group();g.position.x=offsetX;g.position.y=offsetY||0;
  const save={world,map,items,lights,doors,roomDoors,mainDoors,room,locked,keyCount,keysNeed,fixtureData,spikeHazards,cratViews,labelTex,cols:COLS,rows:ROWS,cy:CY,upper:UPPER_H,wallH:WALL_H,shape:roomShape,frontY,entryY,path:roomPath,branches:branchSpots};
  world=g;
  map=snap.map.map(r=>r.slice());
  items=snap.items.map(o=>({...o}));
  lights=snap.lights.map(o=>({...o}));
  doors=snap.doors.map(o=>({...o}));
  roomDoors=snap.roomDoors.map(o=>({...o}));
  mainDoors=[];
  room=n;keysNeed=snap.keysNeed>0?1:0;locked=keysNeed>0;keyCount=Math.min(Math.max(0,snap.keyCount||0),keysNeed);
  COLS=snap.cols||24;ROWS=snap.rows||21;CY=snap.cy||10;UPPER_H=snap.upper||0;WALL_H=snap.wallH||3.2;
  roomShape=snap.shape||"I";
  entryY=snap.entryY!=null?snap.entryY:CY+.5;
  frontY=snap.frontY!=null?snap.frontY:entryY;
  roomPath=(snap.path||[]).map(p=>({...p}));
  branchSpots=(snap.branches||[]).map(p=>({...p}));
  labelTex=makeLabelTexture();paintLabel(labelTex,n+1,locked,keyCount,keysNeed);
  buildWorld();
  for(const d of mainDoors){
    const open=!d.sealed&&(!d.front||!locked);
    d.o=open?1:0;
    if(d.view)d.view.rotation.y=(d.front?-1:1)*d.o*1.45;
  }
  for(const l of (snap.lights||[]).slice(0,8)){
    const pl=new THREE.PointLight(0xffe6bd,snap.darkRoom?2:4,7.5);
    pl.position.set(l.x,(l.level?UPPER_H:0)+2.92,l.y);g.add(pl)
  }
  world=save.world;map=save.map;items=save.items;lights=save.lights;doors=save.doors;roomDoors=save.roomDoors;mainDoors=save.mainDoors;room=save.room;locked=save.locked;keyCount=save.keyCount;keysNeed=save.keysNeed;fixtureData=save.fixtureData;spikeHazards=save.spikeHazards||[];cratViews=save.cratViews;labelTex=save.labelTex;COLS=save.cols;ROWS=save.rows;CY=save.cy;UPPER_H=save.upper;WALL_H=save.wallH;roomShape=save.shape;frontY=save.frontY;entryY=save.entryY;roomPath=save.path;branchSpots=save.branches;
  return g;
}
function buildAdjacentRooms(){
  clearAdjacent();
  const OFF=COLS-1;
  const prev=roomCache.get(room-1),next=roomCache.get(room+1);
  const st=stairChapter();
  // The Switchback Stairwell rooms are complete self-contained flights, so no
  // neighbouring room previews are drawn around them.
  if(st){ drawLabel(); return; }
  if(prev){const g=buildRoomPreview(prev,room-1,-OFF,0);scene.add(g);adjacentGroups.push(g)}
  if(next){const g=buildRoomPreview(next,room+1,OFF,0);scene.add(g);adjacentGroups.push(g)}
  drawLabel();
}
function renderCurrent(){clearAdjacent();buildWorld();if(!preloading&&room!==100)buildAdjacentRooms();else drawLabel()}
