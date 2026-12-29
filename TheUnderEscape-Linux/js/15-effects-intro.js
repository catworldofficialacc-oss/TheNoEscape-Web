/* The No Escape — Darkness, effects, crucifix, intro sequence */
function setDark(on){
  darkRoom=!!on;
  const cratBright=!!(window.TNEMods&&TNEMods.get().cratBright);
  if(darkRoom||cratBright){if(!crats.length&&room!==100)spawnCrats(cratCount())}
  else crats=[];
  hud();
}
function toggleDark(){setDark(!darkRoom)}
function fxAdd(x,y,r,level=0){
  const m=new THREE.Mesh(sphG,M.red.clone());
  m.position.set(x,(level?UPPER_H:0)+1.4,y);m.scale.setScalar(r*.6);world.add(m);
  fx.push({x,y,r,b:clock,mesh:m});
}
function holdCross(){
  if(hasCross&&held==="cross"&&!dead){hasCross=false;held="flash";hud();say("The crucifix banished it!",2.5);return true}
  return false;
}
function useCross(){
  if(dead||!started||cross.on)return;
  if(!hasCross){say("You don’t have a crucifix.",1.5);return}
  const act=rush.state==="warn"||rush.state==="go"||amb.state==="warn"||amb.state==="go"||amb.state==="pause"||crats.length>0;
  if(!act){say("No entity here to banish.",1.8);return}
  hasCross=false;held="flash";hud();cross.on=true;cross.t=0;say("The crucifix burns red…",2);
}

// ===== ROOM 100 INTRO =====
function setIntroScene(on){
  if(introSet)introSet.visible=on;
  world.visible=!on;
  for(const g of adjacentGroups)g.visible=!on;
  for(const id of ["stats","slotbar","msg","hint"]){const e=$(id);if(e)e.style.display=on?"none":""}
  if(!on)for(const c of introBurst)c.visible=false;
}
function startIntro(){
  intro={on:true,onScene:true,t:0,s1:false,s2:false,s3:false};
  say("");whoopStop();ambStop();crats=[];setIntroScene(true);
  for(const c of introBurst)c.visible=false;
  if(introCore)introCore.visible=false;
  rushView.scale.setScalar(1);ambView.scale.setScalar(1);
}
function introTick(dt){
  intro.t+=dt;
  if(intro.t>1.6&&!intro.s1){intro.s1=true;whoopPlay();ambPlay()}
  if(intro.t>6.9&&!intro.s2){
    intro.s2=true;whoopStop();ambStop();boom();
    for(let i=0;i<introBurst.length;i++){
      const c=introBurst[i];c.visible=true;
      c.position.set(rand(-.3,.3),2.6+rand(-.3,.3),-5.1);
      const a=rand(0,Math.PI*2),el=rand(-1,1),sp=rand(3,10);
      c.userData.v=new THREE.Vector3(Math.cos(a)*sp,el*sp+rand(.5,3),rand(-.6,.6)*sp);
      c.userData.spin=new THREE.Vector3(rand(-10,10),rand(-10,10),rand(-10,10));
      c.userData.base=rand(.5,1.3);c.scale.setScalar(c.userData.base);
    }
  }
  if(intro.t>9.8&&!intro.s3){
    intro.s3=true;intro.onScene=false;setIntroScene(false);crats=[];spawnCrats(50);
    for(const c of crats)c.born=clock+rand(0,.6);
  }
  if(intro.t>=11)introEnd();
}
function introEnd(){
  intro.on=false;intro.onScene=false;whoopStop();ambStop();setIntroScene(false);
  if(introCore)introCore.visible=false;
  for(const c of introBurst)c.visible=false;
  rushView.scale.setScalar(1);ambView.scale.setScalar(1);
  if(!crats.length&&room===100)spawnCrats(50);
  for(const c of crats)c.born=clock;
  if(rush.state==="wait")rush.t=Math.max(rush.t,5);
  if(amb.state==="wait")amb.t=Math.max(amb.t,10);
  say("ROOM 100. Survive.",3.5);
}
function boom(){
  const n=Math.floor(AC.sampleRate*1.8),b=AC.createBuffer(1,n,AC.sampleRate),d=b.getChannelData(0);
  for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.exp(-i/(AC.sampleRate*.45));
  const s=AC.createBufferSource(),f=AC.createBiquadFilter(),g=AC.createGain();
  s.buffer=b;f.type="lowpass";f.frequency.value=260;g.gain.value=2.4;
  s.connect(f);f.connect(g);g.connect(masterGain);s.start();
}
function drawIntro(){
  const on=intro.on,t=intro.t;
  $("intro").style.display=on?"block":"none";
  if(!on)return;
  $("msg").style.display="none";
  const shake=Math.min(1,Math.max(0,(t-1.6)/5.2));
  $("intro").style.transform="translate("+rand(-1,1)*shake*8+"px,"+rand(-1,1)*shake*8+"px)";
  const bg=t<1.6?1:(t<8.6?Math.max(.07,1-(t-1.6)/1.7):(t<9.8?clamp((t-8.6)/1.2,0,1):clamp(1-(t-9.8)/1.2,0,1)));
  $("intro").style.background="rgba(0,0,0,"+bg+")";
  const a=t<.5?t/.5:(t<9.8?1:clamp(1-(t-9.8)/1.2,0,1));
  $("introMain").style.opacity=a;
  $("introFlash").style.opacity=t>=6.8&&t<7.1?(t-6.8)/.3:t>=7.1?Math.max(0,1-(t-7.1)/1.3):0;
}

// ===== 3D DRAW =====
