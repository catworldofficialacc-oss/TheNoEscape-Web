/* The Underneath — Room 150: the 50x50 arena and the falling blind giant.
 * Loads last so it can wrap the library/giant systems without touching room 50.
 */
var under150DustLevel=0,under150ShakeLevel=0;

let u150Seen=false,u150T=0,u150Phase="",u150FallY=16,u150Hushed=false,u150Impacted=false;
let u150CodeTaken=false,u150Code="",u150DoorOpen=false;
let u150GiantBanished=false;
let u150GiantStuckT=0,u150GiantDetour=null,u150GiantPath=null,u150GiantPathGoal=null,u150GiantPathT=0;
let u150NoteTex=null,u150NoteTexCode="",u150ScrambleT=0;
let u150RumNodes=[],u150RumGain=null,u150DustAcc=0;
const U150_NEAR=5.5,U150_FAR=14,U150_HEAR_EXTRA=3.5;
const U150_COLS=50,U150_ROWS=50,U150_CY=25,U150_WALL_H=6.5,U150_FALL_X=14,U150_FALL_Y=16;

/* ---------- layered "all rumbles at once" ---------- */
function u150RumbleStop(){
  const now=AC.currentTime;
  if(u150RumGain){
    try{
      u150RumGain.gain.cancelScheduledValues(now);
      u150RumGain.gain.setValueAtTime(Math.max(.0001,u150RumGain.gain.value||.0001),now);
      u150RumGain.gain.exponentialRampToValueAtTime(.0001,now+.3);
    }catch(e){}
  }
  const nodes=u150RumNodes;u150RumNodes=[];u150RumGain=null;
  for(const n of nodes){try{n.stop(now+.35)}catch(e){}}
}
function u150RumblePlay(dur){
  u150RumbleStop();
  if(AC.state==="suspended")try{AC.resume()}catch(e){}
  const now=AC.currentTime,d=Math.max(1,+dur||3.6);
  const g=AC.createGain();
  g.gain.setValueAtTime(.0001,now);
  g.gain.exponentialRampToValueAtTime(.5,now+.9);
  g.gain.setValueAtTime(.5,now+Math.max(1,d*.62));
  g.gain.exponentialRampToValueAtTime(.0001,now+d);
  g.connect(masterGain);
  const nodes=[];
  // Two brown-noise layers (deep + gritty).
  for(const cut of [[130,1],[420,.42]]){
    const n=Math.floor(AC.sampleRate*d),buf=AC.createBuffer(1,n,AC.sampleRate),data=buf.getChannelData(0);
    let last=0;
    for(let i=0;i<n;i++){const w=Math.random()*2-1;last=(last+.014*w)/1.014;data[i]=last*4.2}
    const src=AC.createBufferSource();src.buffer=buf;
    const lp=AC.createBiquadFilter();lp.type="lowpass";lp.frequency.value=cut[0];
    const ng=AC.createGain();ng.gain.value=cut[1];
    src.connect(lp);lp.connect(ng);ng.connect(g);
    src.start(now);src.stop(now+d+.05);nodes.push(src);
  }
  // Three sub-bass layers.
  for(const f of [[31,.6],[46,.4],[63,.22]]){
    const o=AC.createOscillator();o.type="sine";o.frequency.setValueAtTime(f[0],now);
    const og=AC.createGain();og.gain.value=f[1];
    o.connect(og);og.connect(g);o.start(now);o.stop(now+d+.05);nodes.push(o);
  }
  u150RumNodes=nodes;u150RumGain=g;
}

/* ---------- room setup ---------- */
function u150SetupRoom(){
  if(room!==150)return;
  u150GiantBanished=false;
  try{giant.panicT=0;giant.panicGrace=0;}catch(e){}
  crats=[];
  u150GiantPath=null;u150GiantPathGoal=null;u150GiantPathT=0;u150GiantDetour=null;u150GiantStuckT=0;
  rush={state:"done",t:1e9,x:-3};
  amb={state:"done",t:1e9,x:-3,dir:1,passes:0,total:0};
  whoopStop();ambStop();crStop();
  setDark(false);
  // The exit stays sealed until the note is snatched and its code entered.
  keysNeed=0;keyCount=0;locked=false;
  if(!u150Code)u150Code=String(irand(100,999));
  for(const d of mainDoors){if(d.front){d.sealed=!u150DoorOpen;if(d.lock)d.lock.visible=false}}
  if(!preloading){drawLabel();hud()}
}
function u150BuildWaypoints(){
  const cx=COLS/2,cy=ROWS/2;
  const ring=[
    {x:cx-14,y:cy-14},{x:cx+14,y:cy-14},{x:cx+14,y:cy+14},{x:cx-14,y:cy+14},
    {x:cx,y:cy},{x:cx-14,y:cy},{x:cx+14,y:cy},{x:cx,y:cy-14},{x:cx,y:cy+14}
  ];
  // Bias the patrol around wherever the player is: visit the nearest maze
  // waypoints first, then sweep outward. The list is rebuilt each loop so the
  // pattern follows the player through the partition maze.
  const px=player.x,py=player.y;
  ring.sort((a,b)=>Math.hypot(a.x-px,a.y-py)-Math.hypot(b.x-px,b.y-py));
  giant.waypoints=ring;
  giant.waypoint=0;giant.repathT=1e9;
}
function u150SpawnGiant(){
  u150GiantBanished=false;
  giant.banishing=false;giant.sink=0;
  giant.active=true;giant.mode="patrol";
  giant.panicT=0;giant.panicGrace=0;
  giant.x=COLS-8;giant.y=CY+.5;giant.dx=-1;giant.dy=0;
  giant.target=null;giant.waypoints=[];giant.waypoint=0;giant.repathT=0;giant.heardT=0;giant.grace=4;
  ensureGiantView().visible=true;
  libGiantGlow(false);
}

/* The arena partitions create inside corners the big dumb giant can wedge
   into, and straight-line steering cannot find its way around an L-shaped
   wall. Give it a cheap BFS over the 50x50 grid so it can actually patrol
   and chase through the maze; a short detour remains as a safety fallback. */
