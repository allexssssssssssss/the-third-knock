import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Matrix4,Mesh,Box3,Ray} from 'three';
import {createRehearsal} from '../../src/rehearsal';
import {createCostumeFinish} from '../../src/costumeFinish';
import {scoreTime,screenTime,rehearsalAt} from '../../src/director/score';
import {writeFileSync,mkdirSync} from 'node:fs';
import {performance} from 'node:perf_hooks';

const names=['signal.L','signal.R','reader.R','reader.L'];
const changed=names.map(s=>s+'.sleeve').concat('signal.bodice');
const close=scoreTime(screenTime(105.55)+1.52);
const times=[...Array.from({length:241},(_,j)=>j/60),1.52,rehearsalAt(106.2)!,4.00999].sort((a,b)=>a-b);
for(const q of ['high','low'] as const){
  function setup(){
    const c=createRehearsal(q);
    const get=(name:string)=>c.root.getObjectByName(name) as Mesh;
    const original=changed.map(name=>get(name).geometry);
    const finish=createCostumeFinish(c.root,q);
    return {get,c,original,finish};
  }
  test(q+' | seek, repeated pose, late entry, release and new cast',()=>{
    for(let n=0;n<2;n++){
      const {get,c,original,finish}=setup();
      let released=0,foreign=0;
      for(const g of original)g.addEventListener('dispose',()=>foreign++);
      for(const name of changed)get(name).geometry.addEventListener('dispose',()=>released++);
      const read=()=>changed.map(k=>Object.values(get(k).geometry.attributes).map(a=>a.array.slice()));
      const sample=(t:number)=>{c.apply(t);finish.apply();return read()};
      const ts=[0,1.52,2.06865,2.86,3.54,4.0099];
      const reference=ts.map(sample);
      for(const i of [5,4,3,2,1,0,5,3,1]){
        assert.deepEqual(sample(ts[i]),reference[i]);finish.apply();assert.deepEqual(read(),reference[i]);
      }
      finish.dispose();finish.dispose();finish.apply();
      assert.equal(released,5);assert.equal(foreign,0);
      changed.forEach((s,i)=>assert.equal(get(s).geometry,original[i]));
      c.apply(ts[3]);const again=createCostumeFinish(c.root,q);again.apply();
      assert.deepEqual(read(),reference[3]);again.dispose();c.dispose();assert.equal(foreign,5);
    }
  });
  test(q+' | real rig 60 Hz, sewn edges, book, continuity and unchanged hands',()=>{
    const {get,c,original,finish}=setup();
    const a=new Vector3(),b=new Vector3(),d=new Vector3(),step=new Vector3();
    const mat=new Matrix4(),book=get('oxblood'),box=new Box3();
    const fixed=['oxblood','reader.head','signal.head',...names.flatMap(id=>[id+'.hand',id+'.wrist',id+'.socket'])];
    const guards=()=>fixed.map(id=>get(id).matrixWorld.toArray());
    const sizes=changed.map(id=>get(id).geometry);
    const tris=(list:typeof sizes)=>list.reduce((v,g)=>v+g.index!.count/3,0);
    const extra=tris(sizes)-tris(original);
    const stats=names.map(()=>({minBook:Infinity,seam:0,cuff:0,step:0,normalStep:0,missed:0,minArea:Infinity}));
    const prev=sizes.map(g=>g.attributes.position.array.slice()),prevN=sizes.map(g=>g.attributes.normal.array.slice());
    const costs:number[]=[];
    const ray=new Ray(),hit=new Vector3();
    let samples=0;
    for(const t of times){
      c.apply(t);
      const before=guards(),start=performance.now();
      finish.apply();costs.push(performance.now()-start);
      c.root.updateMatrixWorld(true);assert.deepEqual(guards(),before);
      box.setFromBufferAttribute(book.geometry.getAttribute('position') as import('three').BufferAttribute);
      for(const [h,id] of names.entries()){
        const s=stats[h],arm=get(id+'.sleeve'),g=arm.geometry;
        assert.equal(g,sizes[h]);
        const {rings,segments:N,cuff}=g.userData;
        const pos=g.attributes.position,nor=g.attributes.normal;
        const raw=original[h].attributes.position;
        const tail=raw.count-(pos.count-cuff);
        assert.deepEqual(pos.array.subarray(cuff*3),raw.array.subarray(tail*3));
        const points:Vector3[]=[];
        mat.copy(book.matrixWorld).invert().multiply(arm.matrixWorld);
        for(let i=0;i<pos.count;i++){
          a.fromBufferAttribute(pos,i);b.fromBufferAttribute(nor,i);
          assert(Number.isFinite(a.lengthSq()+b.lengthSq()+g.attributes.color.getX(i)));
          if(i<cuff)assert(Math.abs(1-b.length())<.00001);
          if(samples){
            s.step=Math.max(s.step,a.distanceTo(step.fromArray(prev[h],3*i))*1000);
            s.normalStep=Math.max(s.normalStep,b.distanceTo(step.fromArray(prevN[h],3*i)));
          }
          points.push(a.clone().applyMatrix4(mat));
        }
        prev[h].set(pos.array);prevN[h].set(nor.array);
        for(let j=0;j<rings;j++){
          const i=j*(N+1);
          s.seam=Math.max(s.seam,a.fromBufferAttribute(pos,i).distanceTo(b.fromBufferAttribute(pos,i+N))*1000);
        }
        const n=arm.userData.sections.n;
        for(let j=0;j<n;j++){
          a.fromBufferAttribute(pos,cuff+j);let best=Infinity;
          for(let i=cuff-N-1;i<cuff;i++)best=Math.min(best,a.distanceTo(b.fromBufferAttribute(pos,i)));
          s.cuff=Math.max(s.cuff,1000*best);
        }
        const ix=g.index!.array;
        for(let i=0;i<ix.length;i+=3){
          const x=points[ix[i]],y=points[ix[i+1]],z=points[ix[i+2]];
          if(ix[i]<cuff)s.minArea=Math.min(s.minArea,a.subVectors(y,x).cross(b.subVectors(z,x)).length()*5e5);
          // Lower bound on triangle to book distance, via enclosing boxes in folio space.
          const gap=Math.max(box.min.x-Math.max(x.x,y.x,z.x),Math.min(x.x,y.x,z.x)-box.max.x,
            box.min.y-Math.max(x.y,y.y,z.y),Math.min(x.y,y.y,z.y)-box.max.y,
            box.min.z-Math.max(x.z,y.z,z.z),Math.min(x.z,y.z,z.z)-box.max.z);
          s.minBook=Math.min(s.minBook,1000*gap);
        }
        // The entire first ring must sit inside the existing double-sided bodice.
        const body=get(id.split('.')[0]+'.bodice');
        mat.copy(body.matrixWorld).invert().multiply(arm.matrixWorld);
        const shell=body.geometry.attributes.position,cols=q==='high'?40:24;
        ray.direction.set(id.endsWith('L')?1:-1,0,0);
        for(let i=0;i<N;i++){
          ray.origin.fromBufferAttribute(pos,i).applyMatrix4(mat);
          let found=false;
          for(let j=6*cols*7;j<6*cols*15&&!found;j+=3){
            const idx=body.geometry.index!.array;
            found=!!ray.intersectTriangle(a.fromBufferAttribute(shell,idx[j]),b.fromBufferAttribute(shell,idx[j+1]),
              d.fromBufferAttribute(shell,idx[j+2]),false,hit);
          }
          if(!found)s.missed++;
        }
      }
      samples++;
    }
    costs.sort((a,b)=>a-b);
    const info={q,samples,close,end:106.81,extra,msMedian:costs[Math.floor(samples/2)],ms95:costs[Math.floor(samples*.95)],
      arms:Object.fromEntries(names.map((s,i)=>[s,stats[i]]))};
    console.log(JSON.stringify(info));
    mkdirSync('evidence/guest/G19',{recursive:true});
    writeFileSync('evidence/guest/G19/'+q+'.json',JSON.stringify(info,null,2));
    finish.dispose();c.dispose();
    assert(extra<=(q==='high'?12000:5000));
    for(const s of stats){
      assert(s.seam<.001&&s.cuff<.001&&s.minArea>0);
      assert(s.minBook>0&&s.missed===0);
      assert(s.step<35&&s.normalStep<1.5);
    }
  });
}
