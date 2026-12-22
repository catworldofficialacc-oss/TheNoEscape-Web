/* The No Escape — Game music.
 * Built on the existing WebAudio bus:
 *   menu    : the two pieces made for this game (title theme + cave theme)
 *             rotate randomly each time the front-end is entered, played softer.
 *   ambient : the in-game bed — a new, deliberately sparse and subtle piece:
 *             room tone, a building groan, a distant door creak, three far-off
 *             knocks and whisper swells. No melody, no steady beat, no bells.
 * All loops are seamless (tail crossfaded into the head), normalized, and
 * honour the master volume setting. The Library (room 50) and Room 100 keep
 * their own soundtracks.
 */
(function(){
  'use strict';

  const SR=22050, TAU=Math.PI*2;
  const MENU_VOL=0.42;    // title theme, when played in-game
  const THEME_VOL=0.55;   // cave theme, when played in-game
  const AMB_VOL=0.5;      // in-game bed — subtle
  const MENU_SCALE=0.75;  // both menu tracks sit back while in the menu
  const MENU_POOL=['menu','theme'];
  let menuBuf=null,themeBuf=null,ambBuf=null;
  let src=null,gain=null,track='',wanted=null,menuIndex=-1,inMenuMode=false;

  /* Render a seamless loop. The last `xfade` seconds are crossfaded into the
     head so wrapping from the end back to the start never clicks or dips. */
  function makeLoop(secs,render,xfade){
    const n=Math.round(secs*SR),x=Math.round((xfade||2)*SR),total=n+x;
    const tmp=new Float32Array(total);
    render(tmp,SR,total);
    const buf=AC.createBuffer(1,n,SR),d=buf.getChannelData(0);
    for(let i=0;i<n;i++)d[i]=tmp[i];
    for(let i=0;i<x;i++){
      const k=i/x;
      d[i]=tmp[i]*k+tmp[n+i]*(1-k);
    }
    let peak=0;
    for(let i=0;i<n;i++){const a=d[i]<0?-d[i]:d[i];if(a>peak)peak=a}
    if(peak>1e-6){const g=0.88/peak;for(let i=0;i<n;i++)d[i]*=g}
    return buf;
  }

  /* ---------- menu track A: cold title theme ---------- */
  function makeMenu(){
    const secs=58;
    const bells=[220.00,196.00,174.61,164.81,146.83,110.00];
    return makeLoop(secs,(d,sr,N)=>{
      let nz=0;
      for(let i=0;i<N;i++){
        const t=i/sr;
        const drift=.5+.5*Math.sin(TAU*t/19);
        let v=Math.sin(TAU*55*t)*0.09
             +Math.sin(TAU*55.6*t+1.3)*0.07
             +Math.sin(TAU*82.41*t+.6)*0.032*(.4+.6*drift)
             +Math.sin(TAU*110.0*t+2.1)*0.02*drift;
        const sp=t%14.5;
        if(sp<7){
          const env=Math.pow(Math.sin(Math.PI*sp/7),2);
          v+=Math.sin(TAU*130.81*t+Math.sin(TAU*.7*t)*2)*env*0.017;
        }
        const bi=Math.floor(t/7.25)%bells.length,bd=t%7.25,bf=bells[bi];
        const strike=Math.exp(-bd*1.05)*Math.min(1,bd*140);
        v+=(Math.sin(TAU*bf*bd)*0.05
           +Math.sin(TAU*bf*2.76*bd+.7)*0.015
           +Math.sin(TAU*bf*5.4*bd+1.9)*0.006)*strike;
        if(bd>1.6){
          const ed=bd-1.6;
          v+=Math.sin(TAU*bf*ed)*Math.exp(-ed*1.4)*0.014;
        }
        nz=nz*.994+(Math.random()*2-1)*.006;
        v+=nz*0.2*(.5+.5*drift);
        d[i]=v;
      }
    },2.4);
  }

  /* ---------- menu track B: cave theme ---------- */
  function makeTheme(){
    const secs=52;
    return makeLoop(secs,(d,sr,N)=>{
      let nz=0,air=0;
      for(let i=0;i<N;i++){
        const t=i/sr;
        const drift=.5+.5*Math.sin(TAU*t/13.5);
        const drift2=.5+.5*Math.sin(TAU*t/9.2+1.1);
        let v=Math.sin(TAU*49*t)*0.075
             +Math.sin(TAU*49.4*t+1.7)*0.06*(.4+.6*drift2);
        const trem=.5+.5*Math.sin(TAU*t/4.6);
        v+=(Math.sin(TAU*98*t)+.7*Math.sin(TAU*103.83*t+1.2))*0.014*trem*drift;
        const hb=t%2.86;
        const thump=(Math.exp(-hb*9)+.45*Math.exp(-Math.pow((hb-.3)/.07,2)))*Math.min(1,hb*24);
        v+=Math.sin(TAU*44*t+Math.sin(TAU*1.3*t))*thump*0.075;
        const cp=t%12.8;
        if(cp<0.55){
          const env=Math.exp(-cp*9)*Math.min(1,cp*160);
          v+=(Math.sin(TAU*523.25*cp)+.6*Math.sin(TAU*741*cp+1.3))*env*0.022;
        }
        const wp=t%9.5;
        nz=nz*.99+(Math.random()*2-1)*.008;
        if(wp<2.4){
          const env=Math.sin(Math.PI*wp/2.4);
          v+=nz*env*0.22;
        }
        const fp=t%26;
        if(fp<5.5){
          const env=Math.sin(Math.PI*fp/5.5);
          v+=Math.sin(TAU*(61.74+2*Math.sin(TAU*fp/5.5))*t)*env*0.02;
        }
        air=air*.997+(Math.random()*2-1)*.003;
        v+=air*0.16*(.4+.6*drift);
        d[i]=v;
      }
    },2.2);
  }

  /* ---------- in-game bed: sparse, textural, no melody ---------- */
  function makeAmbient(){
    const secs=44;
    return makeLoop(secs,(d,sr,N)=>{
      let nz=0,air=0;
      for(let i=0;i<N;i++){
        const t=i/sr;
        const drift=.5+.5*Math.sin(TAU*t/21);
        // room tone: low hum, barely there
        let v=Math.sin(TAU*49*t)*0.045*drift
             +Math.sin(TAU*98.4*t+.7)*0.018*drift;
        // the building settling every 19.3s
        const gp=t%19.3;
        if(gp<2.6){
          const env=Math.sin(Math.PI*gp/2.6);
          v+=Math.sin(TAU*(23+3*Math.sin(TAU*gp/2.6))*gp)*env*0.07;
        }
        // a distant door, slowly opening, every 15.3s
        const cp=t%15.3;
        if(cp<1.0){
          const env=Math.sin(Math.PI*cp/1.0);
          const f=190-55*(cp/1.0);
          v+=Math.sin(TAU*f*cp+Math.sin(TAU*11*cp)*2.5)*env*0.04;
        }
        // three soft knocks, far away, every 23.1s
        const kp=t%23.1;
        for(let k=0;k<3;k++){
          const dt=kp-k*0.26;
          if(dt>0&&dt<0.5){
            const env=Math.exp(-dt*14)*Math.min(1,dt*200);
            v+=Math.sin(TAU*68*dt)*env*0.05;
          }
        }
        // a whisper that swells and fades every 10.7s
        nz=nz*.99+(Math.random()*2-1)*.009;
        const wp=t%10.7;
        if(wp<2.8){
          const env=Math.pow(Math.sin(Math.PI*wp/2.8),2);
          v+=nz*env*0.24;
        }
        // stale air
        air=air*.997+(Math.random()*2-1)*.003;
        v+=air*0.14*(.4+.6*drift);
        d[i]=v;
      }
    },2.4);
  }

  function stop(fade){
    const s=src,g=gain;
    src=null;gain=null;track='';
    if(!s)return;
    const now=AC.currentTime,f=Math.max(.06,fade||.45);
    if(g){
      try{
        g.gain.cancelScheduledValues(now);
        g.gain.setValueAtTime(Math.max(.0001,g.gain.value||.0001),now);
        g.gain.exponentialRampToValueAtTime(.0001,now+f);
      }catch(e){}
    }
    setTimeout(()=>{try{s.stop()}catch(e){}},Math.round((f+0.1)*1000));
  }

  function bufferFor(kind){
    if(kind==='menu')return menuBuf||(menuBuf=makeMenu());
    if(kind==='ambient')return ambBuf||(ambBuf=makeAmbient());
    return themeBuf||(themeBuf=makeTheme());
  }

  function play(kind,asMenu){
    if(kind===track&&src)return;
    if(!kind){wanted=null;stop();return}
    // Browsers keep the context suspended until a real user gesture.
    if(AC.state!=='running'){
      wanted={kind:kind,menu:!!asMenu};
      try{AC.resume()}catch(e){}
      return;
    }
    wanted=null;
    stop(0.6);
    let buf;
    try{buf=bufferFor(kind)}catch(e){return}
    try{if(AC.state==='suspended')AC.resume()}catch(e){}
    const base=kind==='menu'?MENU_VOL:kind==='ambient'?AMB_VOL:THEME_VOL;
    // Menu plays the same tracks but softer, with a ceiling.
    const vol=asMenu?Math.min(base*MENU_SCALE,0.55):base;
    const s=AC.createBufferSource(),g=AC.createGain();
    s.buffer=buf;s.loop=true;s.connect(g);g.connect(masterGain);
    g.gain.setValueAtTime(.0001,AC.currentTime);
    try{g.gain.exponentialRampToValueAtTime(vol,AC.currentTime+1.6)}catch(e){g.gain.value=vol}
    s.start();
    src=s;gain=g;track=kind;
  }

  function pickMenu(){
    if(MENU_POOL.length===1)return MENU_POOL[0];
    let i=Math.floor(Math.random()*MENU_POOL.length);
    if(i===menuIndex)i=(i+1)%MENU_POOL.length;
    menuIndex=i;
    return MENU_POOL[i];
  }

  // The whole front-end (title, session list, settings, addons, how-to-play)
  // counts as "menu": the title playlist keeps playing across those panels and
  // only gives way once a world is actually running.
  function inMenu(){
    if(document.getElementById('loadScreen')||document.getElementById('studioSplash'))return false;
    if(typeof started!=='undefined'&&started)return false;
    if(typeof dead!=='undefined'&&dead)return false;
    return true;
  }

  function inGameKind(){
    if(typeof replay!=='undefined'&&replay)return '';
    if(!started||dead||preloading)return '';
    if(room===50||room===100)return '';  // their own soundtracks
    if(typeof intro!=='undefined'&&intro.on)return '';
    if(typeof caveEnding!=='undefined'&&caveEnding)return '';
    return 'ambient';
  }

  function sync(){
    // A resumed context needs the queued track started.
    if(wanted&&AC.state==='running'){
      const w=wanted;wanted=null;play(w.kind,w.menu);return;
    }
    if(inMenu()){
      if(!inMenuMode){inMenuMode=true;play(pickMenu(),true);}
      return;
    }
    inMenuMode=false;
    const want=inGameKind();
    if(want!==track)play(want,false);
  }

  /* ---------- hooks ---------- */
  const _update=update;
  update=function(dt){
    _update(dt);
    sync();
  };

  const _quitToMenu=quitToMenu;
  quitToMenu=function(){
    const r=_quitToMenu.apply(this,arguments);
    sync();
    return r;
  };

  const _restart=restart;
  restart=function(){
    const r=_restart.apply(this,arguments);
    sync();
    return r;
  };

  const _die=die;
  die=function(){
    stop(0.8);
    return _die.apply(this,arguments);
  };

  // Audio can only start after a gesture; poke it on the first one.
  function unlock(){
    try{if(AC.state!=='running')AC.resume()}catch(e){}
  }
  addEventListener('pointerdown',unlock,true);
  addEventListener('keydown',unlock,true);
  addEventListener('touchstart',unlock,true);

  // Friendly handles for the console / admin tooling.
  window.u31Music={
    sync:sync,
    play:play,
    stop:stop,
    pickMenu:pickMenu,
    get track(){return track},
    get menuPool(){return MENU_POOL.slice()},
    get levels(){return {menu:MENU_VOL,theme:THEME_VOL,ambient:AMB_VOL,menuScale:MENU_SCALE}},
    buffers:function(){
      const out={};
      for(const k of ['menu','theme','ambient']){
        const b=k==='menu'?menuBuf:k==='theme'?themeBuf:ambBuf;
        if(!b)continue;
        const d=b.getChannelData(0);let peak=0,sum=0;
        for(let i=0;i<d.length;i++){const a=d[i]<0?-d[i]:d[i];if(a>peak)peak=a;sum+=d[i]*d[i]}
        out[k]={seconds:+b.duration.toFixed(2),peak:+peak.toFixed(3),rms:+Math.sqrt(sum/d.length).toFixed(4)};
      }
      return out;
    }
  };
})();