function u150FindPath(sx,sy,tx,ty){
  const W=COLS,H=ROWS;
  const sx0=clamp(Math.floor(sx),1,COLS-2),sy0=clamp(Math.floor(sy),1,ROWS-2);
  let tx0=clamp(Math.floor(tx),1,COLS-2),ty0=clamp(Math.floor(ty),1,ROWS-2);
  if(map[ty0]&&map[ty0][tx0]==="#"){
    let best=1e9,found=null;
    for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
      const nx=tx0+dx,ny=ty0+dy;
      if(nx<1||ny<1||nx>COLS-2||ny>ROWS-2)continue;
      if(map[ny][nx]==="#")continue;
      const d=dx*dx+dy*dy;
      if(d<best){best=d;found={x:nx,y:ny}}
    }
    if(!found)return null;
    tx0=found.x;ty0=found.y;
  }
  const prev=new Int32Array(W*H).fill(-1);
  const seen=new Uint8Array(W*H);
  const start=sy0*W+sx0,goal=ty0*W+tx0;
  const q=[start];seen[start]=1;
  let head=0,found=false;
  while(head<q.length){
    const cur=q[head++];
    if(cur===goal){found=true;break}
    const cy=(cur/W)|0,cx=cur-cy*W;
    if(cx>1){const ni=cur-1;if(!seen[ni]&&map[cy][cx-1]!=="#"){seen[ni]=1;prev[ni]=cur;q.push(ni)}}
    if(cx<COLS-2){const ni=cur+1;if(!seen[ni]&&map[cy][cx+1]!=="#"){seen[ni]=1;prev[ni]=cur;q.push(ni)}}
    if(cy>1){const ni=cur-W;if(!seen[ni]&&map[cy-1][cx]!=="#"){seen[ni]=1;prev[ni]=cur;q.push(ni)}}
    if(cy<ROWS-2){const ni=cur+W;if(!seen[ni]&&map[cy+1][cx]!=="#"){seen[ni]=1;prev[ni]=cur;q.push(ni)}}
  }
  if(!found)return null;
  const out=[];
  for(let cur=goal;cur!==-1&&cur!==start;cur=prev[cur]){
    const cy=(cur/W)|0,cx=cur-cy*W;
    out.push({x:cx+.5,y:cy+.5});
  }
  out.reverse();
  return out.length?out:null;
}
const _u150MoveGiant=moveGiant;
moveGiant=function(tx,ty,speed,dt){
  if(room!==150)return _u150MoveGiant.apply(this,arguments);
  const goalMoved=!u150GiantPathGoal||Math.hypot(tx-u150GiantPathGoal.x,ty-u150GiantPathGoal.y)>1.5;
  u150GiantPathT-=dt;
  if(goalMoved||u150GiantPathT<=0){
    u150GiantPath=u150FindPath(giant.x,giant.y,tx,ty);
    u150GiantPathGoal={x:tx,y:ty};
    u150GiantPathT=goalMoved?.45:.9;
  }
  let mx=tx,my=ty;
  if(u150GiantPath){
    while(u150GiantPath.length&&Math.hypot(u150GiantPath[0].x-giant.x,u150GiantPath[0].y-giant.y)<.4)u150GiantPath.shift();
    if(u150GiantPath.length){mx=u150GiantPath[0].x;my=u150GiantPath[0].y}
  }
  let dx=mx-giant.x,dy=my-giant.y;
  if(u150GiantDetour){
    u150GiantDetour.t-=dt;
    if(u150GiantDetour.t<=0)u150GiantDetour=null;
    else{dx=u150GiantDetour.x-giant.x;dy=u150GiantDetour.y-giant.y}
  }
  const ox=giant.x,oy=giant.y;
  _u150MoveGiant(giant.x+dx,giant.y+dy,speed,dt);
  const moved=Math.hypot(giant.x-ox,giant.y-oy);
  if(moved<speed*dt*.3)u150GiantStuckT+=dt;
  else u150GiantStuckT=Math.max(0,u150GiantStuckT-dt*2);
  if(u150GiantStuckT>.3&&!u150GiantDetour){
    u150GiantStuckT=0;
    const base=Math.atan2(dy,dx);
    const opts=[base+Math.PI/2,base-Math.PI/2,base+Math.PI,base+Math.PI*.75,base-Math.PI*.75,base+Math.PI*.25,base-Math.PI*.25];
    for(const a of opts){
      const c=Math.cos(a),s=Math.sin(a);
      if(solid(giant.x+c*.9,giant.y+s*.9)||solid(giant.x+c*1.8,giant.y+s*1.8))continue;
      u150GiantDetour={x:giant.x+c*2.1,y:giant.y+s*2.1,t:1.0};
      break;
    }
  }
};

/* ---------- 50 x 50 arena layout ---------- */
const _u150SetRoomDims=setRoomDims;
setRoomDims=function(){
  _u150SetRoomDims();
  if(room===150){COLS=U150_COLS;ROWS=U150_ROWS;CY=U150_CY;UPPER_H=0;WALL_H=U150_WALL_H}
};
const _u150CarveShape=carveShape;
carveShape=function(){
  if(room!==150)return _u150CarveShape.apply(this,arguments);
  roomShape="I";branchSpots=[];
  entryY=clamp(entryY,6.5,ROWS-6.5);
  frontY=entryY;
  roomPath=[{x:-4,y:entryY},{x:COLS+4,y:entryY}];
  carveRect(1,COLS-2,1,ROWS-2);
  u150CarveMaze();
};

/* ---------- laser-tag style partition maze ----------
   Room 150 keeps a wide open cross through the middle (entry lane, exit lane,
   the giant's landing plaza and its patrol routes) and fills the four outer
   quadrants with freestanding cloth-partition panels like a laser tag arena. */
function u150MazeWall(x0,x1,y0,y1){
  const ax=Math.min(x0,x1),bx=Math.max(x0,x1),ay=Math.min(y0,y1),by=Math.max(y0,y1);
  for(let y=ay;y<=by;y++)for(let x=ax;x<=bx;x++){
    if(x>1&&x<COLS-2&&y>1&&y<ROWS-2)map[y][x]="#";
  }
}
function u150CarveMaze(){
  const v=(x,y0,y1)=>u150MazeWall(x,x,y0,y1);
  const h=(y,x0,x1)=>u150MazeWall(x0,x1,y,y);
  // Quadrant 1 (top-left). Local origin 4,4.
  v(6,4,14); v(12,8,20); v(18,4,12); v(20,15,21);
  h(6,4,10); h(12,13,20); h(18,4,10); h(20,13,20);
  h(15,4,10); v(16,14,21);
  // Quadrant 2 (top-right). Local origin 29,4.
  v(31,4,14); v(37,8,20); v(43,4,12); v(45,15,21);
  h(6,29,35); h(12,38,45); h(18,29,35); h(20,38,45);
  h(15,38,45); v(35,14,21);
  // Quadrant 3 (bottom-left). Local origin 4,30.
  v(6,30,40); v(12,34,46); v(18,30,38); v(20,41,47);
  h(32,4,10); h(38,13,20); h(44,4,10); h(46,13,20);
  h(35,4,10); v(16,30,37);
  // Quadrant 4 (bottom-right). Local origin 29,30.
  v(31,30,40); v(37,34,46); v(43,30,38); v(45,41,47);
  h(32,29,35); h(38,38,45); h(44,29,35); h(46,38,45);
  h(35,38,45); v(35,30,37);
}

/* Panels are built in 07-roomgen's wall pass; these jagged rock slabs keep
   the partition maze reading as part of the cave instead of a neon arena. */
