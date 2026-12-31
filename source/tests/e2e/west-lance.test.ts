import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {WestLance,WEST_START} from '../../src/director/westLance';
import {historyView} from '../../src/director/score';
import {streetAt} from '../../src/director/streetTime';
import {arcPoint} from '../../src/director/streams';
import {createStreet} from '../../src/street';
import {jets} from '../../src/street/street';
import {terrace,grips,branch,delivery,hoseRadius,westOutlet} from '../../src/westLance/line';
import {V} from '../../src/westLance/form';

const read=(time:number)=>streetAt({view:historyView(time)});
const now=read(122.75);
const near=(u:T.Vector3,v:T.Vector3,eps=.00001)=>assert.ok(u.distanceTo(v)<eps);
const xyz=(b:T.Object3D,x=0,y=0,z=0)=>V(x,y,z).applyMatrix4(b.matrixWorld);
const down=V(0,-1,0);

function snapshot(s:T.Group){
 const a:number[]=[];
 s.traverseVisible(o=>a.push(...o.matrixWorld.elements,+o.visible));
 assert.ok(a.every(Number.isFinite));
 return Buffer.from(new Float64Array(a).buffer);
}

// Measure the actual street faces in a narrow box around the delivery
// path. Reject the pavement, kerb, steps or balustrade breaking the hose.
function supports(root:T.Group){
 const zone=new T.Box3(V(-24.34,-.1,6.69),V(-22.53,7.72,13.88));
 const world=new T.Matrix4(),instance=new T.Matrix4();
 const faces:{face:T.Triangle;box:T.Box3;name:string}[]=[];
 root.traverseVisible(m=>{
  if(!(m instanceof T.Mesh)||!['paves','curb_and_forecourt','pierced_balustrades','vestibule_stairs','terrace_corners','pavilion_portals'].includes(m.name))return;
  const a=m.geometry.getAttribute('position'),ix=m.geometry.index;
  for(let j=0;j<(m instanceof T.InstancedMesh?m.count:1);j++){
   world.copy(m.matrixWorld);
   if(m instanceof T.InstancedMesh){m.getMatrixAt(j,instance);world.multiply(instance)}
   const v=(i:number)=>V().fromBufferAttribute(a,ix?ix.getX(i):i).applyMatrix4(world);
   for(let i=0;i<(ix?.count??a.count);i+=3){
    const face=new T.Triangle(v(i),v(i+1),v(i+2));
    const box=new T.Box3().setFromPoints([face.a,face.b,face.c]);
    if(box.intersectsBox(zone))faces.push({face,box,name:m.name});
   }
  }
 });
 return faces;
}

