import {clearance} from './clearance';
import * as T from 'three';
import {strict as assert} from 'node:assert';
import {createJoiners} from '../../src/joiners';
import type {Quality} from '../../src/contracts';

const mm=(v:number)=>Math.round(v*1e8)/1e5;
const at=(m:T.Mesh,i:number)=>new T.Vector3().fromBufferAttribute(m.geometry.attributes.position,i);
const rad=Math.PI/180;

// Meridional section of the actual polygonal loft, not a sphere around
// a marker. Project on the bisector of the two bounding rays. Each pair
// of triangles in that sector is coplanar. Clamp to the end of each facet.
function distances(tool:T.Mesh,j:number,n:number){
  const start=tool.userData.knobs[j],x=at(tool,start).x;
  const r=Array.from({length:11},(_,i)=>at(tool,start+(n+1)*i));
  const step=2*Math.PI/n,shrink=Math.cos(step/2);
  const faces=r.slice(1).map((v,i)=>{
    const z=r[i].z*shrink,y=r[i].y,dz=v.z*shrink-z,dy=v.y-y;
    return {z,y,dz,dy,q:1/(dz*dz+dy*dy)};
  });
  return (p:T.Vector3)=>{
    const a=(Math.floor(Math.atan2(p.x-x,p.z)/step)+.5)*step;
    const z=(p.x-x)*Math.sin(a)+p.z*Math.cos(a);
    let best=Infinity,sign=1;
    for(const f of faces){
      const u=z-f.z,v=p.y-f.y;
      const t=Math.max(0,Math.min(1,(u*f.dz+v*f.dy)*f.q));
      const gap=(u-t*f.dz)**2+(v-t*f.dy)**2;
      if(gap<best){best=gap;sign=u*f.dy-v*f.dz<0?-1:1}
    }
    return sign*Math.sqrt(best);
  };
}
function probes(hand:T.Mesh,grip:boolean){
  const points:T.Vector3[]=[],ids:number[]=[],ranges:number[][]=hand.userData.digits;
  const count=hand.geometry.attributes.position.count,ix=hand.geometry.index!;
  const digit=(i:number)=>ranges.findIndex(([a,b])=>i>=a&&i<b);
  for(let i=0;i<count;i++){points.push(at(hand,i));ids.push(digit(i))}
  // Extra contacts on triangle edges and inside the soft pads. All tools
  // turn about Y, so prune points safely outside the knob's height/radius.
  const seen=new Set<number>();
  function add(p:T.Vector3,i:number){
    if(p.y<.003&&(!grip||p.x*p.x+p.z*p.z<.042**2)){
      points.push(p);ids.push(digit(i));
    }
  }
  for(let i=0;i<ix.count;i+=3){
    const a=ix.getX(i),b=ix.getX(i+1),c=ix.getX(i+2);
    for(const [u,v] of [[a,b],[b,c],[c,a]]){
      const key=Math.min(u,v)*count+Math.max(u,v);
      if(!seen.has(key)){seen.add(key);add(points[u].clone().lerp(points[v],.5),u)}
    }
    add(points[a].clone().add(points[b]).add(points[c]).multiplyScalar(1/3),a);
  }
  return {points,ids,count};
}
function cuff(fore:T.Mesh,n:number,cloth:number){
  // The turned-under hem must end INSIDE the bare arm. The outer folded
  // edge must surround it. Bound both using inscribed and circumscribed radii.
  const base=fore.userData.cuffStart;
  const radii=(i:number,N:number,start=0)=>Array.from({length:N},(_,j)=>{
    const v=at(fore,start+i*(N+1)+j);return Math.hypot(v.x,v.z);
  });
  const inner=Math.max(...radii(10,cloth,base));
  const skin=Math.min(...radii(3,n))*Math.cos(Math.PI/n);
  const out=Math.min(...radii(7,cloth,base))*Math.cos(Math.PI/cloth);
  const arm=Math.max(...radii(3,n),...radii(4,n));
  return {tuckMm:mm(skin-inner),outerMm:mm(out-arm)};
}
export function detail(q:Quality){
  const hi=q==='high',n=hi?24:16;
  const {root,apply,dispose}=createJoiners(q);
  const mesh=(id:string)=>root.getObjectByName(id) as T.Mesh<T.BufferGeometry,T.Material>;
  const tool=mesh('plane'),board=mesh('stock'),blade=mesh('blade'),bench=mesh('bench');
  const p=new T.Vector3(),v=p.clone(),h=p.clone(),inverse=new T.Matrix4(),matrix=inverse.clone();
  const box=new T.Box3().setFromObject(board,true);
  const top=box.max.y;
  let deck=-Infinity;
  for(let i=0;i<bench.geometry.attributes.position.count;i++){
    const a=at(bench,i);
    if(a.z<-.25&&a.y<.81&&Math.abs(a.x)>1.58)deck=Math.max(deck,a.y);
  }
  assert.ok(Math.abs(deck-.8055)<1e-6);
  let bytes=0,dynamic=0;
  const buffers=new Set<ArrayBufferLike>();
  root.traverse(m=>{
    if(!(m instanceof T.Mesh))return;
    for(const buf of [...Object.values(m.geometry.attributes),m.geometry.index] as T.BufferAttribute[]){
      if(buffers.has(buf.array.buffer))continue;
      buffers.add(buf.array.buffer);bytes+=buf.array.byteLength;
      if(buf.usage===T.DynamicDrawUsage)dynamic+=buf.array.byteLength;
    }
  });
  const sides=['planeMan.R','planeMan.L','gauge.R','gauge.L'].map((id,j)=>{
    const hand=mesh(id+'.hand'),fore=mesh(id+'.forearm');
    const lip=cuff(fore,n,hi?20:12);
    return {id,hand,fore,lip,whole:j<2?clearance(hand,tool,j,hi?36:24):undefined,probe:probes(hand,j<2),toKnob:j<2?distances(tool,j,hi?36:24):null,
      worst:0,when:0,seam:0,normal:0,closest:Infinity,farthest:-Infinity,vertex:Infinity,
      metal:Infinity,support:0,limiting:-1,lift:0};
  });
  // Split the blade assembly into the two brass seats and central metal.
  // Distances to their enclosing boxes are lower bounds on clearance.
  const boxes=[new T.Box3(),new T.Box3(),new T.Box3()];
  for(let i=0;i<blade.geometry.attributes.position.count;i++){
    const a=at(blade,i);boxes[a.x<-.115?0:a.x>.085?2:1].expandByPoint(a);
  }
  const hold=new T.Box3(),dogs=mesh('dogs');
  for(let i=0;i<dogs.geometry.attributes.position.count;i++){
    const a=at(dogs,i);if(a.x>1.2&&a.x<1.38)hold.expandByPoint(a);
  }
  const spans=[[.28,1.19],[2.07,2.89],[3.75,4.94]];
  const chips=spans.map(()=>({feeding:0,flying:0,onTable:0,exit:0,miss:0,fall:0,rigid:0,ref:0}));
  let inside=0,through=0,gaze=1,polishError=0,checks=0;
  const cut=board.material.userData.cut as T.Vector3;
  const curl=mesh('curl.0'),edge=mesh('curl.1');
  const snapshots:number[][]=[];
  const state=()=>[...cut.toArray(),...mesh('planeMan.eyes').material.userData.look.toArray(),
    ...mesh('gauge.eyes').material.userData.look.toArray(),...tool.matrixWorld.elements,
    ...curl.geometry.attributes.position.array,...sides.flatMap(s=>[...s.hand.matrixWorld.elements,...s.fore.geometry.attributes.position.array])];
  try{
    for(let i=0;i<=480;i++){
      const t=i/60;apply(t);
      inverse.copy(tool.matrixWorld).invert();
      if(i%10===0)snapshots.push(state());
      for(const [j,s] of sides.entries()){
        const {hand,fore,probe,toKnob}=s;
        const wrist=mesh(s.id+'.hand.wrist').getWorldPosition(h);
        const ang=p.set(0,.016,0).applyMatrix4(hand.matrixWorld).sub(wrist)
          .angleTo(v.subVectors(wrist,fore.position))/rad;
        if(ang>s.worst){s.worst=ang;s.when=t}
        for(let m=0;m<=n;m++){
          const a=fore.userData.seam+m;
          p.fromBufferAttribute(fore.geometry.attributes.position,a).applyMatrix4(fore.matrixWorld);
          v.fromBufferAttribute(hand.geometry.attributes.position,m).applyMatrix4(hand.matrixWorld);
          s.seam=Math.max(s.seam,p.distanceTo(v));
          p.fromBufferAttribute(fore.geometry.attributes.normal,a).transformDirection(fore.matrixWorld);
          v.fromBufferAttribute(hand.geometry.attributes.normal,m).transformDirection(hand.matrixWorld);
          s.normal=Math.max(s.normal,p.distanceTo(v));
        }
        const tips=Array(5).fill(Infinity);
        matrix.copy(hand.matrixWorld);
        if(toKnob){
          matrix.premultiply(inverse);
          p.setFromMatrixPosition(matrix);
          assert.ok(p.distanceTo(mesh('handle'+(j?1:-1)).position)<1e-8);
          assert.ok(Math.abs(matrix.elements[5]-1)<1e-8);
        }
        const rise=hand.position.y-.89;
        for(let k=0;k<probe.points.length;k++){
          p.copy(probe.points[k]).applyMatrix4(matrix);
          const finger=probe.ids[k];
          let d=Infinity;
          if(toKnob){
            if(k<probe.count)for(const b of boxes)s.metal=Math.min(s.metal,b.distanceToPoint(p));
            if(probe.points[k].y>.003)continue;
            d=toKnob(p);
          }else{
            s.metal=Math.min(s.metal,hold.distanceToPoint(p));
            // The face is planar between the two tangent stations.
            d=p.y-top;
            if(Math.abs(p.z+.05)>.057) d=Math.hypot(d,Math.abs(p.z+.05)-.057);
            s.lift=Math.max(s.lift,rise);
          }
          checks++;
          if(d<s.closest){s.closest=d;s.limiting=k}
          if(k<probe.count)s.vertex=Math.min(s.vertex,d);
          if(finger>=0)tips[finger]=Math.min(tips[finger],d);
        }
        s.farthest=Math.max(s.farthest,Math.max(...tips)-(toKnob?0:rise));
        if(!toKnob)s.support=Math.max(s.support,Math.abs(Math.min(...tips)-rise));
      }
      const j=spans.findIndex(([a,b])=>t>=a&&t<b);
      if(j>=0)polishError=Math.max(polishError,Math.abs(cut.x-tool.position.x-.004));
      assert.equal(curl.visible,edge.visible);
      if(curl.visible){
        assert.ok(j>=0);
        const rec=chips[j],elapsed=t-(spans[j][1]-.408);
        let bottom=Infinity,front=-Infinity;
        for(const m of [curl,edge]){
          const a=m.geometry.attributes.position;
          for(let u=0;u<a.count;u++){
            p.fromBufferAttribute(a,u).applyMatrix4(m.matrixWorld);
            if(box.containsPoint(p))inside++;
            if(p.z>=-.2595&&p.y<deck-.000001)through++;
            bottom=Math.min(bottom,p.y);front=Math.max(front,p.z);
          }
        }
        const pos=curl.geometry.attributes.position;
        const head=at(curl,0).lerp(at(edge,edge.geometry.attributes.position.count- (hi?77:39)),.497);
        const span=at(curl,pos.count-1).distanceTo(at(curl,0));
        if(elapsed<=0){
          rec.feeding++;
          rec.miss=Math.max(rec.miss,head.distanceTo(mesh('mouth').getWorldPosition(v)));
        }else{
          rec.flying++;if(!rec.ref)rec.ref=span;
          rec.rigid=Math.max(rec.rigid,Math.abs(span-rec.ref));
          if(elapsed<.19)rec.fall=Math.max(rec.fall,Math.abs(bottom-(.958+.30*elapsed-4.905*elapsed**2)));
          if(front>-.2595&&Math.abs(bottom-deck)<.0001)rec.onTable++;
          if(front<-.2595&&bottom<deck-.002)rec.exit++;
        }
      }
      if(t>=6.29&&t<=6.45){
        for(const [a,b] of [['planeMan','gauge'],['gauge','planeMan']]){
          const head=mesh(a+'.portrait');
          gaze=Math.min(gaze,p.set(0,0,1).transformDirection(head.matrixWorld)
            .dot(v.subVectors(mesh(b+'.portrait').position,head.position).normalize()));
        }
      }
    }
    apply(5.13);
    const at513=sides.map(s=>{
      mesh(s.id+'.hand.wrist').getWorldPosition(h);
      return p.set(0,.016,0).applyMatrix4(s.hand.matrixWorld).sub(h).angleTo(v.subVectors(h,s.fore.position))/rad;
    });
    for(let i=48;i>=0;i--){apply(i/6);assert.deepEqual(state(),snapshots[i])}
    const result={q,samples:481,reverse:49,checks,bytes,dynamic,at513,inside,through,gaze,polishError,chips,
      arms:sides.map(s=>({id:s.id,probes:s.probe.points.length,vertices:s.probe.count,angle:s.worst,when:s.when,
        seamMm:mm(s.seam),normalError:s.normal,closestMm:mm(s.closest),vertexMm:mm(s.vertex),
        worstDigitMm:mm(s.farthest),supportMm:mm(s.support),whole:s.whole,
        liftMm:mm(s.lift),metalMm:mm(s.metal),...s.lip}))};
    console.log(JSON.stringify(result));
    assert.equal(inside+through,0);
    assert.ok(gaze>.995&&polishError<.00001);
    for(const r of chips)assert.ok(r.feeding>15&&r.flying>15&&r.onTable>0&&r.exit>0&&r.miss<.0001&&r.fall<.00001&&r.rigid<1e-6);
    for(const s of result.arms){
      assert.ok(s.angle<16&&s.seamMm<.0001&&s.normalError<1e-5);
      assert.ok(s.tuckMm>1&&s.outerMm>1&&s.metalMm>1);
      assert.ok(s.closestMm>=0&&s.worstDigitMm<1&&s.supportMm<.2);
    }
    return result;
  }finally{dispose()}
}