function u150CaveCell(x,y,cx,cz){
  const mat=((x*3+y*5)%7<3)?M.wall:M.dark;
  const other=mat===M.wall?M.dark:M.wall;
  // Solid slab matching the collision cell, with a broken rocky crown so it
  // blends into the cave walls instead of looking like a flat panel.
  const H=2.7+((x*13+y*7)%6)*.13;
  const slab=new THREE.Mesh(boxG,mat);
  slab.position.set(cx,H/2,cz);
  slab.scale.set(.98,H,.98);
  slab.rotation.y=((x*7+y*11)%5-2)*.05;
  world.add(slab);
  // Chunky boulder crown, offset and scaled differently on every cell.
  const rx=Math.sin(x*2.1+y*1.3),rz=Math.cos(x*1.7+y*2.3);
  const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(.52+((x*5+y*3)%4)*.08,0),((x+y)%2)?mat:other);
  rock.position.set(cx+rx*.2,H-.12+((x*3+y)%4)*.1,cz+rz*.2);
  rock.scale.set(1.05+((x*11+y*5)%4)*.2,.85+((x*7+y*13)%4)*.28,1.05+((x*5+y*9)%4)*.22);
  rock.rotation.set((x+y)*1.7,(y*2-x)*1.3,(x*3-y)*.9);
  world.add(rock);
  // Side shard bulging into the corridor.
  if((x*19+y*7)%4<2){
    const side=new THREE.Mesh(new THREE.DodecahedronGeometry(.34+((x+y*3)%3)*.08,0),other);
    side.position.set(cx+rx*.42,H*.45+((x*5+y)%4)*.22,cz+rz*.42);
    side.rotation.set(x*2.1,y*1.7,x*3.3);
    world.add(side);
  }
  // Frequent upward spikes / crooked shards.
  if((x*17+y*29)%5<3){
    const sp=new THREE.Mesh(new THREE.ConeGeometry(.18+((x*3+y*5)%4)*.06,1.0+((x*7+y)%4)*.3,5),other);
    sp.position.set(cx+Math.sin(y*3.3+x*1.9)*.3,H+.18,cz+Math.cos(x*2.7+y*1.1)*.3);
    sp.rotation.set(Math.sin(x+y)*.4,0,Math.cos(x*2+y)*.4);
    world.add(sp);
  }
  if((x*23+y*31)%7<2){
    const rub=new THREE.Mesh(new THREE.DodecahedronGeometry(.17+((x+y*2)%3)*.06,0),other);
    rub.position.set(cx+Math.sin(x*4.7+y*2.1)*.4,.12,cz+Math.cos(x*1.3+y*3.9)*.4);
    rub.scale.y=.5+((x*7+y*3)%3)*.25;
    rub.rotation.set(x*1.1,y*2.3,x*3.1);
    world.add(rub);
  }
}

const _u150RenderCurrent=renderCurrent;
renderCurrent=function(){
  if(room===150){
    roomDoors.length=0;
    // The arena is a maze fight, not a loot room: drop the big furniture and
    // anything generated inside a partition so the cave walls read clearly.
    const furniture={drawer:1,wardrobe:1,bookshelf:1,libraryNote:1,libraryBook:1};
    items=items.filter(o=>!solid(o.x,o.y)&&!furniture[o.type]);
    lights=lights.filter(l=>!solid(l.x,l.y));
    if(!lights.some(l=>l.u150)){
      for(let x=6;x<=COLS-5;x+=9)for(let y=6;y<=ROWS-5;y+=9){
        if(solid(x+.5,y+.5))continue;
        lights.push({x:x+.5,y:y+.5,level:0,u150:true});
      }
    }
  }
  return _u150RenderCurrent.apply(this,arguments);
};

/* ---------- cutscene ---------- */
function u150StartIntro(){
  u150Seen=true;u150T=0;u150Phase="rumble";u150FallY=U150_FALL_Y;u150Hushed=false;u150Impacted=false;u150DustAcc=0;
  if(!u150Code){u150Code=String(irand(100,999));u150DoorOpen=false}
  intro.on=true;intro.onScene=true;intro.kind="under150";intro.t=0;
  started=true;paused=false;menuOn=false;dead=false;
  crouching=false;moving=false;stepSnd(false);
  crats=[];
  rush={state:"done",t:1e9,x:-3};
  amb={state:"done",t:1e9,x:-3,dir:1,passes:0,total:0};
  player.x=2.5;player.y=CY+.5;player.yaw=0;player.pitch=0;player.level=0;player.floorH=0;
  u150GiantBanished=false;giant.banishing=false;giant.sink=0;
  giant.panicT=0;giant.panicGrace=0;
  giant.active=true;giant.mode="cutscene";giant.x=U150_FALL_X;giant.y=CY+.5;giant.dx=-1;giant.dy=0;
  giant.target=null;giant.waypoints=[];giant.waypoint=0;giant.heardT=0;giant.grace=0;
  ensureGiantView().visible=false;
  under150DustLevel=0;under150ShakeLevel=0;
  u150RumblePlay(3.6);
  for(const id of ["stats","slotbar","msg","hint"]){const el=$(id);if(el)el.style.display="none"}
  const el=$("intro");if(el){el.style.display="block";el.style.transform=""}
  roomCache.set(room,snapshotRoom());
}
function u150IntroTick(dt){
  u150T+=dt;intro.t=u150T;
  const t=u150T;
  const dustPuff=(rate,cx,cz,spread)=>{
    u150DustAcc+=dt*rate;
    const n=Math.min(20,Math.floor(u150DustAcc));
    u150DustAcc-=n;
    if(n>0)underDustSpawn(n,cx,cz,spread);
  };
  if(t<3.4){
    u150Phase="rumble";
    under150DustLevel=Math.min(1,t/2.0);
    under150ShakeLevel=Math.min(1,t/2.6);
    dustPuff(190,player.x+8,player.y,8);
  }else if(t<5.1){
    u150Phase="hush";
    if(!u150Hushed){u150Hushed=true;u150RumbleStop()}
    under150DustLevel=Math.max(0,.4*(1-(t-3.4)/1.7));
    under150ShakeLevel=0;
    dustPuff(26,player.x+8,player.y,9);
  }else if(t<6.4){
    u150Phase="fall";
    const k=clamp((t-5.1)/1.1,0,1);
    u150FallY=U150_FALL_Y*(1-k*k);
    under150ShakeLevel=.35+.65*k;
    under150DustLevel=Math.min(1,.3+.7*k);
    dustPuff(90,U150_FALL_X,CY+.5,6);
  }else if(t<8.2){
    if(!u150Impacted){
      u150Impacted=true;u150FallY=0;
      try{boom()}catch(e){}
      under150ShakeLevel=1;under150DustLevel=1;
      try{underDustBurst(giant.x,giant.y,150,5.5,.1,true)}catch(e){}
      for(let i=0;i<18;i++)try{fxAdd(giant.x+rand(-3.2,3.2),giant.y+rand(-3.2,3.2),rand(.4,1.3))}catch(e){}
    }
    u150Phase="settle";
    under150DustLevel=Math.max(0,under150DustLevel-dt*1.15);
    under150ShakeLevel=Math.max(0,under150ShakeLevel-dt*2.2);
  }else{
    u150Phase="reveal";
    under150DustLevel=Math.max(0,under150DustLevel-dt*1.4);
    under150ShakeLevel=0;
    if(t>=12.0)u150EndIntro();
  }
}
function under150IntroCamera(){
  const t=u150T,eye=1.62+player.floorH;
  if(t>=8.2){
    // Extended ending: swing around behind it and frame the note on its back.
    const k=clamp((t-8.2)/1.7,0,1),e=k*k*(3-2*k);
    const dist=5.6-2.0*e;
    camera.position.set(giant.x+dist,2.62-.06*e+Math.sin(clock*1.3)*.02,giant.y+Math.sin(clock*.9)*.05);
    camera.lookAt(giant.x+2.24,2.16+u150FallY*.5,giant.y);
    if(camera.fov!==68){camera.fov=68;camera.updateProjectionMatrix()}
    return;
  }
  const shk=t<3.4?(.02+.06*Math.min(1,t/2.6)):(t<5.1?0:(t<6.4?.05:.035));
  camera.position.set(player.x+rand(-shk,shk),eye+rand(-shk,shk),player.y+rand(-shk,shk));
  let pitch;
  if(t<3.4)pitch=.28+.67*Math.min(1,t/3.4);
  else if(t<5.1)pitch=.95;
  else pitch=Math.max(.02,.95-1.1*Math.min(1,(t-5.1)/1.1));
  camera.rotation.set(pitch,-Math.PI/2,0,"YXZ");
  if(camera.fov!==82){camera.fov=82;camera.updateProjectionMatrix()}
}
function u150DrawIntro(){
  const el=$("intro"),on=intro.on;
  if(!el)return;
  if(!on){
    el.style.display="none";el.style.transform="";el.style.background="";
    const sub=$("introSub");if(sub)sub.style.display="none";
    for(const id of ["stats","slotbar","hint"]){const e=$(id);if(e)e.style.display=""}
    return;
  }
  el.style.display="block";
  const t=u150T;
  const a=Math.min(clamp(t/.9,0,1),clamp((12.0-t)/.7,0,1));
  el.style.background="rgba(0,0,0,"+(1-a)*.92+")";
  const amp=t<3.4?8:t<6.4?5:t<8.2?2:0;
  el.style.transform="translate("+rand(-1,1)*amp+"px,"+rand(-1,1)*amp+"px)";
  let title,sub;
  if(t<3.4){title="ROOM 150";sub="THE WHOLE CAVE IS RUMBLING"}
  else if(t<5.1){title="...";sub="IT WENT QUIET"}
  else if(t<6.4){title="IT FALLS";sub="THE BLIND GIANT"}
  else if(t<8.2){title="RUN.";sub="IT HEARS EVERYTHING"}
  else{title="THE CODE";sub="STUCK TO ITS BACK — SNATCH IT"}
  const m=$("introMain"),s=$("introSub"),f=$("introFlash");
  if(m){m.textContent=title;m.style.opacity=a}
  if(s){s.textContent=sub;s.style.opacity=a;s.style.display="block"}
  if(f)f.style.opacity=0;
}
function u150EndIntro(){
  u150RumbleStop();
  intro.on=false;intro.onScene=false;intro.kind="";intro.t=0;
  under150DustLevel=0;under150ShakeLevel=0;
  const el=$("intro");if(el){el.style.display="none";el.style.transform="";el.style.background=""}
  for(const id of ["stats","slotbar","hint"]){const e=$(id);if(e)e.style.display=""}
  if(camera.fov!==74){camera.fov=74;camera.updateProjectionMatrix()}
  dead=false;crouching=true;moving=false;stepSnd(false);
  u150FallY=0;
  u150GiantBanished=false;giant.banishing=false;giant.sink=0;
  giant.panicT=0;giant.panicGrace=0;
  giant.active=true;giant.mode="patrol";giant.x=U150_FALL_X;giant.y=CY+.5;giant.dx=-1;giant.dy=0;
  giant.target=null;giant.waypoints=[];giant.waypoint=0;giant.repathT=0;giant.heardT=0;giant.grace=4;
  ensureGiantView().visible=true;libGiantGlow(false);
  rush={state:"done",t:1e9,x:-3};amb={state:"done",t:1e9,x:-3,dir:1,passes:0,total:0};
  crats=[];whoopStop();ambStop();
  roomCache.set(room,snapshotRoom());hud();
  say("The blind giant rises. It hears everything — keep your distance.",5);
}

