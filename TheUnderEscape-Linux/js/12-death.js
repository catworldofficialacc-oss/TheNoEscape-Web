/* The Underneath — Death messages, animated 3D death letters, darklight death sound */
const DEATH_MSGS={
  rush:["BOOM AND YOU ARE DEAD!","RUSH FOUND YOU.","HIDE NEXT TIME!","YOU DIED!"],
  ambush:["AMBUSH GOT YOU!","IT CAME BACK AGAIN.","HIDE FROM THE SECOND PASS.","YOU DIED!"],
  spikes:["YOU WERE IMPALED.","CAVE SPIKES GOT YOU.","WATCH YOUR STEP.","YOU DIED!"],
  cratling:["A CRATLING BIT YOU.","DARK ESSENCE DRAINED YOU.","IT FOLLOWED YOUR TRAIL.","YOU DIED!"],
  blindgiant:["THE BLIND GIANT FELT YOU.","IT HEARD YOUR FOOTSTEPS.","YOU DIED!"],
  fuse:["THE FUSE DETONATED.","YOU TOUCHED THE TUBE.","INSTANT DETONATION.","YOU DIED!"],
  overheat:["THE FUSE LOCKS OVERHEATED.","THE PANEL EXPLODED.","TOO SLOW.","YOU DIED!"],
  sixtyseven:["UHH... WHAT DID YOU DIE TO?","I DON'T KNOW WHAT THAT IS.","...67?","YOU DIED?"],
  generic:["SOMETHING FOUND YOU.","THE DOORS REMEMBER.","YOU DIED!"]
};
const deathGroup=new THREE.Group();deathGroup.visible=false;camera.add(deathGroup);scene.add(camera);
const deathGlyphCache={};
function deathGlyph(ch){
  if(deathGlyphCache[ch])return deathGlyphCache[ch];
  const cv=document.createElement("canvas");cv.width=cv.height=160;
  const g=cv.getContext("2d");g.clearRect(0,0,160,160);
  g.font='bold 132px Georgia,"Times New Roman",serif';g.textAlign="center";g.textBaseline="middle";
  const grad=g.createLinearGradient(0,35,0,170);
  grad.addColorStop(0,"#ff8b74");grad.addColorStop(.42,"#ff2a18");grad.addColorStop(1,"#850000");
  g.shadowColor="rgba(255,35,20,.98)";g.shadowBlur=30;g.fillStyle=grad;g.fillText(ch,80,100);
  g.shadowBlur=0;g.lineWidth=1;g.strokeStyle="rgba(255,140,110,.35)";g.strokeText(ch,80,100);
  const tex=new THREE.CanvasTexture(cv);deathGlyphCache[ch]=tex;return tex;
}
let deathSoundSrc=null;
function stopDeathSound(){if(deathSoundSrc){try{deathSoundSrc.stop()}catch(e){}deathSoundSrc=null}}
function playDeathSound(){
  stopDeathSound();
  if(AC.state==="suspended")try{AC.resume()}catch(e){}
  if(SFX.darklight)deathSoundSrc=startSrc(SFX.darklight,.55,true);
}
const DEATH_LINE_DUR=2.0;
let deathSeq=[],deathStep=0,deathAnimT=0,deathLineT=0;
function stopDeathGlyphs(){
  deathGroup.visible=false;
  for(const m of [...deathGroup.children]){deathGroup.remove(m);m.geometry.dispose();m.material.dispose()}
}
function showDeathGlyphs(){
  stopDeathGlyphs();deathAnimT=0;
  const txt=(deathSeq[deathStep]||"").toUpperCase().replace(/[^A-Z0-9!?'.,\- ]/g,"");
  const chars=txt.split(""),n=Math.max(1,chars.length);
  const z=-6,visW=2*Math.tan(camera.fov*Math.PI/360)*z*-1*camera.aspect;
  const step=Math.min(1.05,visW*.86/n);
  for(let i=0;i<chars.length;i++){
    const ch=chars[i];if(ch===" ")continue;
    const mat=new THREE.MeshBasicMaterial({map:deathGlyph(ch),transparent:true,opacity:0,depthTest:false,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide});
    const m=new THREE.Mesh(new THREE.PlaneGeometry(step*.82,step*1.06),mat);
    m.position.set((i-(n-1)/2)*step,0,z);m.scale.setScalar(.35);
    m.userData={age:0,delay:i*.05,idx:i};deathGroup.add(m);
  }
  deathGroup.visible=true;
}
function animateDeathGlyphs(dt){
  if(!deathGroup.visible)return;
  deathAnimT+=dt;
  for(const m of deathGroup.children){
    const u=m.userData;u.age+=dt;
    const t=Math.max(0,Math.min(1,(u.age-u.delay)/.35));
    const e=1-Math.pow(1-t,3);
    const pulse=.92+.08*Math.sin(deathAnimT*2.1+u.idx*.35);
    m.scale.setScalar(.35+.65*e);m.material.opacity=e*pulse;
  }
}
function die(kind){
  if(window.r3Cutscene) return;
  deathSeq=(DEATH_MSGS[kind]||DEATH_MSGS.generic).slice();deathStep=0;
  const why=deathSeq[0];
  if(multiplayer){
    for(let i=0;i<5;i++)fxAdd(player.x+rand(-.8,.8),player.y+rand(-.8,.8),.7+i*.15,player.level||0);
    mpSend({type:"death",why,x:player.x,y:player.y,level:player.level||0,room});
    chatAdd("You died — "+why);say("You died — "+why,3);
  }
  whoopStop();ambStop();crStop();playDeathSound();dead=true;deathReturnT=deathSeq.length*DEATH_LINE_DUR;deathLineT=0;hidden=null;paused=false;menuOn=false;document.exitPointerLock&&document.exitPointerLock();$("menuOv").style.display="none";$("dead").style.display="flex";showDeathGlyphs();
}
