/* The No Escape — Chat log and AI provider/model helpers */
let chatHidden=false,lastChatUIKey="";
try{chatHidden=localStorage.getItem("tneChatHidden")==="1"}catch(err){}
function chatActive(){return !!(multiplayer||aiPartnerOn)}
function syncChatUI(){
  const panel=$("mpChat"),btn=$("chatToggleBtn");if(!panel||!btn)return;
  const active=chatActive();
  const blocked=!!menuOn||["menuOv","settingsOv","howOv","addonOv"].some(id=>{const e=$(id);return e&&e.style.display==="flex"});
  const visible=active&&!blocked&&!chatHidden;
  const key=[active,blocked,chatHidden].join("|");
  if(key===lastChatUIKey)return;
  lastChatUIKey=key;
  panel.style.display=visible?"block":"none";
  btn.style.display=active&&!blocked?"block":"none";
  btn.textContent=chatHidden?"CHAT":"HIDE";
  btn.setAttribute("aria-label",chatHidden?"Show chat":"Hide chat");
  btn.setAttribute("aria-pressed",chatHidden?"false":"true");
  document.body.classList.toggle("chatOpen",visible);
}
function setChatVisible(on){
  chatHidden=!on;
  try{localStorage.setItem("tneChatHidden",chatHidden?"1":"0")}catch(err){}
  syncChatUI();
  if(on&&chatActive()){try{$("chatIn").focus()}catch(err){}}
}
function toggleChat(){setChatVisible(chatHidden)}
function lerpAngle(a,b,t){const d=((b-a+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI;return a+d*t}
function chatAdd(text){
  const l=$("chatLog");if(!l)return null;
  const d=document.createElement("div");d.textContent=censorText(text);l.appendChild(d);
  while(l.children.length>40)l.removeChild(l.firstChild);
  l.scrollTop=l.scrollHeight;return d;
}
function aiSay(t){if(aiPartnerOn)chatAdd("AI PARTNER: "+t)}
function getAIProvider(){
  const p=aiProviderChoice||"auto";
  if(p!=="auto")return p;
  const k=aiApiKey||"";
  if(/^gsk_/.test(k))return "groq";
  if(/^sk-or-/.test(k))return "openrouter";
  if(/^sk-ant-/.test(k))return "anthropic";
  if(/^AIza/.test(k))return "gemini";
  return "openai";
}
function getAIModel(p){
  if(aiModel)return aiModel;
  return({groq:"openai/gpt-oss-120b",openai:"gpt-4o-mini",openrouter:"openai/gpt-4o-mini",gemini:"gemini-2.0-flash",anthropic:"claude-3-5-haiku-latest"})[p]||"openai/gpt-oss-120b";
}
function aiMessages(){
  const out=[];
  for(const m of aiHistory){
    const role=m.role==="assistant"?"assistant":"user",text=String(m.content||"").slice(0,700);
    if(out.length&&out[out.length-1].role===role)out[out.length-1].content+="\n"+text;
    else out.push({role,content:text});
  }
  return out.slice(-10);
}
function aiSystem(){
  return "You are AI PARTNER, a second player in a 3D DOORS co-op game. Control your body by replying with JSON only: {\"say\":\"1-2 short sentences\",\"actions\":[{\"type\":\"goto\",\"x\":12,\"y\":10}]}. Valid action types: goto (tile x,y), key, drawer, gold, battery, cross, hide, leave_hide, unlock, exit, follow, wait (seconds), stop, face (yaw radians). Actions run in order and move the AI avatar through the real map; do not claim an action you did not request. Live state: room "+room+", keys "+keyCount+"/"+keysNeed+", front door "+(locked?"locked":"open")+", gold "+gold+", crucifix "+(hasCross?"yes":"no")+", danger "+(aiDanger()?"yes":"no")+", player at "+player.x.toFixed(1)+","+player.y.toFixed(1)+", you at "+(ai?ai.x.toFixed(1)+","+ai.y.toFixed(1):"spawning")+". Never reveal or repeat any API key.";
}
async function aiFetch(url,opts){
  const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),12000);
  try{
    const res=await fetch(url,{...opts,signal:ac.signal});
    const txt=await res.text();let data=null;
    try{data=txt?JSON.parse(txt):{}}catch(err){}
    if(!res.ok){
      const m=(data&&data.error&&data.error.message)||(typeof txt==="string"?txt.slice(0,160):"");
      throw new Error("HTTP "+res.status+": "+m);
    }
    return data||{};
  }finally{clearTimeout(timer)}
}
async function aiCall(text){
  const p=getAIProvider(),key=aiApiKey,model=getAIModel(p),msgs=aiMessages(),sys=aiSystem();
  if(p==="gemini"){
    const contents=msgs.map(m=>({role:m.role==="assistant"?"model":"user",parts:[{text:m.content}]}));
    const d=await aiFetch("https://generativelanguage.googleapis.com/v1beta/models/"+encodeURIComponent(model)+":generateContent",{
      method:"POST",headers:{"content-type":"application/json","x-goog-api-key":key},
      body:JSON.stringify({systemInstruction:{parts:[{text:sys}]},contents,generationConfig:{maxOutputTokens:260,temperature:.7}})
    });
    return String((d.candidates&&d.candidates[0]&&d.candidates[0].content&&d.candidates[0].content.parts&&d.candidates[0].content.parts[0]&&d.candidates[0].content.parts[0].text)||"").trim();
  }
  if(p==="anthropic"){
    const d=await aiFetch("https://api.anthropic.com/v1/messages",{
      method:"POST",headers:{"content-type":"application/json","x-api-key":key,"anthropic-version":"2023-06-01","anthropic-dangerous-direct-browser-access":"true"},
      body:JSON.stringify({model,max_tokens:260,system:sys,messages:msgs})
    });
    return String((d.content&&d.content[0]&&d.content[0].text)||"").trim();
  }
  const url=p==="groq"?"https://api.groq.com/openai/v1/chat/completions":
    p==="openrouter"?"https://openrouter.ai/api/v1/chat/completions":
    "https://api.openai.com/v1/chat/completions";
  const d=await aiFetch(url,{
    method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+key},
    body:JSON.stringify({model,messages:[{role:"system",content:sys},...msgs],max_tokens:260,temperature:.7})
  });
  return String((d.choices&&d.choices[0]&&d.choices[0].message&&d.choices[0].message.content)||"").trim();
}
function aiFallback(t){
  const s=String(t||"").toLowerCase();
  if(/key|keys/.test(s))return "I'll grab any loose keys and open drawers until we have "+(keysNeed-keyCount)+" more.";
  if(/door|exit|next|room/.test(s))return locked?(keyCount>=keysNeed?"We have enough keys — I'll open the padlock.":"We still need "+(keysNeed-keyCount)+" key(s) before the door opens."):"The door is open — I'll go through to room "+(room+1)+".";
  if(/hide|rush|ambush|crat|entity|danger/.test(s))return "I'll hide in the nearest wardrobe until the danger is gone.";
  return "I'm here in room "+room+" with "+keyCount+"/"+keysNeed+" keys. Tell me what to check and I'll handle it.";
}
function aiFallbackActions(t){
  const s=String(t||"").toLowerCase();
  if(/hide|rush|ambush|crat|danger/.test(s))return[{type:"hide"}];
  const out=[],m=s.match(/(?:go to|goto|walk to|move to)\s*(\d+(?:\.\d+)?)\s*[, ]\s*(\d+(?:\.\d+)?)/);
  if(m)out.push({type:"goto",x:+m[1],y:+m[2]});
  if(/unlock|open (the )?(door|padlock|lock)|padlock/.test(s))out.push({type:"unlock"});
  if(/exit|next room|go through|through the door/.test(s))out.push({type:"exit"});
  if(/key/.test(s))out.push({type:"key"});
  if(/drawer|search/.test(s))out.push({type:"drawer"});
  if(/gold|coin/.test(s))out.push({type:"gold"});
  if(/battery|flash/.test(s))out.push({type:"battery"});
  if(/cross|crucifix/.test(s))out.push({type:"cross"});
  if(/follow|come|behind|stay with/.test(s))out.push({type:"follow"});
  if(/stop|wait|hold/.test(s))out.push({type:"wait",seconds:1});
  return out.slice(0,4)
}
function aiParseControl(reply){
  const text=String(reply||"").trim(),fence=text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const src=fence?fence[1]:text;
  let j=null;
  try{const a=src.indexOf("{"),b=src.lastIndexOf("}");if(a>=0&&b>a)j=JSON.parse(src.slice(a,b+1))}catch(err){}
  const actions=Array.isArray(j&&j.actions)?j.actions:Array.isArray(j)?j:[];
  return{say:String((j&&(j.say||j.text||j.message))||"").trim(),actions}
}
function aiApplyControl(reply,fallbackText){
  const p=aiParseControl(reply);
  const plain=String(reply||"").replace(/```[\s\S]*?```/g,"").replace(/\{[\s\S]*\}/g,"").trim();
  const say=p.say||plain||fallbackText||"On it.";
  const actions=p.actions.length?p.actions:aiFallbackActions(say+" "+String(fallbackText||""));
  aiSay(say);
  aiHistory.push({role:"assistant",content:say+(actions.length?" [actions: "+actions.map(a=>String((a&&a.type)||"")).join(",")+"]":"")});
  aiRunControl(actions,say)
}
async function aiRespond(t){
  if(!aiPartnerOn)return;
  const msg=String(t||"").trim().slice(0,600);if(!msg)return;
  if(aiBusy){aiSay("One second — I'm still answering your last message.");return}
  aiHistory.push({role:"user",content:msg});if(aiHistory.length>12)aiHistory.shift();
  if(!aiApiKey){
    setTimeout(()=>{const say=aiFallback(msg);aiSay(say);aiRunControl(aiFallbackActions(msg),say);aiHistory.push({role:"assistant",content:say})},400);
    return
  }
  aiBusy=true;const pending=chatAdd("AI PARTNER: thinking…");
  try{
    const ans=(await aiCall(msg)).slice(0,1200);
    if(pending&&pending.parentNode)pending.parentNode.removeChild(pending);
    if(!ans)throw new Error("empty");
    aiApplyControl(ans,aiFallback(msg));
  }catch(err){
    if(pending&&pending.parentNode)pending.parentNode.removeChild(pending);
    let why=String(err&&err.message||err).slice(0,160);
    if(aiApiKey)why=why.split(aiApiKey).join("[KEY]");
    const say=aiFallback(msg)+" (AI API: "+why+")";
    aiSay(say);aiRunControl(aiFallbackActions(msg),say)
  }finally{aiBusy=false}
}
function openChat(){if(!chatActive())return;setChatVisible(true)}
function sendChat(){
  const i=$("chatIn"),t=censorText((i.value||"").trim());if(!t)return;
  if(multiplayer)mpSend({type:"chat",text:t});else aiRespond(t);
  chatAdd(myName+": "+t);i.value="";i.blur();
}
$("chatIn").addEventListener("keydown",e=>{
  if(e.key==="Enter"){e.preventDefault();sendChat()}
  if(e.key==="Escape"){e.preventDefault();$("chatIn").value="";$("chatIn").blur()}
});