/* ---------- giant rendering + AI (room 150 only) ---------- */
function u150Sync(dt){
  if(room!==150){if(giant.view)giant.view.visible=false;return}
  if(!giant.active){if(giant.view)giant.view.visible=false;return}
  const g=ensureGiantView();
  const panel=u150CodePanel(g);
  if(panel.userData.note&&!u150CodeTaken&&clock-(u150ScrambleT||0)>.7){
    u150ScrambleT=clock;
    panel.userData.note.material.map=u150NoteTexture(true);
    panel.userData.note.material.needsUpdate=true;
  }
  panel.visible=!u150CodeTaken;
  if(panel.visible)panel.scale.setScalar(1+Math.sin(clock*4)*.05);
  const cine=!!(intro.on&&intro.kind==="under150");
  const show=!cine||u150Phase==="fall"||u150Phase==="settle"||u150Phase==="reveal";
  g.visible=show;
  if(!show)return;
  g.position.set(giant.x,u150FallY||0,giant.y);
  // It is blind: it faces where it is walking, never the player.
  const dirX=giant.dx||0,dirY=giant.dy||0;
  const want=(dirX||dirY)?Math.atan2(-dirY,dirX):g.rotation.y;
  if(cine)g.rotation.y=want;
  else{
    let diff=want-g.rotation.y;
    while(diff>Math.PI)diff-=Math.PI*2;
    while(diff<-Math.PI)diff+=Math.PI*2;
    g.rotation.y+=diff*Math.min(1,dt*5);
  }
  const rage=cine?Math.sin(clock*13)*.07:((giant.mode==="chase"||giant.mode==="panic")?Math.sin(clock*(giant.mode==="panic"?14:9))*.055:0);
  g.scale.setScalar(1.8*(1+rage+.02*Math.sin(clock*4)));
  libGiantGlow(cine||giant.mode==="chase"||giant.mode==="panic");
}
function u150PickPanicDirection(){
  // A frightened random lunge: mostly away from the player so the first
  // contact (the failed crucifix attempt) does not immediately trample them.
  const away=Math.atan2(giant.y-player.y,giant.x-player.x);
  const a=away+rand(-1.35,1.35);
  const reach=rand(16,30);
  giant.dx=Math.cos(a);giant.dy=Math.sin(a);
  giant.target={x:clamp(giant.x+Math.cos(a)*reach,2,COLS-2),y:clamp(giant.y+Math.sin(a)*reach,2,ROWS-2)};
  giant.waypoints=[];giant.repathT=0;
}
function u150GiantPanic(){
  if(room!==150||!giant.active||u150GiantBanished)return false;
  u150RumbleStop();
  giant.banishing=false;giant.sink=0;
  giant.mode="panic";
  giant.panicT=rand(6.5,9);
  giant.panicGrace=rand(0.5,1.5);
  giant.heardT=0;giant.repathT=0;giant.waypoints=[];
  u150PickPanicDirection();
  say("The blind giant cannot be crucified! Terrified of being dead, it panics and charges off in a random direction!",5.5);
  try{fxAdd(giant.x,giant.y,1.1,0)}catch(e){}
  try{hud()}catch(e){}
  try{window.Achievements&&window.Achievements.unlock&&window.Achievements.unlock('blindgiant_crucify')}catch(e){}
  return true;
}
function u150PanicActive(){
  return !!(giant&&(giant.panicT||0)>0);
}
function u150UpdateGiant(dt){
  if(room!==150||!giant.active||u150GiantBanished||dead||intro.on||menuOn||paused||replay||freeCam)return;
  giant.age+=dt;
  giant.grace=Math.max(0,(giant.grace||0)-dt);
  const px=player.x,py=player.y;
  const dist=Math.hypot(px-giant.x,py-giant.y);
  const noise=!!moving&&!hidden;
  const sprinting=!!(keys&&keys.shift)&&!crouching;
  // It lumbers a little slower the closer it gets.
  const spdMul=clamp(.68+.32*Math.min(1,dist/U150_FAR),.68,1);

  if((giant.panicT||0)>0){
    // Scared of being dead: the failed crucifixion attempt makes the giant
    // bolt in a random direction; it ignores everything until it calms down.
    giant.mode="panic";
    giant.panicT=Math.max(0,(giant.panicT||0)-dt);
    giant.panicGrace=Math.max(0,(giant.panicGrace||0)-dt);
    if(!giant.target||Math.hypot(giant.target.x-giant.x,giant.target.y-giant.y)<1.0){
      if(giant.panicT>0.35)u150PickPanicDirection();
    }
    if(giant.target)moveGiant(giant.target.x,giant.target.y,8.2*Math.max(.85,spdMul),dt);
    if(giant.panicT<=0){
      giant.mode="patrol";giant.target=null;giant.waypoints=[];giant.repathT=0;giant.heardT=0;
      giant.grace=Math.max(giant.grace||0,1.2);
    }
  }else{
    // Hearing:
    //  - crouching: silent at any distance
    //  - standing close: heard even while still
    //  - standing mid: heard while moving (sprinting reaches a little farther)
    //  - far or behind it: silent
    const f=u150Facing();
    const behind=!!(f&&((px-giant.x)*f.x+(py-giant.y)*f.y)<0);
    const _gh=(window.TNEMods&&TNEMods.get().giantHear)||0;
    const _hrMul=_gh>0?1.8:1;
    const _near=U150_NEAR*_hrMul,_far=U150_FAR*_hrMul,_extra=U150_HEAR_EXTRA*_hrMul;
    let heard=false;
    if(_gh<0)heard=false;
    else if(crouching)heard=_gh>0&&!behind&&dist<=_near*.45;
    else if(behind)heard=_gh>0&&dist<=_near;
    else if(dist<=_near)heard=true;
    else if(dist<=_far)heard=noise;
    if(!heard&&_gh>=0&&!behind&&!crouching&&dist<=_far+_extra&&noise&&sprinting)heard=true;

    const was=giant.mode;
    if(giant.grace>0){giant.mode="patrol";giant.target=null;giant.heardT=0}
    else if(heard){giant.mode="chase";giant.target={x:px,y:py};giant.heardT=6.5;giant.repathT=0}
    else if(giant.mode==="chase"){
      if(_gh>=0&&((!behind&&noise&&!crouching)||(_gh>0&&!behind&&noise&&crouching&&dist<=_near*.45)||(_gh>0&&behind&&noise&&!crouching&&dist<=_near))){giant.target={x:px,y:py};giant.heardT=6.5}
      else giant.heardT-=dt;
      if(giant.heardT<=0){giant.mode="patrol";giant.target=null;giant.waypoints=[];giant.repathT=0}
    }
    if(giant.grace<=0&&was!=="chase"&&giant.mode==="chase")say("IT HEARD YOU.",2);

    if(giant.mode==="chase"&&giant.target){
      const d=Math.hypot(giant.target.x-giant.x,giant.target.y-giant.y);
      if(d<.8&&!heard)giant.target={x:clamp(px+rand(-6,6),2,COLS-2),y:clamp(py+rand(-6,6),2,ROWS-2)};
      moveGiant(giant.target.x,giant.target.y,5.6*spdMul,dt);
    }else{
      giant.repathT-=dt;
      if(!giant.waypoints.length||giant.repathT<=0)u150BuildWaypoints();
      const wp=giant.waypoints[giant.waypoint%giant.waypoints.length];
      moveGiant(wp.x,wp.y,2.3*spdMul,dt);
      if(Math.hypot(wp.x-giant.x,wp.y-giant.y)<.8){
        giant.waypoint++;
        if(giant.waypoint>=giant.waypoints.length)giant.waypoints=[];
      }
    }
  }

  const touch=Math.hypot(px-giant.x,py-giant.y)<1.2;
  if(touch&&giant.grace<=0){
    if(u150PanicActive()){
      // During the panic the giant bolts away; it only kills if the player
      // still touches it once the panic grace has run out.
      if((giant.panicGrace||0)<=0)die("blindgiant");
    }else if(typeof heldCrossReady==="function"&&heldCrossReady()&&typeof consumeHeldCross==="function"&&consumeHeldCross()){
      u150GiantPanic();
    }else die("blindgiant");
  }
}

