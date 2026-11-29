/* The No Escape — Room 100 code puzzle: note, books, cabinets and lock keypad.
   Everything in this file is guarded by room===100 and loads after 24-fuse-lock.js. */
(() => {
  const R100_TYPES=["room100Panel","room100Note","room100Book","room100Cabinet"];
  const CODE_LETTERS="ABCDEFGHJKLMNPQRSTUVWXYZ";
  const CODE_DIGITS="0123456789";
  const GLYPHS=["⟁","⌬","⋔","⍟","⟜","⌁","⧗","⎈","❈","⌘","⟐","⍾"];
  const BOOK_TITLES=["The Quiet Index","Steel Records","A Smaller Key","Notes on Locks","The Upper Floor","Counting Rooms","Ashes and Paper","The Last Drawer","Digitizer Manual","Unfinished Letter"];

  let room100State=null;
  let r100CodeOpen=false,r100PrevPaused=false,r100Attempt="";
  let r100ReadState=null,r100ReadOpen=false;
  let r100Focus=null,r100FocusPrevPaused=false;

  const r100Pick=a=>a[irand(0,a.length-1)];
  const r100Copy=o=>JSON.parse(JSON.stringify(o));
  const r100Smooth=t=>t*t*(3-2*t);

  function r100AddFound(slot,char,title){
    if(!room100State||slot<0)return;
    if(!room100State.found)room100State.found=[];
    if(room100State.found.some(f=>f.slot===slot))return;
    room100State.found.push({slot,char,title});
    r100RenderFound();
  }
  function r100RenderFound(){
    const el=$("room100Found");if(!el)return;
    const found=room===100&&room100State&&room100State.found?room100State.found:[];
    if(!found.length){el.style.display="none";el.textContent="";return}
    el.style.display="block";
    el.textContent="BOOK CLUES\n"+found.slice().sort((a,b)=>a.slot-b.slot).map(f=>String(f.slot+1)+" = "+f.char).join("\n");
  }

  function r100StartFocus(o,onDone){
    const bx=o.x,by=(o.level?UPPER_H:0)+.12,bz=o.y;
    let dx=player.x-bx,dz=player.y-bz,len=Math.hypot(dx,dz);
    if(len<.001){dx=0;dz=1}else{dx/=len;dz/=len}
    const toPos=new THREE.Vector3(bx+dx*.42,by+.42,bz+dz*.42);
    const look=new THREE.Matrix4().lookAt(toPos,new THREE.Vector3(bx,by,bz),camera.up);
    const toQuat=new THREE.Quaternion().setFromRotationMatrix(look);
    r100Focus={fromPos:camera.position.clone(),fromQuat:camera.quaternion.clone(),fromFov:camera.fov,
      toPos,toQuat,toFov:50,start:performance.now(),dur:780,onDone,done:false};
    r100FocusPrevPaused=paused;paused=true;
    document.exitPointerLock&&document.exitPointerLock();
  }
  function r100ClearFocus(restorePause=true){
    if(!r100Focus)return;
    if(restorePause&&!r100ReadOpen)paused=r100FocusPrevPaused;
    if(camera.fov!==74){camera.fov=74;camera.updateProjectionMatrix()}
    r100Focus=null;
  }
  function r100TickFocus(){
    if(!r100Focus)return;
    if(!r100Focus.done){
      const k=r100Smooth(clamp((performance.now()-r100Focus.start)/r100Focus.dur,0,1));
      camera.position.lerpVectors(r100Focus.fromPos,r100Focus.toPos,k);
      camera.quaternion.slerpQuaternions(r100Focus.fromQuat,r100Focus.toQuat,k);
      const fov=r100Focus.fromFov+(r100Focus.toFov-r100Focus.fromFov)*k;
      if(Math.abs(camera.fov-fov)>.01){camera.fov=fov;camera.updateProjectionMatrix()}
      if(k>=1){r100Focus.done=true;const cb=r100Focus.onDone;r100Focus.onDone=null;if(cb)cb()}
    }else{
      camera.position.copy(r100Focus.toPos);camera.quaternion.copy(r100Focus.toQuat);
    }
    flashLight.position.copy(camera.position);
  }

  function r100MakeState(){
    const types=["L","N","L","N","L","N"];
    const code=types.map(t=>t==="L"?r100Pick(CODE_LETTERS.split("")):r100Pick(CODE_DIGITS.split(""))).join("");
    const glyph=r100Pick(GLYPHS);
    const noteSlots=[false,false,false,false,false,false];
    noteSlots[r100Pick([0,2,4])]=true;
    noteSlots[r100Pick([1,3,5])]=true;
    return {room:100,code,glyph,types,noteSlots,solved:false,books:[],cabinets:[],found:[],attempt:r100Attempt||""};
  }

  function r100Free(x,y,level){
    if(solid(x,y))return false;
    return !items.some(o=>(o.level||0)===(level||0)&&Math.hypot(o.x-x,o.y-y)<.62);
  }
  function r100Spot(x,y,level){
    const offsets=[[0,0],[.7,0],[-.7,0],[0,.7],[0,-.7],[.7,.7],[-.7,-.7],[1.1,0],[-1.1,0]];
    for(const [dx,dy] of offsets){
      const nx=x+dx,ny=y+dy;
      if(r100Free(nx,ny,level))return {x:nx,y:ny};
    }
    return {x,y};
  }

  function r100BuildPuzzle(){
    room100State=r100MakeState();
    const s=room100State;
    const note=r100Spot(7.5,5.5,0);
    items.push({type:"room100Note",x:note.x,y:note.y,level:0,read:false});

    const panel=r100Spot(18.4,8.2,1);
    items.push({type:"room100Panel",x:panel.x,y:panel.y,level:1});

    // The note reveals two characters. The other four are in four of the ten books.
    const hidden=[0,1,2,3,4,5].filter(i=>!s.noteSlots[i]);
    const looseClues=hidden.slice(0,2);
    const cabClues=hidden.slice(2,4);
    const looseSpots=[
      [3.3,7.4,0],[6.4,9.1,0],[9.2,12.8,0],[12.4,6.4,0],[16.7,5.2,0],[7.2,16.2,0]
    ];
    const looseDefs=[
      ...looseClues.map((slot,i)=>({title:BOOK_TITLES[i],slot})),
      ...[2,3,4,5].map(i=>({title:BOOK_TITLES[i],slot:-1}))
    ];
    looseDefs.forEach((def,i)=>{
      const p=r100Spot(looseSpots[i][0],looseSpots[i][1],looseSpots[i][2]);
      items.push({type:"room100Book",x:p.x,y:p.y,level:looseSpots[i][2],title:def.title,slot:def.slot,read:false});
    });

    // Two cabinets, each with two book trays (one clue, one filler) and random loose trays.
    const cabSpots=[[5.4,12.4,0],[11.8,9.4,0]];
    const cabDefs=[
      {clue:{title:BOOK_TITLES[6],slot:cabClues[0]},filler:{title:BOOK_TITLES[8],slot:-1}},
      {clue:{title:BOOK_TITLES[7],slot:cabClues[1]},filler:{title:BOOK_TITLES[9],slot:-1}}
    ];
    cabSpots.forEach((spot,i)=>{
      const p=r100Spot(spot[0],spot[1],spot[2]);
      const trayItems=[null,null,null,null,null];
      const bookTrays=[1,3];
      trayItems[bookTrays[0]]="code book";
      trayItems[bookTrays[1]]="brown book";
      for(const ti of [0,2,4]){
        if(Math.random()<.25+Math.random()*.15)trayItems[ti]=r100Pick(["papers","mug","web"]);
      }
      const books=[cabDefs[i].clue,cabDefs[i].filler];
      const cab={type:"room100Cabinet",x:p.x,y:p.y,level:spot[2],open:false,searched:false,trayItems,bookTrays,books};
      s.cabinets.push({x:p.x,y:p.y,level:spot[2],bookTrays:bookTrays.slice(),books:books.map(b=>({...b}))});
      items.push(cab);
    });
    s.books=[
      ...looseDefs.map(b=>({title:b.title,slot:b.slot,read:false})),
      ...cabDefs.map(d=>({title:d.clue.title,slot:d.clue.slot,read:false})),
      ...cabDefs.map(d=>({title:d.filler.title,slot:d.filler.slot,read:false}))
    ];
  }

  function r100EnsureItems(){
    if(room!==100)return false;
    if(room100State&&items.some(o=>R100_TYPES.indexOf(o.type)>=0))return true;
    r100BuildPuzzle();
    return true;
  }

  function r100CanvasTexture(draw,w,h){
    const c=document.createElement("canvas");c.width=w||512;c.height=h||256;
    const ctx=c.getContext("2d");draw(ctx,c.width,c.height);
    const t=new THREE.CanvasTexture(c);t.needsUpdate=true;
    return t;
  }

  function r100NoteTexture(){
    return r100CanvasTexture((ctx,w,h)=>{
      ctx.fillStyle="#e9dfc4";ctx.fillRect(0,0,w,h);
      ctx.strokeStyle="#6b4a2a";ctx.lineWidth=10;ctx.strokeRect(12,12,w-24,h-24);
      ctx.fillStyle="#3b2a18";ctx.textAlign="center";
      ctx.font="bold 42px Arial";ctx.fillText("ORDER NOTE — ROOM 100",w/2,62);
      ctx.font="30px Arial";ctx.fillText("Read left to right: 1 2 3 4 5 6",w/2,112);
      ctx.font="bold 74px monospace";
      const slots=room100State.code.split("").map((c,i)=>room100State.noteSlots[i]?c:room100State.glyph).join(" ");
      ctx.fillText(slots,w/2,196);
      ctx.font="21px Arial";ctx.fillText(room100State.glyph+" hides a character — search the ten books.",w/2,234);
    });
  }
  function r100PanelTexture(){
    return r100CanvasTexture((ctx,w,h)=>{
      ctx.fillStyle="#0b171c";ctx.fillRect(0,0,w,h);
      ctx.strokeStyle="#3b6a75";ctx.lineWidth=8;ctx.strokeRect(10,10,w-20,h-20);
      ctx.fillStyle="#63d6d0";ctx.textAlign="center";
      ctx.font="bold 46px monospace";ctx.fillText("LOCK CODE",w/2,72);
      ctx.font="30px monospace";
      ctx.fillText(room100State.solved?"CODE ACCEPTED":"6 CHARACTERS — 3 LETTERS + 3 NUMBERS",w/2,126);
      ctx.fillStyle="#d9fff8";ctx.font="bold 34px monospace";
      ctx.fillText(room100State.glyph+" = HIDDEN SLOT",w/2,180);
    });
  }

  function r100BuildMesh(o){
    const g=new THREE.Group();g.position.set(o.x,o.level?UPPER_H:0,o.y);
    const metal=new THREE.MeshPhongMaterial({color:0x8c969e,shininess:90,specular:0x444c53});
    const dark=new THREE.MeshPhongMaterial({color:0x49535b,shininess:70});
    if(o.type==="room100Panel"){
      box(metal,0,1.05,0,1.05,2.1,.35,g);
      box(dark,0,1.55,.2,.86,.72,.05,g);
      const screen=new THREE.Mesh(new THREE.PlaneGeometry(.8,.62),new THREE.MeshBasicMaterial({map:r100PanelTexture()}));
      screen.position.set(0,1.55,.235);g.add(screen);o.screen=screen;
      for(let row=0;row<3;row++)for(let col=0;col<3;col++)
        box(metal,(col-1)*.22,.72+row*.2,.21,.16,.13,.05,g);
      o.view=g;return g;
    }
    if(o.type==="room100Note"){
      const sheet=new THREE.Mesh(new THREE.PlaneGeometry(.62,.4),new THREE.MeshBasicMaterial({map:r100NoteTexture(),side:THREE.DoubleSide}));
      sheet.rotation.x=-Math.PI/2;sheet.position.y=.06;g.add(sheet);o.view=g;return g;
    }
    if(o.type==="room100Book"){
      const clue=o.slot>=0;
      const colors=[0xd64538,0xf08a2c,0x3fbf6a];
      const cover=clue?new THREE.MeshPhongMaterial({color:colors[(o.slot||0)%3],emissive:colors[(o.slot||0)%3],emissiveIntensity:.3}):new THREE.MeshLambertMaterial({color:0x704329});
      box(cover,0,.08,0,.48,.13,.34,g);
      box(new THREE.MeshLambertMaterial({color:0xe8dfc6}),0,.09,.01,.44,.09,.3,g);
      if(clue){
        const aura=new THREE.Group();g.add(aura);
        colors.forEach((c,i)=>{
          const s=1.1+i*.16;
          aura.add(new THREE.Mesh(new THREE.BoxGeometry(.52*s,.18*s,.38*s),new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:.12-i*.025,blending:THREE.AdditiveBlending,depthWrite:false})));
        });
        o.aura=aura;
      }
      o.view=g;return g;
    }
    if(o.type==="room100Cabinet"){
      box(metal,0,.9,-.3,1.35,1.8,.08,g);
      box(metal,-.65,.9,0,.08,1.8,.66,g);
      box(metal,.65,.9,0,.08,1.8,.66,g);
      box(metal,0,1.8,0,1.38,.08,.66,g);
      box(dark,0,.04,0,1.3,.08,.62,g);
      const doors=[];
      const left=new THREE.Group();left.position.set(-.65,.9,.36);g.add(left);
      const right=new THREE.Group();right.position.set(.65,.9,.36);g.add(right);
      box(metal,.32,0,0,.64,1.72,.05,left);
      box(metal,-.32,0,0,.64,1.72,.05,right);
      doors.push(left,right);o.doors=doors;
      const trays=[];
      for(let i=0;i<5;i++){
        const t=new THREE.Group();t.position.set(0,.28+i*.32,-.28);g.add(t);
        box(dark,0,0,.3,1.16,.05,.55,t);
        const kind=o.trayItems&&o.trayItems[i];
        if(kind){
          const col=kind==="mug"?0x4f8fb5:kind==="web"?0xddefff:kind==="code book"?0xd64538:kind==="brown book"?0x704329:0xe8e1cf;
          const itemMat=new THREE.MeshLambertMaterial({color:col});
          box(itemMat,(i%2?.18:-.18),.06,.3,kind==="papers"?.34:.22,kind==="mug"?.22:.11,kind==="web"?.2:.16,t);
          if(kind==="code book"){
            const aura=new THREE.Group();t.add(aura);
            [0xd64538,0xf08a2c,0x3fbf6a].forEach((c,j)=>{
              const strip=box(new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:.22,blending:THREE.AdditiveBlending,depthWrite:false}),(j-1)*.09,.075,.45,.07,.13,.04,t);
              aura.add(strip);
            });
          }
        }
        trays.push(t);
      }
      o.trays=trays;
      o.view=g;return g;
    }
  }

  const origBuildWorld=buildWorld;
  buildWorld=function(){
    const custom=items.filter(o=>R100_TYPES.indexOf(o.type)>=0);
    if(custom.length)items=items.filter(o=>R100_TYPES.indexOf(o.type)<0);
    const result=origBuildWorld.apply(this,arguments);
    if(custom.length){
      items=items.concat(custom);
      for(const o of custom){if(!o.view){o.view=r100BuildMesh(o);world.add(o.view)}if(o.taken&&o.view)o.view.visible=false}
    }
    return result;
  };

  const origRenderCurrent=renderCurrent;
  renderCurrent=function(){
    r100EnsureItems();
    return origRenderCurrent.apply(this,arguments);
  };

  const origGenerate=generate;
  generate=function(){
    r100ClearFocus(false);room100State=null;
    const result=origGenerate.apply(this,arguments);
    r100RenderFound();
    return result;
  };

  const origSnapshotRoom=snapshotRoom;
  snapshotRoom=function(){
    const s=origSnapshotRoom.apply(this,arguments);
    if(room===100&&room100State){
      s.room100=r100Copy(room100State);
      s.room100.attempt=r100Attempt;
      s.items=s.items.map(o=>{
        const c={...o};delete c.trays;delete c.aura;delete c.screen;return c;
      });
    }
    return s;
  };

  const origRestoreRoom=restoreRoom;
  restoreRoom=function(s){
    if(s&&s.room100){room100State=s.room100;r100Attempt=s.room100.attempt||""}
    const result=origRestoreRoom.apply(this,arguments);
    r100RenderFound();
    return result;
  };

  const origRestart=restart;
  restart=function(){
    r100ClearFocus(false);room100State=null;r100Attempt="";r100CodeOpen=false;r100ReadOpen=false;
    const result=origRestart.apply(this,arguments);
    r100RenderFound();
    return result;
  };

  const origDraw3D=draw3D;
  draw3D=function(){
    const result=origDraw3D.apply(this,arguments);
    if(r100Focus)r100TickFocus(arguments[0]||.016);
    if(room===100&&room100State){
      for(const o of items){
        if(o.type==="room100Cabinet"&&o.doors&&o.trays){
          o.a=(o.a||0)+((o.open?1:0)-(o.a||0))*.12;
          o.doors[0].rotation.y=-o.a*1.55;o.doors[1].rotation.y=o.a*1.55;
          o.trays.forEach((t,i)=>{t.position.z=-.28+o.a*(.34+i*.025)});
        }
        if(o.type==="room100Book"&&o.aura){
          o.aura.rotation.y=(o.aura.rotation.y||0)+.006;
        }
      }
    }
    return result;
  };

  const origUpdate=update;
  update=function(dt){
    const result=origUpdate.apply(this,arguments);
    if(room!==100){const el=$("room100Found");if(el&&el.style.display!=="none")el.style.display="none"}
    if(room===100&&!r100CodeOpen&&!r100ReadOpen&&!r100Focus&&msgT<=0){
      const n=near();
      if(n){
        const labels={room100Panel:"E — Enter lock code",room100Note:"E — Read order note",room100Book:"E — Read book",room100Cabinet:o=>o&&o.open?"E — Search cabinet":"E — Open cabinet"};
        let label=labels[n.type];
        if(typeof label==="function")label=label(n);
        if(label){$("msg").textContent=label;$("msg").style.display="block"}
      }
    }
    return result;
  };

  const origNear=near;
  near=function(){
    if((r100CodeOpen||r100ReadOpen||r100Focus)&&room===100)return null;
    if(room===100&&items.some(o=>o.type==="room100Book"&&o.taken)){
      const all=items,kept=all.filter(o=>!(o.type==="room100Book"&&o.taken));
      items=kept;
      try{return origNear.apply(this,arguments)}finally{items=all}
    }
    return origNear.apply(this,arguments);
  };

  function r100OpenOverlay(id,prevPaused){
    const ov=$(id);if(!ov)return;
    r100PrevPaused=prevPaused===undefined?paused:prevPaused;paused=true;
    ov.style.display="flex";
    document.exitPointerLock&&document.exitPointerLock();
  }
  function r100CloseOverlay(id){
    const ov=$(id);if(ov)ov.style.display="none";
    paused=r100PrevPaused;
  }
  function r100EnsureDOM(){
    if($("room100CodeOv"))return;
    const style=document.createElement("style");
    style.textContent=".r100-slots{font:bold 44px monospace;letter-spacing:.14em;color:#ffd45e;margin:14px 0;white-space:nowrap}.r100-msg{min-height:20px;margin-top:10px;color:#ff9b7a;font-size:13px}#room100Found{display:none;position:fixed;left:14px;bottom:14px;padding:8px 11px;border:1px solid #3b6a75;border-radius:6px;background:rgba(5,12,15,.82);color:#9ef3df;font:13px/1.45 monospace;white-space:pre-line;pointer-events:none;z-index:7}";
    document.head.appendChild(style);
    const codeOv=document.createElement("div");
    codeOv.className="ov";codeOv.id="room100CodeOv";codeOv.style.display="none";
    codeOv.innerHTML='<div class="card"><h1>LOCK CODE</h1><p>Type the six characters in order. The digitizer cannot see inside the locks.</p><div class="r100-slots" id="room100CodeShow">_ _ _ _ _ _</div><div class="r100-msg" id="room100CodeMsg"></div><div class="menuActions"><button onclick="submitRoom100Code()">TRY CODE</button><button onclick="closeRoom100Code()">BACK</button></div></div>';
    document.body.appendChild(codeOv);
    const readOv=document.createElement("div");
    readOv.className="ov";readOv.id="room100ReadOv";readOv.style.display="none";
    readOv.innerHTML='<div class="card" id="room100ReadCard"></div>';
    document.body.appendChild(readOv);
    const found=document.createElement("div");
    found.id="room100Found";document.body.appendChild(found);
  }

  function openRoom100Code(){
    r100EnsureDOM();
    r100CodeOpen=true;r100Attempt="";r100RenderCode();
    $("room100CodeMsg").textContent="";
    r100OpenOverlay("room100CodeOv");
    clickSnd&&clickSnd(true);
  }
  function r100RenderCode(){
    if(!$("room100CodeShow"))return;
    const chars=r100Attempt.split("");
    $("room100CodeShow").textContent=[0,1,2,3,4,5].map(i=>chars[i]||"_").join(" ");
  }
  function closeRoom100Code(){
    r100CodeOpen=false;r100CloseOverlay("room100CodeOv");
  }
  function submitRoom100Code(){
    if(!room100State)return;
    if(r100Attempt.length!==6){$("room100CodeMsg").textContent="Six characters are required.";return}
    if(r100Attempt.toUpperCase()===room100State.code){
      room100State.solved=true;
      const panel=items.find(o=>o.type==="room100Panel");
      if(panel&&panel.screen){panel.screen.material.map.dispose();panel.screen.material.map=r100PanelTexture();panel.screen.material.needsUpdate=true}
      $("room100CodeMsg").textContent="ACCEPTED — the digitizer is online.";
      clickSnd&&clickSnd(true);
      say("The lock code is accepted. The digitizer is online.",3.4);
      setTimeout(()=>{if(r100CodeOpen)closeRoom100Code()},900);
    }else{
      r100Attempt="";r100RenderCode();
      $("room100CodeMsg").textContent="Rejected. The strange mark hides a real character.";
    }
  }

  function r100OpenRead(html,prevPaused){
    r100EnsureDOM();
    $("room100ReadCard").innerHTML=html;
    r100ReadOpen=true;r100OpenOverlay("room100ReadOv",prevPaused);
  }
  function closeRoom100Read(){
    r100ReadOpen=false;r100ReadState=null;r100CloseOverlay("room100ReadOv");r100ClearFocus(false);
  }
  function openRoom100Note(){
    if(!room100State)return;
    const s=room100State;
    const slots=s.code.split("").map((c,i)=>s.noteSlots[i]?c:s.glyph).join(" ");
    r100OpenRead('<h1>ORDER NOTE</h1><p>Three letters, three numbers. Read the code left to right: position 1 comes first.</p><div class="r100-slots">'+slots+'</div><p><b>'+s.glyph+'</b> is the strange order mark. It is not a letter or a number — it hides four characters. Search the ten books and cabinet trays to find the missing positions.</p><p>The digitizer cannot inspect what is inside a lock, so the code must be entered at the keypad.</p><div class="menuActions"><button onclick="closeRoom100Read()">BACK</button></div>');
    clickSnd&&clickSnd(true);
  }
  function r100ReadBook(o){
    if(o.read){say("Already read: "+o.title,1.6);return}
    o.read=true;
    if(room100State.books){
      const rec=room100State.books.find(b=>b.title===o.title);
      if(rec)rec.read=true;
    }
    let body="Nothing useful in this one — just old paper.";
    if(o.slot>=0){
      body="Position "+(o.slot+1)+" is <b>"+room100State.code[o.slot]+"</b>.";
    }else if(o.title==="Digitizer Manual"){
      body="The digitizer reads fuse states only. It cannot inspect the contents of a lock.";
    }
    clickSnd&&clickSnd(true);
    r100StartFocus(o,()=>{
      o.taken=true;if(o.view)o.view.visible=false;
      if(o.slot>=0)r100AddFound(o.slot,room100State.code[o.slot],o.title);
      r100OpenRead('<h1>'+o.title+'</h1><p>'+body+'</p><div class="menuActions"><button onclick="closeRoom100Read()">BACK</button></div>',r100FocusPrevPaused);
    });
  }
  function r100SearchCabinet(o){
    if(!o.open){o.open=true;say("Cabinet doors swing open. Press E again to search the trays.",2.6);return}
    if(o.searched){say("Those trays are already empty.",1.5);return}
    o.searched=true;
    const list=(o.trayItems||[]).map(x=>x||"empty").join(", ");
    let body="Trays: "+list+".";
    for(const b of (o.books||[])){
      const rec=room100State&&room100State.books&&room100State.books.find(x=>x.title===b.title);
      if(rec)rec.read=true;
      if(b.slot>=0){
        r100AddFound(b.slot,room100State.code[b.slot],b.title);
        body+="<br><br><b>"+b.title+"</b> — a mixed red, orange and green code book. Position "+(b.slot+1)+" is <b>"+room100State.code[b.slot]+"</b>.";
      }else{
        body+="<br><br><b>"+b.title+"</b> — an old brown book. No character inside.";
      }
    }
    r100OpenRead('<h1>CABINET</h1><p>'+body+'</p><div class="menuActions"><button onclick="closeRoom100Read()">BACK</button></div>');
    clickSnd&&clickSnd(true);
  }

  const origInteract=interact;
  interact=function(){
    if(room===100&&!dead&&!intro.on&&!r100CodeOpen&&!r100ReadOpen){
      const n=near();
      if(n){
        if(n.type==="room100Panel"){openRoom100Code();return}
        if(n.type==="room100Note"){openRoom100Note();return}
        if(n.type==="room100Book"){r100ReadBook(n);return}
        if(n.type==="room100Cabinet"){r100SearchCabinet(n);return}
      }
    }
    return origInteract.apply(this,arguments);
  };

  if(typeof openFuseLock==="function"){
    const origOpenFuseLock=openFuseLock;
    openFuseLock=function(){
      if(room===100){
        if(!room100State||!room100State.solved){
          say("Password required — enter the six-character lock code first.",3.2);
          return false;
        }
        say("Digitizer cannot see inside locks — only fuse states.",2.6);
      }
      return origOpenFuseLock.apply(this,arguments);
    };
  }

  if(typeof startCaveEnding==="function"){
    const origStartCaveEnding=startCaveEnding;
    startCaveEnding=function(synced){
      if(!synced&&room===100&&(!room100State||!room100State.solved)){
        say("The locks reject you — find the order note and enter the code.",3.2);
        return false;
      }
      return origStartCaveEnding.apply(this,arguments);
    };
  }

  addEventListener("keydown",e=>{
    if(r100CodeOpen){
      e.preventDefault();e.stopImmediatePropagation();
      if(e.key==="Escape"){closeRoom100Code();return}
      if(e.key==="Enter"){submitRoom100Code();return}
      if(e.key==="Backspace"){r100Attempt=r100Attempt.slice(0,-1);r100RenderCode();return}
      if(/^[a-zA-Z0-9]$/.test(e.key)&&r100Attempt.length<6){
        r100Attempt+=e.key.toUpperCase();r100RenderCode();clickSnd&&clickSnd(true);
      }
      return;
    }
    if(r100Focus&&!r100ReadOpen){
      e.preventDefault();e.stopImmediatePropagation();
      if(e.key==="Escape")r100ClearFocus(true);
      return;
    }
    if(r100ReadOpen){
      e.preventDefault();e.stopImmediatePropagation();
      if(e.key==="Escape"||e.key==="Enter")closeRoom100Read();
    }
  },true);

  r100EnsureDOM();
  window.openRoom100Code=openRoom100Code;
  window.submitRoom100Code=submitRoom100Code;
  window.closeRoom100Code=closeRoom100Code;
  window.closeRoom100Read=closeRoom100Read;
  window.room100Puzzle={
    state:()=>room100State,
    code:()=>room100State&&room100State.code,
    glyph:()=>room100State&&room100State.glyph,
    open:()=>openRoom100Code(),
    submit:attempt=>{r100Attempt=attempt;submitRoom100Code()},
    books:()=>items.filter(o=>o.type==="room100Book").length+items.filter(o=>o.type==="room100Cabinet").reduce((n,c)=>n+(c.books?c.books.length:0),0),
    cabinets:()=>items.filter(o=>o.type==="room100Cabinet").length,
    noteSlots:()=>room100State&&room100State.noteSlots.slice(),
    bookClues:()=>[
      ...items.filter(o=>o.type==="room100Book"&&o.slot>=0).map(o=>({title:o.title,slot:o.slot,char:room100State.code[o.slot]})),
      ...items.filter(o=>o.type==="room100Cabinet").flatMap(c=>(c.books||[]).filter(b=>b.slot>=0).map(b=>({title:b.title,slot:b.slot,char:room100State.code[b.slot]})))
    ],
    cabinetTrays:()=>items.filter(o=>o.type==="room100Cabinet").map(o=>({trays:o.trayItems.slice(),books:o.books.map(b=>({...b}))})),
    found:()=>room100State&&room100State.found.slice()
  };
})();
