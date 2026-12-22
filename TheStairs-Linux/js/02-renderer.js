/* The No Escape — Renderer, procedural textures, materials, scene lights */
const $=id=>document.getElementById(id);
const rand=(a,b)=>a+Math.random()*(b-a);
const irand=(a,b)=>Math.floor(rand(a,b+1));
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=irand(0,i);[a[i],a[j]]=[a[j],a[i]]}return a}

const isTouchDevice=(matchMedia("(pointer:coarse)").matches||navigator.maxTouchPoints>0);
const renderer=new THREE.WebGLRenderer({antialias:!isTouchDevice,powerPreference:"high-performance"});
renderer.setPixelRatio(Math.min(devicePixelRatio||1,isTouchDevice?1.25:1.5));
renderer.setSize(innerWidth,innerHeight);
renderer.outputEncoding=THREE.sRGBEncoding;
document.body.insertBefore(renderer.domElement,document.body.firstChild);
const canvas=renderer.domElement;
const scene=new THREE.Scene(); try{window.scene=scene;}catch{}
scene.background=new THREE.Color(0x070809);
scene.fog=new THREE.FogExp2(0x070809,.045);
const camera=new THREE.PerspectiveCamera(74,innerWidth/innerHeight,.05,90); try{window.camera=camera;}catch{}
camera.rotation.order="YXZ";
scene.add(camera);
addEventListener("resize",()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)});

// Old-film static over the whole in-game view (not the digitizer texture).
const filmCanvas=document.createElement("canvas");
filmCanvas.id="filmStatic";
document.body.insertBefore(filmCanvas,document.body.children[1]||null);
const filmCtx=filmCanvas.getContext("2d");
var filmStaticOn=false;
function applyFilmStatic(){filmCanvas.style.display=filmStaticOn?"block":"none"}
applyFilmStatic();
let filmImg=null,filmLast=0,glitchUntil=0;
function glitchActive(){
  return (typeof moving!=="undefined"&&!!moving)||performance.now()<glitchUntil;
}
addEventListener("keydown",()=>{glitchUntil=performance.now()+110},{passive:true});
addEventListener("pointerdown",()=>{glitchUntil=performance.now()+140},{passive:true});
addEventListener("pointermove",()=>{if(document.pointerLockElement===canvas)glitchUntil=performance.now()+90},{passive:true});
function filmResize(){
  filmCanvas.width=Math.max(1,Math.ceil(innerWidth/2));
  filmCanvas.height=Math.max(1,Math.ceil(innerHeight/2));
  filmImg=filmCtx.createImageData(filmCanvas.width,filmCanvas.height);
}
filmResize();
addEventListener("resize",filmResize);
function filmTick(ts){
  requestAnimationFrame(filmTick);
  if(!filmStaticOn||!filmImg||ts-filmLast<42)return;
  filmLast=ts;
  const g=glitchActive(),d=filmImg.data;
  for(let i=0;i<d.length;i+=4){
    const v=(Math.random()*255)|0;
    d[i]=d[i+1]=d[i+2]=v;
    d[i+3]=g?(Math.random()<.5?135:55):(Math.random()<.5?95:35);
  }
  filmCtx.putImageData(filmImg,0,0);
  filmCtx.fillStyle=g?"rgba(0,0,0,.16)":"rgba(0,0,0,.10)";
  for(let y=(ts*.018|0)%3;y<filmCanvas.height;y+=3)filmCtx.fillRect(0,y,filmCanvas.width,1);
  if(Math.random()<(g?.2:.08)){
    filmCtx.fillStyle="rgba(255,255,255,.16)";
    filmCtx.fillRect(0,(Math.random()*filmCanvas.height)|0,filmCanvas.width,1);
  }
  if(g){
    const y=(Math.random()*filmCanvas.height)|0,hh=2+((Math.random()*8)|0),shift=(Math.random()*12-6)|0;
    const strip=filmCtx.getImageData(0,y,filmCanvas.width,hh);
    filmCtx.putImageData(strip,shift,y);
    filmCanvas.style.transform="translate("+((Math.random()*3-1.5)|0)+"px,"+((Math.random()*2-1)|0)+"px)";
  }else filmCanvas.style.transform="";
}
requestAnimationFrame(filmTick);

