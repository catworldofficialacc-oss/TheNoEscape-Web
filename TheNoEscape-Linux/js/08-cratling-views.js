/* The No Escape — Cratling 3D views and live synchronization */
function makeCratView(c){
  const g=new THREE.Group();
  const head=sph(M.cat,0,0,0,1,g);head.scale.set(.78,.72,.7);
  for(const z of [-.42,.42]){
    const ear=new THREE.Mesh(coneG,M.cat);ear.scale.set(1.5,1.2,1.5);
    ear.position.set(-.05,.82,z);ear.rotation.x=z>0?.3:-.3;g.add(ear);
  }
  const pupils=[];
  for(const z of [-.34,.34]){
    sph(M.glowWhite,.62,.12,z,.17,g);
    const p=box(M.cat,.8,.12,z,.025,.2,.035,g);p.baseZ=z;pupils.push(p);
  }
  const glow=sph(M.red,0,.1,0,1.3,g);glow.visible=false;
  world.add(g);return{c,g,e:glow,pupils};
}
function syncCrats(){
  const live=new Set(crats);
  cratViews=cratViews.filter(v=>{if(!live.has(v.c)){world.remove(v.g);return false}return true});
  for(const c of crats)if(!c.view){c.view=makeCratView(c);cratViews.push(c.view)}
}
