/* The No Escape — First-person flashlight and local player avatar */
crossView.position.set(.3,-.29,-.62);crossView.rotation.set(-.16,.24,.18);crossView.visible=false;camera.add(crossView);

const flashView=new THREE.Group();
const flashBlackMat=new THREE.MeshLambertMaterial({color:0x0b0d0f});
const flashGreyMat=new THREE.MeshLambertMaterial({color:0x5a6066});
const flashDarkGreyMat=new THREE.MeshLambertMaterial({color:0x2a2e33});
const flashBody=new THREE.Mesh(new THREE.CylinderGeometry(.075,.085,.5,12),flashGreyMat);flashBody.rotation.x=Math.PI/2;flashView.add(flashBody);
const flashBand=new THREE.Mesh(new THREE.CylinderGeometry(.088,.088,.08,12),flashBlackMat);flashBand.rotation.x=Math.PI/2;flashBand.position.z=.06;flashView.add(flashBand);
const flashGrip=new THREE.Mesh(new THREE.CylinderGeometry(.085,.09,.16,12),flashBlackMat);flashGrip.rotation.x=Math.PI/2;flashGrip.position.z=.2;flashView.add(flashGrip);
const flashHead=new THREE.Mesh(new THREE.CylinderGeometry(.13,.13,.16,16),flashDarkGreyMat);flashHead.rotation.x=Math.PI/2;flashHead.position.z=-.3;flashView.add(flashHead);
const flashLensMat=new THREE.MeshBasicMaterial({color:0xfff2c0,fog:false,side:THREE.DoubleSide});
const flashLens=new THREE.Mesh(new THREE.CircleGeometry(.105,16),flashLensMat);flashLens.position.z=-.385;flashView.add(flashLens);
const flashRing=new THREE.Mesh(new THREE.TorusGeometry(.115,.018,6,16),flashGreyMat);flashRing.position.z=-.383;flashView.add(flashRing);
const flashLensOff=new THREE.Color(0x2c2c26),flashLensOn=new THREE.Color(0xfff2c0),flashLensFlash=new THREE.Color(0xffffff);
const flashBeamOuterMat=new THREE.MeshBasicMaterial({color:0xfff4d2,transparent:true,opacity:.22,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,fog:false});
const flashBeamOuter=new THREE.Mesh(new THREE.CylinderGeometry(1.6,.11,9,28,1,true),flashBeamOuterMat);flashBeamOuter.rotation.x=-Math.PI/2;flashBeamOuter.position.z=-.385-4.5;flashView.add(flashBeamOuter);
const flashBeamCoreMat=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.42,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,fog:false});
const flashBeamCore=new THREE.Mesh(new THREE.CylinderGeometry(.5,.08,9,20,1,true),flashBeamCoreMat);flashBeamCore.rotation.x=-Math.PI/2;flashBeamCore.position.z=-.385-4.5;flashView.add(flashBeamCore);
flashView.position.set(.42,1.2,.8);flashView.rotation.set(0,Math.PI,0);flashView.visible=false;