function makeTex(n,draw){
  const c=document.createElement("canvas");c.width=c.height=n;
  const x=c.getContext("2d");draw(x,n);
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.encoding=THREE.sRGBEncoding;
  return t;
}
const floorTex=makeTex(256,(x,n)=>{
  x.fillStyle="#3a2b1f";x.fillRect(0,0,n,n);
  for(let i=0;i<8;i++){
    const y=i*n/8;x.fillStyle=i%2?"#453222":"#38291d";x.fillRect(0,y,n,n/8-2);
    x.fillStyle="rgba(0,0,0,.4)";x.fillRect(0,y+n/8-2,n,2);
    for(let k=0;k<6;k++){
      x.strokeStyle="rgba(255,255,255,.035)";x.lineWidth=1;
      const yy=y+rand(3,n/8-4),sx=rand(0,n);x.beginPath();x.moveTo(sx,yy);x.lineTo(sx+rand(15,70),yy);x.stroke();
    }
  }
});
floorTex.repeat.set(20,10);
const wallTex=makeTex(256,(x,n)=>{
  x.fillStyle="#4a3524";x.fillRect(0,0,n,n);
  for(let i=0;i<8;i++){
    const w=n/8,px=i*w;
    x.fillStyle=i%2?"#543c26":"#49321f";x.fillRect(px,0,w-2,n);
    x.fillStyle="rgba(20,10,4,.42)";x.fillRect(px+w-2,0,2,n);
    for(let k=0;k<9;k++){
      x.strokeStyle="rgba(24,12,5,"+rand(.05,.17)+")";x.lineWidth=rand(.5,2);
      const gx=px+rand(1,w-3);x.beginPath();x.moveTo(gx,0);
      x.bezierCurveTo(gx+rand(-5,5),n*.3,gx+rand(-5,5),n*.7,gx+rand(-4,4),n);x.stroke();
    }
  }
  x.fillStyle="rgba(22,12,6,.35)";x.fillRect(0,n*.66,n,n*.34);
  x.fillStyle="rgba(18,9,4,.7)";x.fillRect(0,n*.66,n,5);x.fillRect(0,n*.12,n,4);
  x.fillStyle="rgba(255,220,170,.06)";x.fillRect(0,n*.66+5,n,2);
  for(let i=0;i<50;i++){x.fillStyle="rgba(0,0,0,"+rand(.02,.08)+")";x.fillRect(rand(0,n),rand(0,n),rand(2,10),rand(2,10))}
});
const ceilTex=makeTex(256,(x,n)=>{
  x.fillStyle="#2c2d31";x.fillRect(0,0,n,n);
  x.strokeStyle="rgba(0,0,0,.5)";x.lineWidth=3;x.strokeRect(0,0,n,n);
  for(let i=0;i<90;i++){x.fillStyle="rgba(255,255,255,.012)";x.fillRect(rand(0,n),rand(0,n),rand(2,8),rand(2,8))}
});
ceilTex.repeat.set(20,10);
const woodTex=makeTex(256,(x,n)=>{
  x.fillStyle="#6b4a2b";x.fillRect(0,0,n,n);
  for(let i=0;i<5;i++){x.fillStyle=i%2?"#5f4125":"#74512f";x.fillRect(i*n/5,0,n/5-3,n);x.fillStyle="rgba(0,0,0,.35)";x.fillRect(i*n/5+n/5-3,0,3,n)}
  for(let i=0;i<70;i++){x.strokeStyle="rgba(0,0,0,.06)";x.beginPath();const xx=rand(0,n);x.moveTo(xx,0);x.lineTo(xx+rand(-12,12),n);x.stroke()}
  x.strokeStyle="rgba(30,18,8,.65)";x.lineWidth=7;x.strokeRect(14,14,n-28,n-28);
});
const metalTex=makeTex(256,(x,n)=>{
  x.fillStyle="#5a636b";x.fillRect(0,0,n,n);
  for(let i=0;i<4;i++){
    const px=i*n/4,w=n/4;
    x.fillStyle=i%2?"#616a72":"#58616a";x.fillRect(px,0,w-3,n);
    x.fillStyle="rgba(0,0,0,.45)";x.fillRect(px+w-3,0,3,n);
    x.fillStyle="rgba(255,255,255,.10)";x.fillRect(px+w-5,0,2,n);
    for(let k=0;k<10;k++){
      x.strokeStyle="rgba(255,255,255,"+rand(.02,.07)+")";x.lineWidth=rand(.5,1.5);
      const yy=rand(0,n);x.beginPath();x.moveTo(px+2,yy);x.lineTo(px+w-5,yy+rand(-3,3));x.stroke();
    }
    for(const py of [12,n-12]){
      x.fillStyle="rgba(0,0,0,.55)";x.beginPath();x.arc(px+10,py,3,0,7);x.fill();
      x.fillStyle="rgba(255,255,255,.18)";x.beginPath();x.arc(px+9,py-1,1.2,0,7);x.fill();
    }
  }
  x.fillStyle="rgba(0,0,0,.35)";x.fillRect(0,0,n,6);x.fillRect(0,n-6,n,6);
});
const metalFloorTex=makeTex(256,(x,n)=>{
  x.fillStyle="#3b4249";x.fillRect(0,0,n,n);
  for(let gy=0;gy<2;gy++)for(let gx=0;gx<2;gx++){
    const px=gx*n/2,py=gy*n/2,s=n/2;
    x.fillStyle=(gx+gy)%2?"#414950":"#394047";x.fillRect(px+2,py+2,s-4,s-4);
    x.strokeStyle="rgba(0,0,0,.55)";x.lineWidth=3;x.strokeRect(px+2,py+2,s-4,s-4);
    x.strokeStyle="rgba(255,255,255,.08)";x.lineWidth=1;x.strokeRect(px+5,py+5,s-10,s-10);
    for(const [bx,by] of [[px+10,py+10],[px+s-10,py+10],[px+10,py+s-10],[px+s-10,py+s-10]]){
      x.fillStyle="rgba(0,0,0,.55)";x.beginPath();x.arc(bx,by,3,0,7);x.fill();
      x.fillStyle="rgba(255,255,255,.2)";x.beginPath();x.arc(bx-1,by-1,1,0,7);x.fill();
    }
  }
  for(let i=0;i<60;i++){x.fillStyle="rgba(255,255,255,"+rand(.01,.035)+")";x.fillRect(rand(0,n),rand(0,n),rand(8,30),1)}
});
metalFloorTex.repeat.set(20,20);
const metalCeilTex=makeTex(256,(x,n)=>{
  x.fillStyle="#333a40";x.fillRect(0,0,n,n);
  x.strokeStyle="rgba(0,0,0,.55)";x.lineWidth=4;x.strokeRect(0,0,n,n);
  for(let i=1;i<4;i++){x.fillStyle="rgba(0,0,0,.35)";x.fillRect(i*n/4-1,0,2,n);x.fillRect(0,i*n/4-1,n,2)}
  for(let i=0;i<70;i++){x.fillStyle="rgba(255,255,255,"+rand(.01,.04)+")";x.fillRect(rand(0,n),rand(0,n),rand(2,10),rand(1,3))}
});
metalCeilTex.repeat.set(20,20);
// Match The No Escape room-100 cave ending hallway (same flat cave colors).
const M={
  wall:new THREE.MeshLambertMaterial({color:0x3a3f48}),
  floor:new THREE.MeshLambertMaterial({color:0x2a2d33}),
  ceil:new THREE.MeshLambertMaterial({color:0x1f2228}),
  wood:new THREE.MeshLambertMaterial({color:0x3a3f48}),
  dark:new THREE.MeshLambertMaterial({color:0x1f2228}),
  metal:new THREE.MeshLambertMaterial({color:0x545861}),
  metalWall:new THREE.MeshLambertMaterial({color:0x3a3f48}),
  metalFloor:new THREE.MeshLambertMaterial({color:0x2a2d33}),
  metalCeil:new THREE.MeshLambertMaterial({color:0x1f2228}),
  metalDark:new THREE.MeshLambertMaterial({color:0x1f2228}),
  metalTrim:new THREE.MeshLambertMaterial({color:0x545861}),
  // The Stairs: brushed/painted steel for the open stairwell (Phong specular
  // so the flashlight catches beam edges and tread plates).
  stairFloor:new THREE.MeshPhongMaterial({color:0x10141a,specular:0x1c242d,shininess:64}),
  stairWall:new THREE.MeshPhongMaterial({color:0x171c22,specular:0x161c23,shininess:46}),
  stairCeil:new THREE.MeshPhongMaterial({color:0x0c0f12,specular:0x080a0c,shininess:30}),
  stairDark:new THREE.MeshPhongMaterial({color:0x090b0e,specular:0x06080a,shininess:34}),
  stairTrim:new THREE.MeshPhongMaterial({color:0x262e37,specular:0x3e4a56,shininess:110}),
  stairTread:new THREE.MeshPhongMaterial({color:0x1b2128,specular:0x566575,shininess:130}),
  battery:new THREE.MeshLambertMaterial({color:0x8fc23d}),
  batteryHi:new THREE.MeshBasicMaterial({color:0xd8ff70}),
  key:new THREE.MeshLambertMaterial({color:0xffd45e}),
  keyHi:new THREE.MeshBasicMaterial({color:0xfff2a0}),
  gold:new THREE.MeshLambertMaterial({color:0xe8b62c}),
  goldHi:new THREE.MeshBasicMaterial({color:0xffe98a}),
  black:new THREE.MeshLambertMaterial({color:0x050505}),
  cat:new THREE.MeshBasicMaterial({color:0x000000}),

  green:new THREE.MeshLambertMaterial({color:0x1f7a2c}),
  glowCyan:new THREE.MeshBasicMaterial({color:0x00e5ff}),
  tealGlow:new THREE.MeshBasicMaterial({color:0x00cfe8,transparent:true,opacity:.45,depthWrite:false,blending:THREE.AdditiveBlending}),
  glowGreen:new THREE.MeshBasicMaterial({color:0xeaffb0}),
  glowWhite:new THREE.MeshBasicMaterial({color:0xffffff}),
  light:new THREE.MeshBasicMaterial({color:0xdad7c0}),
  red:new THREE.MeshBasicMaterial({color:0xff2a18,transparent:true,opacity:.25,depthWrite:false})
};
const boxG=new THREE.BoxGeometry(1,1,1),sphG=new THREE.SphereGeometry(1,14,12),coneG=new THREE.ConeGeometry(.14,.55,5),battG=new THREE.CylinderGeometry(.12,.12,.42,10),keyRingG=new THREE.TorusGeometry(.075,.025,6,12),coinG=new THREE.CylinderGeometry(.1,.1,.03,12);
function box(mat,x,y,z,w,h,d,p){const m=new THREE.Mesh(boxG,mat);m.position.set(x,y,z);m.scale.set(w,h,d);(p||world).add(m);return m}
function sph(mat,x,y,z,r,p){const m=new THREE.Mesh(sphG,mat);m.position.set(x,y,z);m.scale.setScalar(r);(p||world).add(m);return m}
function addDrawerLootModel(o){
  const p=new THREE.Group();p.position.set(0,.2,0);o.slide.add(p);o.lootView=p;
  if(o.loot==="gold"){
    for(let i=0;i<2;i++){const c=new THREE.Mesh(coinG,M.gold);c.scale.setScalar(.62);c.position.set((i-.5)*.05,.015+i*.028,0);p.add(c)}
  }else if(o.loot==="key"){
    const ring=new THREE.Mesh(keyRingG,M.key);ring.scale.setScalar(.62);ring.rotation.x=-Math.PI/2;ring.position.set(-.05,.03,0);p.add(ring);
    box(M.key,.035,.03,0,.16,.02,.02,p);box(M.key,.1,.03,0,.022,.022,.045,p);
  }else if(o.loot==="battery"){
    const b=new THREE.Mesh(battG,M.battery);b.scale.setScalar(.48);b.position.set(0,.055,0);p.add(b);
  }else if(o.loot==="cross"){
    box(M.wood,0,.055,0,.022,.18,.022,p);box(M.wood,0,.085,0,.1,.022,.022,p);
  }else if(o.loot==="pickaxe"){
    // handle lying along the tray + double-sided stone head
    box(M.wood,0,.028,0,.34,.024,.028,p);
    box(M.metal,.12,.052,0,.13,.032,.05,p);
    box(M.metal,.175,.052,-.06,.045,.032,.09,p);
    box(M.metal,.175,.052,.06,.045,.032,.09,p);
  }
}

const ambient=new THREE.AmbientLight(0x8d99a8,.13);
scene.add(ambient);
const flashLight=new THREE.PointLight(0xffe9cc,1.5,11);scene.add(flashLight);
const beam=new THREE.SpotLight(0xffe9cc,0,46,.24,.65,.5);
const beamTarget=new THREE.Object3D();beamTarget.position.set(0,0,-1);
camera.add(beam);camera.add(beamTarget);beam.target=beamTarget;
const redLight=new THREE.PointLight(0xff2010,0,9);scene.add(redLight);
const fixtureLights=[];for(let i=0;i<(isTouchDevice?4:8);i++){const l=new THREE.PointLight(0xffe6bd,0,7.5);scene.add(l);fixtureLights.push(l)}
let activeFixtureLights=fixtureLights.length,qualityReduced=false;
const rushLight=new THREE.PointLight(0x00e5ff,0,9),ambLightFx=new THREE.PointLight(0x40ff70,0,10);
scene.add(rushLight,ambLightFx);

const crossView=new THREE.Group();
box(M.wood,0,-.14,0,.045,.42,.045,crossView);
box(M.metal,0,.02,0,.2,.045,.045,crossView);
