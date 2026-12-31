import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {Cast} from '../../src/director/actors';
import {Lens,storyCamera} from '../../src/director/camera';
import {createGripContact} from '../../src/gripContact';
import {createHeirloom} from '../../src/heirloom';
import {createBatonLegacy} from '../../src/batonLegacy';
import type {Quality} from '../../src/contracts';

type Surface=T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
type Patch=Parameters<T.MeshStandardMaterial['onBeforeCompile']>[0];
const names=['performer_forearm','performer_palm','finger_index_skin','finger_middle_skin',
 'finger_ring_skin','finger_little_skin','finger_thumb_skin'];
const take=[58.63,58.63+28/24,60.33,58.63+51/24,58.63+71/24];

function shader(material:T.MeshStandardMaterial){
 const result={...T.ShaderLib.standard,uniforms:{}} as Patch;
 material.onBeforeCompile(result,{} as T.WebGLRenderer);
 return result
}

function setup(q:Quality){
 const cast=new Cast(q),lens=new Lens();
 const old=createHeirloom(cast.group,q),grip=createGripContact(cast.group,q);
 const ref=new Map<Surface,T.MeshStandardMaterial>();
 const geo=new Map<Surface,T.BufferGeometry>();
 cast.group.traverse(o=>{
  if(o instanceof T.Mesh){
   ref.set(o,o.material);geo.set(o,o.geometry)
  }
 });
 const patch=createBatonLegacy(cast.group,q);
 const [son,father]=cast.hands.map(h=>h.root);
 const mesh=(o:T.Object3D,name:string)=>o.getObjectByName(name) as Surface;
 const cuff=mesh(father,'performer_cuff_linen');
 const baton=cast.group.getObjectByName('father_to_son')!;
 function place(t:number,act:'past'|'present'|null='past',apply=true){
  lens.set(storyCamera(t,false,16/9),1920,1080);
  cast.apply(lens.camera,t,act);
  grip.apply(t);old.apply(t);
  if(apply)patch.apply(t);
  cast.group.updateMatrixWorld(true)
 }
 function off(){
  for(const [o,m] of ref)assert.equal(o.material.uuid,m.uuid,o.name);
 }
 function dispose(){
  patch.dispose();grip.dispose();old.dispose();cast.dispose()
 }
 return {cast,son,father,mesh,cuff,baton,patch,ref,geo,lens,place,off,dispose}
}

function costs(cast:Cast){
 let draws=0,triangles=0;
 cast.group.traverseVisible(o=>{
  if(!(o instanceof T.Mesh))return;
  draws+=o.geometry.groups.length||1;
  triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;
 });
 return {draws,triangles}
}

// Radial intersection with the lathed wrap. Adjacent rings form planar
// quads, so interpolate the true hexadecagon/28-gon apothem on each row.
function wrapRadius(baton:T.Object3D) {
 const mesh=baton.getObjectByName('baton_wrap') as Surface;
 const p=mesh.geometry.attributes.position;
 const rings=new Map<number,number>(),turns=new Set<number>();
 for(let i=0;i<p.count;i++){
  const y=p.getY(i);
  turns.add(mesh.geometry.attributes.uv.getX(i));
  // The piled edge and its return share y=402 mm. Take the outer row.
  rings.set(y,Math.max(rings.get(y)??0,Math.hypot(p.getX(i),p.getZ(i))))
 }
 const rows=[...rings.entries()].sort((a,b)=>a[0]-b[0]);
 const seg=turns.size-1;
 assert.ok(seg===28||seg===16,'unexpected radial segment count '+seg);
 const step=2*Math.PI/seg,apothem=Math.cos(step*.5);
 return (v:T.Vector3)=>{
  const fraction=Math.atan2(v.x,v.z)/step;
  const scale=apothem/Math.cos((fraction-Math.floor(fraction)-.5)*step);
  for(let i=1;i<rows.length;i++){
   const [u,a]=rows[i-1],[w,b]=rows[i];
   if(v.y>=u&&v.y<=w)return scale*(a+(b-a)*(v.y-u)/(w-u))
  }
  throw Error('Vertex outside the wrap')
 }
}

function near(hand:T.Object3D,inverse:T.Matrix4,radius:ReturnType<typeof wrapRadius>){
 const p=new T.Vector3(),m=new T.Matrix4();
 let touch=0,shade=0;
 for(const name of names){
  const skin=hand.getObjectByName(name) as Surface;
  m.multiplyMatrices(inverse,skin.matrixWorld);
  const a=skin.geometry.attributes.position;
  for(let i=0;i<a.count;i++){
   p.fromBufferAttribute(a,i).applyMatrix4(m);
   if(p.y<.216||p.y>.398)continue;
   const gap=Math.hypot(p.x,p.z)-radius(p);
   if(gap<.001)touch++;
   if(gap<.0126)shade++;
  }
 }
 return {touch,shade}
}

