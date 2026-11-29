/* The No Escape — Room 100 fuse digitizer on an in-world screen. */
let fuseOpen=false,fusePrevPaused=false,fuseRoom=0;
let fuseDone=0,fuseActive=-1,fuseEnding=false,fuseDrag=false,fuseOffX=0,fuseOffY=0;
let fuseFails=0,fuseStatusText="";
let fuseCodeStr="",fuseCodeMsg="";
let fuseArmed=[],fuseShape=null,fuseLockShape={},fuseCamSave=null,fuseCrouchSave=false;
let fuseScreenGroup=null,fuseScreenMesh=null,fuseScreenCursor={x:0,y:0,on:false},fuseZoom=null;
let fuseTimeLeft=90000,fuseTimerEnd=0,fuseTimerRunning=false,fuseTimerWarned=false,fuseLastShownSec=-1;
let fuseWarn=false,fuseWarnStart=0,fuseWarnKind="wall",fuseBlast=false,fuseBlastStart=0,fuseBlastKind="fuse";
let fuseMoveT=0,fuseMoveX=0,fuseMoveY=0,fusePhysLocks=[],fuseBlockGroup=null;

const FUSE_X0=40,FUSE_X1=430,FUSE_CY=125,FUSE_W=40,FUSE_H=14,FUSE_SAMPLES=12;
const FUSE_START={x:82,y:125};
const FUSE_BASE_SHAPE={fA:.019,pA:0,fB:.043,pB:1.1,fH:.036,pH:.4,ampA:19,ampB:6.5,lo:23,hi:29};
let fuse={...FUSE_START},fuseLockState={};

const FUSE_SCR_W=1024,FUSE_SCR_H=640;
const FUSE_PLANE_W=1.5,FUSE_PLANE_H=0.94;
const FUSE_SCR_POS={x:18.96,z:12.6},FUSE_CAM_MIN_DIST=0.5;
const FUSE_TX=96,FUSE_TY=244,FUSE_SCALE=1.35;
const FUSE_LOCK_X0=92,FUSE_LOCK_DX=118,FUSE_LOCK_Y0=126,FUSE_LOCK_DY=62,FUSE_LOCK_R=23;
const FUSE_BTN_CLOSE={x:770,y:520,w:220,h:40},FUSE_BTN_RESET={x:770,y:570,w:220,h:40};
const FUSE_HINT="DIGITIZER — cannot see inside locks • click red locks • drag fuse • ESC close • R reset";
const fuseLockRedMat=new THREE.MeshLambertMaterial({color:0xff3324,emissive:0x5a1008});
const fuseLockDarkMat=new THREE.MeshLambertMaterial({color:0x252d33});
const FUSE_PHYS_X=18.55,FUSE_PHYS_Z0=14.1,FUSE_PHYS_DZ=.52,FUSE_PHYS_Y0=.75,FUSE_PHYS_DY=.62;
const FUSE_ZOOM_MS=680,FUSE_TIMER_MS=90000,FUSE_WARN_MS=500,FUSE_BLAST_MS=800,FUSE_FAST_SPEED=2000;

const fuseScreenCanvas=document.createElement("canvas");
fuseScreenCanvas.width=FUSE_SCR_W;fuseScreenCanvas.height=FUSE_SCR_H;
const fuseBaseCanvas=document.createElement("canvas");
fuseBaseCanvas.width=FUSE_SCR_W;fuseBaseCanvas.height=FUSE_SCR_H;
const fusePixelCanvas=document.createElement("canvas");
fusePixelCanvas.width=768;fusePixelCanvas.height=480;
const fusePixelCtx=fusePixelCanvas.getContext("2d");
const fuseScreenTex=new THREE.CanvasTexture(fuseScreenCanvas);
fuseScreenTex.encoding=THREE.sRGBEncoding;
fuseScreenTex.minFilter=THREE.NearestFilter;
fuseScreenTex.magFilter=THREE.NearestFilter;
fuseScreenTex.generateMipmaps=false;
const fuseRaycaster=new THREE.Raycaster();

