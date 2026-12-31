import * as T from 'three';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createLinenProbe} from '../../src/linenProbe';
import {createBoxPassage} from '../../src/boxpassage';
import {ClothMotion} from '../../src/app/clothMotion';
import {rodPose} from '../../src/director/rodPose';

type Part=T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
type Probe=ReturnType<typeof createLinenProbe>;
const V=T.Vector3;
const name=(p:Probe,k:string)=>p.root.getObjectByName(k) as Part;
const pad=(p:Probe)=>name(p,'probe_folded_linen');
const pole=(p:Probe)=>name(p,'probe_ash_strip');
const neck=(p:Probe)=>name(p,'probe_flax_lashing');
const at=(p:Probe,tip:T.Vector3,handle:T.Vector3,dirt=0,press=0)=>{
 p.pose(tip,handle,dirt,press);p.root.updateMatrixWorld(true)
};
function shader(m:T.MeshStandardMaterial){
 const {vertexShader,fragmentShader}=T.ShaderLib.standard;
 const out={vertexShader,fragmentShader,uniforms:{}} as Parameters<typeof m.onBeforeCompile>[0];
 m.onBeforeCompile(out,null!);
 return out
}
function geometryCheck(g:T.BufferGeometry){
 const pos=g.attributes.position,n=g.attributes.normal,color=g.attributes.color,tex=g.attributes.probeThread;
 assert.ok(n&&color&&tex&&g.index);
 const ids=g.index.array;
 for(let i=0;i<pos.count;i++){
  const p=new V().fromBufferAttribute(pos,i),u=new V().fromBufferAttribute(n,i);
  assert.ok(Number.isFinite(p.lengthSq()));
  assert.ok(Math.abs(u.length()-1)<1e-5,'normal at '+i);
  assert.ok(Number.isFinite(tex.getX(i)+tex.getY(i)+tex.getZ(i)));
 }
 const edges=new Map<string,number[]>(),parents=Array.from({length:pos.count},(_,i)=>i);
 const rep=(i:number):number=>parents[i]===i?i:(parents[i]=rep(parents[i]));
 const points=Array.from({length:pos.count},(_,i)=>new V().fromBufferAttribute(pos,i));
 let min=Infinity;
 for(let i=0;i<ids.length;i+=3){
  const tri=new T.Triangle(points[ids[i]],points[ids[i+1]],points[ids[i+2]]);
  min=Math.min(min,tri.getArea());
  for(let k=0;k<3;k++){
   const a=ids[i+k],b=ids[i+(k+1)%3];parents[rep(a)]=rep(b);
   const id=Math.min(a,b)+'/'+Math.max(a,b);
   const e=edges.get(id)??[];e.push(a>b?-1:1);edges.set(id,e)
  }
 }
 assert.ok(min>1e-14,g.name+' min triangle area '+min);
 for(const e of edges.values())assert.ok(e.length===2&&e[0]===-e[1]);
 const volumes=new Map<number,number>();
 for(let i=0;i<ids.length;i+=3){
  const a=points[ids[i]],b=points[ids[i+1]],c=points[ids[i+2]],k=rep(ids[i]);
  volumes.set(k,(volumes.get(k)??0)+a.dot(new V().crossVectors(b,c))/6)
 }
 for(const v of volumes.values())assert.ok(v>1e-13,g.name+' volume '+v);
 return ids.length/3
}
function assertPlane(p:Probe,tip:T.Vector3,handle:T.Vector3){
 const m=pole(p);
 // Cap centre and embedded socket follow the actual endpoint transforms.
 assert.ok(new V(0,1,0).applyMatrix4(m.matrixWorld).distanceTo(handle)<1e-8);
 assert.ok(new V().applyMatrix4(m.matrixWorld).distanceTo(new V().applyMatrix4(neck(p).matrixWorld))<1e-8);
 const all=new T.Box3().setFromObject(p.root,true);
 assert.ok(Math.abs(all.max.x-tip.x)<1e-8,'wall clearance '+(tip.x-all.max.x));
 const b=new T.Box3().setFromObject(pad(p),true),size=b.getSize(new V());
 assert.ok(size.x>.023&&size.x<.043&&size.y>.063&&size.y<.079&&size.z>.09&&size.z<.12);
 const ray=new T.Raycaster(tip.clone().add(new V(.04,0,0)),new V(-1,0,0));
 const hit=ray.intersectObject(pad(p),false)[0];
 assert.ok(hit&&hit.point.distanceTo(tip)<1e-7);
 return size
}
for(const q of ['high','low'] as const){
 test('Folded sampler '+q+': closed bodies, contact face, two sites, frame-independent pose',()=>{
  const p=createLinenProbe(q);
  try{
   assert.equal(p.root.visible,false);
   const parts=p.root.children as Part[];
   assert.ok(parts.length<=4&&parts.every(m=>m.isMesh&&m.geometry.groups.length===0));
   assert.ok(parts.every(m=>m.userData.evidence==='invented'&&m.material.userData.evidence==='invented'));
   const total=parts.reduce((s,m)=>s+geometryCheck(m.geometry),0);
   assert.ok(total<=(q==='high'?6000:2300));
   const u=shader(pad(p).material),wood=shader(pole(p).material);
   assert.ok(u.vertexShader.includes('probeThread')&&u.fragmentShader.includes('probeDirt'));
   assert.ok(wood.fragmentShader.includes('alongW'));
   assert.notEqual(pad(p).material.customProgramCacheKey(),pole(p).material.customProgramCacheKey());
   const tips=[new V(12.07985,5.68,5.25),new V(12.07985,5.68,9.25)];
   const a=tips[0],grip=a.clone().add(new V(-1.3,-1.5,.4));
   at(p,a,grip,.073,.64);
   const poseA=parts.map(m=>m.matrixWorld.toArray());
   assert.equal(p.root.visible,false);
   p.root.visible=true;
   for(const tip of tips)for(const d of [new V(-1.3,-1.5,.4),new V(-1.61,-1.6,-.86),new V(-2.45,0,0),new V(-.52,-.96,1.97)]){
    const handle=tip.clone().add(d),start=handle.clone();
    at(p,tip,handle);const free=assertPlane(p,tip,handle);
    assert.equal(u.uniforms.probeDirt.value,0);
    at(p,tip,handle,.2,1);const loaded=assertPlane(p,tip,handle);
    assert.equal(u.uniforms.probeDirt.value,.2);
    assert.ok(loaded.x<free.x*.75&&loaded.y>free.y&&loaded.z>free.z);
    assert.deepEqual(handle,start);assert.ok(p.root.visible)
   }
   at(p,a,grip,.073,.64);
   assert.deepEqual(parts.map(m=>m.matrixWorld.toArray()),poseA);
   assert.equal(u.uniforms.probeDirt.value,.073);
   at(p,a,grip,NaN,NaN);assert.equal(u.uniforms.probeDirt.value,0)
  }finally{p.dispose()}
 });
 test('Sampler '+q+': real plaster, reach, rubbing and withdrawal',()=>{
  const p=createLinenProbe(q),room=createBoxPassage(q);
  try{
   room.root.updateMatrixWorld(true);
   const ray=new T.Raycaster();
   const walls:T.Object3D[]=[];
   room.root.traverseVisible(o=>{if(o instanceof T.Mesh&&!o.material.transparent)walls.push(o)});
   for(const side of [0,1] as const){
    const eye=new V(10.64,4.69,side?9.25:5.25),tip=new V(),handle=new V();
    const rub=new ClothMotion();rub.take(side,false);
    let touch=0,frames=0;
    for(let i=0;i<100;i++){
     rub.advance(1/60);
     if(!rodPose(tip,handle,eye,rub))continue;
     at(p,tip,handle,.17*rub.amount(side),rub.press);frames++;
     assertPlane(p,tip,handle);
     if(rub.press>.999){
      touch++;
      ray.set(eye,new V().subVectors(tip,eye).normalize());
      const wall=ray.intersectObjects(walls,false)[0];
      assert.ok(wall&&Math.abs(wall.point.x-12.08)<.00001);
      assert.ok(wall.point.x>=tip.x-.00001&&wall.point.x-tip.x<.001)
     }
    }
    assert.ok(touch>=27&&frames>=67);
   }
  }finally{p.dispose();room.dispose()}
 });
 test('Sampler '+q+': deterministic buffers, cleanup and caller-owned visibility',()=>{
  const a=createLinenProbe(q),b=createLinenProbe(q),parent=new T.Group();
  parent.add(a.root);a.root.visible=true;
  const resources=[pad(a),pole(a),neck(a)].flatMap(o=>[o.geometry,o.material]);
  let count=0;
  for(const item of resources)item.addEventListener('dispose',()=>count++);
  for(const m of a.root.children as Part[]){
   const other=name(b,m.name);
   for(const attr of Object.keys(m.geometry.attributes))
    assert.deepEqual(m.geometry.attributes[attr].array,other.geometry.attributes[attr].array)
  }
  a.dispose();a.dispose();a.pose(new V(),new V(-1,-1,0),0,1);
  assert.ok(!a.root.visible&&a.root.parent===null&&a.root.children.length===0);
  assert.equal(count,resources.length);
  assert.ok(b.root.children.length>0);b.dispose()
 })
}
