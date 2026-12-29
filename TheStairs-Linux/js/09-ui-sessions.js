/* The Stairs — HUD, sessions, menu, settings, save/load */
function say(t,s=2.2){const v=censorText(t);$("msg").textContent=v;$("msg").style.display=v?"block":"none";msgT=s}
function hud(){
  $("stats").textContent="Room "+String(room).padStart(3,"0")+"  |  Gold "+gold+"  |  Coins "+coins+"  |  Keys: "+keyCount+"/"+keysNeed+"  |  Crucifix: "+(hasCross?"yes":"no")+"  |  Pickaxes: "+pickaxes+"  |  Held: "+held+"  |  Flash: "+(flashOn&&flashCharge>0?"on":"off")+" ("+Math.round(flashCharge*100)+"%)"+(crouching?"  |  Crouch: ON":"")+(multiplayer?"  |  Players: "+(peers.size+1):"")+(onlineMode?"  |  World: "+mqttRoom:"");
  const db=$("darkBtn");if(db){db.textContent=darkRoom?"Dark: ON":"Dark: OFF";db.style.color=darkRoom?"#9ff":""}
  slotbar();
}
function slotbar(){
  const el=$("slotbar");if(!el)return;
  const bt=(window.CritlingBuddy?.getType?.()||window.buddyType||"critling");
  const cv=(window.critlingBuddyVariant||"default");
  const rv=(window.rushBuddyVariant||"rush");
  const bLabel = bt==="restricted" ? "Re" : (bt==="trolios" ? "Tr" : (bt==="rush" ? (rv==="rash"?"Ra":(rv==="crash"?"Cr":"Ru")) : (cv==="67"?"67":"C")));
  const bRaised = !!(window.CritlingBuddy && window.CritlingBuddy.isRaised && window.CritlingBuddy.isRaised());
  const buddyHeld = (held==="buddy");
  el.innerHTML='<div class="slot'+(held==="flash"?" active":"")+'" onclick="selectSlot(1)"><span class="num">1</span><span class="flashicon" style="--fill:'+Math.round(flashCharge*100)+'%"></span></div>'+
    '<div class="slot'+(held==="cross"?" active":"")+(hasCross?"":" empty")+'" onclick="selectSlot(2)"><span class="num">2</span>'+(hasCross?'<span class="crossicon"></span>':'')+'</div>'+
    '<div class="slot'+(held==="keys"?" active":"")+'" onclick="selectSlot(3)"><span class="num">3</span><span class="keyicon"></span><span class="count">'+keyCount+'</span></div>'+
    '<div class="slot buddy-slot-item'+((bRaised||buddyHeld)?' active':'')+'" id="buddySlotBtn" onclick="selectSlot(4)"><span class="num">B</span><span class="buddyicon">'+bLabel+'</span></div>';
}
function selectSlot(i){
  if(i===1){
    held="flash";
    try{ if(window.CritlingBuddy && window.CritlingBuddy.isRaised && window.CritlingBuddy.isRaised()) window.CritlingBuddy.toggle(); }catch{}
    say("Flashlight ready.",1.2)
  }
  else if(i===2){
    if(!hasCross){say("No crucifix found yet.",1.5);hud();return}
    held="cross";
    try{ if(window.CritlingBuddy && window.CritlingBuddy.isRaised && window.CritlingBuddy.isRaised()) window.CritlingBuddy.toggle(); }catch{}
    say("Holding crucifix — it triggers automatically when an attacker is about to strike.",2.4);
  }
  else if(i===3){
    held="keys";
    try{ if(window.CritlingBuddy && window.CritlingBuddy.isRaised && window.CritlingBuddy.isRaised()) window.CritlingBuddy.toggle(); }catch{}
    say("Keys: "+keyCount+"/"+keysNeed+" — press E on the door lock to unlock.",1.8);
  }
  else if(i===4){
    const raised = !!(window.CritlingBuddy && window.CritlingBuddy.isRaised && window.CritlingBuddy.isRaised());
    if(raised && held==="buddy"){
      held="flash";
      try{ window.CritlingBuddy && window.CritlingBuddy.toggle && window.CritlingBuddy.toggle(); }catch{}
      say("Buddy put away.",1.2);
    } else {
      held="buddy";
      try{ if(window.CritlingBuddy && !raised && window.CritlingBuddy.toggle) window.CritlingBuddy.toggle(); }catch{}
      say("Buddy equipped.",1.2);
    }
  }
  hud();
}
function toggleFlash(){
  if(!flashOn&&flashCharge<=0){say("Flashlight is empty. Find a battery on the floor.",2);hud();return}
  flashOn=!flashOn;flashAnim=1;flashAnimDir=flashOn?1:-1;clickSnd(flashOn);say(flashOn?"Flashlight on":"Flashlight off",1.2);hud();
}
function refillFlash(){
  flashCharge=1;flashOn=true;flashAnim=1;flashAnimDir=1;lastBattTick=-1;hud();say("Flashlight refilled.",1.6);
}
function updateBattery(dt){
  if(!flashOn||flashCharge<=0)return;
  flashCharge=Math.max(0,flashCharge-dt/BATT_SECONDS);
  const tick=Math.floor(flashCharge*20);
  if(tick!==lastBattTick){lastBattTick=tick;slotbar()}
  if(flashCharge<=0){flashOn=false;flashAnim=1;flashAnimDir=-1;say("Flashlight died. Find a battery on the floor.",2.8);hud()}
}