function fuseScreenY(){return UPPER_H+1.62}
function fuseCameraDistance(){const t=Math.tan(camera.fov*Math.PI/360),h=FUSE_PLANE_H/(2*t),wid=FUSE_PLANE_W/(2*t*Math.max(camera.aspect,.1));return Math.max(FUSE_CAM_MIN_DIST,h,wid)*1.05}
function fuseZoomTick(){
  if(!fuseZoom)return;
  const t=clamp((performance.now()-fuseZoom.start)/FUSE_ZOOM_MS,0,1);
  const e=t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
  const a=fuseZoom.from,b=fuseZoom.to;
  let dy=b.yaw-a.yaw;while(dy>Math.PI)dy-=Math.PI*2;while(dy<-Math.PI)dy+=Math.PI*2;
  player.x=a.x+(b.x-a.x)*e;player.y=a.y+(b.y-a.y)*e;
  player.floorH=a.floorH+(b.floorH-a.floorH)*e;
  player.yaw=a.yaw+dy*e;player.pitch=a.pitch+(b.pitch-a.pitch)*e;
  if(t>=1){
    for(const k in b)player[k]=b[k];
    fuseZoom=null;fuseScreenCursor.on=false;
    if(fuseOpen){
      fuseTimerResume();$("hint").textContent=FUSE_HINT;
    }
  }
}
function fuseTimerRemaining(){return fuseTimerRunning?Math.max(0,fuseTimerEnd-performance.now()):fuseTimeLeft}
function fuseTimerReset(){fuseTimeLeft=FUSE_TIMER_MS;fuseTimerEnd=0;fuseTimerRunning=false;fuseTimerWarned=false;fuseLastShownSec=-1}
function fuseTimerPause(){if(fuseTimerRunning){fuseTimeLeft=Math.max(0,fuseTimerEnd-performance.now());fuseTimerRunning=false}}
function fuseTimerResume(){if(fuseTimeLeft<=0)fuseTimeLeft=FUSE_TIMER_MS;fuseTimerEnd=performance.now()+fuseTimeLeft;fuseTimerRunning=true;fuseLastShownSec=-1}
function fuseTimerTick(){
  const r100sT=window.room100Puzzle&&room100Puzzle.state?room100Puzzle.state():null;
  if(!fuseOpen||fuseZoom||fuseEnding||dead||fuseWarn||fuseBlast||!fuseTimerRunning||(r100sT&&!r100sT.solved))return;
  const left=fuseTimerRemaining();fuseTimeLeft=left;
  if(left<=0){fuseOverheat();return}
  const sec=Math.ceil(left/1000);
  if(sec!==fuseLastShownSec){fuseLastShownSec=sec;fuseDraw()}
  if(left<=30000&&!fuseTimerWarned){fuseTimerWarned=true;fuseStatus("OVERHEAT WARNING — 30 seconds left!")}
}
function fuseTriggerFailure(kind){
  if(dead||caveEnding||fuseEnding||fuseWarn||fuseBlast)return;
  fuseTimerPause();fuseScreenCursor.on=false;
  if(kind==="wall"||kind==="fast"){
    fuseWarnKind=kind;fuseWarn=true;fuseWarnStart=performance.now();
    fuseStatus(kind==="fast"?"TOO FAST — GONNA EXPLODE":"WALL CONTACT — 3 FLASH WARNING");
  }else{
    fuseDrag=false;fuseStartBlast(kind);
  }
}
function fuseClearWarning(){
  if(!fuseWarn)return;
  const wasFast=fuseWarnKind==="fast";
  fuseWarn=false;fuseTimerResume();
  fuseStatus(wasFast?"Speed OK — warning cancelled. Keep going.":"Clear — wall warning cancelled. Keep going.");
}
function fuseWarnTick(){
  if(!fuseWarn)return;
  if(fuseWarnKind==="fast"&&fuseMoveT&&performance.now()-fuseMoveT>140){fuseClearWarning();return}
  const t=performance.now()-fuseWarnStart;
  if(t>=FUSE_WARN_MS){fuseWarn=false;fuseStartBlast(fuseWarnKind)}
  else fuseDraw();
}
function fuseStartBlast(kind){
  if(fuseBlast)return;
  fuseWarn=false;fuseDrag=false;fuseTimerPause();fuseScreenCursor.on=false;
  fuseBlast=true;fuseBlastKind=kind;fuseBlastStart=performance.now();
  if(typeof boom==="function")try{boom()}catch(err){}
  if(typeof fxAdd==="function")for(let i=0;i<18;i++)fxAdd(FUSE_SCR_POS.x-1,FUSE_SCR_POS.z+rand(-1.6,1.6),rand(.45,1.25),player.level||0);
  fuseDraw();
}
function fuseBlastTick(){
  if(!fuseBlast)return;
  if(performance.now()-fuseBlastStart>=FUSE_BLAST_MS){fuseBlast=false;fuseDetonate()}
  else fuseDraw();
}
function fuseDetonate(){
  if(dead||caveEnding)return;
  const why=fuseBlastKind==="overheat"?"overheat":"fuse";
  closeFuseLock(true);
  if(multiplayer)mpSend({type:"fuse_boom",room,why,x:player.x,y:player.y,level:player.level||0});
  die(why);
}
function fuseOverheat(){fuseTriggerFailure("overheat")}
function fuseMakeShape(){return{fA:rand(.0185,.020),pA:rand(0,Math.PI*2),fB:rand(.041,.044),pB:rand(0,Math.PI*2),fH:rand(.034,.037),pH:rand(0,Math.PI*2),ampA:rand(18,20),ampB:rand(6,7),lo:rand(22.5,23.5),hi:rand(28,30)}}
function fuseRandomArmed(){const a=[...Array(12)].map((_,i)=>i+1);for(let i=a.length-1;i>0;i--){const j=(Math.random()*(i+1))|0;[a[i],a[j]]=[a[j],a[i]]}return a.slice(0,5).sort((x,y)=>x-y)}
function fuseCenter(x){const s=fuseShape||FUSE_BASE_SHAPE,u=x-FUSE_X0;return FUSE_CY+Math.sin(u*s.fA+s.pA)*s.ampA+Math.sin(u*s.fB+s.pB)*s.ampB}
function fuseHalfAt(x){const s=fuseShape||FUSE_BASE_SHAPE,u=x-FUSE_X0;return s.lo+(s.hi-s.lo)*(.5+.5*Math.sin(u*s.fH+s.pH))}
function fuseStatus(text){fuseStatusText=text;fuseDraw()}
function fuseRenderLocks(){fuseDraw()}
function fuseResetFuse(){fuseDrag=false;fuse={...FUSE_START};fuse.y=(fuseCenter(fuse.x-FUSE_W/2)+fuseCenter(fuse.x+FUSE_W/2))/2}
function resetFusePuzzle(close=false){
  if(close)closeFuseLock(true);
  fuseRoom=0;fuseDone=0;fuseActive=-1;fuseEnding=false;fuseFails=0;fuseTimerReset();fuseWarn=false;fuseWarnKind="wall";fuseBlast=false;fuseMoveT=0;
  fuseArmed=fuseRandomArmed();fuseLockShape={};fuseShape=null;fuseLockState={};fuseCodeStr="";fuseCodeMsg="";
  for(let i=1;i<=12;i++)fuseLockState[i]=fuseArmed.includes(i)?"armed":"safe";
  fuseResetFuse();fuseDraw();
}
function resetFuseLock(){
  if(fuseWarn||fuseBlast)return;
  resetFusePuzzle(false);
  fuseStatus("All 5 fuse locks and tubes are randomized again. Wall contact gives 3 slow flashes, then detonation.");
  if(fuseOpen&&!fuseZoom)fuseTimerResume();
}

