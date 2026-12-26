/* The Stairs — Game music.
 * Built on the existing WebAudio bus:
 *   menu    : the front-end theme — assets/sounds/stairs-theme.ogg, a darkened,
 *             seamlessly looped cut of TheStairsTheme.wav (loaded into SFX by
 *             01-core.js). If the file never decodes it falls back to the two
 *             generated sting tracks (theme + Horrid Cave).
 *   ambient : the in-game bed for normal rooms — a sparse industrial-horror
 *             piece: earth rumble, distant machinery hum, a deep piston pulse,
 *             gusting wind whooshes through the stairwell, creaks and drips.
 *             Every 30-60s a distant machine tears itself apart (metal impact,
 *             gear grind, electrical sputter and collapsing debris).
 *   horrid  : Room 150 keeps its own loud, oppressive track.
 * All loops are seamless (tail crossfaded into the head), normalized, and
 * honour the master volume setting.
 */
(function(){
  'use strict';

  const SR=22050, TAU=Math.PI*2;
  const THEME_VOL=0.78;   // generated theme, used only as menu fallback
  const HORRID_VOL=1.058; // Room 150, mid-loud and oppressive (+15% over 0.92)
  const AMB_VOL=0.5;      // in-game bed — subtle
  const MENU_SCALE=0.75;  // tracks sit back while in the menu
  const MENU_FILE='stairsTheme'; // SFX key for assets/sounds/stairs-theme.ogg
  const MENU_FILE_VOL=0.72;      // file is peak-normalised to 0.89
  const MENU_FILE_FALLBACK_MS=12000;
  const MENU_POOL=[MENU_FILE];
  const MENU_FALLBACK_POOL=['theme','horrid'];
  let themeBuf=null,horridBuf=null,ambBuf=null;
  let src=null,gain=null,track='',wanted=null,menuIndex=-1,inMenuMode=false;
  let menuSince=0,menuFileTimedOut=false;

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

  /* ---------- menu track A: slow cave theme ---------- */
  function makeTheme(){
    const secs=48;
    return makeLoop(secs,(d,sr,N)=>{
      const seq=[293.66,349.23,329.63,261.63,293.66,392.00,349.23,220.00];
      let nz=0;
      for(let i=0;i<N;i++){
        const t=i/sr;
        const drift=.55+.45*Math.sin(TAU*t/16);
        const pulse=.7+.3*Math.sin(TAU*t/7.3+.7);
        let v=Math.sin(TAU*73.42*t)*0.13
             +Math.sin(TAU*87.31*t+1.1)*0.075
             +Math.sin(TAU*110.00*t+2.2)*0.06
             +Math.sin(TAU*146.83*t+.4)*0.028;
        v*=drift*pulse;
        v+=Math.sin(TAU*36.71*t)*0.06*(.5+.5*Math.sin(TAU*t/8-1.2));
        const hb=t%2.6;
        const thump=(Math.exp(-hb*16)+.55*Math.exp(-Math.pow((hb-.26)/.05,2)))*Math.min(1,hb*30);
        v+=Math.sin(TAU*55*t)*thump*0.12;
        const ni=Math.floor(t/3)%seq.length,nd=t%3,nf=seq[ni];
        v+=(Math.sin(TAU*nf*nd)*0.06+Math.sin(TAU*nf*2.01*nd)*0.02+Math.sin(TAU*nf*3.02*nd)*0.009)*Math.exp(-nd*1.8);
        if(nd>.42){
          const ed=nd-.42;
          v+=(Math.sin(TAU*nf*ed)*0.028+Math.sin(TAU*nf*2.01*ed)*0.009)*Math.exp(-ed*2.1);
        }
        const mp=t%16;
        if(mp<4.5){
          const env=Math.sin(Math.PI*mp/4.5);
          v+=Math.sin(TAU*(52+8*Math.sin(TAU*mp/4.5))*t)*env*0.035;
        }
        nz=nz*.996+(Math.random()*2-1)*.004;
        v+=nz*0.22*(.4+.6*drift);
        d[i]=v;
      }
    },2.2);
  }

  /* ---------- menu track B: Room 150 / Horrid Cave ---------- */
  function makeHorrid(){
    const secs=44;
    const creaks=[[311,466,587],[233,349,523],[277,415,622]];
    return makeLoop(secs,(d,sr,N)=>{
      let nz=0,air=0;
      for(let i=0;i<N;i++){
        const t=i/sr;
        const drift=.5+.5*Math.sin(TAU*t/11);
        const drift2=.5+.5*Math.sin(TAU*t/7.7+1.3);
        let v=Math.sin(TAU*27.5*t)*0.16
             +Math.sin(TAU*29.1*t+1.7)*0.13
             +Math.sin(TAU*41.2*t+2.4)*0.07
             +Math.sin(TAU*43.65*t+.9)*0.06;
        v*=drift;
        const trem=.5+.5*Math.sin(TAU*t/2.3);
        v+=(Math.sin(TAU*98*t)+.8*Math.sin(TAU*103.83*t+1.2)+.6*Math.sin(TAU*138.59*t+2.1))*0.028*trem;
        v+=(Math.sin(TAU*110*t+Math.sin(TAU*4.7*t)*.6)+.7*Math.sin(TAU*116.54*t+1.9)+.5*Math.sin(TAU*155.56*t+.4))*0.03*drift2;
        v+=(Math.sin(TAU*1244.5*t+Math.sin(TAU*5.5*t)*3)+.6*Math.sin(TAU*1318.5*t+1.1))*0.007;
        const hb=t%1.3;
        const thump=(Math.exp(-hb*14)+.5*Math.exp(-Math.pow((hb-.24)/.05,2)))*Math.min(1,hb*30);
        v+=Math.sin(TAU*46*t)*thump*0.16;
        const sh=t%9;
        if(sh<2.2){
          const env=Math.exp(-sh*1.6)*Math.min(1,sh*60)*Math.min(1,(2.2-sh)*6);
          const ph=TAU*(18*sh+40*(1-Math.exp(-sh*.8)));
          v+=Math.sin(ph)*env*0.3;
        }
        const cp=t%5.7,ci=Math.floor(t/5.7)%creaks.length;
        if(cp<0.7){
          const env=Math.exp(-cp*7)*Math.min(1,cp*80)*Math.min(1,(0.7-cp)*3);
          const c=creaks[ci];
          v+=(Math.sin(TAU*c[0]*cp)+.7*Math.sin(TAU*c[1]*cp+1.3)+.5*Math.sin(TAU*c[2]*cp+2.1))*env*0.05;
        }
        const bp=t%6.5;
        nz=nz*.99+(Math.random()*2-1)*.01;
        if(bp<2.6){
          const env=Math.sin(Math.PI*bp/2.6);
          v+=nz*env*0.35;
        }
        for(let k=0;k<2;k++){
          const dt=t-(k?36.0:18.5);
          if(dt>0&&dt<2.4){
            const env=Math.sin(Math.PI*dt/2.4);
            const vib=Math.sin(TAU*7.5*dt)*6;
            v+=(Math.sin(TAU*880*dt+vib)+.8*Math.sin(TAU*932.33*dt+1.2)+.6*Math.sin(TAU*987.77*dt+2.2))*env*0.018;
          }
        }
        const pp=t%3.3;
        if(pp<0.35){
          const env=Math.exp(-pp*24)*Math.min(1,pp*200);
          const pf=1864+((Math.floor(t/3.3)*37)%200);
          v+=Math.sin(TAU*pf*pp)*env*0.022;
        }
        air=air*.997+(Math.random()*2-1)*.003;
        v+=air*0.18*(.4+.6*drift2);
        d[i]=v;
      }
    },2.2);
  }

  /* ---------- in-game bed: machinery, wind and distant breakdowns ---------- */
  function makeAmbient(){
    const secs=52;
    return makeLoop(secs,(d,sr,N)=>{
      let nz=0,air=0,w1=0,w2=0,w3=0,dripEnv=0,dripPh=0,dripFreq=800;
      for(let i=0;i<N;i++){
        const t=i/sr;
        const white=Math.random()*2-1;
        const rumble=.55+.45*Math.sin(TAU*t/23);
        // Deep basement earth rumble, felt more than heard.
        let v=Math.sin(TAU*31.5*t)*0.04*rumble
             +Math.sin(TAU*33.2*t+.9)*0.03*rumble;
        // Distant machinery: beating motor hum and ventilation drone.
        const machine=.7+.3*Math.sin(TAU*t/6.3+.4);
        const throb=.75+.25*Math.sin(TAU*t*1.83);
        v+=(Math.sin(TAU*36.7*t)*.052
           +Math.sin(TAU*73.4*t+.8)*.024
           +Math.sin(TAU*110.1*t+1.7)*.011
           +Math.sin(TAU*147.2*t+2.3)*.006)*machine*throb;
        // Old lift cables / pressure vessels groaning somewhere above.
        const mg=t%18.7;
        if(mg<4.2){
          const env=Math.sin(Math.PI*mg/4.2);
          const ph=TAU*(64*mg+3.4*Math.sin(TAU*mg/4.2));
          v+=(Math.sin(ph)+.45*Math.sin(ph*1.51+.6)+.25*Math.sin(ph*2.03+1.4))*env*.022;
        }
        // Slow piston / gear clunk pulse from below the floor.
        const pp2=t%3.37;
        if(pp2<.09){
          const env=Math.exp(-pp2*60)*Math.min(1,pp2*300);
          v+=Math.sin(TAU*92*pp2)*env*.05 + Math.sin(TAU*184*pp2)*env*.02;
        }
        // A far-off hollow pulse every 17.3s.
        const sp=t%17.3;
        if(sp<3.0){
          const env=Math.sin(Math.PI*sp/3.0);
          v+=Math.sin(TAU*26*sp)*env*.06;
        }
        // Rock settling somewhere above, every 13.7s.
        const gp=t%13.7;
        if(gp<1.1){
          const env=Math.sin(Math.PI*gp/1.1);
          v+=(Math.sin(TAU*71*gp+Math.sin(TAU*9*gp)*3)+.6*Math.sin(TAU*109*gp))*env*.024;
        }
        // Sparse ceiling drips (pseudo-random, state driven).
        const g1=Math.sin(TAU*t/9.7+1.1),g2=Math.sin(TAU*t/15.3);
        if(g1*g2>0.991){dripEnv=1;dripPh=0;dripFreq=760+((g1+1)*420);}
        if(dripEnv>0.0008){
          dripEnv*=0.99986;
          dripPh+=dripFreq/sr;
          const a=Math.min(1,(1-dripEnv)*8);
          v+=Math.sin(TAU*dripPh)*a*dripEnv*.06;
          v+=Math.sin(TAU*dripPh*.5)*a*dripEnv*.018;
        }
        // Gusting wind whooshing through the stairwell: slow swells drive a
        // moving low-pass and a thin howl around the corners.
        const gustRaw=Math.max(0,
          Math.sin(TAU*t/17.7)*.55 +
          Math.sin(TAU*t/8.3+1.4)*.28 +
          Math.sin(TAU*t/27.9+2.1)*.17);
        const gust=Math.pow(gustRaw,1.6);
        const cut=.0035+.028*gust;
        w1+=(white-w1)*cut;
        w2+=(w1-w2)*cut;
        w3+=(w2-w3)*cut;
        const wh=w1-w3;
        v+=w2*gust*3.8 + wh*gust*.8;
        // Airy hiss and slow building creak.
        air=air*.998+(white-air)*.0015;
        v+=air*.05*(.4+.6*gust);
        const cp3=t%22.1;
        if(cp3<.5){
          const env=Math.exp(-cp3*8)*Math.min(1,cp3*160);
          v+=(Math.sin(TAU*523*cp3)+.6*Math.sin(TAU*741*cp3+1.1))*env*.013;
        }
        nz=nz*.995+white*.005;
        v+=nz*.08*(.5+.5*rumble);
        d[i]=v;
      }
    },2.4);
  }

  const AMB_BREAK_MIN=30, AMB_BREAK_MAX=60;
  let stairsBreakT=AMB_BREAK_MIN+Math.random()*(AMB_BREAK_MAX-AMB_BREAK_MIN);
  function resetStairsBreakTimer(){
    stairsBreakT=AMB_BREAK_MIN+Math.random()*(AMB_BREAK_MAX-AMB_BREAK_MIN);
  }
  function breakNoise(out,dur,freq,q,vol,delay,type,curve){
    try{
      const start=AC.currentTime+(delay||0);
      const n=Math.max(1,Math.floor(AC.sampleRate*dur));
      const buf=AC.createBuffer(1,n,AC.sampleRate),d=buf.getChannelData(0);
      for(let i=0;i<n;i++){
        const k=1-i/n;
        d[i]=(Math.random()*2-1)*Math.pow(k,curve||1.5);
      }
      const src=AC.createBufferSource();src.buffer=buf;
      const f=AC.createBiquadFilter();f.type=type||'lowpass';f.frequency.setValueAtTime(freq||600,start);f.Q.value=q||.8;
      const g=AC.createGain();
      g.gain.setValueAtTime(.0001,start);
      g.gain.exponentialRampToValueAtTime(Math.max(.0002,vol||.05),start+.018);
      g.gain.exponentialRampToValueAtTime(.0001,start+dur);
      src.connect(f);f.connect(g);g.connect(out);
      src.start(start);src.stop(start+dur+.03);
    }catch(e){}
  }
  function breakTone(out,f0,f1,dur,type,vol,delay){
    try{
      const start=AC.currentTime+(delay||0);
      const o=AC.createOscillator(),g=AC.createGain();
      o.type=type||'sawtooth';
      o.frequency.setValueAtTime(Math.max(1,f0),start);
      o.frequency.exponentialRampToValueAtTime(Math.max(1,f1),start+dur);
      g.gain.setValueAtTime(.0001,start);
      g.gain.exponentialRampToValueAtTime(Math.max(.0002,vol||.05),start+.018);
      g.gain.exponentialRampToValueAtTime(.0001,start+dur);
      o.connect(g);g.connect(out);
      o.start(start);o.stop(start+dur+.04);
    }catch(e){}
  }
  /* A distant machine tearing itself apart: heavy impact, bent metal, a short
     gear grind, electrical sputter and pieces clattering down the shaft. */
  function playMachineBreak(){
    try{
      if(typeof AC==='undefined'||!AC||AC.state!=='running')return false;
      const bus=AC.createGain();bus.gain.value=.85;bus.connect(masterGain);
      // Heavy impact and low collapse.
      breakNoise(bus,.65,520,.7,.13,0,'lowpass',1.8);
      breakNoise(bus,.38,1800,1.4,.075,.015,'bandpass',1.6);
      breakTone(bus,110,34,.55,'sine',.11,0);
      breakTone(bus,180,58,.34,'triangle',.065,.02);
      // Grinding gears / bent metal.
      breakTone(bus,72,28,.95,'sawtooth',.045,.06);
      breakTone(bus,143,52,.72,'square',.022,.08);
      // Inharmonic metallic clang partials.
      [317,443,587,811].forEach(function(f,i){
        const wob=f*(.96+Math.random()*.08);
        breakTone(bus,wob,wob*.82,.34+i*.08,'triangle',.026/(i*.3+1),.01+i*.012);
      });
      // Electrical sputter, falling debris, and settling rubble.
      breakNoise(bus,.07,3200,1.8,.05,.32,'highpass',1.2);
      breakNoise(bus,.06,2600,1.8,.04,.48,'highpass',1.2);
      breakNoise(bus,.09,2100,1.8,.035,.67,'highpass',1.2);
      breakNoise(bus,.5,780,1.0,.06,.25,'bandpass',2.0);
      breakNoise(bus,.55,460,.9,.065,.42,'lowpass',2.1);
      setTimeout(function(){try{bus.disconnect()}catch(e){}},2200);
      return true;
    }catch(e){return false}
  }
  function tickStairsHorror(dt){
    if(track!=='ambient'||!src)return;
    if(typeof paused!=='undefined'&&paused)return;
    const step=Math.max(0,Math.min(.25,+dt||0));
    stairsBreakT-=step;
    if(stairsBreakT<=0){
      playMachineBreak();
      resetStairsBreakTimer();
    }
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

  function menuFileBuf(){
    try{return (typeof SFX!=='undefined'&&SFX[MENU_FILE])||null}catch(e){return null}
  }

  function bufferFor(kind){
    if(kind===MENU_FILE)return menuFileBuf();
    if(kind==='horrid')return horridBuf||(horridBuf=makeHorrid());
    if(kind==='ambient')return ambBuf||(ambBuf=makeAmbient());
    return themeBuf||(themeBuf=makeTheme());
  }

  function play(kind,asMenu){
    if(kind===track&&src)return true;
    if(!kind){wanted=null;stop();return false}
    // Browsers keep the context suspended until a real user gesture.
    if(AC.state!=='running'){
      wanted={kind:kind,menu:!!asMenu};
      try{AC.resume()}catch(e){}
      return false;
    }
    // The menu theme is fetched/decoded asynchronously; wait for it rather
    // than killing playback. sync() retries on the next tick.
    if(kind===MENU_FILE&&!menuFileBuf())return false;
    wanted=null;
    stop(0.6);
    let buf;
    try{buf=bufferFor(kind)}catch(e){return false}
    if(!buf)return false;
    try{if(AC.state==='suspended')AC.resume()}catch(e){}
    const base=kind==='horrid'?HORRID_VOL:kind==='ambient'?AMB_VOL:kind===MENU_FILE?MENU_FILE_VOL:THEME_VOL;
    // Menu tracks sit back, with a ceiling so the loud Horrid cue never
    // blasts the front-end.
    const vol=asMenu?Math.min(base*MENU_SCALE,0.55):base;
    const s=AC.createBufferSource(),g=AC.createGain();
    s.buffer=buf;s.loop=true;s.connect(g);g.connect(masterGain);
    g.gain.setValueAtTime(.0001,AC.currentTime);
    try{g.gain.exponentialRampToValueAtTime(vol,AC.currentTime+1.6)}catch(e){g.gain.value=vol}
    s.start();
    src=s;gain=g;track=kind;
    if(kind==='ambient')resetStairsBreakTimer();
    return true;
  }

  function pickMenu(){
    const pool=menuFileTimedOut?MENU_FALLBACK_POOL:MENU_POOL;
    if(pool.length===1)return pool[0];
    let i=Math.floor(Math.random()*pool.length);
    if(i===menuIndex)i=(i+1)%pool.length;
    menuIndex=i;
    return pool[i];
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
    if(room===150)return 'horrid';      // also plays under the intro rumble
    if(room===50||room===100)return ''; // their own soundtracks
    if(intro.on||caveEnding)return '';
    return 'ambient';
  }

  function sync(){
    // A resumed context needs the queued track started.
    if(wanted&&AC.state==='running'){
      const w=wanted;wanted=null;play(w.kind,w.menu);return;
    }
    if(inMenu()){
      if(!inMenuMode){
        inMenuMode=true;menuSince=performance.now();menuFileTimedOut=false;
        play(pickMenu(),true);
        return;
      }
      if(!track&&!src&&!wanted){
        if(menuFileBuf())play(MENU_FILE,true);
        else if(!menuFileTimedOut&&performance.now()-menuSince>MENU_FILE_FALLBACK_MS){
          menuFileTimedOut=true;play(pickMenu(),true);
        }
      }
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
    tickStairsHorror(dt);
  };

  const _enterRoom=enterRoom;
  enterRoom=function(){
    const r=_enterRoom.apply(this,arguments);
    sync();
    return r;
  };

  const _restart=restart;
  restart=function(){
    stop(0.35);
    const r=_restart.apply(this,arguments);
    sync();
    return r;
  };

  const _die=die;
  die=function(){
    stop(0.8);
    return _die.apply(this,arguments);
  };

  const _quitToMenu=quitToMenu;
  quitToMenu=function(){
    stop(0.9);
    const r=_quitToMenu.apply(this,arguments);
    sync();
    return r;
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
    get menuPool(){return (menuFileTimedOut?MENU_FALLBACK_POOL:MENU_POOL).slice()},
    get menuFileReady(){return !!menuFileBuf()},
    get levels(){return {theme:THEME_VOL,horrid:HORRID_VOL,ambient:AMB_VOL,stairsTheme:MENU_FILE_VOL,menuScale:MENU_SCALE}},
    get nextMachineBreak(){return +stairsBreakT.toFixed(2)},
    get machineBreakRange(){return [AMB_BREAK_MIN,AMB_BREAK_MAX]},
    playMachineBreak:playMachineBreak,
    buffers:function(){
      const out={};
      for(const [k,b] of [['stairsTheme',menuFileBuf()],['theme',themeBuf],['horrid',horridBuf],['ambient',ambBuf]]){
        if(!b)continue;
        const d=b.getChannelData(0);let peak=0,sum=0;
        for(let i=0;i<d.length;i++){const a=d[i]<0?-d[i]:d[i];if(a>peak)peak=a;sum+=d[i]*d[i]}
        out[k]={seconds:+b.duration.toFixed(2),peak:+peak.toFixed(3),rms:+Math.sqrt(sum/d.length).toFixed(4)};
      }
      return out;
    }
  };
})();
