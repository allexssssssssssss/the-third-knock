import * as T from 'three';
import {strict as assert} from 'node:assert';
import {createHash} from 'node:crypto';
import type {Quality} from '../../src/contracts';
import {WorkingStage} from '../../src/director/workingStage';
import {historyView} from '../../src/director/score';
import {Lens,type Shot} from '../../src/director/camera';
import {buildStage} from '../../src/theatre/stage';
import {createRehearsal,rehearsalInsert} from '../../src/rehearsal';
import {rehearsalCue} from '../../tools/rehearsal/cue';

export function boundaries(){
  for(const steady of [false,true]){
    for(const t of [NaN,Infinity,-Infinity,-1,0,1.519999,4.01,5,'2' as unknown as number])
      assert.equal(rehearsalInsert(t,steady,16/9),null);
    for(const a of [NaN,Infinity,-1,0,'1' as unknown as number])
      assert.equal(rehearsalInsert(2,steady,a),null);
    for(const a of [16/9,390/844,740/360]){
      const shot:Shot=rehearsalInsert(1.52,steady,a)!;
      assert.ok(shot&&shot.roll===0&&shot.mask===0);
      assert.ok(rehearsalInsert(4.009999,steady,a));
      if(steady)assert.deepEqual(shot,rehearsalInsert(4.009999,steady,a));
    }
  }
}

