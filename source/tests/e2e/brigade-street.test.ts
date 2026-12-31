import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {BrigadeStreet,brigadeShot} from '../../src/director/brigadeStreet';
import {route,pumpSite,streetSocket} from '../../src/director/hoseLine';
import {streetAt,streetCut} from '../../src/director/streetTime';
import {historyView} from '../../src/director/score';
import {HOSE_END} from '../../src/brigade';
import {jets} from '../../src/street/street';

const atTime=(time:number)=>streetAt({view:historyView(time)});
const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const eye=new T.PerspectiveCamera();
eye.position.fromArray(brigadeShot().pos);
const near=(a:T.Vector3,b:T.Vector3)=>assert.ok(a.distanceTo(b)<.00001);

test('street delivery follows the actual coupling, raised kerb and rungs',t=>{
 const {ground,lift}=route();
 near(ground.getPoint(0),vec(...pumpSite).add(vec(...HOSE_END)));
 near(ground.getPoint(1),vec(...streetSocket));
 const tap=lift.getPoint(0);
 assert.ok(tap.z>=streetSocket[2]&&tap.z<=12.64&&tap.x===13);
 const end=lift.getPoint(1);
 assert.ok(end.distanceTo(vec(13.11267,10.34482,3.44577))<.002);
 const rail=[12.726,13.274].map(x=>new T.Line3(vec(x,.06,12.64),vec(x,13.54,.604)));
 const steps=Math.ceil(Math.hypot(13.54,12.036)/.37);
 const rungs=Array.from({length:steps-1},(_,i)=>{
  const f=(i+1)/steps;
  return new T.Box3().setFromCenterAndSize(vec(13,.06+13.48*f,12.64-12.036*f),vec(.611,.064,.074));
 });
 const r=.0435+.00195;
 let railGap=Infinity,stepGap=Infinity;
 const pos=vec(),stepAt=vec(),railAt=vec();
 for(const p of ground.getSpacedPoints(768)){
  assert.ok(p.y>=r&&p.z>8.3255+r);
 }
 for(const p of lift.getSpacedPoints(2048)){
  for(const l of rail){
   const gap=l.closestPointToPoint(p,true,pos).distanceTo(p)-.055-r;
   if(gap<railGap){railGap=gap;railAt.copy(p)}
  }
  for(const box of rungs){
   const gap=box.distanceToPoint(p)-r;
   if(gap<stepGap){stepGap=gap;stepAt.copy(p)}
  }
 }
 t.diagnostic(JSON.stringify({railGap,railAt,stepGap,stepAt}));
 assert.ok(railGap>.024&&stepGap>.024);
});

test('the real pump insert stays inside the operating interval with a finite lens',()=>{
 for(const n of [111.93,112.06,112.28,112.96]){
  const cut=streetCut(n,false);
  assert.equal(cut?.index,12);
  const {attack,water}=atTime(n);
  assert.equal(attack,1);assert.equal(water,1);
  const shot=brigadeShot(cut!.track);
  assert.ok(shot.exterior&&shot.pos[1]>1&&shot.pos[1]<1.6);
  const camera=new T.PerspectiveCamera(shot.fov,16/9,.1,80);
  camera.position.fromArray(shot.pos);camera.lookAt(...shot.look);camera.updateMatrixWorld();
  for(const x of [-1.66,1.66])for(const y of [0,2.07])for(const z of [-.36,.36]){
   const p=vec(...pumpSite).add(vec(x,y,z)).project(camera);
   assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y))<1);
  }
 }
 assert.deepEqual(brigadeShot(NaN,Infinity),brigadeShot(0,0));
});

// Measure the assembled vertices instead of assuming the riser follows the
// straight ladder. A bend displaces the tube by more than a collar width.
function collarError(geometry:T.BufferGeometry){
 const uv=geometry.getAttribute('uv'),pos=geometry.getAttribute('position');
 const rings=new Map<number,T.Vector3[]>(),metal=new Map<string,{point:T.Vector3;count:number}>();
 for(let i=0;i<uv.count;i++){
  const p=vec().fromBufferAttribute(pos,i),axial=uv.getY(i);
  if(uv.getX(i)>.5){
   const key=p.toArray().join('/');
   if(!metal.has(key))metal.set(key,{point:p,count:0});
   metal.get(key)!.count++;
  }else if(axial>8){
   if(!rings.has(axial))rings.set(axial,[]);
   rings.get(axial)!.push(p);
  }
 }
 const centres=Array.from(rings.values(),r=>{
  r.pop(); // repeated seam
  return r.reduce((c,p)=>c.add(p),vec()).divideScalar(r.length);
 });
 const stations=centres.slice(1).map((p,i)=>p.clone().lerp(centres[i],.5));
 // A cylinder repeats its cap centre once per side.
 const caps=[...metal.values()].filter(c=>c.count>=7).map(c=>c.point);
 let count=0,err=0;
 for(let i=0;i<caps.length;i+=2){
  const a=caps[i],b=caps[i+1];
  if(Math.abs(a.distanceTo(b)-.052)>.00001)continue;
  const mid=a.clone().lerp(b,.5);
  err=Math.max(err,Math.min(...stations.map(p=>p.distanceTo(mid))));
  count++;
 }
 assert.equal(count,6);assert.ok(err<.000003);
 return err;
}