/* ---------- the code on the giant's back ---------- */
const U150_LEVELS=[{ms:3400,width:10,time:9000},{ms:2400,width:8,time:7000},{ms:1700,width:6,time:5500}];
const u150CodeGame={on:false,level:1,locked:false,prevPaused:false,timeout:0,closeTO:0};
let u150UI=null;

function u150Facing(){
  const fx=giant.dx||0,fy=giant.dy||0,l=Math.hypot(fx,fy);
  return l>1e-4?{x:fx/l,y:fy/l}:null;
}
// Crouch-walking speeds up a little the closer you sneak to it.
function crouchSpeedMul(){
  if(room!==150||!giant.active)return .48;
  const d=Math.hypot(player.x-giant.x,player.y-giant.y);
  const k=clamp(1-d/13,0,1);
  return .48+.32*k;
}
function u150BehindMe(maxDist){
  if(room!==150||!giant.active)return false;
  const dx=player.x-giant.x,dy=player.y-giant.y;
  if(Math.hypot(dx,dy)>maxDist)return false;
  const f=u150Facing();
  return !!f&&(dx*f.x+dy*f.y)<0;
}
function u150FrontDoor(){return mainDoors.find(d=>d.front)||null}
function u150NoteTexture(scramble){
  if(u150NoteTex&&!scramble)return u150NoteTex;
  if(u150NoteTex){try{u150NoteTex.dispose()}catch(e){}}
  const c=document.createElement('canvas');c.width=256;c.height=320;
  const x=c.getContext('2d');
  x.fillStyle='#07161a';x.fillRect(0,0,256,320);
  x.strokeStyle='#6ff2ff';x.lineWidth=6;x.strokeRect(9,9,238,302);
  x.fillStyle='#8fe9f5';x.textAlign='center';
  x.font='bold 24px monospace';x.fillText('THE CODE',128,56);
  // Never show the real digits on the note: scrambled, sliced glyphs only.
  let smear=String(irand(100,999));
  if(smear===u150Code)smear=String(irand(100,999));
  const tmp=document.createElement('canvas');tmp.width=256;tmp.height=320;
  const t=tmp.getContext('2d');
  t.font='bold 62px monospace';t.textAlign='center';t.fillStyle='#d8feff';
  for(let i=0;i<3;i++){
    t.save();
    t.translate(64+i*64+rand(-12,12),178+rand(-20,20));
    t.rotate(rand(-.2,.2));
    t.scale(rand(.75,1.25),rand(.8,1.3));
    t.fillText(smear[i],0,0);
    t.restore();
  }
  for(let i=0;i<2;i++){
    t.save();
    t.globalAlpha=.35;
    t.translate(128+rand(-40,40),178+rand(-24,24));
    t.rotate(rand(-.3,.3));
    t.fillText(smear[i===0?2:1],0,0);
    t.restore();
  }
  x.save();
  x.beginPath();x.rect(18,116,220,124);x.clip();
  if('filter' in x)x.filter='blur(2.5px)';
  for(let yy=118;yy<238;yy+=4){
    x.globalAlpha=.3+Math.random()*.3;
    x.drawImage(tmp,0,yy,256,4,rand(-26,26),yy,256,4);
  }
  if('filter' in x)x.filter='none';
  x.globalAlpha=.55;x.fillStyle='#07161a';
  for(let i=0;i<16;i++)x.fillRect(22+rand(0,184),122+rand(0,110),rand(10,64),rand(1,2));
  x.restore();
  x.globalAlpha=1;
  x.fillStyle='#8fe9f5';x.font='bold 20px monospace';
  x.fillText('SNATCH IT',128,262);
  u150NoteTex=new THREE.CanvasTexture(c);
  u150NoteTexCode=u150Code;
  return u150NoteTex;
}
function u150CodePanel(g){
  let grp=g.userData.u150Code;
  if(grp)return grp;
  grp=new THREE.Group();
  const plate=new THREE.Mesh(new THREE.BoxGeometry(.05,.54,.42),new THREE.MeshBasicMaterial({color:0x0a1b20,fog:false}));
  plate.position.set(-1.24,1.24,0);grp.add(plate);
  const note=new THREE.Mesh(new THREE.PlaneGeometry(.46,.54),new THREE.MeshBasicMaterial({map:u150NoteTexture(),fog:false}));
  note.position.set(-1.272,1.24,0);
  note.rotation.y=-Math.PI/2;
  grp.add(note);
  grp.userData.note=note;
  const light=new THREE.PointLight(0x6ff2ff,.7,3.0);
  light.position.set(-1.6,1.24,0);grp.add(light);
  grp.visible=false;g.add(grp);g.userData.u150Code=grp;
  return grp;
}
function u150BuildUI(){
  if(u150UI)return u150UI;
  const root=document.createElement('div');
  root.style.cssText='position:fixed;inset:0;z-index:80;display:none;background:rgba(2,6,10,.6);cursor:crosshair;user-select:none;';
  root.innerHTML=
    '<style>'+
    '@keyframes u150sweep{from{left:1.5%}to{left:94.5%}}'+
    '@keyframes u150timer{from{width:100%}to{width:0%}}'+
    '</style>'+
    '<div style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(620px,88vw);padding:20px 24px 16px;border:1px solid #2b3a42;border-radius:12px;background:rgba(8,12,16,.94);box-shadow:0 0 50px rgba(0,0,0,.65);text-align:center;font-family:system-ui,sans-serif">'+
      '<div style="font-size:13px;font-weight:700;letter-spacing:3px;color:#7ff3ff">SNATCH THE CODE</div>'+
      '<div data-lvl style="font-size:28px;font-weight:700;color:#e9eef2;margin-top:2px">LEVEL 1 / 3</div>'+
      '<div style="font-size:12px;color:#9fb0b8;margin-top:5px">Click when the slider is over the bracket</div>'+
      '<div data-bar style="position:relative;height:34px;margin:16px 0 9px;border:1px solid #33505a;border-radius:8px;background:#0a1114;overflow:hidden">'+
        '<div data-target style="position:absolute;top:0;bottom:0;background:rgba(111,242,255,.22);border-left:1px solid #6ff2ff;border-right:1px solid #6ff2ff"></div>'+
        '<div data-slider style="position:absolute;top:-4px;bottom:-4px;width:6px;margin-left:-3px;border-radius:2px;background:#fff;box-shadow:0 0 12px #bff7ff,0 0 4px #fff"></div>'+
      '</div>'+
      '<div style="height:4px;border-radius:2px;background:#24343b;overflow:hidden"><div data-timerfill style="height:100%;width:100%;background:#6ff2ff"></div></div>'+
      '<div data-fb style="height:20px;margin-top:7px;font-size:13px;font-weight:700;letter-spacing:2px;color:#7ff3ff"></div>'+
    '</div>';
  document.body.appendChild(root);
  const ui={
    root,
    level:root.querySelector('[data-lvl]'),
    bar:root.querySelector('[data-bar]'),
    target:root.querySelector('[data-target]'),
    slider:root.querySelector('[data-slider]'),
    timerfill:root.querySelector('[data-timerfill]'),
    fb:root.querySelector('[data-fb]')
  };
  root.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    e.preventDefault();
    u150SnatchClick();
  });
  u150UI=ui;
  return ui;
}
function u150StartLevel(lv){
  const ui=u150UI,cfg=U150_LEVELS[lv-1];
  u150CodeGame.level=lv;u150CodeGame.locked=false;
  ui.level.textContent='LEVEL '+lv+' / 3';
  ui.fb.textContent='';ui.fb.style.color='#7ff3ff';
  const w=cfg.width,left=5+Math.random()*(90-w);
  ui.target.style.left=left+'%';ui.target.style.width=w+'%';
  const sl=ui.slider;
  sl.style.animation='none';void sl.offsetWidth;
  sl.style.left='1.5%';
  sl.style.animation='u150sweep '+cfg.ms+'ms linear infinite alternate';
  const tf=ui.timerfill;
  tf.style.animation='none';void tf.offsetWidth;
  tf.style.animation='u150timer '+cfg.time+'ms linear forwards';
  clearTimeout(u150CodeGame.timeout);
  u150CodeGame.timeout=setTimeout(()=>{if(u150CodeGame.on&&!u150CodeGame.locked)u150SnatchFail('TOO SLOW')},cfg.time+40);
}
function u150SnatchClick(){
  if(!u150CodeGame.on||u150CodeGame.locked)return;
  const ui=u150UI;if(!ui)return;
  const s=ui.slider.getBoundingClientRect(),t=ui.target.getBoundingClientRect();
  const cx=(s.left+s.right)/2;
  // A near miss still counts: forgive a small gap either side of the bracket.
  const barW=ui.bar.getBoundingClientRect().width;
  const tol=Math.max(10,barW*.03);
  if(cx<t.left-tol||cx>t.right+tol){u150SnatchFail('MISSED');return}
  const grazed=cx<t.left||cx>t.right;
  u150CodeGame.locked=true;clearTimeout(u150CodeGame.timeout);
  if(u150CodeGame.level<3){
    ui.fb.style.color='#8affc1';ui.fb.textContent=(grazed?'CLOSE ENOUGH':'GOT IT')+' — LEVEL '+(u150CodeGame.level+1);
    u150CodeGame.closeTO=setTimeout(()=>u150StartLevel(u150CodeGame.level+1),420);
  }else{
    u150CodeTaken=true;
    ui.fb.style.color='#8affc1';ui.fb.textContent=(grazed?'CLOSE ENOUGH — ':'')+'NOTE TAKEN';
    u150CodeGame.closeTO=setTimeout(()=>{
      u150SnatchClose(true);
      u150ApplyCodeState();
      say('You memorise the code: '+u150Code.split('').join(' ')+'. Enter it at the door.',6);
    },700);
  }
}
function u150SnatchFail(reason){
  if(!u150CodeGame.on||u150CodeGame.locked)return;
  u150CodeGame.locked=true;clearTimeout(u150CodeGame.timeout);
  const ui=u150UI;
  ui.fb.style.color='#ff8a7a';
  ui.fb.textContent=(reason||'MISSED')+' — IT FELT YOU';
  ui.slider.style.animationPlayState='paused';
  clearTimeout(u150CodeGame.closeTO);
  u150CodeGame.closeTO=setTimeout(()=>{
    u150SnatchClose(true);
    u150AlertGiant();
  },850);
}
function u150AlertGiant(){
  if(room!==150||!giant.active||u150GiantBanished||u150CodeTaken)return;
  if((giant.panicT||0)>0)return;
  const dx=player.x-giant.x,dy=player.y-giant.y,l=Math.hypot(dx,dy)||1;
  giant.dx=dx/l;giant.dy=dy/l;
  giant.mode='chase';giant.target={x:player.x,y:player.y};
  giant.heardT=6.5;giant.grace=0;giant.waypoints=[];giant.repathT=0;
  say('IT FELT YOUR HAND.',2.6);
}
function u150SnatchOpen(){
  if(u150CodeGame.on||u150CodeTaken)return;
  if(room!==150||!giant.active||dead||intro.on)return;
  const ui=u150BuildUI();
  u150CodeGame.on=true;
  u150CodeGame.prevPaused=paused;
  paused=true;
  for(const k in keys)keys[k]=false;
  stepSnd(false);moving=false;crouching=true;
  ui.root.style.display='block';
  if(isLocked()&&document.exitPointerLock)document.exitPointerLock();
  if($('hint'))$('hint').textContent='CLICK when the slider is in the bracket';
  u150StartLevel(1);
}
function u150SnatchClose(relock){
  if(!u150CodeGame.on)return;
  u150CodeGame.on=false;u150CodeGame.locked=false;
  clearTimeout(u150CodeGame.timeout);clearTimeout(u150CodeGame.closeTO);
  if(u150UI){
    u150UI.root.style.display='none';
    u150UI.slider.style.animation='none';
    u150UI.slider.style.animationPlayState='running';
    u150UI.timerfill.style.animation='none';
  }
  paused=u150CodeGame.prevPaused;
  if($('hint'))$('hint').textContent='click — flashlight + lock • esc — menu';
  if(relock&&started&&!dead&&!menuOn&&!intro.on)requestLock();
}
function u150ApplyCodeState(){
  if(room!==150)return;
  for(const d of mainDoors){if(d.front){d.sealed=!u150DoorOpen;if(d.lock)d.lock.visible=false}}
  hud();
}
function u150Prompt(){
  if(room!==150||intro.on||dead||u150CodeGame.on||u150LockOpen||!started)return;
  const msg=$('msg');if(!msg)return;
  if(!u150CodeTaken&&u150BehindMe(2.8)){
    msg.style.display='block';
    msg.textContent='E — Snatch the note from its back';
    return;
  }
  const d=u150FrontDoor();
  if(d&&Math.hypot(d.x-player.x,d.y-player.y)<3.2){
    msg.style.display='block';
    msg.textContent=!u150CodeTaken?"E — Sealed. The code is on a note on its back.":(u150DoorOpen?"E — The door is open.":"E — Enter the note code");
  }
}

