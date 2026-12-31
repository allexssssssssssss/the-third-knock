import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Mesh,type BufferGeometry} from 'three';
import {createDrape} from '../../src/drape';
import {NIGHT,type View} from '../../src/contracts';
import {simulate} from '../../src/sim';
import {viewFor} from '../../src/app/experiment';
import {historyView,grandLift} from '../../src/director/score';

type Cloth=ReturnType<typeof createDrape>;
function pose(d:Cloth){
 const h=createHash('sha256');
 if(!d.root.visible)return 'off';
 d.root.traverse(o=>{
  h.update(JSON.stringify([o.name,o.visible,o.matrixWorld.elements]));
  if(o instanceof Mesh){
   const g=o.geometry as BufferGeometry;
   h.update(JSON.stringify([o.material.color,g.drawRange,g.boundingSphere,g.boundingBox]));
   for(const a of [g.index!,...Object.values(g.attributes)])h.update(Buffer.from(a.array.buffer,a.array.byteOffset,a.array.byteLength))
  }
 });
 return h.digest('hex')
}
for(const q of ['low','high'] as const)test(q+' / the raised weave and packed normals match direct evaluation after burning, hiding and rewind',()=>{
 const a=simulate(NIGHT),b=simulate({...NIGHT,work:'delay',care:'repair',fabric:'treated'});
 const direct=createDrape(q),fast=createDrape(q,'cached'),reverse=createDrape(q,'cached');
 const frames:[View,number][]=[];
 for(const t of [0,397,482,558,720,794,804,829,838,875,1365,1632,1800,397]){
  for(const r of [a,b])frames.push([viewFor(r,t),1])
 }
 for(const t of [0,.05,.67,1.1,1.54,1.71,1.98,2.48,2.71,3.62,4.29,25.5,43.91,44.4,45.6,47.13,49,106,120.44,132,145.9])frames.push([historyView(t),grandLift(t,'story')]);
 for(const lift of [0,.53,1])for(const time of [.23,1.57,2.51])frames.push([{...historyView(2.51),time},lift]);
 const repaired:View={...viewFor(a,1565),era:'repaired'};
 frames.push([repaired,1],[repaired,.4],[viewFor(a,397),1]);
 try{
  const known=frames.map(([v,open],i)=>{
   direct.apply(v,'grand',open);
   fast.apply(v,'grand',open);
   const expected=pose(direct);assert.equal(pose(fast),expected,q+' / '+i);
   return expected
  });
  for(let i=frames.length-1;i>=0;i--){
   const [v,open]=frames[i];
   reverse.apply(v,'grand',open);
   assert.equal(pose(reverse),known[i],q+' / reverse '+i)
  }
 }finally{direct.dispose();fast.dispose();reverse.dispose()}
});
