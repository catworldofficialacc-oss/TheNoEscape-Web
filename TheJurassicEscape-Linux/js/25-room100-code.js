/* The No Escape — Room 100 code puzzle: note, books, cabinets and lock keypad.
   Everything in this file is guarded by room===100 and loads after 24-fuse-lock.js. */
(() => {
  const R100_TYPES=["room100Book","room100Cabinet"];
  const CODE_LETTERS="ABCDEFGHJKLMNPQRSTUVWXYZ";
  const CODE_DIGITS="0123456789";
  const GLYPHS=["⟁","⌬","⋔","⍟","⟜","⌁","⧗","⎈","❈","⌘","⟐","⍾"];
  const BOOK_TITLES=["The Quiet Index","Steel Records","A Smaller Key","Notes on Locks","The Upper Floor","Counting Rooms","Ashes and Paper","The Last Drawer","Digitizer Manual","Unfinished Letter","Red Margin","Cold Ledger","Copper Spine","Grey Folio","Black Binding"];

  let room100State=null;
  let r100CodeOpen=false,r100PrevPaused=false,r100Attempt="";
  let r100ReadState=null,r100ReadOpen=false;
  let r100Focus=null,r100FocusPrevPaused=false;
  let r100Reveals=[],r100FlyBooks=[];

  const r100Pick=a=>a[irand(0,a.length-1)];
  const r100Copy=o=>JSON.parse(JSON.stringify(o));
  const r100Smooth=t=>t*t*(3-2*t);
  const r100WorldPos=obj=>{
    if(!obj)return null;
    obj.updateWorldMatrix(true,false);
    return obj.getWorldPosition(new THREE.Vector3());
  };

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
    el.textContent=found.slice().sort((a,b)=>a.slot-b.slot).map(f=>String(f.slot+1)+" = "+f.char).join("\n");
  }
  const RIG_CABINET_MS=2700,RIG_CABINET_MOVE=1350,RIG_REVEAL_MS=2600;
  const r100Box=(mat,x,y,z,w,h,d,p)=>box(mat,x,y,z,w,h,d,p);
  const r100Rand=(a,b)=>a+Math.random()*(b-a);

  function r100MakeClueTexture(text){
    const c=document.createElement("canvas");c.width=512;c.height=384;
    const ctx=c.getContext("2d");
    ctx.fillStyle="#efe6cf";ctx.fillRect(0,0,c.width,c.height);
    ctx.strokeStyle="#7a5a34";ctx.lineWidth=14;ctx.strokeRect(12,12,c.width-24,c.height-24);
    ctx.textAlign="center";
    ctx.fillStyle="#6b4a2a";ctx.font="bold 42px Arial";ctx.fillText("ORDER CLUE",256,88);
    ctx.fillStyle="#20160e";ctx.font="bold 150px Arial";ctx.fillText(text,256,255);
    ctx.fillStyle="#6b4a2a";ctx.font="28px Arial";ctx.fillText("ROOM 100",256,335);
    const tex=new THREE.CanvasTexture(c);tex.needsUpdate=true;
    return tex;
  }
  function r100MakeCodeBook(slot){
    const g=new THREE.Group();
    const palette=[0x3fbf6a,0xd64538,0xf08a2c];
    const mix=[];for(let i=0;i<6;i++)mix.push(palette[Math.floor(Math.random()*3)]);
    const isReal=slot>=0&&room100State&&room100State.code;
    const text=isReal?String(slot+1)+" = "+room100State.code[slot]:(room100State?room100State.glyph:"⟁");
    r100Box(new THREE.MeshPhongMaterial({color:mix[0],emissive:mix[0],emissiveIntensity:.25}),0,-.04,0,.24,.012,.19,g);
    r100Box(new THREE.MeshLambertMaterial({color:0xe9dfc4}),0,-.018,0,.225,.022,.175,g);
    const cluePlane=new THREE.Mesh(new THREE.PlaneGeometry(.18,.14),new THREE.MeshBasicMaterial({map:isReal?r100MakeClueTexture(text):r100GlyphTexture(),transparent:true,side:THREE.DoubleSide}));
    cluePlane.position.set(.02,-.004,0);cluePlane.rotation.x=-Math.PI/2;g.add(cluePlane);
    const pageHinge=new THREE.Group();pageHinge.position.set(-.112,.002,0);g.add(pageHinge);
    r100Box(new THREE.MeshLambertMaterial({color:0xf2e8cf,side:THREE.DoubleSide}),.112,0,0,.224,.006,.174,pageHinge);
    const coverHinge=new THREE.Group();coverHinge.position.set(-.12,.012,0);g.add(coverHinge);
    for(let i=0;i<6;i++){
      const c=mix[i];
      r100Box(new THREE.MeshPhongMaterial({color:c,emissive:c,emissiveIntensity:.35,shininess:80,side:THREE.DoubleSide}),.02+i*.04,0,0,.04,.014,.19,coverHinge);
    }
    const aura=new THREE.Group();g.add(aura);
    [0x4dff88,0xff4d4d,0xffa347].forEach((c,i)=>{
      const s=1.14+i*.17;
      aura.add(new THREE.Mesh(new THREE.BoxGeometry(.3*s,.1*s,.24*s),new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:.17-i*.035,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide})));
    });
    const light=new THREE.PointLight(palette[Math.floor(Math.random()*3)],.85,1.4);g.add(light);
    g.userData={aura,light,coverHinge,pageHinge,cluePlane,clue:{slot,char:isReal?room100State.code[slot]:room100State.glyph,text}};
    return g;
  }
  function r100ResetBookPose(book,base){
    book.position.copy(base);
    book.userData.coverHinge.rotation.z=0;
    book.userData.pageHinge.rotation.z=0;
  }
  function r100ApplyRevealedPose(book,base){
    book.position.set(base.x,base.y+.05,base.z+.5);
    book.userData.coverHinge.rotation.z=2.75;
    book.userData.pageHinge.rotation.z=2.55;
  }
  function r100PlayBookReveal(book,base,onDone){
    if(!book||!book.userData||!book.userData.coverHinge)return;
    r100ResetBookPose(book,base);
    const rev={book,base,start:performance.now(),done:false,onDone};
    r100Reveals=r100Reveals.filter(r=>r.book!==book);
    r100Reveals.push(rev);
    return rev;
  }
  function r100TickReveals(){
    if(!r100Reveals.length)return;
    const now=performance.now();
    for(const rev of r100Reveals){
      if(rev.done)continue;
      const t=now-rev.start,b=rev.book;
      const slide=r100Smooth(clamp(t/700,0,1));
      b.position.z=rev.base.z+.5*slide;b.position.y=rev.base.y+.05*slide;
      b.userData.coverHinge.rotation.z=r100Smooth(clamp((t-450)/1000,0,1))*2.75;
      b.userData.pageHinge.rotation.z=r100Smooth(clamp((t-1200)/800,0,1))*2.55;
      if(t>=RIG_REVEAL_MS){rev.done=true;if(rev.onDone)rev.onDone()}
    }
  }
  function r100CancelReveals(book){
    for(const rev of r100Reveals){
      if(book&&rev.book!==book)continue;
      if(rev.done)continue;
      r100ResetBookPose(rev.book,rev.base);
    }
    r100Reveals=book?r100Reveals.filter(r=>r.book!==book):[];
  }

  function r100FlyBook(o,onDone){
    if(!o||!o.view)return onDone&&onDone();
    const from=o.view.position.clone(),fromRotY=o.view.rotation.y;
    const dir=new THREE.Vector3();camera.getWorldDirection(dir);
    const to=camera.position.clone().add(dir.multiplyScalar(.75));
    to.y-=.1;
    // face the book toward camera
    const toRotY=Math.atan2(camera.position.x-to.x,camera.position.z-to.z);
    const fly={o,from,to,fromRotY,toRotY,start:performance.now(),done:false,onDone};
    r100FlyBooks=r100FlyBooks.filter(f=>f.o!==o);
    r100FlyBooks.push(fly);
    return fly;
  }
  function r100TickFlyBooks(){
    if(!r100FlyBooks.length)return;
    const now=performance.now();
    for(const f of r100FlyBooks){
      if(f.done)continue;
      const k=r100Smooth(clamp((now-f.start)/900,0,1));
      f.o.view.position.lerpVectors(f.from,f.to,k);
      f.o.view.position.y+=Math.sin(Math.PI*k)*.22;
      f.o.view.rotation.y=f.fromRotY+(f.toRotY-f.fromRotY)*k;
      if(k>=1){f.done=true;if(f.onDone)f.onDone()}
    }
    r100FlyBooks=r100FlyBooks.filter(f=>!f.done);
  }
  function r100CancelFlyBooks(book){
    for(const f of r100FlyBooks){
      if(book&&f.o!==book)continue;
      if(f.o.view){f.o.view.position.copy(f.from);f.o.view.rotation.y=f.fromRotY}
    }
    r100FlyBooks=book?r100FlyBooks.filter(f=>f.o!==book):[];
  }

  function r100MakePaper(){
    const g=new THREE.Group();
    for(let i=0;i<3;i++){
      const m=r100Box(new THREE.MeshLambertMaterial({color:i===0?0xe8e1cf:0xcfc5a8}),r100Rand(-.02,.02),.035+i*.014,r100Rand(-.02,.02),.28,.012,.2,g);
      m.rotation.y=r100Rand(-.25,.25);
    }
    return g;
  }
  function r100MakeCup(){
    const g=new THREE.Group();
    const colors=[0x4f8fb5,0x8fb54f,0xb54f6f,0xd0a24f];
    const mat=new THREE.MeshLambertMaterial({color:colors[Math.floor(Math.random()*colors.length)],side:THREE.DoubleSide});
    const cup=new THREE.Mesh(new THREE.CylinderGeometry(.075,.075,.16,12),mat);
    cup.position.set(0,.09,0);g.add(cup);
    const handle=new THREE.Mesh(new THREE.TorusGeometry(.055,.018,8,12),mat);
    handle.position.set(.09,.1,0);handle.rotation.y=Math.PI/2;g.add(handle);
    return g;
  }
  function r100MakeWeb(){
    const g=new THREE.Group(),verts=[],rings=[.07,.14,.2],spokes=8;
    for(let s=0;s<spokes;s++){
      const a=s/spokes*Math.PI*2;
      verts.push(0,.052,0,Math.cos(a)*rings[2],.052,Math.sin(a)*rings[2]);
    }
    for(const r of rings){
      for(let s=0;s<spokes;s++){
        const a=s/spokes*Math.PI*2,b=(s+1)/spokes*Math.PI*2;
        verts.push(Math.cos(a)*r,.052,Math.sin(a)*r,Math.cos(b)*r,.052,Math.sin(b)*r);
      }
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.BufferAttribute(new Float32Array(verts),3));
    g.add(new THREE.LineSegments(geo,new THREE.LineBasicMaterial({color:0xddefff,transparent:true,opacity:.8})));
    return g;
  }
  function r100MakeBrownBook(){
    const g=new THREE.Group();
    r100Box(new THREE.MeshLambertMaterial({color:0x704329}),0,0,0,.24,.045,.17,g);
    r100Box(new THREE.MeshLambertMaterial({color:0xd8c9a3}),0,.005,0,.215,.03,.15,g);
    r100Box(new THREE.MeshLambertMaterial({color:0x8a5a38}),-.112,0,0,.022,.05,.17,g);
    return g;
  }
  function r100ApplyCabinetPose(o){
    if(!o.doors||!o.trays)return;
    const a=clamp(o.a||0,0,1);
    o.doors[0].rotation.y=-105*Math.PI/180*a;
    o.doors[1].rotation.y=105*Math.PI/180*a;
    o.trays.forEach(t=>{t.position.z=-.36+.56*a});
  }
  function r100PlayCabinetOpen(o){
    o.open=true;
    if(!o.anim||o.anim.done)o.anim={start:performance.now(),done:false};
  }
  function r100TickCabinet(o){
    if(!o.anim||o.anim.done)return;
    const t=performance.now()-o.anim.start;
    o.a=t<=RIG_CABINET_MOVE?r100Smooth(clamp(t/RIG_CABINET_MOVE,0,1)):1;
    r100ApplyCabinetPose(o);
    if(t>=RIG_CABINET_MS){o.anim.done=true;o.a=1;r100ApplyCabinetPose(o)}
  }
  function r100BuildRigCabinet(o){
    const g=new THREE.Group();g.position.set(o.x,(o.level?UPPER_H:0)+1.1,o.y);
    const metalBody=new THREE.MeshPhongMaterial({color:0x8c969e,shininess:90,specular:0x444c53});
    const metalDark=new THREE.MeshPhongMaterial({color:0x49535b,shininess:70});
    const metalTrim=new THREE.MeshPhongMaterial({color:0xb9c3ca,shininess:100});
    r100Box(metalBody,-.7,0,0,.08,2.2,.8,g);
    r100Box(metalBody,.7,0,0,.08,2.2,.8,g);
    r100Box(metalBody,0,1.1,0,1.48,.08,.8,g);
    r100Box(metalBody,0,-1.1,0,1.48,.08,.8,g);
    r100Box(metalDark,0,0,-.4,1.48,2.2,.06,g);
    r100Box(metalDark,0,0,-.35,1.32,.03,.72,g);
    const doorL=new THREE.Group();doorL.position.set(-.7,0,.44);g.add(doorL);
    r100Box(metalBody,.35,0,0,.7,2.14,.06,doorL);
    r100Box(metalTrim,.64,-.03,.055,.045,.34,.045,doorL);
    const doorR=new THREE.Group();doorR.position.set(.7,0,.44);g.add(doorR);
    r100Box(metalBody,-.35,0,0,.7,2.14,.06,doorR);
    r100Box(metalTrim,-.64,-.03,.055,.045,.34,.045,doorR);
    const trayYs=[-.78,-.39,0,.39,.78],trays=[],roots=[];
    trayYs.forEach((y,i)=>{
      const pivot=new THREE.Group();pivot.position.set(0,y,-.36);g.add(pivot);
      r100Box(metalDark,0,0,.35,1.25,.05,.7,pivot);
      r100Box(metalBody,0,.06,.02,1.25,.11,.05,pivot);
      r100Box(metalBody,-.62,.06,.35,.05,.11,.7,pivot);
      r100Box(metalBody,.62,.06,.35,.05,.11,.7,pivot);
      const root=new THREE.Group();pivot.add(root);
      const kind=(o.trayItems||[])[i];
      if(kind==="papers"){
        const item=r100MakePaper();item.position.set(-.28,0,.3);item.rotation.y=r100Rand(-.18,.18);root.add(item);
      }else if(kind==="mug"){
        const item=r100MakeCup();item.position.set(0,0,.42);item.rotation.y=r100Rand(-.18,.18);root.add(item);
      }else if(kind==="web"){
        const item=r100MakeWeb();item.position.set(.3,.03,.29);item.rotation.y=r100Rand(-.18,.18);root.add(item);
      }else if(kind==="brown book"){
        const item=r100MakeBrownBook();item.position.set(.1,.04,.32);item.rotation.y=r100Rand(-.12,.12);root.add(item);
      }else if(kind==="code book"){
        const clue=(o.books||[]).find(b=>b.slot>=0)||((o.books||[])[0])||{slot:-1};
        const book=r100MakeCodeBook(clue.slot);
        book.position.set(.02,.06,.35);book.rotation.y=r100Rand(-.2,.2);
        root.add(book);o.codeBook=book;o.codeBookBase=new THREE.Vector3(.02,.06,.35);
      }
      trays.push(pivot);roots.push(root);
    });
    o.doors=[doorL,doorR];o.trays=trays;o.trayRoots=roots;o.a=o.open?1:0;
    r100ApplyCabinetPose(o);
    o.view=g;return g;
  }

  function r100RevealWorldPos(book){
    if(!book||!book.parent)return null;
    book.updateWorldMatrix(true,false);
    return book.parent.localToWorld(book.position.clone().add(new THREE.Vector3(0,.05,.5)));
  }
  function r100StartFocus(o,onDone,height,dist,opts){
    opts=opts||{};
    const bx=o.x,by=(o.level?UPPER_H:0)+(height==null?(o.type==="room100Cabinet"?1.1:.12):height),bz=o.y;
    let dx=player.x-bx,dz=player.y-bz,len=Math.hypot(dx,dz);
    if(len<.001){dx=0;dz=1}else{dx/=len;dz/=len}
    const d=dist||.42;
    let toPos, aim, toQuat;
    if(opts.toPos){
      toPos=opts.toPos.clone();
      aim=opts.aim?opts.aim.clone():new THREE.Vector3(bx,by,bz);
    } else {
      toPos=new THREE.Vector3(bx+dx*d,by+d,bz+dz*d);
      aim=new THREE.Vector3(bx,by,bz);
    }
    const look=new THREE.Matrix4().lookAt(toPos,aim,camera.up);
    toQuat=new THREE.Quaternion().setFromRotationMatrix(look);
    r100Focus={fromPos:camera.position.clone(),fromQuat:camera.quaternion.clone(),fromFov:camera.fov,
      toPos,toQuat,toFov:opts.toFov||50,start:performance.now(),dur:opts.dur||780,onDone,done:false,track:opts.track||null,lockAtEnd:!!opts.lockAtEnd};
    r100FocusPrevPaused=paused;paused=true;
    document.exitPointerLock&&document.exitPointerLock();
  }
  function r100ClearFocus(restorePause=true){
    r100CancelReveals();r100CancelFlyBooks();
    if(!r100Focus)return;
    if(restorePause&&!r100ReadOpen)paused=r100FocusPrevPaused;
    if(camera.fov!==74){camera.fov=74;camera.updateProjectionMatrix()}
    r100Focus=null;
  }
  function r100TickFocus(){
    if(!r100Focus)return;
    const setTrackedLook=()=>{
      if(!r100Focus.track)return false;
      const p=r100Focus.track();if(!p)return false;
      const look=new THREE.Matrix4().lookAt(camera.position,p,camera.up);
      camera.quaternion.setFromRotationMatrix(look);
      r100Focus.toQuat.copy(camera.quaternion);
      return true;
    };
    if(!r100Focus.done){
      const k=r100Smooth(clamp((performance.now()-r100Focus.start)/r100Focus.dur,0,1));
      camera.position.lerpVectors(r100Focus.fromPos,r100Focus.toPos,k);
      if(!setTrackedLook())camera.quaternion.slerpQuaternions(r100Focus.fromQuat,r100Focus.toQuat,k);
      const fov=r100Focus.fromFov+(r100Focus.toFov-r100Focus.fromFov)*k;
      if(Math.abs(camera.fov-fov)>.01){camera.fov=fov;camera.updateProjectionMatrix()}
      if(k>=1){r100Focus.done=true;const cb=r100Focus.onDone;r100Focus.onDone=null;if(cb)cb()}
    }else{
      camera.position.copy(r100Focus.toPos);
      if(!r100Focus.lockAtEnd){if(!setTrackedLook())camera.quaternion.copy(r100Focus.toQuat)}
    }
    flashLight.position.copy(camera.position);
  }

  function r100MakeState(){
    const types=["L","N","L","N","L","N"];
    const code=types.map(t=>t==="L"?r100Pick(CODE_LETTERS.split("")):r100Pick(CODE_DIGITS.split(""))).join("");
    const glyph=r100Pick(GLYPHS);
    return {room:100,code,glyph,types,solved:false,books:[],cabinets:[],found:[],attempt:r100Attempt||""};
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

    // No physical code panel; code entry is handled in the fuse digitizer.

    // 15 books total: 6 real code books, 9 decoys with changing glyphs.
    const allSlots=[0,1,2,3,4,5].sort(()=>Math.random()-.5);
    const looseSpots=[
      [3.3,7.4,0],[9.2,12.8,1],[6.4,9.1,0],[12.4,6.4,0],[16.7,5.2,0],[7.2,16.2,1],
      [2.8,14.7,0],[10.6,3.8,1],[15.2,15.1,0]
    ];
    const looseDefs=allSlots.slice(0,4).map((slot,i)=>({title:BOOK_TITLES[i],slot}));
    while(looseDefs.length<9)looseDefs.push({title:BOOK_TITLES[looseDefs.length],slot:-1});
    looseDefs.forEach((def,i)=>{
      const p=r100Spot(looseSpots[i][0],looseSpots[i][1],looseSpots[i][2]);
      items.push({type:"room100Book",x:p.x,y:p.y,level:looseSpots[i][2],title:def.title,slot:def.slot,read:false});
    });

    // Cabinets are common in room 100; only two contain real code books.
    const cabSpots=[
      [5.4,12.4,0],[11.8,9.4,1],[2.6,4.2,0],[14.8,14.2,0],[4.2,15.8,1],[17.2,6.6,1],[8.8,3.2,0],[15.4,12.8,1],
      [3.2,9.8,1],[9.8,15.4,0],[16.2,3.6,1],[12.6,5.2,0]
    ];
    const cabDefs=[
      {clue:{title:BOOK_TITLES[9],slot:allSlots[4]},filler:{title:BOOK_TITLES[11],slot:-1}},
      {clue:{title:BOOK_TITLES[10],slot:allSlots[5]},filler:{title:BOOK_TITLES[12],slot:-1}}
    ];
    let fillerIdx=13;
    cabSpots.forEach((spot,i)=>{
      const p=r100Spot(spot[0],spot[1],spot[2]);
      const trayItems=[null,null,null,null,null];
      const bookTrays=[1,3];
      const hasClue=i<cabDefs.length;
      const hasDecoy=!hasClue && i<cabDefs.length+2;
      if(hasClue||hasDecoy)trayItems[bookTrays[0]]="code book";
      else if(Math.random()<.55)trayItems[bookTrays[0]]="brown book";
      if(Math.random()<.6)trayItems[bookTrays[1]]="brown book";
      for(const ti of [0,2,4]){
        if(Math.random()<.28+Math.random()*.2)trayItems[ti]=r100Pick(["papers","mug","web"]);
      }
      let books=[];
      if(hasClue)books=[cabDefs[i].clue,cabDefs[i].filler];
      else if(hasDecoy)books=[{title:BOOK_TITLES[Math.min(fillerIdx++,BOOK_TITLES.length-1)],slot:-1}];
      const cab={type:"room100Cabinet",x:p.x,y:p.y,level:spot[2],open:false,searched:false,trayItems,bookTrays,books};
      s.cabinets.push({x:p.x,y:p.y,level:spot[2],bookTrays:bookTrays.slice(),books:books.map(b=>({...b}))});
      items.push(cab);
    });
    s.books=[];
    for(const o of items){
      if(o.type==="room100Book")s.books.push({title:o.title,slot:o.slot,read:false});
      if(o.type==="room100Cabinet")for(const b of (o.books||[]))s.books.push({title:b.title,slot:b.slot,read:false});
    }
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

  function r100GlyphTexture(){
    return r100CanvasTexture((ctx,w,h)=>{
      ctx.fillStyle="#efe6cf";ctx.fillRect(0,0,w,h);
      ctx.strokeStyle="#7a5a34";ctx.lineWidth=14;ctx.strokeRect(12,12,w-24,h-24);
      ctx.textAlign="center";
      ctx.fillStyle="#6b4a2a";ctx.font="bold 42px Arial";ctx.fillText("ORDER",256,88);
      ctx.fillStyle="#20160e";ctx.font="bold 150px Arial";ctx.fillText(room100State?room100State.glyph:"⟁",256,255);
      ctx.fillStyle="#6b4a2a";ctx.font="28px Arial";ctx.fillText("CHANGING SYMBOL",256,335);
    });
  }
  function r100BuildMesh(o){
    const g=new THREE.Group();g.position.set(o.x,o.level?UPPER_H:0,o.y);

    if(o.type==="room100Book"){
      const book=r100MakeCodeBook(o.slot);
      g.add(book);
      g.position.y+=.14;g.scale.setScalar(2.8);
      o.view=g;o.codeBook=book;o.aura=book.userData.aura;return g;
    }
    if(o.type==="room100Cabinet")return r100BuildRigCabinet(o);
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
        const c={...o};
        delete c.trays;delete c.aura;delete c.screen;delete c.codeBook;delete c.trayRoots;delete c.anim;delete c.codeBookBase;
        return c;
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
    r100TickFlyBooks();
    r100TickReveals();
    if(r100Focus)r100TickFocus();
    if(room===100&&room100State){
      for(const o of items){
        if(o.type==="room100Cabinet"&&o.doors&&o.trays){
          if(!o.anim||o.anim.done){o.a=o.open?1:0;r100ApplyCabinetPose(o)}
          else r100TickCabinet(o);
        }
        if(o.type==="room100Book"&&o.aura)o.aura.rotation.y=(o.aura.rotation.y||0)+.006;
        if(o.type==="room100Book"&&o.view&&o.view.userData&&o.view.userData.aura)
          o.view.userData.aura.rotation.y=(o.view.userData.aura.rotation.y||0)+.006;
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
        const labels={room100Book:"E — Read book",room100Cabinet:o=>o&&o.open?"E — Search cabinet":"E — Open cabinet"};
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
    style.textContent=".r100-slots{font:bold 44px monospace;letter-spacing:.14em;color:#ffd45e;margin:14px 0;white-space:nowrap}.r100-msg{min-height:20px;margin-top:10px;color:#ff9b7a;font-size:13px}#room100Found{display:none;position:fixed;left:14px;bottom:56px;padding:14px 18px;border:1px solid #3b6a75;border-radius:6px;background:rgba(5,12,15,.82);color:#9ef3df;font:bold 52px/1.35 monospace;white-space:pre-line;pointer-events:none;z-index:7}";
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
    const hint=document.createElement("div");
    hint.id="room100ReadHint";hint.style.cssText="display:none;position:fixed;left:50%;bottom:24px;transform:translateX(-50%);padding:10px 16px;border:1px solid #3b6a75;border-radius:6px;background:rgba(5,12,15,.85);color:#9ef3df;font:14px monospace;z-index:8;pointer-events:none";
    hint.textContent="Press E or Esc to close";
    document.body.appendChild(hint);
  }

  function openRoom100Code(){
    if(typeof openFuseLock==="function"){openFuseLock();return}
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
      try{ window.Achievements&&window.Achievements.unlock&&window.Achievements.unlock('code_locks'); }catch{}
      const panel=items.find(o=>o.type==="room100Panel");
      // no physical panel screen to update
      $("room100CodeMsg").textContent="ACCEPTED — the digitizer is online.";
      clickSnd&&clickSnd(true);
      say("The lock code is accepted. The digitizer is online.",3.4);
      setTimeout(()=>{if(r100CodeOpen)closeRoom100Code()},900);
    }else{
      r100Attempt="";r100RenderCode();
      $("room100CodeMsg").textContent="Rejected. The strange mark hides a real character.";
    }
  }

  function r100OpenRead(){ /* no overlay - book fills screen */ }
  function closeRoom100Read(){
    r100ReadOpen=false;r100ReadState=null;
    const h=$("room100ReadHint");if(h)h.style.display="none";
    r100ClearFocus(true);
  }

  function r100ReadBook(o){
    if(o.read){say("Already read.",1.6);return}
    const finish=()=>{
      o.read=true;
      if(room100State.books){
        const rec=room100State.books.find(b=>b.title===o.title);
        if(rec)rec.read=true;
      }
      if(o.slot>=0&&room100State)r100AddFound(o.slot,room100State.code[o.slot],o.title);
      o.taken=true;if(o.view)o.view.visible=false;
      r100ReadOpen=true;const h=$("room100ReadHint");if(h)h.style.display="block";
    };
    clickSnd&&clickSnd(true);
    const loose=o.codeBook&&o.codeBook.userData&&o.codeBook.userData.coverHinge;
    const clue=loose?o.codeBook.userData.cluePlane:null;
    const target=loose?(r100WorldPos(clue)||o.codeBook.getWorldPosition(new THREE.Vector3())):new THREE.Vector3(o.x,(o.level?UPPER_H:0)+.12,o.y);
    const level=o.level||0;
    r100StartFocus({x:target.x,y:target.z,level},()=>{
      const doReveal=()=>{
        const cw=r100WorldPos(clue)||r100RevealWorldPos(o.codeBook)||target;
        // put camera right in front of the clue plane, looking at it
        const normal=new THREE.Vector3(0,0,1);
        if(clue){clue.updateWorldMatrix(true,false);normal.set(0,0,1).applyQuaternion(clue.getWorldQuaternion(new THREE.Quaternion()))}
        const tp=cw.clone().add(normal.multiplyScalar(.28));
        const look=new THREE.Matrix4().lookAt(tp,cw,camera.up);
        r100Focus={fromPos:camera.position.clone(),fromQuat:camera.quaternion.clone(),fromFov:camera.fov,
          toPos:tp,toQuat:new THREE.Quaternion().setFromRotationMatrix(look),toFov:35,start:performance.now(),dur:700,onDone:finish,done:false,track:null,lockAtEnd:true};
      };
      if(loose)r100FlyBook(o,()=>r100PlayBookReveal(o.codeBook,o.codeBook.position.clone(),doReveal));
      else doReveal();
    },target.y-(level?UPPER_H:0),undefined,{toFov:45,dist:.7});
  }
  function r100SearchCabinet(o){
    if(!o.open){r100PlayCabinetOpen(o);say("Cabinet doors and trays swing open. Press E again to search.",2.6);return}
    if(o.searched){say("Those trays are already empty.",1.5);return}
    const finish=()=>{
      o.searched=true;
      for(const b of (o.books||[])){
        const rec=room100State&&room100State.books&&room100State.books.find(x=>x.title===b.title);
        if(rec)rec.read=true;
        if(b.slot>=0&&room100State)r100AddFound(b.slot,room100State.code[b.slot],b.title);
      }
      r100ReadOpen=true;const h=$("room100ReadHint");if(h)h.style.display="block";
    };
    clickSnd&&clickSnd(true);
    const clue=o.codeBook&&o.codeBook.userData?o.codeBook.userData.cluePlane:null;
    const target=o.codeBook?(r100RevealWorldPos(o.codeBook)||r100WorldPos(clue)||o.codeBook.getWorldPosition(new THREE.Vector3())):new THREE.Vector3(o.x,(o.level?UPPER_H:0)+1.1,o.y);
    const level=o.level||0;
    r100StartFocus({x:target.x,y:target.z,level},()=>{
      const doReveal=()=>{
        const cw=r100WorldPos(clue)||r100RevealWorldPos(o.codeBook)||target;
        const normal=new THREE.Vector3(0,0,1);
        if(clue){clue.updateWorldMatrix(true,false);normal.set(0,0,1).applyQuaternion(clue.getWorldQuaternion(new THREE.Quaternion()))}
        const tp=cw.clone().add(normal.multiplyScalar(.28));
        const look=new THREE.Matrix4().lookAt(tp,cw,camera.up);
        r100Focus={fromPos:camera.position.clone(),fromQuat:camera.quaternion.clone(),fromFov:camera.fov,
          toPos:tp,toQuat:new THREE.Quaternion().setFromRotationMatrix(look),toFov:35,start:performance.now(),dur:700,onDone:finish,done:false,track:null,lockAtEnd:true};
      };
      if(o.codeBook&&o.codeBookBase&&!o.revealed){
        r100PlayBookReveal(o.codeBook,o.codeBookBase,()=>{o.revealed=true;doReveal()});
      }else doReveal();
    },target.y-(level?UPPER_H:0),undefined,{toFov:45,dist:1.0});
  }

  const origInteract=interact;
  interact=function(){
    if(room===100&&!dead&&!intro.on&&!r100CodeOpen&&!r100ReadOpen){
      const n=near();
      if(n){
        // no physical panel item; digitizer handles code entry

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
        if(room100State&&room100State.solved)
          say("Digitizer cannot see inside locks — only fuse states.",2.6);
      }
      return origOpenFuseLock.apply(this,arguments);
    };
  }

  if(typeof startCaveEnding==="function"){
    const origStartCaveEnding=startCaveEnding;
    startCaveEnding=function(synced){
      if(!synced&&room===100&&(!room100State||!room100State.solved)){
        say("Password required — enter the six-character lock code first.",3.2);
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
      if(e.key==="Escape"||e.key==="Enter"||e.key.toLowerCase()==="e")closeRoom100Read();
    }
  },true);

  r100EnsureDOM();
  window.openRoom100Code=openRoom100Code;
  window.submitRoom100Code=submitRoom100Code;
  window.closeRoom100Code=closeRoom100Code;
  window.closeRoom100Read=closeRoom100Read;
  function revealAllRoom100Codes(){
    if(typeof room!=='undefined' && room!==100){ try{say('Go to Room 100 first.',1.8);}catch{} return false; }
    r100EnsureItems();
    if(!room100State || !room100State.code) return false;
    // Open/reveal all real code books, including books inside cabinets.
    for(const o of (window.items||[])){
      if(o.type==='room100Book' && o.slot>=0){
        o.read=true;
        r100AddFound(o.slot, room100State.code[o.slot], o.title||('Book '+(o.slot+1)));
        if(o.aura) o.aura.visible=true;
      }
      if(o.type==='room100Cabinet'){
        o.open=true; o.a=1;
        if(o.anim){ o.anim.done=true; o.anim.t=1; }
        try{ r100ApplyCabinetPose(o); }catch{}
        for(const b of (o.books||[])){
          if(b.slot>=0){
            b.read=true;
            r100AddFound(b.slot, room100State.code[b.slot], b.title||('Book '+(b.slot+1)));
          }
        }
      }
    }
    r100RenderFound();
    try{say('All Room 100 book codes revealed.',2.2);}catch{}
    return true;
  }
  window.revealAllRoom100Codes = revealAllRoom100Codes;

  window.room100Puzzle={
    state:()=>room100State,
    code:()=>room100State&&room100State.code,
    glyph:()=>room100State&&room100State.glyph,
    open:()=>openRoom100Code(),
    submit:attempt=>{r100Attempt=attempt;submitRoom100Code()},
    revealAllCodes:()=>revealAllRoom100Codes(),
    books:()=>items.filter(o=>o.type==="room100Book").length+items.filter(o=>o.type==="room100Cabinet").reduce((n,c)=>n+(c.books?c.books.length:0),0),
    cabinets:()=>items.filter(o=>o.type==="room100Cabinet").length,
    bookClues:()=>[
      ...items.filter(o=>o.type==="room100Book"&&o.slot>=0).map(o=>({title:o.title,slot:o.slot,char:room100State.code[o.slot]})),
      ...items.filter(o=>o.type==="room100Cabinet").flatMap(c=>(c.books||[]).filter(b=>b.slot>=0).map(b=>({title:b.title,slot:b.slot,char:room100State.code[b.slot]})))
    ],
    cabinetTrays:()=>items.filter(o=>o.type==="room100Cabinet").map(o=>({trays:o.trayItems.slice(),books:o.books.map(b=>({...b})),level:o.level||0,a:o.a||0,open:!!o.open})),
    found:()=>room100State&&room100State.found?room100State.found.slice():[],
    reveals:()=>r100Reveals.filter(r=>!r.done).length
  };
})();