/* ---------- door keypad (the note's code) ---------- */
let u150LockOpen=false,u150Attempt="",u150LockPrevPaused=false;
function u150RenderLock(){
  const el=$("u150CodeShow");if(!el)return;
  el.textContent=[0,1,2].map(i=>u150Attempt[i]||"_").join(" ");
}
function u150OpenDoorLock(){
  if(u150LockOpen||u150DoorOpen||!u150CodeTaken||dead||!started||intro.on)return;
  u150LockOpen=true;u150LockPrevPaused=paused;paused=true;u150Attempt="";
  for(const k in keys)keys[k]=false;
  stepSnd(false);moving=false;
  const info=$("u150LockInfo");
  if(info)info.textContent="You remember the code: "+u150Code.split("").join(" ")+". Enter it in order.";
  const msg=$("u150LockMsg");if(msg)msg.textContent="";
  u150RenderLock();
  const ov=$("u150LockOv");if(ov)ov.style.display="flex";
  if(isLocked()&&document.exitPointerLock)document.exitPointerLock();
}
function u150CloseDoorLock(quiet=false){
  if(!u150LockOpen)return;
  u150LockOpen=false;u150Attempt="";
  const ov=$("u150LockOv");if(ov)ov.style.display="none";
  paused=u150LockPrevPaused;
  if(!quiet&&started&&!dead&&!menuOn&&!intro.on)requestLock();
}
function u150SubmitDoorCode(){
  if(!u150LockOpen)return;
  const msg=$("u150LockMsg");
  if(u150Attempt.length<3){if(msg)msg.textContent="Enter three digits.";return}
  if(u150Attempt!==u150Code){
    if(msg)msg.textContent="Wrong code. Check the note.";
    u150Attempt="";u150RenderLock();try{clickSnd(false)}catch(e){}
    return;
  }
  u150DoorOpen=true;
  u150ApplyCodeState();
  u150CloseDoorLock(true);
  roomCache.set(room,snapshotRoom());
  exitMsgT=0;
  say("The door grinds open.",3);
  try{ window.Achievements&&window.Achievements.unlock&&window.Achievements.unlock('horrid_cave'); }catch(e){}
}

