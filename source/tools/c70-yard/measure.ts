/** Geometry checks on the theatre, tackle, actor and normal story cameras.
 * Run directly for numbers, or import in the narrow regression tests. */
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import * as T from 'three';
import type {Quality} from '../../src/contracts';
import {createTheatre} from '../../src/theatre';
import {historyView} from '../../src/director/score';
import {Lens,storyCamera} from '../../src/director/camera';
import {Cast,chalkLift} from '../../src/director/actors';
import {SnapCord} from '../../src/director/snapCord';
import {createWorksite} from '../../src/worksite';
import {Frame,Joinery,type Point} from '../../src/worksite/joinery';
import {liftingBlock,reeve} from '../../src/worksite/tackle';
import {postKeys} from '../../src/worksite/keys';

const V=T.Vector3,vec=(p:Point)=>new V(...p);
const block=new Frame(5.155,-1.77,-.205,true);
const bench=new Frame(5.29,-3.26,-.24,true);
const deck=(p:T.Vector3)=>p.y+p.z/24;
function isolated(q:Quality,make:typeof liftingBlock){
  const j=new Joinery(4096),a=new Joinery(640,true);
  make(j,a,q==='high');
  return j.finish();
}
function contains(mesh:T.Mesh,piece:T.BufferGeometry){
  const a=mesh.geometry.getAttribute('position').array,b=piece.getAttribute('position').array;
  for(let i=0;i<=a.length-b.length;i+=3)
    if(a[i]===b[0]&&b.every((v,k)=>v===a[i+k]))return true;
  return false;
}

function clearances(high:boolean){
  const p=reeve(high).map(vec),v=new V(),u=new V(),q=new V(),r=new V();
  let total=0,shortest=Infinity;
  const distance=p.map((a,i)=>i?(total+=a.distanceTo(p[i-1])):0);
  const ray=new T.Ray();
  for(let i=1;i<p.length;i++){
    const a=p[i-1],b=p[i];
    ray.set(a,v.subVectors(b,a).normalize());
    for(let j=i+1;j<p.length;j++){
      if(distance[j-1]-distance[i]<.057)continue; // contiguous material
      const c=p[j-1],d=p[j];
      ray.distanceSqToSegment(c,d,q,r);
      if(q.distanceToSquared(a)>b.distanceToSquared(a)){
        q.copy(b);
        u.subVectors(d,c);
        const t=T.MathUtils.clamp(r.subVectors(b,c).dot(u)/u.lengthSq(),0,1);
        r.copy(c).addScaledVector(u,t);
      }
      shortest=Math.min(shortest,q.distanceTo(r));
    }
  }
  return {length:total,minCentreline:shortest};
}
function sweep(q:Quality,p:T.BufferAttribute|T.InterleavedBufferAttribute,keys:T.Box3,w:number,h:number,times:number[]){
  const lens=new Lens(),cast=new Cast(q),line=new SnapCord();
  const strand=(line.group.getObjectByName('carpenter.line') as T.Mesh).geometry.attributes.position;
  const matrix=new T.Matrix4(),part=new T.Box3(),point=new V(),top=new V(),base=new V();
  let clearance=Infinity,at=0,frame=0,hand=Infinity;
  const x=new Float64Array(91),y=new Float64Array(91);
  let hero:T.Box2|undefined;
  try{
    for(const time of times){
      lens.set(storyCamera(time,false,w/h),w,h);
      matrix.multiplyMatrices(lens.camera.projectionMatrix,lens.camera.matrixWorldInverse);
      line.apply(time,chalkLift(time));
      let n=0;
      // Trace the upper surface of the actual strand. Only the part
      // in front of the eye and between the pegs can cover the tackle.
      for(let i=0;i<strand.count;i+=8){
        point.fromBufferAttribute(strand,i).applyMatrix4(matrix);
        if(point.z>=1||point.z< -1)continue;
        x[n]=point.x;y[n++]=point.y;
      }
      const frameBox=time===14?new T.Box2():undefined;
      for(let i=0;i<p.count;i++){
        point.fromBufferAttribute(p,i).applyMatrix4(matrix);
        const u=point.x,v=point.y;
        if(frameBox)frameBox.expandByPoint(new T.Vector2((1+u)*w/2,(1-v)*h/2));
        if(u<x[0]||u>x[n-1]||Math.abs(u)>1||Math.abs(v)>1)continue;
        let a=0,b=n-1;
        while(b>a+1){
          const m=(b+a)>>1;
          if(x[m]>u)b=m;else a=m;
        }
        const delta=(v-y[a]-(u-x[a])/(x[b]-x[a])*(y[b]-y[a]))*h/2;
        if(delta<clearance){clearance=delta;at=time}
      }
      if(frameBox)hero=frameBox;
      cast.apply(lens.camera,time,'past');
      cast.group.updateMatrixWorld(true);
      cast.group.traverseVisible(node=>{
        if(!(node instanceof T.Mesh))return;
        // Axis-aligned envelopes on the animated mesh are conservative.
        part.setFromBufferAttribute(node.geometry.attributes.position).applyMatrix4(node.matrixWorld);
        top.subVectors(keys.min,part.max);base.subVectors(part.min,keys.max);
        const d=Math.hypot(Math.max(0,top.x,base.x),Math.max(0,top.y,base.y),Math.max(0,top.z,base.z));
        if(d<hand){hand=d;frame=time}
      });
    }
  }finally{
    cast.dispose();
    line.group.traverse(o=>{
      if(o instanceof T.Mesh||o instanceof T.Points){
        o.geometry.dispose();
        if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());
        else o.material.dispose();
      }
      if(o instanceof T.InstancedMesh)o.dispose();
    });
  }
  return {w,h,cordGapPx:clearance,at,handGap:hand,frame,
    block14:[...hero!.min.toArray(),...hero!.max.toArray()]};
}