function fuseSelectLock(i){
  if(!fuseOpen||fuseEnding||fuseWarn||fuseBlast||fuseDone>=5)return;
  if(!fuseArmed.includes(i)){fuseStatus("Lock "+i+" has no fuse.");return}
  if(fuseLockState[i]==="done"){fuseStatus("Lock "+i+" is already disarmed.");return}
  if(fuseActive!==-1&&fuseActive!==i){fuseStatus("Finish the open lock first.");return}
  fuseActive=i;fuseLockState[i]="open";fuseShape=fuseLockShape[i]||(fuseLockShape[i]=fuseMakeShape());fuseResetFuse();
  fuseStatus("Lock "+i+" opened. New random tube — thread the fuse through; wall contact triggers 3 flashes, then detonation.");
  if(typeof clickSnd==="function")clickSnd(true);
}
function fuseLockCenter(i){const k=i-1;return{x:FUSE_LOCK_X0+(k%6)*FUSE_LOCK_DX,y:FUSE_LOCK_Y0+Math.floor(k/6)*FUSE_LOCK_DY}}
function fuseLockAt(p){
  for(let i=1;i<=12;i++){const c=fuseLockCenter(i);if(Math.hypot(p.x-c.x,p.y-c.y)<=FUSE_LOCK_R+3)return i}
  return -1;
}
function fuseButtonAt(p,b){return p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h}
function fuseFuseAt(p){
  if(fuseActive<0)return false;
  const x=(p.x-FUSE_TX)/FUSE_SCALE,y=(p.y-FUSE_TY)/FUSE_SCALE;
  return Math.abs(x-fuse.x)<=FUSE_W/2+6&&Math.abs(y-fuse.y)<=FUSE_H/2+6;
}
function fuseFit(ctx,text,maxW){
  while(text.length>4&&ctx.measureText(text).width>maxW)text=text.slice(0,-2)+"…";
  return text;
}
function fuseHitsWall(){
  const l=fuse.x-FUSE_W/2,r=fuse.x+FUSE_W/2,t=fuse.y-FUSE_H/2,b=fuse.y+FUSE_H/2;
  if(l<FUSE_X0-2&&r>FUSE_X0)return true;
  if(r<FUSE_X0||l>FUSE_X1)return false;
  for(let i=0;i<FUSE_SAMPLES;i++){
    const x=l+(r-l)*i/(FUSE_SAMPLES-1),cx=clamp(x,FUSE_X0,FUSE_X1);
    const mid=fuseCenter(cx),half=fuseHalfAt(cx);
    if(t<mid-half+1||b>mid+half-1)return true;
  }
  return false;
}
function fuseFail(){
  if(dead||caveEnding||fuseWarn||fuseBlast)return;
  fuseFails++;fuseTriggerFailure("wall");
}
function fuseSuccess(){
  if(fuseActive<0||fuseEnding||fuseBlast)return;
  const wasWarn=fuseWarn;
  fuseDrag=false;
  fuseLockState[fuseActive]="done";fuseDone++;fuseActive=-1;fuseResetFuse();
  if(wasWarn){fuseWarn=false;fuseTimerResume()}
  if(typeof clickSnd==="function")clickSnd(true);
  if(fuseDone>=5){
    fuseEnding=true;fuseTimerPause();fuseStatus("All 5 fuses removed — the locks release.");
    setTimeout(()=>{closeFuseLock(true);startCaveEnding(false)},850);
  }else fuseStatus((wasWarn?"Warning cancelled — ":"")+"Fuse removed. "+(5-fuseDone)+" fuse lock"+(5-fuseDone===1?"":"s")+" left — open another red lock.");
}
function fuseDraw(){
  const c=fuseBaseCanvas,ctx=c.getContext("2d"),w=c.width,h=c.height;
  ctx.fillStyle="#080b0e";ctx.fillRect(0,0,w,h);
  ctx.strokeStyle="#1c2831";ctx.lineWidth=2;ctx.strokeRect(6,6,w-12,h-12);

  ctx.fillStyle="#dceaf2";ctx.font="bold 26px monospace";
  ctx.fillText("FUSE LOCK DIGITIZER",28,44);
  const left=fuseTimerRemaining(),sec=Math.ceil(left/1000),mm=String(Math.floor(sec/60)).padStart(2,"0"),ss=String(sec%60).padStart(2,"0"),hot=left<=30000;
  ctx.textAlign="right";
  ctx.fillStyle=hot?"#ff4b32":"#ffd45e";ctx.font="bold 24px monospace";
  ctx.fillText("T-"+mm+":"+ss,996,44);
  ctx.fillStyle="#7d8b95";ctx.font="11px monospace";ctx.fillText("OVERHEAT",996,66);
  const barW=260,barX=w-28-barW;
  ctx.fillStyle="#1a2229";ctx.fillRect(barX,80,barW,6);
  ctx.fillStyle=hot?"#ff3b24":"#ffd45e";ctx.fillRect(barX,80,barW*clamp(left/FUSE_TIMER_MS,0,1),6);
  ctx.textAlign="left";
  ctx.fillStyle="#ffd45e";ctx.font="15px monospace";
  ctx.fillText(fuseFit(ctx,fuseStatusText,w-340),28,76);
  ctx.fillStyle="#7d8b95";ctx.font="12px monospace";
  ctx.fillText("LOCKS  "+fuseDone+" / 5 REMOVED",28,102);

  for(let i=1;i<=12;i++){
    const p=fuseLockCenter(i),st=fuseLockState[i]||"safe",armed=fuseArmed.includes(i);
    const done=st==="done",open=st==="open";
    ctx.save();
    ctx.shadowBlur=armed||done?16:0;
    ctx.shadowColor=done?"#31e46d":"#ff3324";
    ctx.beginPath();ctx.arc(p.x,p.y,FUSE_LOCK_R,0,Math.PI*2);
    ctx.fillStyle=done?"#31e46d":(armed||open)?"#ff3324":"#151a1f";ctx.fill();
    ctx.lineWidth=3;ctx.strokeStyle=done?"#a9ffc7":(armed||open)?"#ff9b8e":"#39434c";ctx.stroke();
    ctx.restore();
    if(i===fuseActive){ctx.beginPath();ctx.arc(p.x,p.y,FUSE_LOCK_R+7,0,Math.PI*2);ctx.lineWidth=2;ctx.strokeStyle="#ffd45e";ctx.stroke()}
    ctx.fillStyle=done?"#052010":(armed||open)?"#fff2ee":"#66717a";
    ctx.font="bold 15px monospace";ctx.textAlign="center";ctx.textBaseline="middle";
    ctx.fillText(String(i).padStart(2,"0"),p.x,p.y+1);
  }
  ctx.textAlign="left";ctx.textBaseline="alphabetic";
  ctx.strokeStyle="#26333c";ctx.lineWidth=1;
  ctx.beginPath();ctx.moveTo(24,222);ctx.lineTo(1000,222);ctx.stroke();

  ctx.fillStyle="#05080a";ctx.fillRect(84,234,660,350);
  ctx.strokeStyle="#1d2a33";ctx.strokeRect(84,234,660,350);
  // Code gate: digitizer requires lock code to see inside locks.
  const r100s=window.room100Puzzle&&room100Puzzle.state?room100Puzzle.state():null;
  const solved=!!(r100s&&r100s.solved);
  if(!solved){
    ctx.save();ctx.fillStyle="rgba(0,0,0,.72)";ctx.fillRect(84,234,660,350);
    ctx.strokeStyle="#ff5a3c";ctx.lineWidth=2;ctx.strokeRect(98,248,632,322);
    ctx.fillStyle="#ffd45e";ctx.font="bold 34px monospace";ctx.textAlign="center";
    ctx.fillText("PASSWORD REQUIRED",414,320);
    ctx.fillStyle="#dceaf2";ctx.font="20px monospace";
    ctx.fillText("Enter the 6-character lock code",414,360);
    ctx.fillStyle="#9ef3df";ctx.font="bold 44px monospace";
    const shown=[0,1,2,3,4,5].map(i=>fuseCodeStr[i]||"_").join(" ");
    ctx.fillText(shown,414,425);
    ctx.fillStyle=fuseCodeMsg.indexOf("ACCEPTED")>=0?"#31e46d":"#ff9b7a";ctx.font="18px monospace";
    ctx.fillText(fuseCodeMsg||"Type code on keyboard, Enter to submit, Backspace to edit",414,470);
    ctx.fillStyle="#7d8b95";ctx.font="14px monospace";
    ctx.fillText("Password required — enter the six-character lock code first.",414,520);
    ctx.restore();ctx.textAlign="left";ctx.textBaseline="alphabetic";
  } else {
  ctx.save();ctx.translate(FUSE_TX,FUSE_TY);ctx.scale(FUSE_SCALE,FUSE_SCALE);
  const drawBand=(sign)=>{
    ctx.beginPath();
    for(let x=FUSE_X0;x<=FUSE_X1;x+=4){const y=fuseCenter(x)+sign*fuseHalfAt(x);x===FUSE_X0?ctx.moveTo(x,y):ctx.lineTo(x,y)}
    ctx.strokeStyle="#ff5a3c";ctx.lineWidth=8;ctx.lineCap="round";ctx.stroke();
    ctx.strokeStyle="#2a0f0b";ctx.lineWidth=4;ctx.stroke();
  };
  ctx.fillStyle="#05070a";ctx.beginPath();
  for(let x=FUSE_X0;x<=FUSE_X1;x+=4){const y=fuseCenter(x)-fuseHalfAt(x);x===FUSE_X0?ctx.moveTo(x,y):ctx.lineTo(x,y)}
  for(let x=FUSE_X1;x>=FUSE_X0;x-=4)ctx.lineTo(x,fuseCenter(x)+fuseHalfAt(x));
  ctx.closePath();ctx.fill();
  drawBand(-1);drawBand(1);
  const leftH=fuseHalfAt(FUSE_X0);
  ctx.strokeStyle="#7a2a20";ctx.lineWidth=8;ctx.beginPath();ctx.moveTo(FUSE_X0,fuseCenter(FUSE_X0)-leftH);ctx.lineTo(FUSE_X0,fuseCenter(FUSE_X0)+leftH);ctx.stroke();
  const endH=fuseHalfAt(FUSE_X1),endY=fuseCenter(FUSE_X1);
  ctx.strokeStyle="#ffd45e";ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(FUSE_X1,endY-endH-10);ctx.lineTo(FUSE_X1,endY-endH-3);ctx.moveTo(FUSE_X1,endY+endH+3);ctx.lineTo(FUSE_X1,endY+endH+10);ctx.stroke();
  if(fuseActive>=0){
    const x=fuse.x-FUSE_W/2,y=fuse.y-FUSE_H/2;
    const g=ctx.createLinearGradient(x,y,x+FUSE_W,y+FUSE_H);
    g.addColorStop(0,"#ffd45e");g.addColorStop(.5,"#ff8b32");g.addColorStop(1,"#ffd45e");
    ctx.fillStyle=g;ctx.fillRect(x,y,FUSE_W,FUSE_H);
    ctx.strokeStyle="#2a1608";ctx.lineWidth=3;ctx.strokeRect(x,y,FUSE_W,FUSE_H);
    ctx.fillStyle="#2a1608";ctx.fillRect(x+9,y+3,4,FUSE_H-6);ctx.fillRect(x+FUSE_W-13,y+3,4,FUSE_H-6);
  }else{
    ctx.fillStyle="rgba(0,0,0,.48)";ctx.fillRect(FUSE_X0+2,55,FUSE_X1-FUSE_X0-4,140);
    ctx.fillStyle="#ffd45e";ctx.font="bold 16px monospace";ctx.textAlign="center";
    ctx.fillText("CLICK A RED LOCK",(FUSE_X0+FUSE_X1)/2,130);ctx.textAlign="left";
  }
  ctx.restore();
  }

  ctx.fillStyle="#0d1419";ctx.fillRect(760,234,240,350);
  ctx.strokeStyle="#1d2a33";ctx.strokeRect(760,234,240,350);
  ctx.fillStyle="#9fb3bf";ctx.font="bold 14px monospace";
  ctx.fillText("DIGITIZER",776,266);
  ctx.fillStyle="#7d8b95";ctx.font="12px monospace";
  ctx.fillText("red = armed fuse",776,294);
  ctx.fillText("green = removed",776,316);
  ctx.fillText("click lock → drag fuse",776,338);
  ctx.fillText("avoid tube walls",776,360);
  ctx.fillStyle="#ff8f7a";ctx.fillText("WALL = 3 FLASH WARN",776,392);
  const drawBtn=(b,label,col)=>{
    ctx.fillStyle=col;ctx.fillRect(b.x,b.y,b.w,b.h);
    ctx.strokeStyle="#50606b";ctx.lineWidth=1;ctx.strokeRect(b.x,b.y,b.w,b.h);
    ctx.fillStyle="#e7f1f7";ctx.font="bold 13px monospace";ctx.textAlign="center";ctx.textBaseline="middle";
    ctx.fillText(label,b.x+b.w/2,b.y+b.h/2+1);ctx.textAlign="left";ctx.textBaseline="alphabetic";
  };
  drawBtn(FUSE_BTN_CLOSE,"ESC / CLOSE","#242e36");
  drawBtn(FUSE_BTN_RESET,"R / RESET","#2a2420");
  ctx.fillStyle="#5d6a74";ctx.font="11px monospace";ctx.fillText("floor does not count",776,624);
  if(fuseWarn){
    const fast=fuseWarnKind==="fast";
    const cycle=FUSE_WARN_MS/3,t=(performance.now()-fuseWarnStart)/cycle;
    const idx=Math.min(3,Math.floor(t)+1),phase=t%1;
    const a=Math.pow(Math.max(0,1-Math.abs(phase-.5)*2),1.4)*.48;
    ctx.fillStyle=fast?"rgba(40,130,255,"+a+")":"rgba(255,40,22,"+a+")";ctx.fillRect(6,6,w-12,h-12);
    ctx.fillStyle=fast?"#cfe8ff":"#ffd0c8";ctx.font="bold 34px monospace";ctx.textAlign="center";
    ctx.fillText((fast?"TOO FAST — WARNING ":"WARNING ")+idx+" / 3",w/2,430);
    ctx.font="16px monospace";
    ctx.fillText(fast?"TOO FAST — GONNA EXPLODE":"MOVE OFF THE WALL NOW — 3 FLASHES IN 0.5 SEC",w/2,462);
    ctx.textAlign="left";
  }
  if(fuseBlast){
    const t=clamp((performance.now()-fuseBlastStart)/FUSE_BLAST_MS,0,1),e=1-Math.pow(1-t,3);
    ctx.fillStyle="rgba(255,90,20,"+(.92-.25*t)+")";ctx.fillRect(6,6,w-12,h-12);
    for(let i=0;i<5;i++){
      const rr=40+e*(430+i*45),aa=(1-e)*(.55-i*.08);
      if(aa<=0)continue;
      ctx.beginPath();ctx.arc(w/2,320,rr,0,Math.PI*2);
      ctx.lineWidth=22-i*3;ctx.strokeStyle="rgba(255,"+(220-i*28)+",40,"+aa+")";ctx.stroke();
    }
    ctx.fillStyle="#fff";ctx.font="bold 72px monospace";ctx.textAlign="center";
    ctx.fillText("BOOM",w/2,345);ctx.textAlign="left";
  }
  if(fuseScreenCursor.on){
    ctx.strokeStyle="#e6f4ff";ctx.lineWidth=1.5;
    ctx.beginPath();ctx.moveTo(fuseScreenCursor.x-10,fuseScreenCursor.y);ctx.lineTo(fuseScreenCursor.x+10,fuseScreenCursor.y);
    ctx.moveTo(fuseScreenCursor.x,fuseScreenCursor.y-10);ctx.lineTo(fuseScreenCursor.x,fuseScreenCursor.y+10);ctx.stroke();
    ctx.beginPath();ctx.arc(fuseScreenCursor.x,fuseScreenCursor.y,6,0,Math.PI*2);ctx.stroke();
  }
  fusePixelCtx.imageSmoothingEnabled=false;
  fusePixelCtx.clearRect(0,0,fusePixelCanvas.width,fusePixelCanvas.height);
  fusePixelCtx.drawImage(fuseBaseCanvas,0,0,fusePixelCanvas.width,fusePixelCanvas.height);
  const out=fuseScreenCanvas.getContext("2d");
  out.imageSmoothingEnabled=false;
  out.clearRect(0,0,w,h);
  out.drawImage(fusePixelCanvas,0,0,fusePixelCanvas.width,fusePixelCanvas.height,0,0,w,h);
  fuseUpdatePhysLocks();fuseScreenTex.needsUpdate=true;
}
function fuseBuildScreen(){
  fuseScreenGroup=null;fuseScreenMesh=null;fusePhysLocks=[];fuseBlockGroup=null;
  if(room!==100)return;
  const g=new THREE.Group();g.position.set(FUSE_SCR_POS.x,fuseScreenY(),FUSE_SCR_POS.z);g.rotation.y=-Math.PI/2;
  box(M.metalDark,0,0,-.07,FUSE_PLANE_W+.12,FUSE_PLANE_H+.12,.12,g);
  const m=new THREE.Mesh(new THREE.PlaneGeometry(FUSE_PLANE_W,FUSE_PLANE_H),
    new THREE.MeshBasicMaterial({map:fuseScreenTex,fog:false,side:THREE.DoubleSide}));
  m.position.set(0,0,.02);g.add(m);
  fuseScreenGroup=g;fuseScreenMesh=m;world.add(g);
  fuseBuildLocks();fuseBuildBlockedFirstFloor();fuseDraw();
}
function fuseBuildLocks(){
  fusePhysLocks=[];
  if(room!==100)return;
  const rack=new THREE.Group();world.add(rack);
  box(M.metalDark,FUSE_PHYS_X,UPPER_H+.62,FUSE_PHYS_Z0+FUSE_PHYS_DZ*2.5,.14,.14,FUSE_PHYS_DZ*6+.16,rack);
  for(let i=1;i<=12;i++){
    const k=i-1,z=FUSE_PHYS_Z0+(k%6)*FUSE_PHYS_DZ,y=UPPER_H+FUSE_PHYS_Y0+Math.floor(k/6)*FUSE_PHYS_DY;
    const lock=new THREE.Group();lock.position.set(FUSE_PHYS_X,y,z);lock.rotation.y=-Math.PI/2;rack.add(lock);
    const body=box(fuseLockDarkMat,0,0,0,.22,.28,.14,lock);
    const shackle=new THREE.Mesh(keyRingG,M.key);
    shackle.position.set(0,.18,0);shackle.rotation.y=Math.PI/2;shackle.scale.set(1.2,1.6,1);lock.add(shackle);
    fusePhysLocks.push({i,body,shackle,view:lock,y});
  }
  fuseUpdatePhysLocks();
}
function fuseUpdatePhysLocks(){
  for(const L of fusePhysLocks){
    const st=fuseLockState[L.i]||"safe";
    const col=st==="done"?M.green:(fuseArmed.includes(L.i)||st==="open")?fuseLockRedMat:fuseLockDarkMat;
    L.body.material=col;L.shackle.material=col;L.view.visible=true;
  }
}
function fuseBuildBlockedFirstFloor(){
  fuseBlockGroup=null;
  if(room!==100)return;
  const g=new THREE.Group();world.add(g);
  box(M.metalDark,FUSE_SCR_POS.x-.1,1.2,FUSE_SCR_POS.z,.16,2.4,1.6,g);
  box(fuseLockRedMat,FUSE_SCR_POS.x-.2,1.2,FUSE_SCR_POS.z,.06,.09,1.4,g);
  fuseBlockGroup=g;
}
function fuseScreenPointer(e){
  if(!fuseScreenMesh||!isFinite(e.clientX)||!isFinite(e.clientY))return null;
  const r=canvas.getBoundingClientRect();
  if(!r.width||!r.height)return null;
  camera.updateMatrixWorld();fuseScreenMesh.updateWorldMatrix(true,false);
  fuseRaycaster.setFromCamera(new THREE.Vector2(((e.clientX-r.left)/r.width)*2-1,-((e.clientY-r.top)/r.height)*2+1),camera);
  const hit=fuseRaycaster.intersectObject(fuseScreenMesh,false)[0];
  if(!hit||!hit.uv)return null;
  return{x:hit.uv.x*FUSE_SCR_W,y:(1-hit.uv.y)*FUSE_SCR_H};
}
function openFuseLock(){
  if(room!==100||dead||caveEnding||intro.on||fuseOpen)return false;
  if(player.level!==1){say("The fuse digitizer is on the upper floor.",2);return false}
  if(!fuseScreenMesh)fuseBuildScreen();
  if(fuseRoom!==room)resetFusePuzzle(false);
  fuseCamSave={x:player.x,y:player.y,yaw:player.yaw,pitch:player.pitch,level:player.level,floorH:player.floorH};
  fuseCrouchSave=!!crouching;
  fuseRoom=room;fuseOpen=true;fusePrevPaused=paused;paused=true;
  for(const a of rigArms)a.visible=false;
  for(const h of rigHands)h.visible=false;
  flashView.visible=false;flashBeamOuter.visible=flashBeamCore.visible=false;
  flashLight.visible=false;beam.visible=false;flashLight.intensity=0;beam.intensity=0;
  crossView.visible=false;crossHand.visible=false;
  for(const k in keys)keys[k]=false;
  crouching=false;moving=false;
  const from={x:player.x,y:player.y,yaw:player.yaw,pitch:player.pitch,level:player.level,floorH:player.floorH};
  const to={x:FUSE_SCR_POS.x-fuseCameraDistance(),y:FUSE_SCR_POS.z,yaw:0,pitch:0,level:1,floorH:UPPER_H};
  fuseZoom={start:performance.now(),from,to};
  player.level=1;
  fuseScreenCursor.on=false;
  document.exitPointerLock&&document.exitPointerLock();
  const cross=$("cross");if(cross)cross.style.display="none";
  fuseStatus(fuseDone>=5?"All 5 fuses are already removed.":"Open one of the 5 red fuse locks. Locks and tubes are random — avoid walls and move slowly.");
  $("hint").textContent="ZOOMING IN — fuse digitizer…";
  setTimeout(()=>{if(fuseOpen&&fuseZoom)$("hint").textContent="ZOOMING IN — fuse digitizer…"},0);
  return true;
}
function closeFuseLock(fromEnd=false){
  if(!fuseOpen)return;
  fuseOpen=false;fuseDrag=false;fuseZoom=null;fuseTimerPause();fuseWarn=false;fuseBlast=false;fuseMoveT=0;
  if(fuseCamSave){for(const k in fuseCamSave)player[k]=fuseCamSave[k];fuseCamSave=null}
  crouching=fuseCrouchSave;
  const cross=$("cross");if(cross)cross.style.display="";
  paused=fusePrevPaused;
  if(!fromEnd&&!dead&&!menuOn)requestLock();
  fuseDraw();
}