for(const q of ['high','low'] as const){
 test(q+' · detached warm-up contains each actual shader once',()=>{
  const rig=setup(q);
  try{
   const {cast,place,patch,ref,off,mesh,father,son,cuff}=rig;
   place(53.83);
   const costsBefore=costs(cast);
   const list=patch.preload();
   assert.ok(list.isGroup&&list.visible&&list.parent===null);
   assert.equal(list.children.length,2);
   assert.deepEqual(costs(cast),costsBefore);
   const detached=list.children as Surface[];
   const keys=(pieces:Surface[])=>new Set(pieces.map(p=>p.material.customProgramCacheKey()));
   assert.equal(keys(detached).size,2);
   for(const proxy of detached){
    assert.ok(proxy.isMesh);
    assert.ok(proxy.visible&&!ref.has(proxy));
    const skin=proxy.material.name==='legacy_gripping_skin';
    const target=skin?mesh(father,'performer_forearm'):cuff;
    assert.equal(proxy.geometry,target.geometry);
    assert.ok(proxy.geometry.hasAttribute(skin?'actorRest':'tailor'));
    assert.equal(proxy.receiveShadow,target.receiveShadow);
    assert.equal(proxy.layers.mask,target.layers.mask);
    assert.equal(proxy.castShadow,target.castShadow);
    const code=shader(proxy.material).fragmentShader;
    assert.ok(code.includes(skin?'float legacyOcclusion':'float repair='))
   }
   off();
   place(59.61);
   const active=[mesh(father,'performer_palm'),mesh(son,'performer_palm'),cuff];
   assert.deepEqual(keys(active),keys(detached));
   const other=patch.preload();
   assert.ok(other!==list&&other.children[0]!==detached[0]);
   assert.deepEqual(keys(other.children as Surface[]),keys(detached));
   assert.equal(active[0].material,detached[0].material);
   assert.equal(active[2].material,detached[1].material);
   assert.notEqual(active[0].material,active[1].material);
   assert.equal(shader(active[0].material).vertexShader,shader(active[1].material).vertexShader);
   assert.equal(shader(active[0].material).fragmentShader,shader(active[1].material).fragmentShader);
   patch.dispose();off();assert.equal(patch.preload().children.length,0)
  }finally{rig.dispose()}
 });

 test(q+' · only the actual transfer borrows the three surface materials',()=>{
  const rig=setup(q);
  try{
   const {place,off,patch,ref,cast,mesh,father,son,cuff}=rig;
   off();
   for(const t of [14.2,22.53,53.83,55.35999,62.66,69.53,154.53]){place(t);off()}
   place(59.56,null);off();place(59.56,'present');off();
   place(55.36);
   const live=new Set<T.MeshStandardMaterial>();
   let count=0;
   for(const [o,m] of ref)if(m!==o.material){count++;live.add(o.material)}
   assert.equal(count,15);
   assert.equal(live.size,3);
   const left=shader(mesh(father,'performer_palm').material);
   const right=shader(mesh(son,'performer_palm').material);
   const sewing=shader(cuff.material);
   assert.match(left.fragmentShader,/float legacyOcclusion/);
   assert.match(right.vertexShader,/legacyInverse\*\(modelMatrix/);
   assert.match(sewing.fragmentShader,/float repair=/);
   assert.ok(left.fragmentShader.indexOf('float legacyOcclusion')<left.fragmentShader.indexOf('dFdx(actorHeight)'));
   assert.equal(left.uniforms.family.value.y,1);
   assert.equal(right.uniforms.family.value.y,0);
   assert.equal(left.uniforms.cloth.value,shader(ref.get(mesh(father,'performer_palm'))!).uniforms.cloth.value);
   assert.equal(right.uniforms.legacyInverse,left.uniforms.legacyInverse);
   assert.notEqual(right.uniforms.legacyLoad,left.uniforms.legacyLoad);
   assert.equal(mesh(son,'performer_cuff_linen').material,ref.get(mesh(son,'performer_cuff_linen')));
   patch.apply(NaN);off();patch.apply(59.5);cast.group.visible=false;patch.apply(59.5);off();
   place(59.5);place(53.8);off();place(62.65999);
   assert.equal(cuff.material.name,'legacy_mended_linen');
   place(62.66);off();
   for(const [o,m] of ref)if(o.name==='performer_palm')assert.doesNotMatch(shader(m).fragmentShader,/legacyOcclusion/)
  }finally{rig.dispose()}
 });

 test(q+' · shafts, deformed fingers and release remain in the same frame',()=>{
  const rig=setup(q);
  try{
   const {father,son,baton,place,mesh}=rig;
   place(take[0]);
   const old=shader(mesh(father,'performer_palm').material);
   const young=shader(mesh(son,'performer_palm').material);
   const inv=old.uniforms.legacyInverse.value as T.Matrix4;
   const a=old.uniforms.legacyLoad,b=young.uniforms.legacyLoad;
   const snapshots=[],radius=wrapRadius(baton);
   for(const t of take){
    place(t);
    const I=new T.Matrix4().multiplyMatrices(inv,baton.matrixWorld).elements;
    assert.ok(I.every((e,i)=>Math.abs(e-(i%5===0?1:0))<1e-10));
    snapshots.push({t,left:near(father,inv,radius),right:near(son,inv,radius),a:a.value,b:b.value})
   }
   const [first,hold,release,withdraw,last]=snapshots;
   assert.ok(first.left.touch>12&&first.right.shade===0);
   assert.equal(first.a,1);assert.equal(first.b,0);
   assert.ok(hold.left.touch>12&&hold.right.touch>12&&hold.a>.9&&hold.b===1);
   assert.ok(!release.left.shade&&release.right.touch>12&&release.a<.2);
   assert.ok(!withdraw.left.shade&&last.right.touch>12&&last.a===0);
   place(59.51);const initial=inv.toArray();
   place(154.53);place(58.912);place(59.51);
   assert.deepEqual(inv.toArray(),initial);
   assert.equal(a.value,1);assert.equal(b.value,1)
  }finally{rig.dispose()}
 });

 test(q+' · the visible overcast follows the linen, clear of the fastening',()=>{
  const rig=setup(q);
  try{
   const dir=new T.Vector3(),pos=new T.Vector3(),ray=new T.Raycaster();
   const {place,cast,lens,cuff}=rig;
   for(const t of [take[0],take[1],take[3]]){
    place(t);const camera=lens.camera;
    const geometry=cuff.geometry,a=geometry.attributes.tailor;
    const visible:T.Object3D[]=[];
    cast.group.traverseVisible(o=>{if(o instanceof T.Mesh)visible.push(o)});
    let uncovered=0;
    for(let i=0;i<a.count;i++){
     if(a.getW(i)<31||a.getW(i)>37||a.getY(i)<.9)continue;
     const phi=geometry.attributes.uv.getX(i)*2*Math.PI-a.getZ(i);
     const along=37*Math.atan2(Math.sin(phi),Math.cos(phi));
     if(along<21||along>41)continue;
     pos.fromBufferAttribute(geometry.attributes.position,i).applyMatrix4(cuff.matrixWorld);
     ray.set(camera.position,dir.copy(pos).sub(camera.position).normalize());
     const hit=ray.intersectObjects(visible,false)[0];
     if(hit?.object!==cuff||hit.point.distanceTo(pos)>.0001)continue;
     pos.project(camera);
     if(Math.abs(pos.x)<1&&Math.abs(pos.y)<1)uncovered++
    }
    assert.ok(uncovered>=3,'mending hidden at '+t)
   }
  }finally{rig.dispose()}
 });

 test(q+' · zero new geometry or draws, no writes to the pose, exact disposal',()=>{
  const rig=setup(q);
  try{
   const {place,patch,off,cast,ref,geo}=rig;
   place(59.81,'past',false);
   const before=costs(cast);
   const saved=[...ref.keys()].map(o=>[(o.geometry.attributes.position as T.BufferAttribute).version,
      (o.geometry.attributes.normal as T.BufferAttribute)?.version,o.matrixWorld.toArray()]);
   patch.apply(59.81);patch.apply(59.81);
   assert.deepEqual(costs(cast),before);
   let i=0;
   for(const [o,g] of geo){
    assert.equal(o.geometry,g);
    assert.deepEqual([(o.geometry.attributes.position as T.BufferAttribute).version,(o.geometry.attributes.normal as T.BufferAttribute)?.version,
        o.matrixWorld.toArray()],saved[i++])
   }
   const owned=new Set<T.MeshStandardMaterial>(),disposed=new Set<T.MeshStandardMaterial>();
   let foreign=0,events=0;
   for(const [o,m] of ref)if(o.material!==m)owned.add(o.material);
   for(const m of new Set(ref.values()))m.addEventListener('dispose',()=>foreign++);
   for(const m of owned)m.addEventListener('dispose',()=>{events++;disposed.add(m)});
   place(53.8);off();place(59.81);
   patch.dispose();patch.dispose();patch.apply(59.81);off();
   assert.equal(foreign,0);assert.equal(events,3);assert.equal(disposed.size,3)
  }finally{rig.dispose()}
 });
}
