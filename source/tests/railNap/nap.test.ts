import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {frames} from '../../src/contracts/fixtures';
import {createTheatre} from '../../src/theatre';
import {orchestraReturnZ} from '../../src/theatre/geometry';
import {BoxFronts} from '../../src/director/boxFronts';
import {Cinders} from '../../src/director/cinders';
import {InteriorFinish} from '../../src/director/interiorFinish';
import {createRailNap} from '../../src/railNap';

type Material=T.MeshStandardMaterial;
type Source=Parameters<Material['onBeforeCompile']>[0];
// Use Three's installed Standard source. The application driver performs
// the actual GLSL compile. This CPU test checks the hook chain and bindings.
function source(mat:Material){
 const s={...T.ShaderLib.standard,uniforms:{...T.ShaderLib.standard.uniforms}} as Source;
 mat.onBeforeCompile(s,{} as T.WebGLRenderer);
 return s
}

for(const q of ['low','high'] as const)test('Only the two orchestra pads receive a visit finish, '+q,()=>{
 const theatre=createTheatre(q),{root}=theatre;
 const fronts=new BoxFronts(),coal=new Cinders(root,fronts),finish=new InteriorFinish(root,q);
 const target=root.getObjectByName('proscenium_velvet_panels') as T.Mesh<T.BufferGeometry,Material>;
 const m=target.material,g=target.geometry,pos=g.getAttribute('position'),index=g.index;
 const previous=source(m),key=m.customProgramCacheKey,hook=m.onBeforeCompile;
 const other=new Map<Material,Material['onBeforeCompile']>();
 const meshes=new Set<T.Mesh>();
 root.traverse(o=>{
  if(!(o instanceof T.Mesh))return;
  meshes.add(o);
  if(o!==target&&o.material instanceof T.MeshStandardMaterial)other.set(o.material,o.material.onBeforeCompile)
 });
 assert.ok(!other.has(m),'the existing InteriorFinish profile must be exclusive');
 const nap=createRailNap(root);
 try{
  const a=source(m),program=m.customProgramCacheKey(),version=m.version;
  const cut=a.uniforms.railMitre.value as T.Vector3;
  const slope=(3.85-orchestraReturnZ)/(5.8-4.35);
  const close=(v:number,w:number)=>assert.ok(Math.abs(v-w)<1e-6,v+' vs '+w);
  close(cut.x,4.35);close(cut.y,slope);close(cut.z,Math.hypot(1,slope)-1);
  assert.ok(a.fragmentShader.includes('vBenchPoint.z+railShift>3.70'));
  assert.ok(a.fragmentShader.includes('rp.z+=railShift;'));
  const depth=(x:number,z:number)=>z+Math.max(0,Math.abs(x)-cut.x)*cut.y;
  const inside=(x:number,y:number,z:number)=>Math.abs(x)<5.76&&
   depth(x,z)>3.70&&depth(x,z)<4.04&&y>-.05&&y<.27;
  // Each return and the straight centre must retain two complete cushions.
  // Check every face, including the diagonal fronts in their own frame.
  const widths=[[0,0,0,0],[0,0,0,0],[0,0,0,0]],normal=g.getAttribute('normal');
  for(let i=0;i<(index?.count??pos.count);i+=3){
   const ids=[0,1,2].map(n=>index?index.getX(i+n):i+n);
   const verts=ids.map(v=>new T.Vector3().fromBufferAttribute(pos,v));
   const mid=verts.reduce((p,v)=>p.add(v),new T.Vector3()).multiplyScalar(1/3);
   const flags=[...verts,mid].map(p=>inside(p.x,p.y,p.z));
   assert.ok(flags.every(f=>f===flags[0]));
   if(!flags[0])continue;
   // At a common cut the two end faces coincide. Their opposite outward
   // normals distinguish the centre from the start of a return.
   const endFace=Math.abs(Math.abs(mid.x)-cut.x)<1e-6&&normal.getX(ids[0])*mid.x<0;
   const side=endFace||Math.abs(mid.x)>cut.x+1e-6?Math.sign(mid.x):0;
   const counts=widths[side+1];
   counts[0]++;
   if(normal.getY(ids[0])>.99)counts[mid.y>.22?1:2]++;
   if(depth(mid.x,mid.z)>4&&verts.every(p=>depth(p.x,p.z)>4)){
    counts[3]++;
    const face=new T.Vector3(side*slope,0,1).normalize();
    for(const v of ids){
     close(depth(pos.getX(v),pos.getZ(v)),4.02);
     assert.ok(face.dot(new T.Vector3().fromBufferAttribute(normal,v))>.99999);
     assert.equal(Math.abs(normal.getY(v)),0)
    }
   }
  }
  for(const counts of widths)assert.deepEqual(counts,[24,2,2,2]);
  // Independently cast against the actual merged mesh on both sides of
  // the mitre. The pile and the rolled top share a cross-section.
  target.updateWorldMatrix(true,false);
  const hit=(p:T.Vector3,d:T.Vector3)=>{
   const ray=new T.Raycaster(target.localToWorld(p),d.transformDirection(target.matrixWorld));
   const first=ray.intersectObject(target)[0];
   assert.ok(first);
   return target.worldToLocal(first.point)
  };
  for(const side of [-1,1])for(const u of [0,4.32,4.38,5.08,5.68]){
   const x=side*u,shift=Math.max(0,u-4.35)*slope;
   const front=hit(new T.Vector3(x,.08,4.6),new T.Vector3(0,0,-1));
   const top=hit(new T.Vector3(x,.7,3.85-shift),new T.Vector3(0,-1,0));
   close(front.z,4.02-shift);close(top.y,.26);
   close(depth(front.x,front.z),4.02);close(depth(top.x,top.z),3.85)
  }
  assert.equal(a.uniforms.benchProfile.value,4);
  assert.equal(a.uniforms.benchStock.value,previous.uniforms.benchStock.value);
  assert.equal(a.uniforms.loadGlow,previous.uniforms.loadGlow);
  assert.equal(a.vertexShader,previous.vertexShader);
  assert.equal(a.uniforms.railVisit.value,0);
  assert.equal(a.fragmentShader.split('uniform float railVisit;').length,2);
  assert.ok(a.fragmentShader.indexOf('discard;')<a.fragmentShader.indexOf('railVisit > .5'));
  assert.ok(a.fragmentShader.indexOf('railVisit > .5')<a.fragmentShader.indexOf('#include <lights_physical_fragment>'));
  const visits=[frames.original,frames.close,frames.relic,frames.close,frames.original];
  for(const view of visits){
   theatre.apply(view);coal.apply(view.time);finish.apply(view);
   const color=m.color.clone();
   assert.equal(target.visible,view!==frames.relic);
   for(const flag of [true,false,true]){
    nap.apply(flag);
    assert.equal(a.uniforms.railVisit.value,+flag);
    assert.equal(m.version,version);assert.equal(m.customProgramCacheKey(),program);
    assert.equal(target.visible,view!==frames.relic);
    assert.equal(target.material,m);assert.equal(target.geometry,g);assert.ok(color.equals(m.color))
   }
  }
  const b=source(m);
  assert.equal(b.fragmentShader,a.fragmentShader);
  assert.equal(b.uniforms.railVisit,a.uniforms.railVisit);
  assert.equal(b.uniforms.railMitre,a.uniforms.railMitre);
  for(const [mat,prior] of other)assert.equal(mat.onBeforeCompile,prior);
  root.traverse(o=>{if(o instanceof T.Mesh)assert.ok(meshes.delete(o))});
  assert.equal(meshes.size,0);
  nap.dispose();nap.dispose();nap.apply(true);
  assert.equal(a.uniforms.railVisit.value,0);assert.equal(m.customProgramCacheKey,key);assert.equal(m.onBeforeCompile,hook);
  assert.equal(source(m).fragmentShader,previous.fragmentShader)
 }finally{
  nap.dispose();finish.dispose();fronts.dispose();theatre.dispose()
 }
});
test('A partial set without proscenium is inert',()=>{
 const root=new T.Group(),nap=createRailNap(root);
 nap.apply(true);nap.apply(false);nap.dispose();nap.dispose();
 assert.equal(root.children.length,0)
});