export function measure(q:Quality,times=Array.from({length:125},(_,i)=>11+i/20)) {
  const theatre=createTheatre(q),site=createWorksite(theatre.root,q),view=historyView(14);
  const tackle=isolated(q,liftingBlock),keys=isolated(q,postKeys);
  try{
    theatre.apply(view);site.apply(view);theatre.root.updateMatrixWorld(true);
    const mesh=(name:string)=>theatre.root.getObjectByName(name) as T.Mesh;
    const tools=mesh('worksite_joiner'),post=mesh('proscenium_timber_frame');
    const apron=mesh('auditorium_orchestra_wood'),stage=mesh('stage_floor');
    const cast=new T.Raycaster(),dir=new V(),down=new V(0,-1,0);
    const hits=(m:T.Mesh,o:T.Vector3,d:T.Vector3)=>{
      cast.set(o,d);return cast.intersectObject(m,false);
    };
    const p=tackle.attributes.position,v=new V();
    let low=Infinity,deckContact=0,deckGap=0;
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i);
      low=Math.min(low,deck(v));
      if(Math.abs(deck(v))>1e-6)continue;
      deckContact++;
      const hit=hits(stage,v.addScaledVector(down,-.0001),down)[0];
      deckGap=Math.max(deckGap,Math.abs((hit?.distance??Infinity)-.0001));
    }
    // Detect both faces of the shared bearing from inside the actual sheave.
    let wheelGap=0;
    for(let i=1;i<36;i++){
      const origin=vec(block.at(0,.059,0)),a=Math.PI*i/36;
      dir.copy(vec(block.at(Math.sin(a),.059,Math.cos(a)))).sub(origin).normalize();
      const r=hits(tools,origin,dir).filter(k=>k.distance>.055&&k.distance<.072);
      if(r.length<2)wheelGap=Infinity;
      else wheelGap=Math.max(wheelGap,r.at(-1)!.distance-r[0].distance);
    }
    keys.computeBoundingBox();
    const box=keys.boundingBox!,base=keys.attributes.position;
    let postGap=0,footGap=0;
    for(let i=0;i<base.count;i++){
      v.fromBufferAttribute(base,i);
      if(v.x>6.29999){
        const d=hits(post,v.clone().setX(6.2),dir.set(1,0,0))[0]?.distance??Infinity;
        postGap=Math.max(postGap,Math.abs(d+6.2-v.x));
      }
      if(v.y<.12001){
        const d=hits(apron,v.clone().setY(.21),down)[0]?.distance??Infinity;
        footGap=Math.max(footGap,Math.abs(.21-d-v.y));
      }
    }
    const height=(x:number)=>deck(hits(tools,vec(bench.at(x,1.3,.047)),down)[0].point);
    const beam=height(1.14),joint=height(1.29);
    const parts=tools.parent!.children as T.Mesh[];
    const triangles=parts.map(m=>m.geometry.index!.count/3);
    const bytes=parts.reduce((s,m)=>s+m.geometry.index!.array.byteLength+
      Object.values(m.geometry.attributes).reduce((b,a)=>b+a.array.byteLength,0),0);
    const fitted=contains(tools,tackle)&&contains(tools,keys);
    return {q,triangles,geometryBytes:bytes,fitted,deckContact,minAboveDeck:low,deckGap,postGap,footGap,beam,joint,
      wheelGap,...clearances(q==='high'),views:[sweep(q,p,box,1280,720,times),sweep(q,p,box,390,844,times)]};
  }finally{tackle.dispose();keys.dispose();site.dispose();theatre.dispose()}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const report=JSON.stringify([measure('high'),measure('low')],null,2)+'\n';
  mkdirSync('evidence/codex/c70-yard',{recursive:true});
  writeFileSync('evidence/codex/c70-yard/geometry.json',report);
  console.log(report);
}