/* ---------- hooks ---------- */
function u150OnEnter(){
  if(room!==150)return;
  u150SetupRoom();
  if(!u150Seen)u150StartIntro();else u150SpawnGiant();
}

const _u150Generate=generate;
generate=function(entry){
  if(room===150){
    _u150Generate(U150_CY+.5);
    u150SetupRoom();
    return;
  }
  _u150Generate(entry);
};

/* Room 200 is the final room: never precache or generate anything past it. */
const _u150PrecacheNext=precacheNext;
precacheNext=function(){
  if(room>=200)return;
  return _u150PrecacheNext.apply(this,arguments);
};

/* The last door reads END instead of 201. */
const _u150DrawLabel=drawLabel;
drawLabel=function(){
  if(room===200){paintLabel(labelTex,"END",locked,keyCount,keysNeed);return}
  return _u150DrawLabel.apply(this,arguments);
};

function isStairwellGameRoom(n){
  if(typeof n!=='number')return false;
  if(typeof stairChapter==='function' && stairChapter(n))return true;
  if(typeof window!=='undefined'){
    if(window.UnderStairwell && n>=window.UnderStairwell.first && n<=window.UnderStairwell.top)return true;
    if(window.StairsChapter && n>=window.StairsChapter.first && n<=window.StairsChapter.last)return true;
  }
  return false;
}
const _u150EnterRoom=enterRoom;

enterRoom=function(n,fromBack){
  const fromRoom=room;
  // Anything past Room 200 finishes The Underneath — unless this is a
  // stairwell (The Stairs / The Underneath's own stairwell rooms 185+).
  if(n>200 && !isStairwellGameRoom(n)){
    if(typeof startCaveEnding==='function'&&!caveEnding)startCaveEnding(false);
    return;
  }
  _u150EnterRoom(n,fromBack);
  for(const k of [...roomCache.keys()])if(k>200)roomCache.delete(k);
  if(fromRoom===150&&n!==150&&!dead){
    try{window.Achievements&&window.Achievements.unlock&&window.Achievements.unlock('blindgiant_survive')}catch(e){}
  }
  if(room===150)u150OnEnter();
};

const _u150Schedule=scheduleEncounters;
scheduleEncounters=function(){
  if(room===150){
    rush={state:"done",t:1e9,x:-3};
    amb={state:"done",t:1e9,x:-3,dir:1,passes:0,total:0};
    whoopStop();ambStop();return;
  }
  _u150Schedule();
};

const _u150Update=update;
update=function(dt){
  if(intro.on&&intro.kind==="under150"){u150IntroTick(dt);moving=false;stepSnd(false);return}
  _u150Update(dt);
  if(room===150){u150UpdateGiant(dt);u150Prompt()}
};