function snapshot(root:T.Group){
 const a:number[]=[];
 root.traverseVisible(o=>{
  a.push(...o.matrixWorld.elements,+o.castShadow);
  if(o instanceof T.Mesh||o instanceof T.Points){
   for(const name of ['position','normal','uv']){
    const p=o.geometry.getAttribute(name);
    if(p)for(const x of p.array)a.push(x);
   }
   if(o.material.uniforms?.waterCue)a.push(...o.material.uniforms.waterCue.value.toArray());
  }
 });
 const b=new Float64Array(a);
 assert.ok(b.every(Number.isFinite));
 return Buffer.from(b.buffer);
}

for(const q of ['high','low'] as const){
 test(q+' / linked outdoor crew, no private pump, no light churn or rewind drift',t=>{
  const set=new BrigadeStreet(q),root=set.root;
  const apply=(s:ReturnType<typeof atTime>)=>{set.apply(s,eye);root.updateMatrixWorld(true)};
  for(const n of [0,38,106,110.09])apply(atTime(n));
  assert.ok(!root.visible&&root.children.length===0);
  const on=atTime(128.2);
  apply({...on,build:.86});assert.equal(root.children.length,0);
  apply({...on,attack:.09});assert.equal(root.children.length,0);
  apply({...on,attack:.23,water:.23});
  const film=root.getObjectByName('street_pump_runoff') as T.Mesh<T.BufferGeometry,T.ShaderMaterial>;
  const cue=film.material.uniforms.waterCue.value as T.Vector4;
  assert.ok(cue.x>0&&cue.x<1&&cue.y>0&&cue.y<1);
  apply(on);assert.ok(root.visible);
  assert.ok(cue.x===1&&cue.y===1);
  const first=snapshot(root);
  const resources=new Set<T.Texture|T.BufferGeometry|T.Material>();
  let calls=0,tris=0;
  root.traverse(o=>{
   assert.ok(!(o instanceof T.Camera||o instanceof T.Light));
   if(o instanceof T.Mesh||o instanceof T.Points){
    calls++;
    if(o instanceof T.Mesh)tris+=(o.geometry.index?.count??o.geometry.getAttribute('position').count)/3;
    resources.add(o.geometry);
    for(const m of [o.material].flat()){
     resources.add(m);
     for(const a of Object.values(m))if(a instanceof T.Texture)resources.add(a);
    }
   }
  });
  const events=new Map<object,number>();
  for(const x of resources)x.addEventListener('dispose',()=>events.set(x,(events.get(x)??0)+1));
  const active=root.getObjectByName('street_delivery_linen') as T.Mesh;
  const clampError=collarError(active.geometry);
  const pos=active.geometry.getAttribute('position');
  const box=new T.Box3().setFromBufferAttribute(pos as T.BufferAttribute);
  assert.ok(box.min.y>=.0019&&box.min.z>3&&box.max.y>=10.44);
  const p=vec();
  let contact=Infinity;
  for(let i=0;i<pos.count;i++)contact=Math.min(contact,p.fromBufferAttribute(pos,i).distanceTo(vec(...jets[1].start)));
  assert.ok(contact<.00001);
  const drops=root.getObjectByName('street_pump_drops')!;
  assert.ok(drops.visible);
  apply({...on,water:0});assert.ok(!drops.visible);
  const crew=root.children[0] as T.Group;
  const stop=snapshot(crew);assert.ok(!first.equals(snapshot(root))&&root.visible);
  apply({...on,time:90,water:0});assert.ok(stop.equals(snapshot(crew)));
  apply({...on,heat:{stage:0,hall:0,roof:0},foyer:{heat:0,fall:1,soot:1}});
  assert.ok(first.equals(snapshot(root)));
  apply(atTime(140.75));assert.ok(root.visible&&!drops.visible);
  apply({...on,time:on.time+.2});assert.ok(!first.equals(snapshot(root)));
  apply(atTime(36));assert.ok(!root.visible);
  apply(on);assert.ok(first.equals(snapshot(root)));
  set.dispose();set.dispose();apply(on);
  assert.ok(!root.visible&&root.children.length===0);
  assert.ok([...resources].every(x=>events.get(x)===1));
  t.diagnostic(JSON.stringify({q,calls,tris,resources:resources.size,clampError}));
 });
}
