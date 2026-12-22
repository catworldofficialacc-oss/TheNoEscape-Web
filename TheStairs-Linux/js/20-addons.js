/* The No Escape — in-game Replay addon panel (never pauses or covers the game) */
let addonFrom="game",addonOpenId="replay";

function addonPresets(){
  return Array.isArray(window.ADDON_PRESETS)?window.ADDON_PRESETS.slice():[];
}
function renderAddonPresets(){
  const list=$("addonList");if(!list)return;
  const presets=addonPresets();
  list.innerHTML=presets.length?presets.map(p=>{
    const id=String(p.id||"").replace(/[^a-z0-9_-]/gi,"");
    const active=p.id===addonOpenId?" active":"";
    return '<button class="addonPreset'+active+'" onclick="openAddonPreset(\''+id+'\')">'+
      '<span class="addonIcon">'+(p.icon||"✦")+'</span>'+
      '<span><b>'+(p.name||p.id||"Addon")+'</b><small>'+(p.description||"")+'</small></span>'+
      '<span class="presetTag">PRESET</span></button>';
  }).join(""):'<div class="addonEmpty">No addon presets found. Copy the addon folder next to Start.html.</div>';
}
function updateAddonBtn(){
  const b=$("addonBtn");if(!b)return;
  b.style.display=started&&!dead&&!menuOn?"block":"none";
  b.textContent=$("addonOv").style.display==="flex"?"✕ REPLAY":"▶ REPLAY";
}
function openAddons(from){
  addonFrom=from||"game";
  addonOpenId="replay";
  if(addonFrom!=="game"){
    $("start").style.display="none";$("menuOv").style.display="none";
    $("settingsOv").style.display="none";$("howOv").style.display="none";if(typeof syncHowHud==="function")syncHowHud();
  }
  const list=$("addonList");if(list)list.style.display="none";
  const replay=$("addonReplay");if(replay)replay.style.display="block";
  $("addonOv").style.display="flex";
  renderAddonPresets();syncReplayUI();updateAddonBtn();
  if(isLocked()&&document.exitPointerLock)document.exitPointerLock();
}
function closeAddons(){
  $("addonOv").style.display="none";
  if(addonFrom==="game"){
    if(started&&!menuOn&&!dead)requestLock();
    updateAddonBtn();return;
  }
  if(addonFrom==="settings"){
    $("settingsOv").style.display="flex";updateAddonBtn();return;
  }
  if(addonFrom==="menu"&&started){
    menuOn=true;paused=true;$("menuOv").style.display="flex";renderMenu();updateAddonBtn();return;
  }
  showMain();updateAddonBtn();
}
function toggleAddons(){
  if($("addonOv").style.display==="flex")closeAddons();else openAddons("game");
}
function openAddonPreset(id){
  const preset=addonPresets().find(p=>p.id===id);if(!preset)return;
  addonOpenId=id;renderAddonPresets();
  if(preset.panel==="addonReplay"){
    const list=$("addonList");if(list)list.style.display="none";
    const replay=$("addonReplay");if(replay)replay.style.display="block";
    syncReplayUI();
  }
}
function showAddonPresets(){
  addonOpenId="";
  const list=$("addonList");if(list)list.style.display="block";
  const replay=$("addonReplay");if(replay)replay.style.display="none";
  renderAddonPresets();
}
let addonDrag=null;
function initAddonDrag(){
  const head=$("addonHead"),panel=$("addonOv");
  if(!head||!panel||head.dataset.dragBound)return;
  head.dataset.dragBound="1";
  head.addEventListener("pointerdown",e=>{
    if(e.target.closest("span"))return;
    const r=panel.getBoundingClientRect();
    addonDrag={dx:e.clientX-r.left,dy:e.clientY-r.top,w:r.width,h:r.height};
    try{head.setPointerCapture(e.pointerId)}catch(err){}
  });
  head.addEventListener("pointermove",e=>{
    if(!addonDrag)return;
    panel.style.left=Math.max(4,Math.min(innerWidth-addonDrag.w-4,e.clientX-addonDrag.dx))+"px";
    panel.style.top=Math.max(4,Math.min(innerHeight-addonDrag.h-4,e.clientY-addonDrag.dy))+"px";
    panel.style.right="auto";
  });
  const end=()=>{addonDrag=null};
  head.addEventListener("pointerup",end);head.addEventListener("pointercancel",end);
}
initAddonDrag();
