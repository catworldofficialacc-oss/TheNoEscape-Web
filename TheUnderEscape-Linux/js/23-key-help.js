/* The No Escape — locked-door key rescue after 60 seconds */

let keyHelpRoom=room,keyHelpT=0,keyHelpSpawned=false,keyHelpFx=null;
const KEY_HELP_RED=new THREE.MeshBasicMaterial({color:0xff1c12,fog:false});
const KEY_HELP_GHOST=new THREE.MeshBasicMaterial({color:0xff7d72,transparent:true,opacity:.28,depthWrite:false,fog:false});
const KEY_HELP_STAGES=[
  {name:"red",dur:.85},
  {name:"ghost",dur:.85},
  {name:"physical",dur:.85},
  {name:"red",dur:.85},
  {name:"normal",dur:.85}
];
function keyHelpSpot(){
  const door=mainDoors.find(d=>d.front)||{x:COLS-1.02,y:frontY,level:room===100?1:0};
  const lv=door.level||0;
  const cand=[[door.x-1.2,door.y-1.1],[door.x-1.2,door.y+1.1],[door.x-2.05,door.y-.75],[door.x-2.05,door.y+.75],[door.x-2.7,door.y]];
  const blocked=(x,y)=>room===100&&lv===1&&x>END_HOLE.x0-.3&&x<END_HOLE.x1+.3&&y>END_HOLE.y0-.3&&y<END_HOLE.y1+.3;
  const list=cand.slice();
  if(room===100&&lv===1)list.push([12.5,CY+.5],[11.5,CY-1.5],[11.5,CY+1.5]);
  for(const [x,y] of list){
    if(solid(x,y)||blocked(x,y))continue;
    if(items.some(o=>(o.level||0)===lv&&Math.hypot(o.x-x,o.y-y)<.65))continue;
    return{x:x,y:y,level:lv};
  }
  return null;
}
function makeHelpKeyView(o){
  const g=new THREE.Group();g.position.set(o.x,o.level?UPPER_H:0,o.y);
  const ring=new THREE.Mesh(keyRingG,M.key);ring.position.set(-.08,.22,0);ring.rotation.x=-Math.PI/2;g.add(ring);
  const shaft=box(M.key,.11,.22,0,.28,.035,.035,g);
  const tooth=box(M.key,.23,.22,0,.045,.04,.1,g);
  world.add(g);o.view=g;o.parts=[ring,shaft,tooth];
}
function spawnHelpKey(){
  if(room===50||!locked||keyCount>=keysNeed||keyHelpSpawned)return;
  for(const o of items)if(o.type==="drawer"&&o.loot==="key"&&!o.taken){
    o.loot=null;if(o.lootView)o.lootView.visible=false;
  }
  const spot=keyHelpSpot();if(!spot)return;
  let key=items.find(o=>o.type==="key"&&!o.taken);
  if(!key){key={type:"key",x:spot.x,y:spot.y,level:spot.level};items.push(key)}
  else{key.level=spot.level}
  key.x=spot.x;key.y=spot.y;
  if(!key.view||!key.parts)makeHelpKeyView(key);
  else key.view.position.set(key.x,key.level?UPPER_H:0,key.y);
  keyHelpSpawned=true;keyHelpFx={item:key,idx:0,t:0};
  say("A red key appears beside the locked door…",4);
  if(multiplayer)mpSend({type:"keyhelp",from:myID,room:room});
}
function keyHelpTick(dt){
  if(room!==keyHelpRoom){keyHelpRoom=room;keyHelpT=0;keyHelpSpawned=false;keyHelpFx=null}
  if(keyHelpFx){
    keyHelpFx.t+=dt;
    while(keyHelpFx&&keyHelpFx.t>=KEY_HELP_STAGES[keyHelpFx.idx].dur){
      keyHelpFx.t-=KEY_HELP_STAGES[keyHelpFx.idx].dur;keyHelpFx.idx++;
      if(keyHelpFx.idx>=KEY_HELP_STAGES.length){keyHelpFx=null;break}
    }
  }
  if(room===50||!locked||keyCount>=keysNeed)return;
  keyHelpT+=dt;
  if(keyHelpT>=60&&!keyHelpSpawned)spawnHelpKey();
}
function applyKeyHelpMaterials(){
  if(!keyHelpFx||!keyHelpFx.item||!keyHelpFx.item.parts)return;
  const o=keyHelpFx.item,stage=KEY_HELP_STAGES[keyHelpFx.idx].name;
  const mat=stage==="ghost"?KEY_HELP_GHOST:(stage==="red"?KEY_HELP_RED:M.key);
  for(const p of o.parts)p.material=mat;
  if(!o.view)return;
  const baseY=o.level?UPPER_H:0;
  o.view.position.y=baseY+(stage==="ghost"?Math.sin(clock*6)*.12:Math.sin(clock*3)*.02);
  o.view.scale.setScalar(stage==="ghost"?1.08+Math.sin(clock*9)*.06:1);
}
const _keyHelpUpdate=update;
update=function(dt){
  if(room>0&&room<=100&&started&&!dead&&!intro.on&&!elevatorLobby&&!socialLobby&&!caveEnding)keyHelpTick(dt);
  _keyHelpUpdate(dt);
};
const _keyHelpDraw=draw3D;
draw3D=function(dt){_keyHelpDraw(dt);applyKeyHelpMaterials()};
const _keyHelpInteract=interact;
interact=function(){
  _keyHelpInteract();
  if(keyHelpFx&&!items.includes(keyHelpFx.item))keyHelpFx=null;
};
const _keyHelpMPHandle=mpHandle;
mpHandle=function(m){
  if(m.type==="keyhelp"&&m.room===room&&m.from!==myID&&!keyHelpSpawned){
    keyHelpT=60;spawnHelpKey();return;
  }
  _keyHelpMPHandle(m);
};
