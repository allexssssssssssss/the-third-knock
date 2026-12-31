import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {EMPTY_VIEW} from '../../src/contracts';
import {createDrape} from '../../src/drape';
import {createStageWatch} from '../../src/stageWatch';
import {createProtectionMaterials,disposeProtectionMaterials} from '../../src/protection/materials';
import {buildWater,PUMP_STROKE_FREQ_HZ} from '../../src/protection/water';
import {postStand} from '../../src/firePost';
import {chalkPoint} from '../../src/firePost/chalk';
import {eyeY} from '../../src/director/walkFloor';

const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const close=(a:number,b:number,tolerance=1e-6)=>assert.ok(Math.abs(a-b)<tolerance,`${a} vs ${b}`);

for(const q of ['low','high'] as const)test('C57 | stage worker grips, step and separation | '+q,()=>{
  const mats=createProtectionMaterials(q),a=buildWater(mats,q);
  const rocker=a.pumpRocker,rig=rocker.parent as T.Group;
  const before=rig.children.slice();
  const watch=createStageWatch(rig,rocker,q),root=watch.root;
  const part=(name:string)=>root.getObjectByName('ff_left_'+name) as T.Mesh;
  const w=(p:T.Object3D)=>p.getWorldPosition(vec());
  assert.equal(root.parent,rig);assert.equal(root.visible,false);
  assert.equal(root.userData.evidence,'invented');
  assert.equal(root.getObjectByName('ff_left_helmet'),undefined);

  const materials=new Set<T.Material>(),geos=new Set<T.BufferGeometry>();
  let triangles=0;
  root.traverse(o=>{
    if(!(o instanceof T.Mesh))return;
    geos.add(o.geometry);materials.add(o.material);
    triangles+=o.geometry.attributes.position.count/3;
    for(const attr of Object.values(o.geometry.attributes) as T.BufferAttribute[])
      assert.ok(attr.array.every(Number.isFinite));
  });
  assert.ok(triangles<=(q==='high'?12000:8500)&&geos.size<=16);

  function seek(t:number,d:number,u:number){
    a.apply(true,t,.52,d,0,false);
    const prev=rocker.quaternion.clone();
    watch.apply(t,d,u);a.group.updateMatrixWorld(true);
    assert.ok(rocker.quaternion.equals(prev));
  }
  function poses(){
    const out:number[]=[];root.traverse(o=>out.push(...o.matrixWorld.elements));
    return out;
  }
  const palms=['left','right'].map(k=>root.getObjectByName('contact_left_'+k+'_palm')!);
  const feet=['left','right'].map(k=>root.getObjectByName('contact_left_'+k+'_boot')!);
  const boot=(left:boolean)=>part(left?'boots_lead':'boots');
  const soles=[true,false].map(flag=>{
    const mesh=boot(flag),p=mesh.geometry.attributes.position;
    const points:T.Vector3[]=[];
    for(let i=0;i<p.count;i++)if(p.getY(i)<1e-6)points.push(vec().fromBufferAttribute(p,i));
    assert.ok(points.length>=6);
    return points;
  });
  for(const s of ['L','R']){
    const p=part('hand_'+s+'_mesh').geometry.attributes.position;
    // The projected leather triangles, including chords between vertices,
    // should not bury the timber more than one mm or float outside it.
    let radius=Infinity,zMax=0;
    const project=(i:number)=>vec(p.getX(i),p.getY(i),0);
    for(let i=0;i<p.count;i+=3){
      const t=new T.Triangle(project(i),project(i+1),project(i+2));
      const d=t.closestPointToPoint(vec(),vec()).length();
      if(Number.isFinite(d))radius=Math.min(radius,d);
      zMax=Math.max(zMax,Math.abs(p.getZ(i)),Math.abs(p.getZ(i+1)),Math.abs(p.getZ(i+2)));
    }
    assert.ok(radius>.025&&radius<.026);
    assert.ok(zMax<.046&&.14+zMax<.22&&.14-zMax>.033);
  }

  const ray=new T.Raycaster(),eye=vec(postStand.x,eyeY('backstage',postStand.x,postStand.z),postStand.z);
  function visible(target:T.Vector3){
    ray.set(eye,target.clone().sub(eye).normalize());ray.far=eye.distanceTo(target);
    assert.equal(ray.intersectObject(root,true).length,0);
  }
  let yMin=Infinity,yMax=-Infinity;
  for(let i=0;i<=80;i++){
    const t=i/(80*PUMP_STROKE_FREQ_HZ);
    seek(t,1,1);
    for(let j=0;j<=1;j++){
      const target=vec(-.88,.06,j?.14:-.14);
      close(w(palms[j]).distanceTo(target.clone().applyMatrix4(rocker.matrixWorld)),0);
      target.applyMatrix4(rocker.matrix);
      yMin=Math.min(yMin,target.y);yMax=Math.max(yMax,target.y);
      const mark=w(feet[j]);close(mark.y,-mark.z/24);
      const axis=vec().copy(chalkPoint(q,j)).applyMatrix4(a.pumpGroup.matrixWorld);
      visible(axis);
      for(const h of [.72,.88,.99])visible(vec(j?.24:-.24,h,0).applyMatrix4(rig.matrixWorld));
    }
    for(let j=1;j<8;j++)visible(vec().copy(chalkPoint(q,j/8)).applyMatrix4(a.pumpGroup.matrixWorld));
  }
  assert.ok(yMin<.901&&yMax>1.335);
  for(const t of [.2174,.6522,1.3]){
    for(let i=0;i<=40;i++){
      const u=i/40;
      seek(t,1,u);
      assert.equal(root.visible,i!==0);
      if(!i)continue;
      for(let j=0;j<=1;j++){
        const side=j?'R':'L',glove=palms[j].parent!,wrist=glove.getObjectByName('contact_left_'+(j?'right':'left')+'_wrist')!;
        close(w(part('uarm_'+side)).distanceTo(w(part('farm_'+side))),.33);
        close(w(part('farm_'+side)).distanceTo(w(wrist)),.31);
        close(w(part('shin_'+side)).distanceTo(w(part('thigh_'+side))),.46);
        const ankle=feet[j].position.clone().add(vec(0,.095,0)).applyMatrix4(root.matrixWorld);
        close(w(part('shin_'+side)).distanceTo(ankle),.44);
        const level=feet[j].position.y;
        assert.ok(level>=0&&level<=.062);
        if(j)close(level,0);
        for(const v of soles[j]){
          const p=v.clone().applyMatrix4(boot(j===0).matrixWorld);
          close((p.y+p.z/24)/Math.hypot(1,1/24),level);
        }
        // While centred on an end, a glove may slide inward or outward,
        // never transversely through the lever.
        const palm=rocker.worldToLocal(w(palms[j]));
        if(Math.abs(palm.z)<.267){close(palm.x,-.88);close(palm.y,.06)}
      }
    }
  }
  for(const u of [.11,.455,.78,1]){
    seek(.367,0,u);const rest=poses();
    if(u===1)close(w(palms[0]).distanceTo(rocker.localToWorld(vec(-.88,.06,-.14))),0);
    seek(3.13,.97,1);seek(.87,0,0);seek(.367,0,u);assert.deepEqual(poses(),rest);
  }
  // The actual grand curtain supersedes the older proscenium. A return
  // previously hid the far arm while leaving the glove apparently floating.
  const drape=createDrape(q,'cached');
  for(const [t,u,smoke] of [[0,.22,0],[0,.54,0],[0,.78,0],[0,1,0],[.2174,1,.25],[.6522,1,.5]]){
    seek(t,1,u);
    drape.apply({...EMPTY_VIEW,era:'night',time:t,soot:{...EMPTY_VIEW.soot,stage:smoke}},'grand',1);
    for(const side of ['L','R'])for(const limb of ['uarm_','farm_','hand_']){
      const p=w(part(limb+side));
      ray.set(eye,p.clone().sub(eye).normalize());ray.far=eye.distanceTo(p);
      assert.equal(ray.intersectObject(drape.root,true).length,0,limb+side+' behind a return');
    }
  }
  drape.dispose();
  const disposed=new Set<unknown>();
  for(const item of [...materials,...geos])item.addEventListener('dispose',()=>{
    assert.ok(!disposed.has(item));disposed.add(item);
  });
  watch.dispose();watch.dispose();watch.apply(0,1,1);
  assert.deepEqual(rig.children,before);assert.equal(root.visible,false);
  assert.equal(disposed.size,materials.size+geos.size);
  for(const g of a.geometries)g.dispose();disposeProtectionMaterials(mats);
});