addEventListener("pointermove",e=>{
  if(!fuseOpen||fuseBlast)return;
  if(fuseZoom){fuseScreenCursor.on=false;return}
  const p=fuseScreenPointer(e);
  fuseScreenCursor.on=!!p;if(p){fuseScreenCursor.x=p.x;fuseScreenCursor.y=p.y}
  if(fuseDrag&&p){
    e.preventDefault();
    fuse.x=p.x/FUSE_SCALE-FUSE_TX/FUSE_SCALE-fuseOffX;
    fuse.y=p.y/FUSE_SCALE-FUSE_TY/FUSE_SCALE-fuseOffY;
    const now=performance.now();
    let d=0,speed=0;
    if(fuseMoveT){
      d=Math.hypot(fuse.x-fuseMoveX,fuse.y-fuseMoveY);
      speed=d/Math.max(8,now-fuseMoveT)*1000;
    }
    fuseMoveT=now;fuseMoveX=fuse.x;fuseMoveY=fuse.y;
    if(fuseWarn&&fuseWarnKind==="wall"&&!fuseHitsWall())fuseClearWarning();
    if(fuseHitsWall()){fuseFail();return}
    if(d>12&&speed>FUSE_FAST_SPEED){fuseTriggerFailure("fast");return}
    if(fuseWarn&&fuseWarnKind==="fast"&&speed<FUSE_FAST_SPEED*.55)fuseClearWarning();
    if(fuse.x-FUSE_W/2>FUSE_X1+2){fuseSuccess();return}
  }
  fuseDraw();
},true);
addEventListener("pointerdown",e=>{
  if(!fuseOpen||fuseZoom||fuseEnding||fuseBlast)return;
  const p=fuseScreenPointer(e);if(!p)return;
  e.preventDefault();e.stopImmediatePropagation();
  if(fuseButtonAt(p,FUSE_BTN_CLOSE)){closeFuseLock();return}
  if(fuseButtonAt(p,FUSE_BTN_RESET)){resetFuseLock();return}
  const r100s=window.room100Puzzle&&room100Puzzle.state?room100Puzzle.state():null;
  if(!(r100s&&r100s.solved)){fuseCodeMsg=fuseCodeMsg||"Type the lock code first.";fuseDraw();return}
  const lock=fuseLockAt(p);
  if(lock>0){fuseSelectLock(lock);return}
  if(fuseFuseAt(p)){
    const x=(p.x-FUSE_TX)/FUSE_SCALE,y=(p.y-FUSE_TY)/FUSE_SCALE;
    fuseDrag=true;fuseOffX=x-fuse.x;fuseOffY=y-fuse.y;
    fuseMoveT=performance.now();fuseMoveX=fuse.x;fuseMoveY=fuse.y;
  }
},true);
addEventListener("pointerup",()=>{if(fuseOpen&&fuseDrag){fuseDrag=false;fuseDraw()}},true);
addEventListener("pointercancel",()=>{if(fuseOpen&&fuseDrag){fuseDrag=false;fuseDraw()}},true);
addEventListener("keydown",e=>{
  if(!fuseOpen)return;
  e.preventDefault();e.stopImmediatePropagation();
  if(fuseWarn||fuseBlast)return;
  const r100s=window.room100Puzzle&&room100Puzzle.state?room100Puzzle.state():null;
  const solved=!!(r100s&&r100s.solved);
  if(!solved){
    if(e.key==="Escape"){closeFuseLock();return}
    if(e.key==="Backspace"){fuseCodeStr=fuseCodeStr.slice(0,-1);fuseCodeMsg="";fuseDraw();return}
    if(e.key==="Enter"){
      if(fuseCodeStr.length!==6){fuseCodeMsg="Six characters are required.";fuseDraw();return}
      if(r100s&&fuseCodeStr.toUpperCase()===r100s.code){
        r100s.solved=true;fuseCodeMsg="ACCEPTED — digitizer online.";fuseStatus("Code accepted. Open a red lock.");
        if(typeof r100RenderFound==="function")r100RenderFound();
        const panel=items.find(o=>o.type==="room100Panel");
        if(panel&&panel.screen&&typeof r100PanelTexture==="function"){panel.screen.material.map.dispose();panel.screen.material.map=r100PanelTexture();panel.screen.material.needsUpdate=true}
      }else{fuseCodeStr="";fuseCodeMsg="Rejected. Check the books.";}
      fuseDraw();return;
    }
    if(/^[a-zA-Z0-9]$/.test(e.key)&&fuseCodeStr.length<6){fuseCodeStr+=e.key.toUpperCase();fuseCodeMsg="";fuseDraw();return}
    return;
  }
  if(e.key==="Escape")closeFuseLock();
  else if(e.key.toLowerCase()==="r")resetFuseLock();
},true);
addEventListener("keyup",e=>{
  if(!fuseOpen||fuseWarn||fuseBlast)return;
  e.preventDefault();e.stopImmediatePropagation();keys[e.key.toLowerCase()]=false;
},true);