function menuSay(t){$("menuStatus").textContent=t||""}
function readSlot(i){try{return JSON.parse(localStorage.getItem(SESS_KEY+i)||"null")}catch(err){return null}}
function renderMenu(){
  $("menuMeta").textContent="Coins from all sessions: "+coins+"  |  Sessions: "+slotsUnlocked+"  |  Gold this run: "+gold+"  |  Autosave: slot "+(activeSlot||"off");
  const modInfo=(ss)=>{try{const a=ss&&ss.mods&&window.TNEMods?TNEMods.activeList(ss.mods):[];return a.length?" · Mods: "+a.join(", "):""}catch(e){return ""}};
  let html="";
  for(let i=1;i<=slotsUnlocked;i++){
    const s=readSlot(i),info=s?("Landing "+stairLanding(s.room||STAIR_FIRST)+" · Gold "+(s.gold||0)+" · "+new Date(s.saved||0).toLocaleString()+modInfo(s)):"Empty slot";
    html+='<div class="session'+(activeSlot===i?' active':'')+'"><b>SESSION '+i+'</b><div class="info">'+info+'</div>'+
      '<button onclick="saveSession('+i+')">Save</button>'+
      '<button onclick="loadSession('+i+')"'+(s?"":" disabled")+'>Load</button>'+
      '<button onclick="deleteSession('+i+')"'+(s?"":" disabled")+'>Delete</button></div>';
  }
  $("sessionGrid").innerHTML=html;
  const b=$("buyBtn");b.disabled=coins<1000;b.textContent="Buy session — 1000 coins (you have "+coins+")";
  $("menuBackBtn").textContent=menuFromTitle?"BACK":"RESUME";
  try{if(window.TNEMods)TNEMods.renderSummary()}catch(e){}
}
function serializeState(){
  return{v:1,saved:Date.now(),mods:(window.TNEMods?TNEMods.get():null),room,minRoom,gold,hasCross,pickaxes,cross:{...cross},flashCharge,flashOn,flashAnim,flashAnimDir,held,introSeen,
    stairFloorCarried:(window.StairsFloors?window.StairsFloors.carried:0),
    nextRush,nextAmb,rushRuns,ambRuns,crP,crTouchT,player:{...player},rush:{...rush},amb:{...amb},current:snapshotRoom(),
    cache:[...roomCache].map(([k,v])=>[k,v]),encounterDone:[...encounterDone],
    hidden:hidden?{x:hidden.x,y:hidden.y,level:hidden.level||0,frontYaw:hidden.frontYaw,camYaw:hidden.camYaw}:null,
    hideYaw,hidePitch,hideLookYaw,hideLookPitch};
}
function applyState(s){
  if(!s||!s.current)throw new Error("Invalid save");
  if(window.TNEMods)TNEMods.apply(s.mods);
  room=s.room||STAIR_FIRST;minRoom=s.minRoom||STAIR_FIRST;gold=s.gold||0;hasCross=!!s.hasCross;pickaxes=Math.max(0,+s.pickaxes||0);cross={...cross,...(s.cross||{})};
  flashCharge=typeof s.flashCharge==="number"?s.flashCharge:1;flashOn=s.flashOn!==false;
  flashAnim=s.flashAnim||0;flashAnimDir=s.flashAnimDir||1;held=s.held||"flash";
  introSeen=!!s.introSeen;intro={on:false,t:0};
  nextRush=Math.max(110,s.nextRush||irand(110,114));nextAmb=Math.max(110,s.nextAmb||irand(110,114));rushRuns=s.rushRuns||0;ambRuns=s.ambRuns||0;
  Object.assign(player,s.player||{});
  roomCache=new Map((s.cache||[]).map(([k,v])=>[+k,v]));
  // Drop cached rooms made before the shorter, shaped-room layout.
  for(const [k,v] of [...roomCache])if(v&&(v.cols>24||!v.shape))roomCache.delete(k);
  encounterDone=new Set(s.encounterDone||[]);if(!s.encounterDone)for(let i=1;i<=room;i++)encounterDone.add(i);
  started=true;dead=false;hidden=null;paused=false;menuOn=false;menuFromTitle=false;autoSaveT=0;
  if(window.StairsFloors)window.StairsFloors.carried=typeof s.stairFloorCarried==="number"?s.stairFloorCarried:0;
  $("dead").style.display="none";$("menuOv").style.display="none";$("start").style.display="none";
  if(s.current.cols>24||!s.current.shape){generate();roomCache.set(room,snapshotRoom())}
  else restoreRoom(s.current);
  if(s.hidden){const hs=s.hidden;hidden=items.find(o=>o.type==="wardrobe"&&Math.abs(o.x-hs.x)<.02&&Math.abs(o.y-hs.y)<.02&&(o.level||0)===(hs.level||0))||null;if(hidden){hidden.frontYaw=hs.frontYaw;hidden.camYaw=hs.camYaw;player.x=hidden.x;player.y=hidden.y}}
  hideYaw=s.hideYaw||0;hidePitch=s.hidePitch||0;hideLookYaw=s.hideLookYaw||0;hideLookPitch=s.hideLookPitch||0;
  rush={state:"wait",t:1e9,x:-3,y:entryY,d:0,dir:1,...(s.rush||{})};amb={state:"wait",t:1e9,x:-3,y:entryY,d:0,dir:1,passes:0,total:0,...(s.amb||{})};
  crP=s.crP||0;crTouchT=s.crTouchT||0;
  hud();
}
function saveSession(i){
  if(i>slotsUnlocked)return;
  try{localStorage.setItem(SESS_KEY+i,JSON.stringify(serializeState()));activeSlot=i;autoSaveT=0;menuSay("Session "+i+" saved.");renderMenu()}
  catch(err){menuSay("Could not save: "+err.message)}
}
function loadSession(i){
  const s=readSlot(i);if(!s){menuSay("That slot is empty.");return}
  if(multiplayer)stopMultiplayer();
  try{activeSlot=i;applyState(s);requestLock();say("Session "+i+" loaded.",2)}
  catch(err){menuSay("Could not load: "+err.message)}
}
function deleteSession(i){
  try{localStorage.removeItem(SESS_KEY+i);if(activeSlot===i)activeSlot=0;menuSay("Session "+i+" deleted.");renderMenu()}
  catch(err){menuSay("Could not delete: "+err.message)}
}
function resetProgress(){
  const ok = (typeof confirm==="function") ? confirm("Reset achievements, buddy unlocks, cleared chapters, modifiers, and all saved sessions?\n\nThis keeps coins/settings.") : true;
  if(!ok) return;
  try{
    const META_KEYS=["doors3d_meta_v1","underescape_meta_v1","stairscape_meta_v1","jurassic_meta_v1"];
    const SESS_PREFIXES=["doors3d_session_v1_","underescape_session_v1_","stairscape_session_v1_","jurassic_session_v1_"];
    Object.keys(localStorage).filter(k=>SESS_PREFIXES.some(p=>k.startsWith(p))).forEach(k=>localStorage.removeItem(k));
    META_KEYS.forEach(k=>{
      try{
        const raw=localStorage.getItem(k);
        if(!raw) return;
        const m=JSON.parse(raw)||{};
        delete m.achievements;
        delete m.unlocks;
        localStorage.setItem(k,JSON.stringify(m));
      }catch(e){}
    });
    ["tne_buddy_type","tne_buddy_variant","tne_rush_buddy_variant","tne_modifiers_v1","tne_series_progress_v1"].forEach(k=>localStorage.removeItem(k));
    document.cookie="tne_shared_achievements_v1=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax";
    document.cookie="tne_series_progress_v1=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax";
  }catch(err){}
  try{ location.reload(); }catch(err){ menuSay("Reset saved. Restart the game."); }
}
// In-page shortcut (works in browser + Electron renderer; no DevTools needed).
addEventListener('keydown', (e) => {
  const del = e.key === 'Delete' || e.key === 'Del' || e.code === 'Delete';
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && del) {
    e.preventDefault();
    resetProgress();
  }
}, true);
function newSession(){
  if(multiplayer)stopMultiplayer();
  AC.resume();activeSlot=1;autoSaveT=0;restart();saveSession(1);say("New session started in slot 1.",2);
}
function buySession(){
  if(coins<1000){menuSay("You need 1000 coins from all sessions.");return}
  coins-=1000;slotsUnlocked++;saveMeta();renderMenu();menuSay("Bought session "+slotsUnlocked+".");hud();
}
function openMenu(fromTitle=false){
  if(menuOn||$("addonOv").style.display==="flex")return;
  menuFromTitle=!!fromTitle;
  if(!fromTitle&&(!started||dead||intro.on))return;
  menuOn=true;paused=true;for(const k in keys)keys[k]=false;
  if(isLocked()&&document.exitPointerLock)document.exitPointerLock();
  document.body.classList.remove("locked");
  $("start").style.display="none";
  $("menuOv").classList.add("vertical");$("menuOv").style.display="flex";renderMenu();menuSay("");
}
function closeMenu(resume=true){
  if(!menuOn)return;
  const wasTitle=menuFromTitle;
  menuOn=false;paused=false;menuFromTitle=false;
  $("menuOv").style.display="none";
  if(wasTitle){$("start").style.display="flex";return}
  if(resume)requestLock();
}
function syncHowHud(){document.body.classList.toggle("howOpen",$("howOv").style.display==="flex")}
function showMain(){
  menuOn=false;paused=false;menuFromTitle=false;
  $("menuOv").style.display="none";$("settingsOv").style.display="none";$("howOv").style.display="none";$("addonOv").style.display="none";$("dead").style.display="none";
  $("start").style.display="flex";syncHowHud();
}
function quitToMenu(){
  if(multiplayer)mpSend({type:"quit",id:myID,presence:myID});
  if(activeSlot>0)try{saveSession(activeSlot)}catch(err){}
  if(multiplayer)stopMultiplayer();
  stopAI();stopDeathGlyphs();stopDeathSound();deathReturnT=0;
  started=false;dead=false;hidden=null;replay=false;freeCam=false;recording=false;
  for(const k in keys)keys[k]=false;
  showMain();hud();
}
function syncBuddySettingsUI(){
  const type = (window.CritlingBuddy?.getType?.() || window.buddyType || "critling");
  const cv = window.critlingBuddyVariant || "default";
  const rv = window.rushBuddyVariant || "rush";
  document.querySelectorAll("[data-buddy-type]").forEach(btn=>{
    btn.classList.toggle("active", btn.getAttribute("data-buddy-type")===type);
  });
  document.querySelectorAll("[data-buddy-variant]").forEach(btn=>{
    btn.classList.toggle("active", type==="critling" && btn.getAttribute("data-buddy-variant")===cv);
  });
  document.querySelectorAll("[data-rush-variant]").forEach(btn=>{
    btn.classList.toggle("active", type==="rush" && btn.getAttribute("data-rush-variant")===rv);
  });
  const rushRow = $("rushVariantRow"); if(rushRow) rushRow.style.display = type==="rush" ? "" : "none";
  const critRow = $("critlingVariantRow"); if(critRow) critRow.style.display = type==="critling" ? "" : "none";
}
function selectBuddyType(type){
  try{
    if(type==='critling'){
      if(window.BuddyUnlocks && !window.BuddyUnlocks.canUseBuddyType('critling')){ say('Locked: crucify a Cratling first to unlock Critling.',2.2); syncBuddySettingsUI(); return; }
    }
    if(type==='trolios'){
      if(window.BuddyUnlocks && !window.BuddyUnlocks.canUseBuddyType('trolios')){ say('Locked: find the secret troll room and survive it.',2.2); syncBuddySettingsUI(); return; }
    }
    window.CritlingBuddy?.setType?.(type); window.buddyType=type;
  }catch{}
  syncBuddySettingsUI();
}
function selectCritlingVariant(v){
  try{
    if(window.BuddyUnlocks && !window.BuddyUnlocks.canUseCritlingVariant(v)){
      say(window.BuddyUnlocks.lockedMessage(v), 2.2);
      syncBuddySettingsUI();
      return;
    }
    window.CritlingBuddy?.setCritlingVariant?.(v); window.critlingBuddyVariant = v; window.buddyType='critling';
  }catch{}
  syncBuddySettingsUI();
}
function selectRushVariant(v){
  try{ window.CritlingBuddy?.setRushVariant?.(v); window.rushBuddyVariant = v; window.buddyType='rush'; }catch{}
  syncBuddySettingsUI();
}
window.selectBuddyType=selectBuddyType;
window.selectCritlingVariant=selectCritlingVariant;
window.selectRushVariant=selectRushVariant;

