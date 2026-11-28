/* The No Escape — Core helpers, WebAudio engine, sound loading, door creak */
const AC=new(window.AudioContext||window.webkitAudioContext)();
const masterGain=AC.createGain();masterGain.connect(AC.destination);
const SFX={};let stepSrc=null,whoopSrc=null;
// Declared early so draw code can read these before the ending script loads.
var caveEnding=false,cavePhase="",fallV=0,fallY=0,endT=0,landT=0,fallDust=[],room100Anim=null,custT=0,worldResetSent=false;
function b64buf(b){const t=atob(b),u=new Uint8Array(t.length);for(let i=0;i<t.length;i++)u[i]=t.charCodeAt(i);return u.buffer}

// Chat safety: mask only the bad word, and remove links before anything is shown.
const LINK_RE=/(?:https?:\/\/|wss?:\/\/|ftp:\/\/|www\.)[^\s<>"']+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|io|co|xyz|top|ru|cn|info|biz|me|tv|cc|gg|ly|ws|sh|st|su|onion|dev|app|link|click|site|online|club|icu|pw|live|world|today|stream|download|porn|xxx|adult|casino|bet|gambling)(?::\d+)?(?:\/[^\s<>"']*)?/gi;
const BAD_SITE_RE=/\b(?:pornhub|xvideos|redtube|youporn|tube8|spankbang|chaturbate|onlyfans|brazzers|4chan|8kun|kiwifarms|thepiratebay|1337x|darkweb|darknet|ipgrabber|ipgrab|bitly|tinyurl|isgd|rule\s*34|r34)\b/gi;
const CURSE_BASES=[
  "motherfucker","motherfuck","mothafucker","mothafucka","mothafuck","mothfucker","mothfuck","mothfuc","mthfck","mthfucker",
  "fucker","fucking","fuckyou","fuckoff","fuckface","fucktard","fuck","fuk","fck","fcuk","fucc","fuxk",
  "bastard","bastardo","asshole","asswhole","ashole","a55hole","dumbass","jackass","asswipe","shithead","dipshit","shitbag","bullshit",
  "bitch","biatch","b!tch","cunt","cunnt","dick","dik","cock","cok","pussy","pusy","slut","slutty","whore","wh0re","prick","twat","wank","wanker","bollocks","bugger",
  "nigger","nigga","niggah","chink","spick","kike","wetback","tranny","dyke","coon","faggot","fagg","retard","retarded","rape","rapist","raped",
  "shit","shite","shitty","crap","crappy","damn","damned","piss","pissed","wtf","stfu","kys","kms"
].sort((a,b)=>b.length-a.length);
const LEET_FRAG={a:"[a@4]",b:"[b8]",c:"(?:c|k)",e:"[e3]",f:"f",g:"[g9]",h:"h",i:"[i1!]",k:"k",l:"[l1!]",m:"m",n:"n",o:"[o0]",p:"p",r:"r",s:"[s$5]",t:"[t7]",u:"[uv]",v:"v",w:"w",x:"x",y:"y",z:"z"};
function curseFrag(word){return [...word.toLowerCase()].map(ch=>(LEET_FRAG[ch]||ch)+"+").join("[\\W_]*")}
const BAD_WORD_RE=new RegExp("\\b(?:"+CURSE_BASES.map(curseFrag).join("|")+")(?:s|es|ing|ed|er|ers|ish|a|ah|in|n|yy)?\\b","gi");
function maskText(m){return String(m).replace(/[^\s]/g,"*")}
function censorText(value){
  let s=String(value==null?"":value);
  s=s.replace(LINK_RE,"[BLOCKED LINK]");
  s=s.replace(BAD_SITE_RE,maskText);
  s=s.replace(BAD_WORD_RE,maskText);
  return s;
}
async function loadSnd(k,src){
  try{
    const r=await fetch(src,{cache:"force-cache"});
    const buf=await r.arrayBuffer();
    AC.decodeAudioData(buf,b=>{SFX[k]=b},()=>{});
  }catch(err){}
}
function startSrc(buf,vol,loop){const s=AC.createBufferSource(),g=AC.createGain();s.buffer=buf;s.loop=loop;g.gain.value=vol;s.connect(g);g.connect(masterGain);s.start();return s}
function clickSnd(on){
  if(AC.state==="suspended")try{AC.resume()}catch(e){}
  const t0=AC.currentTime;
  for(let i=0;i<2;i++){
    const t=t0+i*.055,o=AC.createOscillator(),g=AC.createGain();
    o.type="square";
    o.frequency.setValueAtTime((on?880:680)+i*220,t);
    o.frequency.exponentialRampToValueAtTime(130,t+.035);
    g.gain.setValueAtTime(.0001,t);
    g.gain.exponentialRampToValueAtTime(.16,t+.004);
    g.gain.exponentialRampToValueAtTime(.0001,t+.042);
    o.connect(g);g.connect(masterGain);o.start(t);o.stop(t+.05);
  }
}
let lastCreakT=-1;
function doorCreak(){
  if(AC.state==="suspended")try{AC.resume()}catch(e){}
  const now=AC.currentTime;if(now-lastCreakT<.14)return;lastCreakT=now;
  const dur=.58,n=Math.floor(AC.sampleRate*dur),buf=AC.createBuffer(1,n,AC.sampleRate),d=buf.getChannelData(0);
  for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*(.25+.75*Math.sin(Math.PI*i/n));
  const src=AC.createBufferSource();src.buffer=buf;
  const bp=AC.createBiquadFilter();bp.type="bandpass";bp.Q.value=7;
  bp.frequency.setValueAtTime(380,now);bp.frequency.linearRampToValueAtTime(1180,now+dur*.7);bp.frequency.linearRampToValueAtTime(620,now+dur);
  const ng=AC.createGain();ng.gain.setValueAtTime(.0001,now);ng.gain.exponentialRampToValueAtTime(.13,now+.05);ng.gain.exponentialRampToValueAtTime(.0001,now+dur);
  src.connect(bp);bp.connect(ng);ng.connect(masterGain);src.start(now);src.stop(now+dur);
  const o=AC.createOscillator(),og=AC.createGain();o.type="sawtooth";
  o.frequency.setValueAtTime(110,now);o.frequency.linearRampToValueAtTime(74,now+dur);
  og.gain.setValueAtTime(.0001,now);og.gain.exponentialRampToValueAtTime(.04,now+.06);og.gain.exponentialRampToValueAtTime(.0001,now+dur);
  o.connect(og);og.connect(masterGain);o.start(now);o.stop(now+dur);
}
function stepSnd(on,fast){
  if(on){
    if(!SFX.step)return;
    if(!stepSrc)stepSrc=startSrc(SFX.step,.6,true);
    stepSrc.playbackRate.value=fast?1.5:1;
  }else if(stepSrc){try{stepSrc.stop()}catch(e){}stepSrc=null}
}
function whoopStop(){if(whoopSrc){try{whoopSrc.stop()}catch(e){}whoopSrc=null}}
function whoopPlay(){whoopStop();if(SFX.whoop)whoopSrc=startSrc(SFX.whoop,1,false)}
loadSnd("step","assets/sounds/step.wav");loadSnd("whoop","assets/sounds/whoop.wav");
let ambSrc=null;
loadSnd("jungle","assets/sounds/jungle.wav");
function ambStop(){if(ambSrc){try{ambSrc.stop()}catch(e){}ambSrc=null}}
function ambPlay(){ambStop();if(SFX.jungle)ambSrc=startSrc(SFX.jungle,1,true)}
loadSnd("darklight","assets/sounds/darklight.wav")
loadSnd("librarySuspense","assets/sounds/library-suspense.wav?v=18");
loadSnd("room100Music","assets/sounds/room100-suspense.wav?v=2");

// Cratling proximity sounds: FAR -> kindoffar -> kindofnear -> NEAR. Red essence = amplified + robotic.
const cIn=AC.createGain(),cDry=AC.createGain(),cRing=AC.createGain(),cShape=AC.createWaveShaper(),cWet=AC.createGain(),cOut=AC.createGain();
cIn.connect(cDry);cDry.connect(cOut);
cIn.connect(cRing);cRing.gain.value=0;
{const o=AC.createOscillator();o.type="square";o.frequency.value=40;o.connect(cRing.gain);o.start();
 const cv=new Float32Array(1024);for(let i=0;i<1024;i++){const x=i/512-1;cv[i]=Math.tanh(x*7)}
 cShape.curve=cv;cRing.connect(cShape);cShape.connect(cWet);cWet.connect(cOut);cOut.connect(masterGain)}
cWet.gain.value=0;
let crSrc=null,crTier=-1,crStart=0;
loadSnd("cs0","assets/sounds/cs0.wav");loadSnd("cs1","assets/sounds/cs1.wav");loadSnd("cs2","assets/sounds/cs2.wav");loadSnd("cs3","assets/sounds/cs3.wav");
function crStop(){if(crSrc){try{crSrc.stop()}catch(e){}crSrc=null}crTier=-1;cIn.gain.value=0;cDry.gain.value=0;cWet.gain.value=0;cOut.gain.value=0}
function crUpdate(){
  if(dead||!crats.length){if(crSrc)crStop();return}
  let nd=1e9;for(const c of crats)nd=Math.min(nd,Math.hypot(c.x-player.x,c.y-player.y));
  const p=crP/3;
  const tier=p>0?3:nd<3?3:nd<6?2:nd<10?1:0;
  const buf=SFX["cs"+tier];if(!buf)return;
  if(tier!==crTier){
    const off=crSrc?(AC.currentTime-crStart)%buf.duration:0;
    if(crSrc){try{crSrc.stop()}catch(e){}}
    crSrc=AC.createBufferSource();crSrc.buffer=buf;crSrc.loop=true;crSrc.connect(cIn);
    crStart=AC.currentTime-off;crSrc.start(0,off);crTier=tier;
  }
  cIn.gain.value=[.3,.5,.75,1][tier];
  cDry.gain.value=1-p;cWet.gain.value=p;cOut.gain.value=1+p*3;
  crSrc.playbackRate.value=1-p*.2;
}

// ===== 3D ENGINE =====
