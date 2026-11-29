/* The No Escape — Mobile controls and movable/resizable button layout */
let touchLookId=null,touchLookX=0,touchLookY=0,joyId=null,joyCX=0,joyCY=0;
function joyReset(){
  joyId=null;keys.w=keys.a=keys.s=keys.d=false;
  const k=$("joyKnob");if(k)k.style.transform="translate(0px,0px)";
}
function syncTouchButtons(){
  const c=$("tCrouch"),s=$("tSprint");
  if(c)c.classList.toggle("on",!!crouching);
  if(s)s.classList.toggle("on",!!keys.shift);
}
function joyMove(e){
  const dx=e.clientX-joyCX,dy=e.clientY-joyCY,max=46;
  const d=Math.hypot(dx,dy),s=d>max?max/d:1,x=dx*s,y=dy*s;
  const k=$("joyKnob");if(k)k.style.transform="translate("+x+"px,"+y+"px)";
  keys.w=y<-max*.32;keys.s=y>max*.32;keys.a=x<-max*.32;keys.d=x>max*.32;
}
if($("joyBase")){
  $("joyBase").addEventListener("pointerdown",e=>{
    if(layoutEdit)return;e.preventDefault();const r=$("joyBase").getBoundingClientRect();
    joyCX=r.left+r.width/2;joyCY=r.top+r.height/2;joyId=e.pointerId;
    try{$("joyBase").setPointerCapture(e.pointerId)}catch(err){}joyMove(e);
  });
  $("joyBase").addEventListener("pointermove",e=>{if(joyId===e.pointerId)joyMove(e)});
  for(const ev of ["pointerup","pointercancel","pointerleave"])$("joyBase").addEventListener(ev,e=>{if(joyId===e.pointerId)joyReset()});
}
if($("tE"))$("tE").addEventListener("pointerdown",e=>{if(layoutEdit)return;e.preventDefault();if(!paused&&!menuOn&&!dead)interact()});
if($("tF"))$("tF").addEventListener("pointerdown",e=>{if(layoutEdit)return;e.preventDefault();if(!paused&&!menuOn&&!dead)toggleFlash()});
if($("tSprint")){
  const b=$("tSprint");
  b.addEventListener("pointerdown",e=>{
    if(layoutEdit)return;e.preventDefault();keys.shift=true;syncTouchButtons();
    try{b.setPointerCapture(e.pointerId)}catch(err){}
  });
  for(const ev of ["pointerup","pointercancel","pointerleave"])b.addEventListener(ev,()=>{keys.shift=false;syncTouchButtons()});
}
if($("tCrouch"))$("tCrouch").addEventListener("pointerdown",e=>{if(layoutEdit)return;e.preventDefault();if(typeof toggleCrouch==="function")toggleCrouch();syncTouchButtons()});