const _u150SyncLibrary=syncLibrary;
syncLibrary=function(dt){
  if(room===150){u150Sync(dt);return}
  _u150SyncLibrary(dt);
};

const _u150DrawIntro=drawIntro;
drawIntro=function(){
  if(intro.kind==="under150"){u150DrawIntro();return}
  _u150DrawIntro();
};

const _u150IntroEnd=introEnd;
introEnd=function(){
  if(intro.kind==="under150"){u150EndIntro();return}
  _u150IntroEnd();
};

const _u150ApplyState=applyState;
applyState=function(s){
  if(s&&typeof s.u150Taken==="boolean")u150CodeTaken=s.u150Taken;
  if(s&&typeof s.u150Digits==="string"&&/^[0-9]{3}$/.test(s.u150Digits))u150Code=s.u150Digits;
  if(s&&typeof s.u150Door==="boolean")u150DoorOpen=s.u150Door;
  if(u150CodeTaken||u150DoorOpen)u150Seen=true;
  _u150ApplyState(s);
  if(room===150){
    u150SetupRoom();
    if(!u150Seen&&!u150CodeTaken&&!u150DoorOpen)u150StartIntro();else u150SpawnGiant();
    u150ApplyCodeState();
  }
};

const _u150Restart=restart;
restart=function(){
  u150SnatchClose(false);
  u150CloseDoorLock(true);
  u150Seen=false;u150CodeTaken=false;u150Code="";u150DoorOpen=false;u150GiantBanished=false;u150RumbleStop();
  try{giant.banishing=false;giant.sink=0;giant.panicT=0}catch(e){}
  under150DustLevel=0;under150ShakeLevel=0;
  if(giant.view)giant.view.visible=false;
  return _u150Restart.apply(this,arguments);
};

const _u150Quit=quitToMenu;
quitToMenu=function(){
  u150SnatchClose(false);
  u150CloseDoorLock(true);
  u150RumbleStop();
  under150DustLevel=0;under150ShakeLevel=0;
  if(giant.view)giant.view.visible=false;
  return _u150Quit.apply(this,arguments);
};

/* ---------- code snatch hooks ---------- */
const _u150Interact=interact;
interact=function(){
  if(room===150&&started&&!dead&&!menuOn&&!intro.on){
    if(u150CodeGame.on||u150LockOpen)return;
    const d=u150FrontDoor();
    const atDoor=!!d&&Math.hypot(d.x-player.x,d.y-player.y)<3.2;
    if(!u150CodeTaken){
      if(u150BehindMe(2.9)){u150SnatchOpen();return}
      if(atDoor){say("It's sealed. The code is on a note stuck to its back.",2.8);return}
    }else if(!u150DoorOpen&&atDoor){
      u150OpenDoorLock();return;
    }
  }
  return _u150Interact.apply(this,arguments);
};
const _u150CanMove=canMove;
canMove=function(nx,ny){
  if(room===150&&!u150DoorOpen&&Math.abs(ny-frontY)<1.35&&nx>COLS-1.6)return false;
  return _u150CanMove.apply(this,arguments);
};
const _u150SnapshotRoom=snapshotRoom;
snapshotRoom=function(){
  const s=_u150SnapshotRoom.apply(this,arguments);
  if(room===150){s.u150Taken=u150CodeTaken;s.u150Digits=u150Code;s.u150Door=u150DoorOpen}
  return s;
};
const _u150RestoreRoom=restoreRoom;
restoreRoom=function(s){
  if(s&&typeof s.u150Taken==="boolean")u150CodeTaken=s.u150Taken;
  if(s&&typeof s.u150Digits==="string"&&/^[0-9]{3}$/.test(s.u150Digits))u150Code=s.u150Digits;
  if(s&&typeof s.u150Door==="boolean")u150DoorOpen=s.u150Door;
  return _u150RestoreRoom.apply(this,arguments);
};
const _u150Serialize=serializeState;
serializeState=function(){
  const s=_u150Serialize.apply(this,arguments);
  s.u150Taken=u150CodeTaken;s.u150Digits=u150Code;s.u150Door=u150DoorOpen;
  return s;
};
addEventListener('keydown',e=>{
  if(!u150CodeGame.on)return;
  e.preventDefault();e.stopPropagation();
  if(e.key==='Escape')u150SnatchFail('LET GO');
  else if(e.key===' '||e.key==='Enter')u150SnatchClick();
},true);

/* ---------- admin: jump straight into room 150 ---------- */
function u150AdminJump(){
  if(typeof started==="undefined")return;
  if(!started){try{restart()}catch(e){}}
  // Tear down anything currently holding the screen (library intro, death, menu, lock).
  u150SnatchClose(false);
  u150CloseDoorLock(true);
  try{if(typeof libLockOpen!=="undefined"&&libLockOpen)closeLibraryLock(true)}catch(e){}
  try{window.r3Cutscene=false}catch(e){}
  intro.on=false;intro.onScene=false;intro.kind="";intro.t=0;
  const el=$("intro");if(el){el.style.display="none";el.style.transform="";el.style.background=""}
  const de=$("dead");if(de)de.style.display="none";
  const mo=$("menuOv");if(mo)mo.style.display="none";
  for(const id of ["stats","slotbar","hint","msg"]){const e=$(id);if(e)e.style.display=""}
  try{if(typeof stopDeathGlyphs==="function")stopDeathGlyphs()}catch(e){}
  try{if(typeof libStopAllAudio==="function")libStopAllAudio()}catch(e){}
  try{if(typeof libIntroFovReset==="function")libIntroFovReset()}catch(e){}
  dead=false;paused=false;menuOn=false;hidden=null;
  minRoom=Math.min(minRoom||101,150);
  u150Seen=false;u150CodeTaken=false;u150Code="";u150DoorOpen=false;u150GiantBanished=false;
  u150RumbleStop();
  under150DustLevel=0;under150ShakeLevel=0;
  try{if(typeof resetGiant==="function")resetGiant()}catch(e){}
  try{giant.banishing=false;giant.sink=0;giant.panicT=0}catch(e){}
  roomCache.delete(150);
  if(room===150){
    generate();
    u150OnEnter();
    scheduleEncounters();
  }else{
    enterRoom(150,false);
  }
  requestLock();
}

/* ---------- door keypad input + HUD ---------- */
addEventListener('keydown',e=>{
  if(!u150LockOpen)return;
  e.preventDefault();e.stopPropagation();
  const msg=$("u150LockMsg");
  if(e.key==="Escape"){u150CloseDoorLock();return}
  if(e.key==="Enter"){u150SubmitDoorCode();return}
  if(e.key==="Backspace"){u150Attempt=u150Attempt.slice(0,-1);u150RenderLock();return}
  if(/^[0-9]$/.test(e.key)&&u150Attempt.length<3){
    u150Attempt+=e.key;
    if(msg)msg.textContent="";
    u150RenderLock();
    try{clickSnd(true)}catch(err){}
  }
},true);
const _u150Hud=hud;
hud=function(){
  _u150Hud.apply(this,arguments);
  if(room!==150||!u150CodeTaken)return;
  const st=$("stats");
  if(st&&st.textContent.indexOf("Code:")<0)st.textContent+="  |  Code: "+u150Code.split("").join(" ");
};