// Blocky Roblox-style player avatar. First person hides only the head; free cam shows everything.
const noobSkin=new THREE.MeshLambertMaterial({color:0xffd447});
const noobShirtM=new THREE.MeshLambertMaterial({color:0x0f78c4});
const noobShirtF=new THREE.MeshLambertMaterial({color:0xe8437f});
const noobPantsM=new THREE.MeshLambertMaterial({color:0x2ba84a});
const noobPantsF=new THREE.MeshLambertMaterial({color:0x8a3bc4});
const noobShoe=new THREE.MeshLambertMaterial({color:0x15181c});
const noobFace=new THREE.MeshBasicMaterial({color:0x0a0a0a});
const noobHair=new THREE.MeshLambertMaterial({color:0x241a14});
const playerRig=new THREE.Group();scene.add(playerRig);playerRig.visible=false;
playerRig.add(flashView);
const rigShoes=[box(noobShoe,-.14,.09,0,.24,.14,.34,playerRig),box(noobShoe,.14,.09,0,.24,.14,.34,playerRig)];
const rigTorso=box(noobShirtM,0,1.05,0,.62,.68,.34,playerRig);
const avatarSkirt=box(noobPantsF,0,.74,0,.68,.24,.4,playerRig);
const rigArms=[],rigHands=[],rigLegs=[];
for(const s of [-1,1]){
  const a=box(noobShirtM,s*.42,1.275,.375,.22,.6,.26,playerRig);a.rotation.x=-1.37;rigArms.push(a);
  rigHands.push(box(noobSkin,s*.42,1.2,.75,.22,.2,.26,playerRig));
  rigLegs.push(box(noobPantsM,s*.14,.43,0,.24,.62,.26,playerRig));
}
const avatarHead=new THREE.Group();playerRig.add(avatarHead);
box(noobSkin,0,1.58,0,.52,.52,.52,avatarHead);
box(noobFace,-.13,1.64,.271,.075,.095,.02,avatarHead);
box(noobFace,.13,1.64,.271,.075,.095,.02,avatarHead);
box(noobFace,0,1.47,.271,.24,.035,.02,avatarHead);
box(noobFace,-.125,1.5,.271,.035,.07,.02,avatarHead).rotation.z=.5;
box(noobFace,.125,1.5,.271,.035,.07,.02,avatarHead).rotation.z=-.5;
const avatarHair=new THREE.Group();avatarHead.add(avatarHair);
box(noobHair,0,1.87,0,.56,.12,.56,avatarHair);
box(noobHair,0,1.68,-.285,.56,.4,.08,avatarHair);
box(noobHair,-.285,1.68,-.02,.08,.4,.52,avatarHair);
box(noobHair,.285,1.68,-.02,.08,.4,.52,avatarHair);
const peekEyeWhite=new THREE.MeshBasicMaterial({color:0xffffff,depthTest:false,depthWrite:false,fog:false});
const peekEyeDark=new THREE.MeshBasicMaterial({color:0x050505,depthTest:false,depthWrite:false,fog:false});
const peekEyes=new THREE.Group();scene.add(peekEyes);peekEyes.visible=false;
for(const s of [-1,1]){
  const w=box(peekEyeWhite,s*.13,0,0,.12,.14,.03,peekEyes);
  const p=box(peekEyeDark,s*.13,0,.025,.06,.085,.03,peekEyes);
  w.renderOrder=p.renderOrder=999;
}
function applyAvatarGender(){
  const f=avatarGender==="female";
  const shirt=f?noobShirtF:noobShirtM,pants=f?noobPantsF:noobPantsM;
  rigTorso.material=shirt;rigTorso.scale.x=f?.56:.62;
  for(const a of rigArms)a.material=shirt;
  for(const l of rigLegs)l.material=pants;
  avatarSkirt.visible=f;avatarHair.visible=f;
  const bs=$("avatarBtn");if(bs)bs.textContent=f?"Female":"Male";
  const ba=$("avatarAdminBtn");if(ba)ba.textContent="Avatar: "+(f?"FEMALE":"MALE");
}
function poseAvatarArms(arms,hands,duck,sw,fp){
  for(let i=0;i<2;i++){
    const side=i===0?-1:1;
    const ay=duck?(fp?.95:1.02):1.275;
    const hy=duck?(fp?.78:.86):1.2;
    const hz=duck?.64:.75;
    if(arms[i]){arms[i].position.y=ay;arms[i].position.z=duck?.4:.375;arms[i].rotation.x=(duck?-.98:-1.37)+(i===0?sw:-sw)}
    if(hands[i])hands[i].position.set(side*(duck?.34:.42),hy,hz);
  }
}
function updatePlayerAvatar(){
  const libCine=!!(intro.on&&intro.kind==="library");
  playerRig.visible=replay||freeCam||libCine||(started&&!dead&&!intro.on&&!hidden);
  avatarHead.visible=freeCam||libCine||(replay&&replayCamFree);
  if((freeCam||replay)&&hidden){
    const zdir=hidden.y<hallY()?1:-1;
    peekEyes.position.set(hidden.x,(hidden.level?UPPER_H:0)+1.55,hidden.y+zdir*.38);
    peekEyes.rotation.y=zdir>0?0:Math.PI;
    peekEyes.visible=true;
  }else peekEyes.visible=false;
  playerRig.position.set(player.x+rand(-.025,.025),player.floorH+stairViewY(),player.y+rand(-.025,.025));
  playerRig.rotation.y=Math.PI/2-player.yaw;
  if(libCine){
    const t=intro.t||0,shiver=Math.sin(t*16)*.09,duck=Math.sin(t*3)*.04;
    playerRig.scale.set(1,.88+duck,1);
    playerRig.position.y=player.floorH-.22;
    playerRig.rotation.y+=Math.sin(t*2.5)*.12;
    rigTorso.position.z=0;avatarSkirt.position.z=0;
    for(const l of rigLegs)l.position.z=0;
    for(const sh of rigShoes)sh.position.z=0;
    rigArms[0].rotation.x=-2.25+shiver;rigArms[1].rotation.x=-2.25-shiver;
    rigLegs[0].rotation.x=.55+shiver*.4;rigLegs[1].rotation.x=-.55+shiver*.4;
    return;
  }
  const fallCine=!!(caveEnding&&(cavePhase==="fall"||cavePhase==="land"||cavePhase==="custom"));
  if(fallCine){
    const cs=cavePhase==="custom"?room100AnimSample(custT):null;
    const amp=cs&&cs.player?(+cs.player.pose||0):1;
    const pt=cavePhase==="custom"?custT:endT;
    playerRig.visible=true;avatarHead.visible=true;
    playerRig.position.set(player.x,player.floorH,player.y);
    playerRig.rotation.set(0,Math.PI/2-player.yaw+pt*.7,Math.sin(pt*5)*.16);
    playerRig.scale.set(1,1,1);
    rigTorso.position.z=0;avatarSkirt.position.z=0;
    for(const l of rigLegs)l.position.z=0;
    for(const sh of rigShoes)sh.position.z=0;
    const fl=Math.sin(pt*18)*amp,fl2=Math.sin(pt*14+1)*amp;
    rigArms[0].rotation.set(-2.35+fl*.45,0,-.55+fl*.25);
    rigArms[1].rotation.set(-2.35-fl*.45,0,.55-fl*.25);
    rigHands[0].position.set(-.55,1.15+fl*.1,.5);
    rigHands[1].position.set(.55,1.15-fl*.1,.5);
    rigLegs[0].rotation.x=.85+fl2*.55;
    rigLegs[1].rotation.x=-.85+fl2*.55;
    rigTorso.rotation.x=.2+Math.sin(pt*8)*.12*amp;
    avatarHead.position.y=0;
    if(cavePhase==="land"){
      const k=Math.max(0,1-landT*2.4);
      playerRig.scale.set(1+k*.14,1-k*.2,1+k*.14);
      rigArms[0].rotation.x=-2.7+fl*.2;
      rigArms[1].rotation.x=-2.7-fl*.2;
    }
    return;
  }
  const duck=!!crouching;
  playerRig.scale.set(1,duck?.86:1,1);
  playerRig.position.y=player.floorH+stairViewY()-(duck?.08:0);
  const fp=!freeCam&&!replay&&started&&!dead&&!intro.on&&!hidden;
  rigTorso.position.z=fp?-.55:0;
  avatarSkirt.position.z=fp?-.32:0;
  for(const l of rigLegs)l.position.z=fp?-.32:0;
  for(const sh of rigShoes)sh.position.z=fp?-.32:0;
  const sw=moving&&!hidden?Math.sin(clock*(keys.shift?15:10))*(duck?.16:.28):0;
  rigTorso.rotation.x=duck?.12:0;
  avatarHead.position.y=duck?-.05:0;
  poseAvatarArms(rigArms,rigHands,duck,sw,fp);
  if(duck){
    rigLegs[0].rotation.x=.52+sw*.5;rigLegs[1].rotation.x=-.52+sw*.5;
  }else{
    rigLegs[0].rotation.x=-sw*.6;rigLegs[1].rotation.x=sw*.6;
  }
}