export function inspectInsert(q:Quality){
  const u=createRehearsal(q);
  const scene=new T.Scene(),deck=buildStage({} as Parameters<typeof buildStage>[0],q);
  const stage=new WorkingStage(scene,q,deck.group),lens=new Lens();
  const mesh=(name:string)=>u.root.getObjectByName(name) as T.Mesh<T.BufferGeometry,T.Material>;
  const book=mesh('oxblood'),heads=[mesh('reader.head'),mesh('signal.head')];
  const grip=[mesh('reader.R.hand'),mesh('reader.L.hand')];
  const hand=mesh('signal.L.hand'),subjects=[...heads,book,hand,...grip];
  const arms=['reader.R','reader.L','signal.R','signal.L'].map(n=>mesh(n+'.sleeve'));
  const v=new T.Vector3(),p=v.clone(),a=v.clone(),b=v.clone(),origin=v.clone(),dir=v.clone();
  const inv=new T.Matrix4(),local=inv.clone(),box=new T.Box3(),ray=new T.Raycaster();
  const checks=[false,true].flatMap(stable=>[[1280,720],[1920,1080],[390,844],[740,360]]
    .map(([w,h])=>({w,h,stable,top:1,bottom:0,left:1,right:0,gap:1,blocked:0,frames:0})));
  const steady=checks.map(r=>rehearsalInsert(1.52,true,r.w/r.h));
  const times=Array.from({length:241},(_,j)=>4.01*j/240);
  // Add a second, denser sequence inside the insert, including both limits.
  const inside=Array.from({length:241},(_,j)=>1.52+(4.009999-1.52)*j/240);
  const hashes:string[]=[];
  const maxAngle=[0,0],blinks=[0,0],peak=[-99,-99];
  let edgePeak=0,leafPeak=0,faceGap=Infinity,thumbMax=0,gripDrift=0,blocked=0;
  let seam=0,minArea=Infinity,overlap=0,obs=0;
  const P=book.geometry.attributes.position,neutral=P.array.slice();
  const marks:number[][]=[];
  const gripInitial=grip.map(h=>new T.Matrix4().copy(book.matrixWorld).invert().multiply(h.matrixWorld));
  function capture(t:number){
    u.apply(t);
    const digest=createHash('sha256');
    u.root.traverse(m=>{
      if(!(m instanceof T.Mesh))return;
      digest.update(JSON.stringify([m.matrixWorld.elements,m.material.userData]));
      if(m===book||m.name.endsWith('.sleeve'))for(const attr of ['position','normal'])
        digest.update(new Uint8Array(m.geometry.attributes[attr].array.buffer));
    });
    digest.update(JSON.stringify(checks.map(r=>rehearsalInsert(t,r.stable,r.w/r.h))));
    return digest.digest('hex');
  }
  try{
    for(const t of times){
      hashes.push(capture(t));
      inv.copy(book.matrixWorld).invert();
      box.makeEmpty();
      for(let j=0;j<P.count;j++){
        v.fromBufferAttribute(P,j);box.expandByPoint(v);
        if(neutral[3*j+1]<.0841)assert.equal(v.distanceTo(p.fromArray(neutral,j*3)),0);
        if(j>=book.userData.pages)leafPeak=Math.max(leafPeak,v.y-neutral[3*j+1]);
        else edgePeak=Math.max(edgePeak,Math.abs(v.z-neutral[3*j+2]));
      }
      for(const [j,h] of grip.entries()){
        local.multiplyMatrices(inv,h.matrixWorld);
        for(let l=0;l<16;l++)gripDrift=Math.max(gripDrift,Math.abs(local.elements[l]-gripInitial[j].elements[l]));
        let d=Infinity;
        const [start,end]=h.userData.digits[4];
        for(let k=start;k<end;k++){
          p.fromBufferAttribute(h.geometry.attributes.position,k).applyMatrix4(local);
          if(Math.abs(p.x)<.156&&Math.abs(p.y)<.16)d=Math.min(d,-.014-p.z);
        }
        assert.ok(d>0);thumbMax=Math.max(thumbMax,d);
      }
      for(const [j,head] of heads.entries()){
        local.multiplyMatrices(inv,head.matrixWorld);
        const g=head.geometry.attributes.position;
        // A separating plane in the actual moving cover frame, for the
        // entire head, including nose, hair, chin and brow.
        for(let k=0;k<g.count;k++){
          v.fromBufferAttribute(g,k).applyMatrix4(local);
          faceGap=Math.min(faceGap,j===0?box.min.z-v.z:v.z-box.max.z);
        }
        const {pupils,gaze}=head.material.userData;
        if(gaze.x>.02)blinks[j]++;
        if(gaze.x>.02&&heads[1-j].material.userData.gaze.x>.02)overlap++;
        const reading=!j&&t<=1.65;
        const mutual=t>=1.8&&t<=2.56;
        for(const s of [-1,1]){
          const x=s<0?pupils.x:pupils.z,y=s<0?pupils.y:pupils.w;
          assert.ok(Number.isFinite(x+y)&&Math.abs(x)<6&&Math.abs(y)<6.2);
          if(!j)peak[+(s>0)]=Math.max(peak[+(s>0)],y);
          if(gaze.x>.02||(!reading&&!mutual))continue;
          const lid=1-(Math.abs(x)/14.9)**1.8;
          const lo=lid*(-3.25+y*.21),hi=lo+lid*(7.63+y*.49)*(1-gaze.x);
          assert.ok(y>lo&&y<hi);
          origin.set(s*(j?.030:.031),.0057,.065).applyMatrix4(head.matrixWorld);
          dir.set(x,y+s*x*(j?.079:.034),11).transformDirection(head.matrixWorld);
          if(reading)p.set(0,.042,-.014).applyMatrix4(book.matrixWorld);
          else p.set(0,.0057,.072).applyMatrix4(heads[1-j].matrixWorld);
          const axis=a.subVectors(p,origin);
          maxAngle[j]=Math.max(maxAngle[j],axis.angleTo(dir)*180/Math.PI);obs++;
          if(mutual){
            ray.set(origin,dir);ray.far=axis.length();
            if(ray.intersectObject(book,false).length)blocked++;
          }
        }
      }
      for(const m of arms){
        const {n,rows}=m.userData.sections,attr=m.geometry.attributes.position,ix=m.geometry.index!;
        for(let i=0;i<rows;i++){
          const k=i*(n+1);
          seam=Math.max(seam,p.fromBufferAttribute(attr,k).distanceTo(v.fromBufferAttribute(attr,k+n)));
        }
        for(let i=0;i<(rows-1)*n*6;i+=3){
          a.fromBufferAttribute(attr,ix.getX(i));b.fromBufferAttribute(attr,ix.getX(i+1));
          p.fromBufferAttribute(attr,ix.getX(i+2));
          minArea=Math.min(minArea,a.sub(p).cross(b.sub(p)).length()*.5);
        }
      }
      if(t>1.45&&t<3.86){
        const gaze=heads[0].material.userData.pupils;
        marks.push([t,hand.position.y,gaze.y,gaze.w,heads[0].rotation.x,book.position.y,
          mesh('reader.bodice').rotation.x,P.getY(book.userData.pages)]);
      }
    }
    for(let i=0;i<times.length;i++){
      const j=i*79%times.length;
      assert.equal(capture(times[j]),hashes[j]);
    }
    const seen:string[]=[];
    for(const t of inside){
      seen.push(capture(t));
      const cue=rehearsalCue(t);
      stage.pose(historyView(cue.t),cue.cut);stage.set.root.updateMatrixWorld(true);
      for(const [i,r] of checks.entries()){
        const shot=rehearsalInsert(t,r.stable,r.w/r.h)!;
        if(r.stable)assert.deepEqual(shot,steady[i]);
        lens.set(shot,r.w,r.h);r.frames++;
        const cam=lens.camera;
        // Signed distance to the horizontal line of action stays negative.
        assert.ok(1.42*(cam.position.z+4.82)+.58*(cam.position.x-1.55)<0);
        let right=0;
        for(const [j,m] of subjects.entries()){
          const attr=m.geometry.attributes.position;
          local.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse).multiply(m.matrixWorld);
          let l=1,h=0;
          for(let k=0;k<attr.count;k++){
            p.fromBufferAttribute(attr,k).applyMatrix4(local);
            const x=.5+.5*p.x,y=.5-.5*p.y;
            l=Math.min(l,x);h=Math.max(h,x);
            r.top=Math.min(r.top,y);r.bottom=Math.max(r.bottom,y);
          }
          r.left=Math.min(r.left,l);r.right=Math.max(r.right,h);
          if(j===0)right=h;
          if(j===1)r.gap=Math.min(r.gap,l-right);
          if(j<=3){
            p.set(0,j===3?.085:0,0).applyMatrix4(m.matrixWorld);
            ray.set(cam.position,dir.subVectors(p,cam.position).normalize());ray.far=p.distanceTo(cam.position)-.025;
            if(ray.intersectObject(stage.set.root,true).length)r.blocked++;
          }
        }
      }
    }
    for(let i=0;i<inside.length;i++){
      const j=i*173%inside.length;
      assert.equal(capture(inside[j]),seen[j]);
    }
    // Detect landmarks in the samples rather than reading animation constants.
    const first=(fn:(row:number[])=>boolean)=>marks.find(fn)![0];
    const peakBook=marks.filter(row=>row[0]>2.15).reduce((a,b)=>a[5]>b[5]?a:b);
    const sequence={
      handPeak:marks.reduce((a,b)=>a[1]>b[1]?a:b)[0],
      eyes:first(row=>row[2]>0&&row[3]>0),
      head:first(row=>row[4]<.418),
      release:peakBook[0],
      chest:first(row=>row[6]<.093),
      leaf:first(row=>row[7]>marks[0][7]+.00018)
    };
    assert.ok(sequence.handPeak+.12<sequence.eyes&&sequence.eyes+.11<sequence.head);
    assert.ok(sequence.head+.29<sequence.release&&sequence.release<sequence.chest&&sequence.chest<sequence.leaf);
    const columns=['seconds','signalHandY','pupilMinusXmmY','pupilPlusXmmY','pitchRad','bookY','chestRad','leafLocalY'];
    const result={q,sequence,columns,all:times.length,inside:inside.length,marks,checks,maxAngle,blinks,peak,obs,
      faceGap,thumbMax,gripDrift,blocked,overlap,seam,minArea,leafPeak,edgePeak};
    console.log(JSON.stringify({...result,marks:undefined}));
    assert.ok(faceGap>.02&&thumbMax<.001&&gripDrift<1e-8);
    assert.ok(maxAngle.every(v=>v<.001)&&blocked===0&&overlap===0&&blinks.every(n=>n>0));
    assert.ok(seam<1e-6&&minArea>1e-10&&leafPeak>.002&&edgePeak>.002);
    for(const r of checks)assert.ok(r.top>=.13&&r.bottom<=.78&&r.left>0&&r.right<1&&r.gap>.05&&!r.blocked);
    return result;
  }finally{u.dispose();stage.dispose();deck.geometries.forEach(g=>g.dispose())}
}
