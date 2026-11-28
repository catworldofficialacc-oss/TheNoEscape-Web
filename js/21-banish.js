/* The No Escape — Crucifix banishment: world-visible cross, grabbing chains, floor sink */
let banishes=[],banishFeedText="",banishFeedT=-99;

// Held crucifix: always shown in the player's hand, like the flashlight model.
const heldSkinMat=new THREE.MeshLambertMaterial({color:0xffd447,emissive:0x4d3510});
const heldWoodMat=new THREE.MeshLambertMaterial({color:0x8a5a2b,emissive:0x3b2410});
const heldMetalMat=new THREE.MeshLambertMaterial({color:0xc9b37b,emissive:0x4b3b18});
const crossHand=new THREE.Group();camera.add(crossHand);crossHand.visible=false;
crossHand.add(crossView);
crossView.position.set(0,.03,0);crossView.rotation.set(0,0,0);crossView.scale.setScalar(1.25);
if(crossView.children[0])crossView.children[0].material=heldWoodMat;
if(crossView.children[1])crossView.children[1].material=heldMetalMat;
box(heldSkinMat,.055,-.2,.055,.15,.19,.13,crossHand);
box(heldSkinMat,-.035,-.13,.07,.05,.15,.075,crossHand);
const crossForearm=box(heldSkinMat,.15,-.43,-.06,.19,.42,.19,crossHand);crossForearm.rotation.x=-.35;

function updateHeldCross(){
  crossHand.visible=!!crossView.visible;
  if(!crossHand.visible)return;
  const sway=Math.sin(clock*6)*.006;
  const bob=moving&&!crouching?Math.sin(clock*10)*.012:0;
  crossHand.position.set(.35+sway,(crouching?-.43:-.31)+bob,-.63+Math.cos(clock*7)*.008);
  crossHand.rotation.set(-.14+Math.sin(clock*5)*.02,.18+Math.sin(clock*3)*.025,.08+Math.cos(clock*4)*.018);
}

function makeWorldCross(scale=1){
  const g=new THREE.Group();
  box(M.wood,0,-.14,0,.045,.42,.045,g);
  box(M.metal,0,.02,0,.2,.045,.045,g);
  g.scale.setScalar(scale);
  return g;
}
function makeBanishLabel(text){
  const c=document.createElement("canvas");c.width=640;c.height=112;
  const x=c.getContext("2d");
  x.clearRect(0,0,c.width,c.height);
  x.font="bold 38px Arial";x.textAlign="center";x.textBaseline="middle";
  x.shadowColor="#ff2020";x.shadowBlur=18;x.fillStyle="#ff7070";
  x.fillText(text,c.width/2,c.height/2);
  const tex=new THREE.CanvasTexture(c);tex.encoding=THREE.sRGBEncoding;
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthTest:false,depthWrite:false,fog:false,opacity:1}));
  s.scale.set(3.6,.63,1);s.renderOrder=1000;
  return s;
}
function makeBanishChain(){
  const g=new THREE.Group();
  const mat=new THREE.MeshLambertMaterial({color:0x9aa0aa,emissive:0x1b1b1b});
  for(let i=0;i<7;i++){
    const link=new THREE.Mesh(new THREE.TorusGeometry(.085,.02,5,9),mat);
    link.position.y=-i*.15;
    link.rotation.y=i%2?Math.PI/2:0;
    g.add(link);
  }
  return g;
}
function banishFeed(text){
  banishFeedText=text;banishFeedT=clock;
  const el=$("banishFeed");if(el)el.textContent=text;
}
function startBanish(target){
  if(!target||typeof target.x!=="number")return null;
  const kind=target.kind||"Entity";
  if(target.ref&&target.ref.banishing)return null;
  const level=target.level||0,y=typeof target.y==="number"?target.y:CY+.5;
  const g=new THREE.Group();g.position.set(target.x,(level?UPPER_H:0),y);world.add(g);
  const cross=makeWorldCross(1.35);cross.position.set(0,3.05,0);g.add(cross);
  const label=makeBanishLabel("CRUCIFIED — "+kind.toUpperCase());label.position.set(0,3.8,0);g.add(label);
  const chains=[];
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2+.39;
    const ch=makeBanishChain();
    ch.position.set(Math.cos(a)*.62,2.85,Math.sin(a)*.62);
    ch.rotation.z=Math.cos(a)*.22;ch.rotation.x=Math.sin(a)*.22;
    g.add(ch);chains.push({group:ch,angle:a});
  }
  const halo=new THREE.Mesh(new THREE.RingGeometry(.46,.66,28),new THREE.MeshBasicMaterial({color:0xff2828,transparent:true,opacity:.7,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending,fog:false}));
  halo.rotation.x=-Math.PI/2;halo.position.y=.035;g.add(halo);
  const b={kind,x:target.x,y,level,ref:target.ref||null,remote:!!target.remote,
    group:g,cross,label,chains,halo,t:0,dur:1.55};
  banishes.push(b);
  if(b.ref){b.ref.banishing=true;b.ref.sink=0}
  fxAdd(target.x,y,.85,level);
  if(multiplayer&&!b.remote)mpSend({type:"banish",room,kind,x:target.x,y,level,label:target.label||kind,name:myName||"Player"});
  const text=(b.remote?"Crucified by another player: ":"Crucified: ")+kind;
  banishFeed(text);
  if(!b.remote)say("The crucifix grabbed "+kind+" — banished!",2.6);
  return b;
}
function updateBanishes(dt){
  for(let i=banishes.length-1;i>=0;i--){
    const b=banishes[i];b.t+=dt;
    const k=clamp(b.t/b.dur,0,1);
    const grab=clamp(k/.32,0,1);
    const drop=clamp((k-.24)/.76,0,1);
    const sink=drop*drop*(3-2*drop);
    b.cross.position.y=3.05-grab*.45+Math.sin(b.t*9)*.05;
    b.cross.rotation.z=Math.sin(b.t*11)*.09;
    b.cross.rotation.y=b.t*1.6;
    b.label.position.y=3.8-sink*.45;
    b.label.material.opacity=1-clamp((k-.7)/.3,0,1);
    for(const c of b.chains){
      c.group.position.y=2.85-grab*.55-sink*.85;
      c.group.scale.y=1+sink*.65;
      c.group.rotation.z=Math.cos(c.angle)*(.22+sink*.45);
      c.group.rotation.x=Math.sin(c.angle)*(.22+sink*.45);
    }
    b.halo.scale.setScalar(1+sink*1.9);
    b.halo.material.opacity=.7*(1-sink);
    if(b.ref)b.ref.sink=sink*3.8;
    if(k>=1){
      if(b.ref){
        if(b.ref===rush){rush.banishing=false;rush.sink=0;rush.x=COLS+5;whoopStop()}
        else if(b.ref===amb){amb.banishing=false;amb.sink=0;amb.passes=amb.total-1;amb.x=amb.dir>0?COLS+5:-5;ambStop()}
        else{crats=crats.filter(c=>c!==b.ref)}
      }
      world.remove(b.group);banishes.splice(i,1);
    }
  }
  const feed=$("banishFeed");
  if(feed)feed.style.opacity=clamp(1-(clock-banishFeedT-2.4)/1.4,0,1);
}
function applyBanishSink(){
  if(rush.banishing&&rushView){
    const s=rush.sink||0;
    rushView.position.y-=s;rushLight.position.y-=s;
    if(s>2.1)rushView.visible=false;
    for(const m of rushTrail)if(m.visible)m.position.y-=s;
  }
  if(amb.banishing&&ambView){
    const s=amb.sink||0;
    ambView.position.y-=s;ambLightFx.position.y-=s;
    if(s>2.1)ambView.visible=false;
  }
  for(const v of cratViews){
    const s=v.c.sink||0;
    if(s){v.g.position.y-=s;if(s>2)v.g.visible=false}
  }
}