const _fuseNear=near;
near=function(){
  const atPanel=room===100&&player.level===1&&Math.hypot(player.x-FUSE_SCR_POS.x,player.y-FUSE_SCR_POS.z)<2.4;
  if(room===100&&player.level===1&&!fuseOpen&&!caveEnding&&!intro.on&&(typeof inEndHole==="function"&&inEndHole()||atPanel))
    return{type:"fuselock",x:player.x,y:player.y};
  return _fuseNear.apply(this,arguments);
};
const _fuseInteract=interact;
interact=function(){
  if(fuseOpen)return;
  if(room===100&&player.level===0&&Math.hypot(player.x-FUSE_SCR_POS.x,player.y-FUSE_SCR_POS.z)<2.4){
    say("That fuse panel is blocked — the locks are on the second floor.",2.4);return;
  }
  const n=near();
  if(n&&n.type==="fuselock"){openFuseLock();return}
  return _fuseInteract.apply(this,arguments);
};
const _fuseStartCaveEnding=startCaveEnding;
startCaveEnding=function(synced){
  if(!synced&&room===100&&fuseDone<5){say("The fuse locks are still armed — remove 5 fuses first.",2.4);return false}
  return _fuseStartCaveEnding.apply(this,arguments);
};
const _fuseEnterRoom=enterRoom;
enterRoom=function(n,fromBack){
  if(fuseOpen)closeFuseLock(true);
  if(n!==100)resetFusePuzzle(false);
  return _fuseEnterRoom.apply(this,arguments);
};
const _fuseRestart=restart;
restart=function(){
  if(fuseOpen)closeFuseLock(true);
  const r=_fuseRestart.apply(this,arguments);
  resetFusePuzzle(false);return r;
};
const _fuseBuildWorld=buildWorld;
buildWorld=function(){
  const r=_fuseBuildWorld.apply(this,arguments);
  fuseBuildScreen();return r;
};
const _fuseDraw3D=draw3D;
draw3D=function(){
  fuseZoomTick();fuseTimerTick();fuseWarnTick();fuseBlastTick();
  const r=_fuseDraw3D.apply(this,arguments);
  const hideHands=fuseOpen;
  for(const a of rigArms)a.visible=!hideHands;
  for(const h of rigHands)h.visible=!hideHands;
  if(hideHands){
    flashView.visible=false;
    crossView.visible=false;crossHand.visible=false;
    flashBeamOuter.visible=flashBeamCore.visible=false;
    flashLight.visible=false;beam.visible=false;flashLight.intensity=0;beam.intensity=0;
  }else{
    flashLight.visible=true;beam.visible=true;
  }
  return r;
};

resetFusePuzzle(false);