for(const q of ['high','low'] as const){
 test(q+' / actual west deck, nozzle tangent, route and body contacts',t=>{
  const city=createStreet(q);city.apply(now);
  const crew=new WestLance(q);
  try{
   crew.apply(now);crew.root.updateMatrixWorld(true);
   const m=crew.root.children[0] as T.SkinnedMesh;
   assert.ok(m.isSkinnedMesh&&m.geometry.index!.count/3<=(q==='high'?26000:20000));
   const names=m.skeleton.bones.map(b=>b.name);
   const get=(name:string)=>m.getObjectByName(name)!;
   const pos=m.geometry.getAttribute('position'),idx=m.geometry.getAttribute('skinIndex');
   const fetch=(i:number)=>m.getVertexPosition(i,V());
   let lip=Infinity,minY=Infinity,maxZ=-Infinity,shoes=0;
   const distances=new Map<string,number>();
   const sole=new Map<string,number>(),p=V();
   for(let i=0;i<pos.count;i++){
    m.getVertexPosition(i,p);
    const part=names[idx.getX(i)];
    if(!idx.getX(i)){
     minY=Math.min(minY,p.y);lip=Math.min(lip,p.distanceTo(V(...WEST_START)));
    }else{
     maxZ=Math.max(maxZ,p.z);
     if(part.includes('_boot_'))sole.set(part,Math.min(sole.get(part)??Infinity,p.y));
     if(part.includes('_hand_')){
      const line=part.startsWith('tender')?1:0;
      const origin=grips[line][part.endsWith('rear')?1:0];
      const d=Math.hypot(p.y-origin[1],p.z-origin[2])-(line?hoseRadius:.017);
      distances.set(part,Math.min(distances.get(part)??Infinity,d));
     }
    }
   }
   assert.equal(sole.size,4);
   for(const [id,y] of sole){
    const a=xyz(get(id),.05,.25,0);
    const hit=new T.Raycaster(a,down,.01,1).intersectObject(city.root,true).find(h=>h.object.visible)!;
    assert.equal(hit.object.name,'vestibule_stairs');
    assert.ok(Math.abs(hit.point.y-y)<.000003);shoes++;
   }
   assert.ok(Math.abs(terrace-6.4205)<.000001);
   assert.ok(lip<.000005&&minY>=0&&maxZ<7.017);
   const dir=V(...arcPoint(jets[0],0,.00001)).sub(V(...jets[0].start)).normalize();
   const outlet=V(...westOutlet(0)).sub(V(...westOutlet(.059))).normalize();
   near(dir,outlet);
   assert.equal(distances.size,4);
   const fingers=Object.fromEntries(distances);
   t.diagnostic(JSON.stringify({fingers}));
   assert.ok([...distances.values()].every(d=>d>=-.0015&&d<.002));
   const path=delivery();near(path.getPoint(0),V(...branch));
   const tap=new T.Raycaster(V(branch[0],.65,branch[2]),down,.001,.7)
    .intersectObject(city.root,true).find(h=>h.object.name==='water_hoses'&&h.object.visible)!;
   assert.ok(tap&&tap.point.y>.095);
   const faces=supports(city.root);
   assert.ok(faces.some(f=>f.name==='pierced_balustrades')&&faces.some(f=>f.name==='curb_and_forecourt'));
   const radii=new Map<string,number>();
   const stations=path.getSpacedPoints(q==='high'?168:116);
   for(let j=1;j<stations.length;j++){
    for(let u=0;u<=16;u++){
     const v=stations[j-1].clone().lerp(stations[j],u/16);
     for(const {face,box,name} of faces){
      if(box.distanceToPoint(v)>.15)continue;
      const d=face.closestPointToPoint(v,p).distanceTo(v)-hoseRadius;
      radii.set(name,Math.min(d,radii.get(name)??Infinity));
     }
    }
   }
   const clearance=Object.fromEntries(radii);
   t.diagnostic(JSON.stringify({quality:q,shoes,lip,minY,maxZ,clearance}));
   assert.ok([...radii.values()].every(d=>d>=0));
   const streetMesh=fetch(0);assert.ok(streetMesh.distanceTo(V(...branch))<.08);
  }finally{crew.dispose();city.dispose()}
 });
 test(q+' / absolute seconds, arms under load and independent split passes',t=>{
  const w=new WestLance(q),other=new WestLance(q);
  const set=(s:typeof now)=>{w.apply(s);w.root.updateMatrixWorld(true)};
  for(const s of [read(39),read(108),{...now,build:.9},{...now,attack:.32,water:0}])set(s);
  assert.ok(!w.root.visible&&w.root.children.length===0);
  set(now);const original=snapshot(w.root);
  other.apply(now);other.root.updateMatrixWorld(true);
  assert.ok(snapshot(other.root).equals(original));
  const m=w.root.children[0] as T.SkinnedMesh;
  let bend=0,armError=0,legError=0,frames=0,meshCount=0;
  w.root.traverse(o=>{
   if(o instanceof T.Mesh)meshCount++;
   assert.ok(!(o instanceof T.Camera||o instanceof T.Light));
   assert.equal(o.userData.evidence,'invented');
  });
  assert.equal(meshCount,1);
  for(const pressure of [0,.5,1])for(let i=0;i<=180;i++){
   set({...now,time:i/30,water:pressure});frames++;
   for(const [id,prefix] of ['lance_','tender_'].entries())for(const [j,side] of ['lead','rear'].entries()){
    const part=(name:string)=>m.getObjectByName(prefix+name+'_'+side)!;
    const hand=part('hand'),r=id?.042:.017;
    near(xyz(hand),V(...grips[id][j]));
    const wrist=j?xyz(hand,-.065,-.021,-r-.055):xyz(hand,-.043,0,-r-.054);
    const metacarpal=xyz(hand,-.006,.003,-r-.016);
    const tip=xyz(part('forearm'),0,.304),elbow=xyz(part('forearm'));
    armError=Math.max(armError,tip.distanceTo(wrist),xyz(part('arm'),0,.332).distanceTo(elbow));
    legError=Math.max(legError,xyz(part('shin'),0,.431).distanceTo(xyz(part('boot'),0,.092)),
     xyz(part('thigh'),0,.443).distanceTo(xyz(part('shin'))));
    bend=Math.max(bend,tip.sub(elbow).angleTo(metacarpal.sub(wrist))*180/Math.PI);
   }
  }
  t.diagnostic(JSON.stringify({q,frames,bend,armError,legError,triangles:m.geometry.index!.count/3}));
  assert.ok(armError<.000002&&legError<.000002&&bend<28);
  set({...now,water:0});assert.ok(!snapshot(w.root).equals(original));
  set(read(140.75));assert.ok(w.root.visible);
  set(read(38));assert.ok(!w.root.visible);
  set(now);assert.ok(snapshot(w.root).equals(original));
  assert.ok(snapshot(other.root).equals(original));
  let retired=0;
  const texture=m.skeleton.computeBoneTexture().boneTexture!;
  texture.addEventListener('dispose',()=>retired++);
  let cleanup=0;
  for(const obj of [m.geometry,...[m.material].flat()])obj.addEventListener('dispose',()=>cleanup++);
  w.dispose();w.dispose();other.dispose();set(now);
  assert.equal(retired,1);assert.equal(cleanup,2);assert.ok(!w.root.visible&&!w.root.children.length);
 });
}