if($("touchLook")){
  $("touchLook").addEventListener("pointerdown",e=>{if(layoutEdit)return;e.preventDefault();touchLookId=e.pointerId;touchLookX=e.clientX;touchLookY=e.clientY;try{$("touchLook").setPointerCapture(e.pointerId)}catch(err){}});
  $("touchLook").addEventListener("pointermove",e=>{
    if(touchLookId!==e.pointerId)return;
    const dx=e.clientX-touchLookX,dy=e.clientY-touchLookY;touchLookX=e.clientX;touchLookY=e.clientY;
    if(hidden){
      hideLookYaw=clamp(hideLookYaw-dx*.0022,-HIDE_LOOK_YAW,HIDE_LOOK_YAW);
      hideLookPitch=clamp(hideLookPitch-dy*.0022,-HIDE_LOOK_PITCH,HIDE_LOOK_PITCH);
    }else{
      player.yaw+=dx*.005;player.pitch=clamp(player.pitch-dy*.005,-1.25,1.25);
    }
  });
  for(const ev of ["pointerup","pointercancel"]) $("touchLook").addEventListener(ev,e=>{if(touchLookId===e.pointerId)touchLookId=null});
}
let editDrag=null;
function startEditDrag(e,key,resizing){
  const el=$(LAYOUT_IDS[key]),s=touchLayout[key];if(!el||!s)return;
  editDrag={key,resizing,pointer:e.pointerId,x0:e.clientX,y0:e.clientY,w0:s.w,h0:s.h,
    left0:s.left!=null?s.left:0,right0:s.right!=null?s.right:0,top0:s.top!=null?s.top:0,bottom0:s.bottom!=null?s.bottom:0};
  try{el.setPointerCapture(e.pointerId)}catch(err){}
}
function initLayoutEdit(){
  for(const key of Object.keys(LAYOUT_IDS)){
    const el=$(LAYOUT_IDS[key]);if(!el||el.dataset.editReady)continue;el.dataset.editReady="1";
    const handle=document.createElement("div");handle.className="editHandle";el.appendChild(handle);
    el.addEventListener("pointerdown",e=>{if(!layoutEdit||e.target===handle)return;e.preventDefault();e.stopPropagation();startEditDrag(e,key,false)});
    handle.addEventListener("pointerdown",e=>{if(!layoutEdit)return;e.preventDefault();e.stopPropagation();startEditDrag(e,key,true)});
  }
}
addEventListener("pointermove",e=>{
  if(!editDrag||e.pointerId!==editDrag.pointer)return;
  const s=touchLayout[editDrag.key],dx=e.clientX-editDrag.x0,dy=e.clientY-editDrag.y0;
  if(editDrag.resizing){
    const min=s.pct?10:36;
    if(s.pct){s.w=clamp(editDrag.w0+dx/innerWidth*100,min,100);s.h=clamp(editDrag.h0+dy/innerHeight*100,min,100)}
    else{s.w=clamp(editDrag.w0+dx,min,innerWidth);s.h=clamp(editDrag.h0+dy,min,innerHeight)}
  }else{
    if(s.left!=null)s.left=clamp(editDrag.left0+dx,-200,innerWidth-20);
    if(s.right!=null)s.right=clamp(editDrag.right0-dx,-200,innerWidth-20);
    if(s.top!=null)s.top=clamp(editDrag.top0+dy,-200,innerHeight-20);
    if(s.bottom!=null)s.bottom=clamp(editDrag.bottom0-dy,-200,innerHeight-20);
  }
  applyTouchLayout();
});
for(const ev of ["pointerup","pointercancel"])addEventListener(ev,e=>{
  if(!editDrag||e.pointerId!==editDrag.pointer)return;
  editDrag=null;saveMeta();if($("layoutText"))$("layoutText").value=JSON.stringify(touchLayout,null,2);
});
let lastTouchUIKey="",lastLayoutEdit=false;
function applyTouchUI(){
  const inLobby=typeof socialLobby!=="undefined"&&socialLobby;
  const on=layoutEdit||(mobileControls&&(started||inLobby)&&!paused&&!menuOn&&!dead&&!intro.on&&!replay&&!freeCam&&
    $("settingsOv").style.display!=="flex"&&$("howOv").style.display!=="flex"&&$("menuOv").style.display!=="flex"&&$("addonOv").style.display!=="flex");
  if(typeof syncChatUI==="function")syncChatUI();
  if(layoutEdit&&!lastLayoutEdit&&innerWidth<SMALL_LAYOUT_W){touchLayout=responsiveTouchLayout();applyTouchLayout()}
  lastLayoutEdit=layoutEdit;
  const key=(on?"1":"0")+(layoutEdit?"1":"0");
  if(!on&&lastTouchUIKey[0]==="1")joyReset();
  if(key===lastTouchUIKey)return;
  lastTouchUIKey=key;
  const ui=$("touchUI");ui.style.display=on?"block":"none";ui.style.zIndex=layoutEdit?"31":"26";ui.classList.toggle("editing",!!layoutEdit);
  for(const k of Object.keys(LAYOUT_IDS)){const el=$(LAYOUT_IDS[k]);if(el)el.classList.toggle("editable",!!layoutEdit)}
  syncTouchButtons();
}
addEventListener("resize",()=>{if(innerWidth<SMALL_LAYOUT_W&&!layoutEdit)applyTouchLayout()});
if($("editDone"))$("editDone").addEventListener("pointerdown",e=>{
  if(!layoutEdit)return;e.preventDefault();layoutEdit=false;
  if($("editLayoutIn"))$("editLayoutIn").checked=false;applyTouchUI();saveMeta();
});
initLayoutEdit();
