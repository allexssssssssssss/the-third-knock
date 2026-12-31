import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Mesh,Matrix4,Vector3,Raycaster,type BufferGeometry,type MeshStandardMaterial} from 'three';
import {createRehearsal} from '../../src/rehearsal';
import {createRehearsalFaces} from '../../src/rehearsalFaces';
import {openProfile} from '../../src/rehearsalFaces/form';

type Head=Mesh<BufferGeometry,MeshStandardMaterial>;
function prepare(q:'low'|'high'){
 const set=createRehearsal(q);
 const byName=(n:string)=>set.root.getObjectByName(n) as Head;
 const heads=[byName('signal.head'),byName('reader.head')];
 const original=heads.map(h=>({geo:h.geometry,paint:h.material}));
 const mount=()=>createRehearsalFaces(set.root,q);
 const faces=mount();
 function apply(t:number){set.apply(t);faces.apply(t)}
 return {set,heads,faces,apply,original,mount,book:byName('oxblood')}
}

for(const q of ['high','low'] as const){
 test('Two visual axes hit the score and the turned partner, '+q,()=>{
  const {set,heads,faces,apply,book}=prepare(q);
  const ray=new Raycaster(),eye=new Vector3(),axis=new Vector3(),towards=new Vector3();
  const turn=new Matrix4().makeRotationY(openProfile),basis=[new Matrix4(),new Matrix4()];
  let worst=0,axes=0,throughBook=0,blink=0,peakX=0;
  for(let i=0;i<=401;i++){
   const t=i*.01;
   apply(t);
   basis[0].multiplyMatrices(heads[0].matrixWorld,turn);basis[1].copy(heads[1].matrixWorld);
   let closed=0;
   for(const [j,h] of heads.entries()){
    const {gaze,fixation:f}=h.material.userData;
    if(gaze.x>.02){closed++;blink++}
    for(const s of [-1,1]){
     const x=s<0?f.x:f.z,y=s<0?f.y:f.w;
     peakX=Math.max(peakX,Math.abs(x));
     assert.ok(Number.isFinite(x+y)&&Math.abs(x)<8&&Math.abs(y)<6.2);
     const score=j===1&&t<=1.65,contact=t>=1.8&&t<=2.56;
     if(gaze.x>.02||(!score&&!contact))continue;
     const shape=1-(Math.abs(x)/15.4)**1.77,low=shape*(-3.48+.17*y);
     const high=low+shape*Math.max(2.4,8.52+.46*y)*(1-gaze.x);
     assert.ok(y>low&&y<high);
     eye.set(s*(j?.031:.030),.0057,.065).applyMatrix4(basis[j]);
     axis.set(x,y+s*x*(j?.034:.079),11).transformDirection(basis[j]);
     if(score)towards.set(0,.042,-.014).applyMatrix4(book.matrixWorld);
     else towards.set(0,.0057,.072).applyMatrix4(basis[1-j]);
     towards.sub(eye);
     worst=Math.max(worst,towards.angleTo(axis)*180/Math.PI);axes++;
     if(contact){
      ray.set(eye,axis);ray.far=towards.length();
      if(ray.intersectObject(book,false).length)throughBook++
     }
    }
   }
   assert.ok(closed<2)
  }
  assert.ok(blink>20&&axes>480);assert.ok(worst<.00001);
  assert.equal(throughBook,0);console.log({q,worst,axes,peakX,throughBook,blink});
  faces.dispose();set.dispose()
 });

 test('Deterministic seeks and untouched bodies, '+q,()=>{
  const {set,heads,faces,apply}=prepare(q);
  const original=createRehearsal(q);
  const altered:Mesh[]=[];set.root.traverse(o=>{if(o instanceof Mesh)altered.push(o)});
  function record(t:number){
   apply(t);original.apply(t);
   for(const a of altered){
    const b=original.root.getObjectByName(a.name) as Mesh;
    assert.deepEqual(a.matrixWorld.elements,b.matrixWorld.elements);
    if(!a.name.endsWith('.head')){
     assert.deepEqual(a.geometry.attributes.position.array,b.geometry.attributes.position.array);
    }else{
     const active=(a as Head).material.userData,reference=(b as Head).material.userData;
     assert.deepEqual(active.gaze,reference.gaze);
     assert.deepEqual(active.pupils,reference.pupils)
    }
   }
   return JSON.stringify(heads.map(h=>h.material.userData))
  }
  for(const t of [0,.28,1.56,2.06865,2.71,3.54,4.01]){
   const r=record(t);record(4.01);record(0);record(2.97);assert.equal(record(t),r)
  }
  for(const t of [Infinity,-Infinity,NaN]){apply(t);for(const h of heads)
   assert.ok(h.material.userData.fixation.toArray().every(Number.isFinite))}
  original.dispose();faces.dispose();set.dispose()
 });

 test('Same batches and indices, release and remount on each detail, '+q,()=>{
  const {set,heads,faces,original,mount}=prepare(q);
  const initial=heads.map(h=>h.geometry.attributes.position.array.slice());
  for(let pass=0;pass<2;pass++){
   const pair=pass?mount():faces;
   assert.throws(mount,/unmodified rehearsal portrait/);
   let dropped=0;
   for(const [i,h] of heads.entries()){
    const geo=h.geometry,old=original[i];
    assert.notEqual(geo,old.geo);assert.notEqual(h.material,old.paint);
    assert.deepEqual(geo.index!.array,old.geo.index!.array);
    assert.equal(geo.groups.length,old.geo.groups.length);
    for(const attr of Object.values(geo.attributes))assert.ok(attr.array.every(Number.isFinite));
    const part=geo.getAttribute('portraitPart').array;
    for(const id of [-2,2,3,4,8])assert.ok(part.includes(id),'missing region '+id);
    assert.deepEqual(geo.attributes.position.array,initial[i]);
    geo.addEventListener('dispose',()=>dropped++);h.material.addEventListener('dispose',()=>dropped++)
   }
   pair.dispose();pair.apply(2.1);pair.dispose();assert.equal(dropped,4);
   for(const [i,h] of heads.entries()){
    assert.equal(h.geometry,original[i].geo);assert.equal(h.material,original[i].paint);
    assert.equal(h.geometry.hasAttribute('portraitPart'),false)
   }
  }
  set.dispose()
 })
}
