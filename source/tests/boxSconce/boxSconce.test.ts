import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createBoxSconce} from '../../src/boxSconce';
import {shape} from '../../src/boxSconce/shape';
import {createTheatre} from '../../src/theatre';
import {Lens,storyCamera} from '../../src/director/camera';
import {historyView} from '../../src/director/score';
import {releaseTimes} from '../../src/director/fracture';
import {InteriorFinish} from '../../src/director/interiorFinish';
import {TierFall} from '../../src/director/tierFall';
import {cutPassages} from '../../src/finish/openings';

type Batch=T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>;
const vertex=(g:T.BufferGeometry,i:number)=>new T.Vector3().fromBufferAttribute(g.attributes.position,i);

// Find any open ends geometrically, then check whether the entire edge is
// buried inside a different casting. No dependency on strip offsets.
function inspect(g:T.BufferGeometry){
 const groups=Array.from({length:g.attributes.position.count},(_,i)=>i);
 function root(i:number):number{return groups[i]===i?i:(groups[i]=root(groups[i]))}
 const edges=new Map<number,number>(),n=groups.length;
 const tris:{face:T.Triangle;id:number}[]=[];
 const index=g.index!;
 for(let i=0;i<index.count;i+=3){
  const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);
  assert.ok(Math.max(a,b,c)<n);
  groups[root(b)]=root(a);groups[root(c)]=root(a);
  const face=new T.Triangle(vertex(g,a),vertex(g,b),vertex(g,c));
  assert.ok(face.getArea()>1e-8);
  const normal=face.getNormal(new T.Vector3());
  for(const [u,v] of [[a,b],[b,c],[c,a]]){
   const key=Math.min(u,v)*n+Math.max(u,v);
   edges.set(key,(edges.get(key)??0)+1);
   const p=new T.Vector3().fromBufferAttribute(g.attributes.normal,u);
   assert.ok(Math.abs(p.length()-1)<1e-5&&normal.dot(p)>.1,'Folded normal');
  }
  tris.push({face,id:a})
 }
 const ray=new T.Ray(),hit=new T.Vector3();
 const direction=new T.Vector3(.476,.861,.241).normalize();
 for(const [edge,count] of edges){
  assert.ok(count===1||count===2);
  if(count!==1)continue;
  const u=Math.floor(edge/n),v=edge%n;
  for(const t of [0,.5,1]){
   const pt=vertex(g,u).lerp(vertex(g,v),t);
   ray.set(pt,direction);
   const hits=tris.filter(({face:f,id})=>root(id)!==root(u)&&ray.intersectTriangle(f.a,f.b,f.c,false,hit));
   assert.ok(hits.length%2===1,'Exposed stem end '+pt.toArray())
  }
 }
 return tris
}
for(const q of ['low','high'] as const){
 test('box sconce / '+q+' / closed joints, glass seating and normals',()=>{
  const {brackets:b,globes:g}=shape(q);
  try{
   assert.ok((b.index!.count+g.index!.count)/3<=(q==='high'?850:480));
   const metal=inspect(b),shade=inspect(g);
   const axis=new T.Vector3(0,1,0),p=new T.Vector3();
   for(const side of [-1,1])for(const dx of [-.015,0,.015]){
    const ray=new T.Ray(new T.Vector3(.155*side+dx,0,.19),axis);
    const heights=(skin:typeof metal)=>skin.flatMap(({face:f})=>ray.intersectTriangle(f.a,f.b,f.c,false,p)?[p.y]:[]);
    const overlap=Math.max(...heights(metal))-Math.min(...heights(shade));
    assert.ok(overlap>.001&&overlap<.006,'Glass support in cup')
   }
  }finally{b.dispose();g.dispose()}
 });

 test('box sconce / '+q+' / live batches, bearing, rewind and teardown',ctx=>{
  const theatre=createTheatre(q),root=theatre.root;
  cutPassages(root);
  const finish=new InteriorFinish(root,q),tiers=new TierFall(root,q);
  const batch=(name:string)=>root.getObjectByName(name) as Batch;
  const b=batch('hall_sconce_brackets'),g=batch('hall_sconce_globes');
  const upper=(m:Batch)=>tiers.root.getObjectByName('tier_'+m.name) as Batch;
  const all=[b,g,upper(b),upper(g)];
  const previous=all.map(m=>({geo:m.geometry,mat:m.material,sphere:m.boundingSphere}));
  const hero=batch('hero_box_globes'),other=hero.material;
  const pose=(t:number)=>{
   const v=historyView(t);
   theatre.apply(v);finish.apply(v);tiers.apply(v,releaseTimes(v));root.updateMatrixWorld(true);
   return all.map(m=>[m.count,m.visible,m.parent!.visible,...m.instanceMatrix.array])
  };
  const times=[42.23,119.53,123.24,129.9,134.42,146,42.23];
  // TierFall retains its last hidden buffer. Enter both runs from the
  // same collapsed pose so we can compare even that buffer byte for byte.
  pose(146);
  const baseline=times.map(pose);
  const lens=new Lens();lens.set(storyCamera(42.23),1280,720);
  const ray=new T.Raycaster(),targets:T.Object3D[]=[];
  root.traverseVisible(o=>{if((o as T.Mesh).isMesh)targets.push(o)});
  function at(x:number,y:number,target:Batch){
   ray.setFromCamera(new T.Vector2(x/640-1,1-y/360),lens.camera);
   const hit=ray.intersectObjects(targets,false)[0];
   assert.ok(hit?.object===target&&hit.instanceId===1,'Portrait pixel '+[x,y]);
   return hit.point
  }
  const pixel=at(631,87,g);
  at(731,97,g);at(667,161,b);
  ctx.diagnostic('Left shade, distance to portrait fill '+pixel.distanceTo(new T.Vector3(-6.41,5.12,5.07)).toFixed(4)+' m');
  const kit=createBoxSconce(root,q,tiers.root);
  try{
   at(631,87,g);at(731,97,g);at(667,161,b);
   assert.equal(hero.material,other);
   for(const mesh of [b,g]){
    assert.equal(mesh.geometry,upper(mesh).geometry);
    assert.equal(mesh.material,upper(mesh).material)
   }
   const m=new T.Matrix4(),axis=new T.Vector3(0,0,-1);
   const oldBack=previous[0].geo.boundingBox!.min.z;
   const rear=b.geometry.boundingBox!.min.z,depths:number[]=[];
   for(let i=0;i<b.count;i++){
    b.getMatrixAt(i,m);m.premultiply(b.matrixWorld);
    ray.set(new T.Vector3().setFromMatrixPosition(m),axis.clone().transformDirection(m));
    const dist=ray.intersectObject(batch('hall_columns'),false)[0].distance;
    depths.push(dist);
    assert.ok(-oldBack<dist&&-rear>dist&&-rear-dist<.025,'Blind fitting at column '+i)
   }
   ctx.diagnostic('Column faces at '+[Math.min(...depths),Math.max(...depths)].map(d=>(d*1000).toFixed(2)).join('…')+' mm for '+b.count+' fixtures');
   for(const [i,t] of times.entries()){
    assert.deepEqual(pose(t),baseline[i]);
    for(const [k,mesh] of all.entries()){
     const source=previous[k].mat,material=mesh.material;
     Reflect.apply(material.onBeforeRender,material,[]);
     assert.equal(material.color,source.color);
     assert.equal(material.roughness,source.roughness);
     assert.equal(material.emissiveIntensity,source.emissiveIntensity);
     if(mesh===g&&t>=123.24)assert.equal(material.emissiveIntensity,0)
    }
   }
   let releases=0;
   for(const r of [b.geometry,g.geometry,b.material,g.material])r.addEventListener('dispose',()=>releases++);
   kit.dispose();kit.dispose();assert.equal(releases,4);
   for(const [i,mesh] of all.entries()){
    assert.equal(mesh.geometry,previous[i].geo);
    assert.equal(mesh.material,previous[i].mat);
    assert.equal(mesh.boundingSphere,previous[i].sphere)
   }
  }finally{kit.dispose();tiers.dispose();finish.dispose();theatre.dispose()}
 })
}