const _banishHoldCross=holdCross;
holdCross=function(targets){
  const ok=_banishHoldCross();
  if(!ok)return false;
  const list=(Array.isArray(targets)?targets:(targets?[targets]:[])).filter(Boolean);
  for(const t of list)startBanish(t);
  if(list.length)say("The crucifix grabbed "+list.map(t=>t.kind||"entity").join(" & ")+" — banished!",2.6);
  return true;
};
useCross=function(){
  if(dead||!started||cross.on)return;
  if(!hasCross){say("You don’t have a crucifix.",1.5);return}
  const targets=[];
  if(rush.state==="warn"||rush.state==="go")targets.push({kind:"Rush",x:rush.x,y:CY+.5,level:player.level||0,ref:rush});
  if(amb.state==="warn"||amb.state==="go"||amb.state==="pause")targets.push({kind:"Ambush",x:amb.x,y:CY+.5,level:player.level||0,ref:amb});
  for(const c of crats)if(!c.banishing)targets.push({kind:"Cratling",x:c.x,y:c.y,level:c.level||0,ref:c});
  if(!targets.length){say("No entity here to banish.",1.8);return}
  hasCross=false;held="flash";hud();
  targets.forEach(startBanish);
};

const _banishDraw3D=draw3D;
draw3D=function(dt){_banishDraw3D(dt);updateBanishes(dt);applyBanishSink();updateHeldCross()};

const rigCross=makeWorldCross(1);rigCross.position.set(.42,1.2,.72);rigCross.visible=false;playerRig.add(rigCross);
const _banishUpdatePlayerAvatar=updatePlayerAvatar;
updatePlayerAvatar=function(){
  _banishUpdatePlayerAvatar();
  rigCross.visible=!!(hasCross&&held==="cross"&&!dead&&!intro.on&&(freeCam||replay||intro.kind==="library"));
  rigCross.position.set(.42,crouching?.79:1.2,crouching?.64:.72);
};

const _banishBuildRemoteAvatar=buildRemoteAvatar;
buildRemoteAvatar=function(name){
  const av=_banishBuildRemoteAvatar(name);
  av.cross=makeWorldCross(1);av.cross.position.set(.42,1.2,.72);av.cross.visible=false;av.g.add(av.cross);
  return av;
};
if(typeof aiParts!=="undefined"&&aiParts&&!aiParts.cross){
  aiParts.cross=makeWorldCross(1);aiParts.cross.position.set(.42,1.2,.72);aiParts.cross.visible=false;aiParts.g.add(aiParts.cross);
}
const _banishUpdateRemoteAvatars=updateRemoteAvatars;
updateRemoteAvatars=function(dt){
  _banishUpdateRemoteAvatars(dt);
  for(const [id,p] of peers){
    if(p.parts&&p.parts.cross){
      const d=p.d||{},duck=!!d.crouching;
      p.parts.cross.visible=d.held==="cross";
      p.parts.cross.position.set(.42,duck?.79:1.2,duck?.64:.72);
    }
    for(const [gr,g] of p.ghosts||[])if(g.parts&&g.parts.cross){
      const gd=g.d||{},duck=!!gd.crouching;
      g.parts.cross.visible=gd.held==="cross";
      g.parts.cross.position.set(.42,duck?.79:1.2,duck?.64:.72);
    }
  }
};