function openSettings(from){
  settingsBack=from;$("start").style.display="none";$("menuOv").style.display="none";$("addonOv").style.display="none";
  $("brightIn").value=brightness;$("volIn").value=volume;$("flashIn").value=flashColor;$("nameIn").value=playerName||"";$("mobileIn").checked=mobileControls;$("lagIn").checked=movementLag;$("filmIn").checked=filmStaticOn;$("editLayoutIn").checked=layoutEdit;$("layoutText").value=JSON.stringify(effectiveTouchLayout(),null,2);$("aiIn").checked=aiPartnerOn;$("aiKeyIn").value="";$("aiProviderIn").value=aiProviderChoice;$("aiModelIn").value=aiModel;syncAIButtons();
  $("brightVal").textContent=Number(brightness).toFixed(2);$("volVal").textContent=Math.round(volume*100)+"%";
  $("avatarVal").textContent=avatarGender;applyAvatarGender();
  syncBuddySettingsUI();
  $("settingsOv").style.display="flex";
}
function revealLayoutTools(){
  if(!secretUnlocked)return;
  const t=$("layoutTools"),open=t.style.display!=="block";
  t.style.display=open?"block":"none";$("layoutGear").textContent=open?"✓":"⌘";
  $("layoutText").value=JSON.stringify(effectiveTouchLayout(),null,2);
}
async function copyTouchLayout(){
  if(!secretUnlocked)return;
  const txt=JSON.stringify(effectiveTouchLayout(),null,2);$("layoutText").value=txt;
  try{await navigator.clipboard.writeText(txt);say("Layout copied",1.6)}
  catch(err){$("layoutText").select();try{document.execCommand("copy");say("Layout copied",1.6)}catch(e){say("Select and copy the text",2)}}
}
function pasteTouchLayout(){
  if(!secretUnlocked)return;
  try{touchLayout=normalizeLayout(JSON.parse($("layoutText").value));applyTouchLayout();saveMeta();$("layoutText").value=JSON.stringify(touchLayout,null,2);say("Layout pasted",1.6)}
  catch(err){say("Invalid layout text",2)}
}
function resetTouchLayout(){
  if(!secretUnlocked)return;
  touchLayout=innerWidth<SMALL_LAYOUT_W?responsiveTouchLayout():JSON.parse(JSON.stringify(DEFAULT_TOUCH_LAYOUT));
  applyTouchLayout();saveMeta();$("layoutText").value=JSON.stringify(touchLayout,null,2);say("Layout reset",1.6);
}
function toggleAvatarGender(){
  avatarGender=avatarGender==="male"?"female":"male";
  applyAvatarGender();saveMeta();
  $("avatarVal").textContent=avatarGender;
}
function saveSettings(){
  brightness=clamp(+$("brightIn").value||1,.3,3);
  volume=clamp(+$("volIn").value||0,0,1);
  flashColor=$("flashIn").value||"#5a6066";
  mobileControls=!!$("mobileIn").checked;
  movementLag=!!$("lagIn").checked;
  filmStaticOn=!!$("filmIn").checked;applyFilmStatic();
  layoutEdit=!!$("editLayoutIn").checked;if(layoutEdit){mobileControls=true;$("mobileIn").checked=true}
  aiProviderChoice=$("aiProviderIn").value||"auto";
  aiModel=($("aiModelIn").value||"").trim();
  if($("aiIn").checked){
    const typed=($("aiKeyIn").value||"").trim();
    if(!aiApiKey&&!typed){say("Enter the AI API key",2);syncAIButtons();closeSettings();return}
    if(typed)aiApiKey=typed;
    aiWanted=true;$("aiKeyIn").value="";
    if(started)spawnAI();else say("AI PARTNER will spawn when the game starts",2);
  }else stopAI();
  const rawName=($("nameIn").value||"").trim();
  playerName=rawName?cleanName(rawName):"";
  myName=playerName||("P"+myID.slice(0,3));
  $("nameIn").value=playerName;
  applySettings();saveMeta();
  $("brightVal").textContent=brightness.toFixed(2);$("volVal").textContent=Math.round(volume*100)+"%";
  closeSettings();
}
function closeSettings(){
  $("settingsOv").style.display="none";
  if(settingsBack==="menu"){
    $("menuOv").style.display="flex";
    if(!menuOn){menuOn=true;paused=true;renderMenu()}
  }else showMain();
}
function openHow(){$("start").style.display="none";$("howOv").style.display="flex";syncHowHud()}
function closeHow(){$("howOv").style.display="none";showMain()}

