import * as T from 'three';
import {strict as assert} from 'node:assert';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {buildStage} from '../../src/theatre/stage';
import {WorkingStage} from '../../src/director/workingStage';
import {historyView} from '../../src/director/score';
import {Lens} from '../../src/director/camera';
import {createRehearsal} from '../../src/rehearsal';
import {rehearsalCue} from '../../tools/rehearsal/cue';
import type {Quality} from '../../src/contracts';

const mm=(d:number)=>Math.round(d*1e8)/1e5;
const samples=241;
export function measure(q:Quality){
  const scene=new T.Scene();
  // Only the geometry is needed for ray tests. The browser runs the full Stage.
  const deck=buildStage({} as Parameters<typeof buildStage>[0],q);
  const stage=new WorkingStage(scene,q,deck.group);
  const floor=deck.group.getObjectByName('stage_floor') as T.Mesh;
  const piece=stage.set.root.getObjectByName('rig_piece_group')!;
  const lens=new Lens();
  const unit=createRehearsal(q),{apply,root}=unit;scene.add(root);
  const meshes:T.Mesh<T.BufferGeometry,T.Material>[]=[],resources=new Set<T.Material|T.BufferGeometry>();
  const node=(id:string)=>root.getObjectByName(id) as T.Mesh<T.BufferGeometry,T.Material>;
  const pos=(id:string)=>node(id).getWorldPosition(new T.Vector3());
  let triangles=0,bytes=0;
  root.traverse(o=>{
    assert.equal(o.userData.evidence,'invented');assert.ok(o.userData.basis);
    assert.ok(!(o instanceof T.Light||o instanceof T.Camera));
    if(!(o instanceof T.Mesh))return;
    meshes.push(o);resources.add(o.geometry);resources.add(o.material);
    triangles+=o.geometry.index.count/3;
    bytes+=o.geometry.index.array.byteLength;
    for(const a of Object.values(o.geometry.attributes) as T.BufferAttribute[])bytes+=a.array.byteLength;
  });
  const folder=node('oxblood'),leather=new T.Box3();
  const p=new T.Vector3(),dir=new T.Vector3(0,-1,0);
  // First 3 indexed boxes are page block and both actual leather covers.
  for(let j=0;j<72;j++)leather.expandByPoint(p.fromBufferAttribute(folder.geometry.attributes.position,j));
  const masks=[leather];
  for(let i=3;i<folder.geometry.attributes.position.count/24;i++){
    const b=new T.Box3();
    for(let j=0;j<24;j++)b.expandByPoint(p.fromBufferAttribute(folder.geometry.attributes.position,i*24+j));
    masks.push(b);
  }
  const rigBox=new T.Box3(),castBox=new T.Box3(),m=new T.Matrix4();
  const soles=['signal','reader'].flatMap(id=>{
    const base=node(id+'.base');
    return base.userData.shoes.map(([a,b]:number[])=>{
      const contact=[];
      for(let i=a;i<b;i++){
        p.fromBufferAttribute(base.geometry.attributes.position,i);
        if(Math.abs(p.y)<1e-6){
          const v=p.clone().applyMatrix4(base.matrixWorld);
          const hits=new T.Raycaster(v.clone().addScaledVector(dir,-.5),dir).intersectObject(floor,false);
          assert.ok(hits.length);
          contact.push({i,v,y:hits[0].point.y});
        }
      }
      assert.ok(contact.length>8);
      return {base,contact};
    }) as {base:T.Mesh,contact:{i:number,v:T.Vector3,y:number}[]}[];
  });
  const hands=['reader.R.hand','reader.L.hand'].map(id=>{
    const hand=node(id),attr=hand.geometry.attributes.position;
    const pts=Array.from({length:attr.count},()=>new T.Vector3());
    return {hand,pts,attr,min:Infinity,max:0,through:0};
  });
  const state=()=>{
    const hash=createHash('sha256');
    for(const o of meshes){
      hash.update(JSON.stringify([o.matrixWorld.elements,o.material.userData.gaze]));
      for(const name of ['position','normal'])hash.update(new Uint8Array(o.geometry.attributes[name].array.buffer));
    }
    return hash.digest('hex');
  };
  let shoeGap=0,drift=0,shieldGap=Infinity,socket=0,bones=0,highest=-Infinity,lowest=Infinity;
  let gap=Infinity,bottom=0,look=1,call=0,elapsed=0,hold=0;
  const sight=new T.Vector3(),tri=new T.Triangle();
  const times=Array.from({length:samples},(_,i)=>4.01*i/(samples-1)),poses:string[]=[];
  const projections=['signal.head','reader.head','signal.L.hand','oxblood'];
  const bottoms:Record<string,number>={};
  const rays=new T.Raycaster(),towards=new T.Vector3();
  const sightlines=[false,true].map(steady=>({steady,signal:-1,reader:-1,blockedAfterOpening:0}));
  let flex=0;
  let rise=0,drop=0;
  let first=0;
  let releases=0;
  try{
    for(const [i,t] of times.entries()){
      apply(t);
      const cue=rehearsalCue(t);stage.pose(historyView(cue.t),cue.cut);
      stage.set.root.updateMatrixWorld(true);
      rigBox.setFromObject(piece,true);castBox.setFromObject(root,true);
      highest=Math.max(highest,rigBox.min.y);lowest=Math.min(lowest,rigBox.min.y);
      shieldGap=Math.min(shieldGap,castBox.min.z-rigBox.max.z);
      assert.ok(!castBox.intersectsBox(rigBox));
      poses.push(state());
      for(const mesh of meshes){
        assert.ok(mesh.matrixWorld.elements.every(Number.isFinite));
        if(i===0||mesh.name.endsWith('.sleeve')){
          for(const name of ['position','normal'])assert.ok(mesh.geometry.attributes[name].array.every(Number.isFinite));
        }
      }
      for(const {base,contact} of soles)for(const {i,v,y} of contact){
        p.fromBufferAttribute(base.geometry.attributes.position,i).applyMatrix4(base.matrixWorld);
        shoeGap=Math.max(shoeGap,Math.abs(p.y-y));drift=Math.max(drift,v.distanceTo(p));
      }
      for(const id of ['reader.R','reader.L','signal.R','signal.L']){
        const elbow=pos(id+'.elbow'),wrist=pos(id+'.wrist'),man=id.startsWith('reader');
        if(man)flex=Math.max(flex,pos(id+'.hand').sub(wrist).angleTo(p.subVectors(wrist,elbow))*180/Math.PI);
        socket=Math.max(socket,wrist.distanceTo(pos(id+'.socket')));
        bones=Math.max(bones,Math.abs(pos(id+'.shoulder').distanceTo(elbow)-(man?.315:.293)),
          Math.abs(elbow.distanceTo(wrist)-(man?.272:.248)));
      }
      for(const h of hands){
        const {hand,pts,attr}=h;
        m.copy(folder.matrixWorld).invert().multiply(hand.matrixWorld);
        for(let j=0;j<pts.length;j++)pts[j].fromBufferAttribute(attr,j).applyMatrix4(m);
        for(const [a,b] of hand.userData.digits){
          let min=Infinity;
          for(let k=a;k<b;k++)min=Math.min(min,leather.distanceToPoint(pts[k]));
          h.min=Math.min(h.min,min);h.max=Math.max(h.max,min);
        }
        // Rigid hand/folio relation. Test every triangle against every raised
        // fitting once, then verify the relative transform at every phase.
        if(i===0){
          hand.userData.initial=m.clone();
          const ix=hand.geometry.index!;
          for(let k=0;k<ix.count;k+=3){
            tri.set(pts[ix.getX(k)],pts[ix.getX(k+1)],pts[ix.getX(k+2)]);
            for(const box of masks)if(box.intersectsTriangle(tri)){h.through++;break}
          }
        }
        for(let j=0;j<16;j++)hold=Math.max(hold,Math.abs(hand.userData.initial.elements[j]-m.elements[j]));
      }
      for(const steady of [false,true]){
        const c=rehearsalCue(t,steady);
        for(const [w,h] of [[1280,720],[540,960]]){
          lens.set(stage.shot(c.cut),w,h);
          if(w===1280){
            const record=sightlines[+steady];
            for(const id of ['reader','signal'] as const){
              const target=pos(id+'.head'),eye=lens.camera.position;
              rays.set(eye,towards.subVectors(target,eye).normalize());rays.far=target.distanceTo(eye)-.12;
              const blocked=rays.intersectObject(stage.set.root,true).length>0;
              if(!blocked&&record[id]<0)record[id]=t;
              if(t>=1.35&&blocked)record.blockedAfterOpening++;
            }
          }
          const bounds=projections.map(name=>{
            const mesh=node(name),attr=mesh.geometry.attributes.position;
            const b=new T.Box2(),pt=new T.Vector2();
            m.multiplyMatrices(lens.camera.projectionMatrix,lens.camera.matrixWorldInverse).multiply(mesh.matrixWorld);
            for(let j=0;j<attr.count;j++){
              p.fromBufferAttribute(attr,j).applyMatrix4(m);
              b.expandByPoint(pt.set(.5+.5*p.x,.5-.5*p.y));
            }
            assert.ok(b.min.x>0&&b.max.x<1&&b.min.y>0);
            bottom=Math.max(bottom,b.max.y);bottoms[name]=Math.max(bottoms[name]||0,b.max.y);
            return b;
          });
          gap=Math.min(gap,bounds[0].min.x-bounds[1].max.x);
        }
      }
      if(t>2.14&&t<2.6){
        for(const [id,target] of [['reader','signal'],['signal','reader']]){
          sight.set(0,0,1).transformDirection(node(id+'.head').matrixWorld);
          look=Math.min(look,sight.dot(pos(target+'.head').sub(pos(id+'.head')).normalize()));
        }
      }
      if(i===0){first=pos('signal.L.hand').y;drop=pos('oxblood').y}
      rise=Math.max(rise,pos('signal.L.hand').y-first);
      if(i===samples-1)drop-=pos('oxblood').y;
    }
    for(let i=0;i<samples;i++){
      const j=i*101%samples;apply(times[j]);assert.equal(state(),poses[j]);
    }
    apply(-8);assert.equal(state(),poses[0]);apply(7);assert.equal(state(),poses.at(-1));
    const other=createRehearsal(q);
    try{
      apply(1.76);const a=state();
      other.apply(2.81);other.dispose();other.dispose();assert.equal(state(),a);
    }finally{other.dispose()}
    const batches=[];
    for(let j=-2;j<7;j++){
      const start=performance.now();
      for(const t of times)apply(t);
      batches.push((performance.now()-start)/samples);
    }
    elapsed=batches.slice(2).sort((a,b)=>a-b)[3];call=meshes.length;
    for(const r of resources)r.addEventListener('dispose',()=>releases++);
    unit.dispose();unit.dispose();apply(2);
    assert.equal(releases,resources.size);assert.equal(root.parent,null);assert.equal(root.children.length,0);
    const report={q,samples,randomOrder:samples,triangles,call,bytes,applyMs:elapsed,releases,
      shoeGapMm:mm(shoeGap),driftMm:mm(drift),shieldGapMm:mm(shieldGap),lowest,highest,
      readerWristDegrees:flex,jointMm:mm(socket),boneMm:mm(bones),look,headGapFraction:gap,lowestFeature:bottom,bottoms,sightlines,
      handRiseMm:mm(rise),bookDropMm:mm(drop),hold,
      hands:hands.map(h=>({name:h.hand.name,minMm:mm(h.min),maxMm:mm(h.max),intersections:h.through}))};
    console.log(JSON.stringify(report));
    assert.ok(hold<1e-7&&hands.every(h=>h.min>0&&h.max<.001&&h.through===0));
    assert.ok(shoeGap<1e-5&&drift<1e-7&&bones<1e-6&&socket<1e-7);
    for(const record of sightlines)assert.ok(record.signal>=0&&record.reader>=0&&record.blockedAfterOpening===0);
    assert.ok(gap>.018&&bottom<.8&&shieldGap>1&&highest-lowest>4.7);
    assert.ok(flex<24&&look>.98&&rise>.38&&drop>.16);
    assert.ok(call<=(q==='high'?26:18)&&triangles<=(q==='high'?55000:28000));
    return report;
  }finally{
    unit.dispose();stage.dispose();deck.geometries.forEach(g=>g.dispose());
  }
}
