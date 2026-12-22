/* The No Escape / The Underneath — Room light failures.
 *
 * In some rooms, a while after you walk in, the ceiling fixture nearest to you
 * begins to stutter, then shatters. That first break starts a domino: the
 * nearest surviving fixture flickers and pops next, then the next, rippling
 * through the room. When Rush runs through, the fixtures he passes shatter and
 * spark the same chain. Every dead fixture raises the room darkness, so the
 * chain ends with the room pitch black and only your flashlight left.
 *
 * Hooks the shared fixture list (fixtureData) and the shared update loop.
 */
(function(){
  'use strict';

  const CHANCE=0.4;       // fraction of eligible rooms that suffer a failure
  const RADIUS=9.5;       // "around you", in room units
  const WARN=0.9;         // seconds of stuttering before the glass goes

  let roomTag=-999,state='idle',countdown=0,warnT=0,armed=false,rolled=false,targets=[],parts=[];
  let darkLevel=0;
  let chainFd=null,chainTimer=0,chainLast=null;
  let noise=null;

  function eligible(){
    if(typeof started==='undefined'||!started)return false;
    if(dead||preloading||menuOn)return false;
    if(typeof intro!=='undefined'&&intro&&intro.on)return false;
    if(typeof replay!=='undefined'&&replay)return false;
    if(typeof room!=='number')return false;
    return room>0&&room!==50&&room!==100&&room!==150;
  }

  function dispose(p){
    if(p.light){try{scene.remove(p.light)}catch(e){}return}
    if(p.mesh){try{scene.remove(p.mesh)}catch(e){}}
    if(p.mat&&p.mat.dispose)try{p.mat.dispose()}catch(e){}
  }

  function clearParts(){
    for(const p of parts)dispose(p);
    parts.length=0;
  }

  function reset(){
    roomTag=(typeof room==='number')?room:-999;
    state='idle';warnT=0;targets=[];armed=false;rolled=false;countdown=0;
    darkLevel=0;try{window.u32Dark=0}catch(e){}
    chainFd=null;chainTimer=0;chainLast=null;
    clearParts();
  }

  // Decide once per room. Held back until a world is actually running so the
  // roll is never wasted on the title screen.
  function roll(){
    rolled=true;
    armed=Math.random()<CHANCE;
    countdown=7+Math.random()*15;
  }

  /* ---------- audio ---------- */
  function noiseBuffer(){
    if(noise)return noise;
    const n=Math.round(.5*AC.sampleRate);
    const b=AC.createBuffer(1,n,AC.sampleRate),d=b.getChannelData(0);
    for(let i=0;i<n;i++)d[i]=Math.random()*2-1;
    return noise=b;
  }
  function attenuation(x,y){
    const d=Math.hypot(x-player.x,y-player.y);
    return Math.max(.12,Math.min(1,1-d/28));
  }

  // Short electrical warning: crackle + a dying-hum buzz.
  function zap(fd){
    if(typeof AC==='undefined'||AC.state!=='running')return;
    const att=attenuation(fd.x,fd.y),now=AC.currentTime;
    const out=AC.createGain();out.gain.value=.42*att;out.connect(masterGain);

    const src=AC.createBufferSource();src.buffer=noiseBuffer();
    const hp=AC.createBiquadFilter();hp.type='highpass';hp.frequency.value=1800;
    const g1=AC.createGain();
    g1.gain.setValueAtTime(.5,now);
    g1.gain.setValueAtTime(.5,now+.08);
    g1.gain.exponentialRampToValueAtTime(.001,now+.5);
    src.connect(hp);hp.connect(g1);g1.connect(out);
    src.start(now);src.stop(now+.55);

    const o=AC.createOscillator();o.type='sawtooth';o.frequency.value=120;
    const lp=AC.createBiquadFilter();lp.type='lowpass';lp.frequency.value=800;
    const g2=AC.createGain();
    g2.gain.setValueAtTime(.0001,now);
    g2.gain.exponentialRampToValueAtTime(.12,now+.03);
    g2.gain.exponentialRampToValueAtTime(.0001,now+.55);
    o.connect(lp);lp.connect(g2);g2.connect(out);
    o.start(now);o.stop(now+.6);
  }

  // Glass shattering: impact crack, tumbling shards, then the electrics dying.
  function shatter(fd){
    if(typeof AC==='undefined'||AC.state!=='running')return;
    const att=attenuation(fd.x,fd.y),now=AC.currentTime;
    const out=AC.createGain();out.gain.value=.65*att;out.connect(masterGain);

    const src=AC.createBufferSource();src.buffer=noiseBuffer();
    const hp=AC.createBiquadFilter();hp.type='highpass';hp.frequency.value=1100;
    const imp=AC.createGain();
    imp.gain.setValueAtTime(.95,now);
    imp.gain.exponentialRampToValueAtTime(.001,now+.16);
    src.connect(hp);hp.connect(imp);imp.connect(out);
    src.start(now);src.stop(now+.2);

    // tumbling glass
    for(let i=0;i<8;i++){
      const t0=now+.02+Math.random()*.4;
      const o=AC.createOscillator();o.type='sine';
      o.frequency.value=1700+Math.random()*4300;
      const g=AC.createGain();
      g.gain.setValueAtTime(.0001,t0);
      g.gain.exponentialRampToValueAtTime(.22*(.35+Math.random()*.65),t0+.006);
      g.gain.exponentialRampToValueAtTime(.0001,t0+.12+Math.random()*.4);
      o.connect(g);g.connect(out);
      o.start(t0);o.stop(t0+.6);
    }

    // the fixture's electrics dying
    const o=AC.createOscillator();o.type='sawtooth';o.frequency.value=118;
    const lp=AC.createBiquadFilter();lp.type='lowpass';lp.frequency.value=900;
    const g2=AC.createGain();
    g2.gain.setValueAtTime(.0001,now);
    g2.gain.exponentialRampToValueAtTime(.2,now+.012);
    g2.gain.exponentialRampToValueAtTime(.0001,now+.5);
    o.connect(lp);lp.connect(g2);g2.connect(out);
    o.start(now);o.stop(now+.55);
  }

  /* ---------- debris ---------- */
  function spawnDebris(fd){
    const floor=(fd.level?UPPER_H:0);
    const y0=floor+3.1;
    for(let i=0;i<13;i++){
      const glass=i<8;
      const mat=new THREE.MeshBasicMaterial({color:glass?0xbfd9e6:0xffc46b,transparent:true,opacity:1});
      const m=new THREE.Mesh(boxG,mat);
      const s=glass?(.03+Math.random()*.05):(.02+Math.random()*.03);
      m.scale.set(s,s*(glass?.3:1),s);
      m.position.set(
        fd.x+(Math.random()-.5)*.45,
        y0-.02+(Math.random()-.5)*.08,
        fd.y+(Math.random()-.5)*.22
      );
      m.rotation.set(Math.random()*3,Math.random()*3,Math.random()*3);
      scene.add(m);
      const life=glass?(1+Math.random()*1):(.3+Math.random()*.35);
      parts.push({
        mesh:m,mat,floor,
        vx:(Math.random()-.5)*2.4,
        vy:glass?Math.random()*1.1:(1.2+Math.random()*2.6),
        vz:(Math.random()-.5)*2.4,
        spin:(Math.random()-.5)*9,
        life,maxLife:life
      });
    }
    // one bright pop as the filament blows
    const fl=new THREE.PointLight(0xfff0c8,7,7);
    fl.position.set(fd.x,y0-.08,fd.y);
    scene.add(fl);
    parts.push({light:fl,life:.17,maxLife:.17});
  }

  function updateParts(dt){
    for(let i=parts.length-1;i>=0;i--){
      const p=parts[i];p.life-=dt;
      if(p.life<=0){dispose(p);parts.splice(i,1);continue}
      if(p.light){p.light.intensity=7*(p.life/p.maxLife);continue}
      p.vy-=9.8*dt;
      p.mesh.position.x+=p.vx*dt;
      p.mesh.position.y+=p.vy*dt;
      p.mesh.position.z+=p.vz*dt;
      p.mesh.rotation.x+=p.spin*dt;
      p.mesh.rotation.z+=p.spin*.7*dt;
      p.mat.opacity=Math.max(0,p.life/p.maxLife);
      if(p.mesh.position.y<p.floor+.02){
        p.mesh.position.y=p.floor+.02;
        p.vy=0;p.vx*=.55;p.vz*=.55;p.spin*=.3;
      }
    }
  }

  /* ---------- picking and breaking ---------- */
  function nearFixtures(radius){
    const lvl=(typeof player!=='undefined'&&player.level)||0;
    const out=[];
    for(const fd of (typeof fixtureData!=='undefined'?fixtureData:[])){
      if(!fd||fd.dead)continue;
      if((fd.level||0)!==lvl)continue;
      const d=Math.hypot(fd.x-player.x,fd.y-player.y);
      if(d<=radius)out.push({fd,d});
    }
    out.sort((a,b)=>a.d-b.d);
    return out;
  }

  function chooseTargets(){
    let list=nearFixtures(RADIUS);
    if(!list.length)list=nearFixtures(26);   // still make it happen near you
    // One light fails first; the chain handles everything around it.
    return list.length?[list[0].fd]:[];
  }

  /* A break starts a domino: the nearest surviving fixture is picked, flickers
     briefly, then shatters; from there the next nearest, and so on. The room
     gets darker with every dead fixture, ending pitch black. */
  function refreshDark(){
    let total=0,deadCount=0;
    for(const fd of (typeof fixtureData!=='undefined'?fixtureData:[])){
      if(!fd)continue;
      total++;
      if(fd.dead)deadCount++;
    }
    const frac=total?deadCount/total:1;
    darkLevel=Math.min(1,frac*1.15);
    try{window.u32Dark=darkLevel}catch(e){}
  }

  function nextChainStep(){
    if(typeof fixtureData==='undefined'){chainFd=null;return}
    const from=chainLast||{
      x:(typeof player!=='undefined'?player.x:0),
      y:(typeof player!=='undefined'?player.y:0),
      level:(typeof player!=='undefined'&&player.level)||0
    };
    let best=null,bestD=1e9;
    for(const fd of fixtureData){
      if(!fd||fd.dead||fd===chainFd)continue;
      if((fd.level||0)!==from.level)continue;
      const d=Math.hypot(fd.x-from.x,fd.y-from.y);
      if(d<bestD){bestD=d;best=fd}
    }
    if(!best){chainFd=null;return}
    chainFd=best;
    best.broken=true;
    best.flicker=.12+Math.random()*.1;
    // further links wait a touch longer, so the ripple visibly travels
    chainTimer=.1+Math.min(.32,bestD*.035)+Math.random()*.07;
  }

  function breakFixture(fd){
    if(!fd||fd.dead)return;
    fd.broken=true;
    fd.dead=true;
    fd.on=0;
    if(fd.bulbMat&&fd.bulbMat.color)fd.bulbMat.color.setHex(0x14140f);
    spawnDebris(fd);
    shatter(fd);
    chainLast={x:fd.x,y:fd.y,level:fd.level||0};
    refreshDark();
  }

  function startDomino(fd){
    if(fd&&!fd.dead)breakFixture(fd);
    if(!chainFd)nextChainStep();
  }

  function updateChain(dt){
    if(!chainFd)return;
    chainTimer-=dt;
    if(chainTimer>0)return;
    const fd=chainFd;
    chainFd=null;
    breakFixture(fd);
    nextChainStep();
  }

  /* Rush physically smashes the fixtures he runs under; that sparks the same
     domino so the whole room goes dark behind him. */
  function rushBreaks(){
    if(typeof rush==='undefined'||rush.state!=='go')return;
    if(typeof rush.x!=='number'||typeof fixtureData==='undefined')return;
    const lvl=(typeof player!=='undefined'&&player.level)||0;
    let best=null,bestD=2.2;
    for(const fd of fixtureData){
      if(!fd||fd.dead)continue;
      if((fd.level||0)!==lvl)continue;
      const d=Math.hypot(fd.x-rush.x,fd.y-rush.y);
      if(d<bestD){bestD=d;best=fd}
    }
    if(best)startDomino(best);
  }

  function tick(dt){
    // Never keep the room-darkness grade during the cave ending.
    if(typeof caveEnding!=='undefined'&&caveEnding){
      if(darkLevel){darkLevel=0;try{window.u32Dark=0}catch(e){}}
      clearParts();
      return;
    }
    if(typeof room==='number'&&room!==roomTag)reset();
    updateParts(dt);
    if(state==='idle'&&!rolled){
      if(!eligible()||typeof fixtureData==='undefined'||!fixtureData.length)return;
      roll();
    }
    if(!eligible())return;
    rushBreaks();
    updateChain(dt);
    if(state==='done'||!armed)return;
    if(state==='idle'){
      countdown-=dt;
      if(countdown<=WARN){
        targets=chooseTargets();
        if(!targets.length){armed=false;return}
        for(const fd of targets){fd.broken=true;fd.flicker=WARN+0.15}
        state='warn';warnT=WARN;
        zap(targets[0]);
      }
      return;
    }
    if(state==='warn'){
      warnT-=dt;
      if(warnT<=0){
        for(const fd of targets){
          if(typeof fixtureData!=='undefined'&&fixtureData.indexOf(fd)>=0)startDomino(fd);
        }
        state='done';
      }
    }
  }

  const _update=update;
  update=function(dt){
    _update(dt);
    try{tick(dt)}catch(e){}
  };

  // A new room (including a restart in the same room) re-arms the event.
  const _generate=generate;
  generate=function(){
    const r=_generate.apply(this,arguments);
    if(!preloading)reset();
    return r;
  };

  // Handles for testing / admin tooling.
  window.u32Lights={
    get state(){return state},
    get armed(){return armed},
    get targets(){return targets.slice()},
    get countdown(){return countdown},
    get rolled(){return rolled},
    get dark(){return darkLevel},
    get chain(){return chainFd},
    get deadCount(){
      let n=0;
      for(const fd of (typeof fixtureData!=='undefined'?fixtureData:[]))if(fd&&fd.dead)n++;
      return n;
    },
    get totalCount(){return (typeof fixtureData!=='undefined'?fixtureData.length:0)},
    forceNow:function(){rolled=true;state='idle';countdown=.05;armed=true}
  };
})();