addEventListener("keydown",e=>{
  if(e.target.tagName==="INPUT")return;
  const k=e.key.toLowerCase();
  if((multiplayer||aiPartnerOn)&&k==="t"){e.preventDefault();openChat();return}
  if($("addonOv").style.display==="flex"){if(k==="escape"||k==="o"){e.preventDefault();closeAddons()}return}
  if($("settingsOv").style.display==="flex"){if(k==="escape"||k==="enter"){e.preventDefault();closeSettings()}return}
  if($("howOv").style.display==="flex"){if(k==="escape"||k==="enter"){e.preventDefault();closeHow()}return}
  // Hidden room-99 jump. No UI: Alt+Shift+9 (or Alt+Shift+Numpad9).
  if(e.altKey&&e.shiftKey&&(e.code==="Digit9"||e.code==="Numpad9")){
    e.preventDefault();
    if(started&&!dead&&!menuOn&&!paused&&!hidden&&!replay&&!freeCam&&!intro.on&&!preloading&&!caveEnding&&(typeof libLockOpen==="undefined"||!libLockOpen)){
      whoopStop();ambStop();crStop();stepSnd(false);
      roomCache.delete(99);encounterDone.delete(99);
      minRoom=Math.min(minRoom,99);
      room=99;player.level=0;player.floorH=0;player.x=1.5;player.y=CY+.5;exitMsgT=0;
      generate();scheduleEncounters();hud();say("Room 99.",2);
    }
    return;
  }
  if(k==="o"&&started&&!dead&&!menuOn){e.preventDefault();openAddons("game");return}
  if(menuOn){if(k==="escape"||k==="m"||k==="tab"){e.preventDefault();closeMenu(true)}return}
  if(k==="m"||k==="tab"){e.preventDefault();openMenu();return}
  keys[k]=true;
  if(k.startsWith("arrow"))e.preventDefault();
  if(!started)return;
  if(intro.on){if(k===" "||k==="enter"||k==="escape"){e.preventDefault();introEnd()}return}
  if(k==="escape"){e.preventDefault();openMenu();return}
  if(/^[1-4]$/.test(k)){selectSlot(+k);return}
  if(k==="b" && !freeCam && !replay){ e.preventDefault(); try{ selectSlot(4); }catch{} return; }
  if(k==="g" && !freeCam && !replay && !menuOn){ e.preventDefault(); try{ window.CritlingBuddy && window.CritlingBuddy.shootTrolios && window.CritlingBuddy.shootTrolios(); }catch{} return; }
  if((freeCam||replay)&&(k==="e"||k==="r"))return;
  if(k==="e")interact();
  if(k==="r" && !onlineMode){if(dead)restart();else{generate();scheduleEncounters()}}
});
addEventListener("keyup",e=>keys[e.key.toLowerCase()]=false);