function makeNameSprite(text){
  const c=document.createElement("canvas");c.width=128;c.height=64;
  const x=c.getContext("2d");x.fillStyle="#fff";x.font="bold 30px Arial";x.textAlign="center";x.fillText(text||"?",64,40);
  const tex=new THREE.CanvasTexture(c);tex.encoding=THREE.sRGBEncoding;
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthTest:false,fog:false}));
  s.scale.set(.9,.45,1);s.position.y=2.18;s.renderOrder=998;return s;
}
function buildRemoteAvatar(name){
  const g=new THREE.Group();scene.add(g);
  box(noobShoe,-.14,.09,0,.24,.14,.34,g);
  box(noobShoe,.14,.09,0,.24,.14,.34,g);
  const torso=box(noobShirtM,0,1.05,0,.62,.68,.34,g);
  const skirt=box(noobPantsF,0,.74,0,.68,.24,.4,g);
  const arms=[],legs=[],hands=[];
  for(const s of [-1,1]){
    arms.push(box(noobShirtM,s*.42,1.275,.375,.22,.6,.26,g));
    hands.push(box(noobSkin,s*.42,1.2,.75,.22,.2,.26,g));
    legs.push(box(noobPantsM,s*.14,.43,0,.24,.62,.26,g));
  }
  const head=new THREE.Group();g.add(head);
  box(noobSkin,0,1.58,0,.52,.52,.52,head);
  box(noobFace,-.13,1.64,.271,.075,.095,.02,head);
  box(noobFace,.13,1.64,.271,.075,.095,.02,head);
  box(noobFace,0,1.47,.271,.24,.035,.02,head);
  const hair=new THREE.Group();head.add(hair);
  box(noobHair,0,1.87,0,.56,.12,.56,hair);
  box(noobHair,0,1.68,-.285,.56,.4,.08,hair);
  box(noobHair,-.285,1.68,-.02,.08,.4,.52,hair);
  box(noobHair,.285,1.68,-.02,.08,.4,.52,hair);
  const flash=new THREE.Group();g.add(flash);
  const fb=new THREE.Mesh(new THREE.CylinderGeometry(.075,.085,.5,10),flashGreyMat);fb.rotation.x=Math.PI/2;fb.position.set(.42,1.2,.68);flash.add(fb);
  const fl=new THREE.Mesh(new THREE.CircleGeometry(.1,12),flashLensMat);fl.position.set(.42,1.2,.94);flash.add(fl);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.105,.014,5,12),flashGreyMat);ring.position.set(.42,1.2,.935);flash.add(ring);
  const rbeam=new THREE.Group();flash.add(rbeam);
  const rOuter=new THREE.Mesh(new THREE.CylinderGeometry(1.6,.11,9,28,1,true),new THREE.MeshBasicMaterial({color:0xfff4d2,transparent:true,opacity:.22,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,fog:false}));
  rOuter.rotation.x=Math.PI/2;rOuter.position.set(.42,1.2,.94+4.5);rbeam.add(rOuter);
  const rCore=new THREE.Mesh(new THREE.CylinderGeometry(.5,.08,9,20,1,true),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.42,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,fog:false}));
  rCore.rotation.x=Math.PI/2;rCore.position.set(.42,1.2,.94+4.5);rbeam.add(rCore);
  const rlight=new THREE.PointLight(0xffe9cc,0,11);rlight.position.set(.42,1.2,1.1);g.add(rlight);
  const label=makeNameSprite(name);g.add(label);
  let buddy=null;
  try{ if(window.CritlingBuddy && window.CritlingBuddy.makeRemoteBuddy) { buddy = window.CritlingBuddy.makeRemoteBuddy(); if(buddy) g.add(buddy); } }catch{}
  const av={g,torso,skirt,arms,hands,legs,head,hair,flash,rbeam,rlight,label,buddy,gender:"male"};
  setRemoteGender(av,"male");
  return av;
}
function setRemoteGender(p,g){
  const f=g==="female",shirt=f?noobShirtF:noobShirtM,pants=f?noobPantsF:noobPantsM;
  p.torso.material=shirt;p.torso.scale.x=f?.56:.62;
  for(const a of p.arms)a.material=shirt;
  for(const l of p.legs)l.material=pants;
  p.skirt.visible=f;p.hair.visible=f;p.gender=g;
}
