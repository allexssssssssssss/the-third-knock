import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createStreet} from '../../src/street';
import {Neighbours} from '../../src/director/neighbours';
import {createNeighbourFinish} from '../../src/neighbours';
import {historyView} from '../../src/director/score';
import {streetAt} from '../../src/director/streetTime';

const xyz=(a:T.Vector3)=>a.toArray().join(',');
const edge=(a:T.Vector3,b:T.Vector3)=>[xyz(a),xyz(b)].sort().join('|');
const type=(g:T.BufferGeometry,vertex:number)=>g.attributes.tenancy.getZ(vertex);

// Check every shared pane/reveal edge, including the seven lit windows in
// the separate MeshBasicMaterial. Count the exterior panes independently.
function geometry(nodes:T.Mesh[],street:boolean){
 const sides=new Map<string,T.Vector3[]>(),panes:{v:T.Vector3[];n:T.Vector3}[]=[];
 const tri=new T.Triangle(),normal=new T.Vector3(),v=new T.Vector3();
 for(const node of nodes){
  const g=node.geometry,idx=g.index!.array,pos=g.attributes.position;
  for(let i=0;i<idx.length;i+=3){
   tri.a.fromBufferAttribute(pos,idx[i]);tri.b.fromBufferAttribute(pos,idx[i+1]);tri.c.fromBufferAttribute(pos,idx[i+2]);
   assert.ok(tri.getArea()>1e-8);
   tri.getNormal(normal);
   for(let j=0;j<3;j++){
    assert.ok(v.fromBufferAttribute(g.attributes.normal,idx[i+j]).dot(normal)>-.001);
    assert.equal(type(g,idx[i]),type(g,idx[i+j]))
   }
   if(idx[i+1]!==idx[i]+1||idx[i+2]!==idx[i]+2||idx[i+3]!==idx[i]||idx[i+5]!==idx[i]+3)continue;
   const corners=[0,1,2,3].map(d=>new T.Vector3().fromBufferAttribute(pos,idx[i]+d));
   if(type(g,idx[i])===5){
    panes.push({v:corners,n:normal.clone()})
   }else if(type(g,idx[i])===0){
    for(let k=0;k<4;k++)sides.set(edge(corners[k],corners[(k+1)%4]),corners)
   }
  }
 }
 for(const {v,n} of panes){
  for(let i=0;i<4;i++){
   const points=sides.get(edge(v[i],v[(i+1)%4]));
   assert.ok(points,'pane must be bounded by four real masonry reveals');
   const depth=points.map(p=>p.clone().sub(v[i]).dot(n)).sort((a,b)=>a-b);
   assert.ok(Math.abs(depth[0])<1e-5&&Math.abs(depth[1])<1e-5);
   assert.ok(depth[2]>.14&&depth[2]<.22&&Math.abs(depth[3]-depth[2])<1e-5)
  }
 }
 if(!street){
  const local=nodes.map(o=>new T.Mesh(o.geometry,o.material));
  const ray=new T.Raycaster();
  for(const {v:[a,b,c]} of panes){
   const centre=a.clone().lerp(c,.5).add(new T.Vector3(.18,.1,1));
   ray.set(centre,new T.Vector3(0,0,-1));
   const hit=ray.intersectObjects(local,false)[0];
   assert.ok(hit&&hit.point.z<-.14);
   assert.equal(type((hit.object as T.Mesh).geometry,hit.face!.a),5);
   // Aim obliquely from just inside each opening: the return intercepts
   // the ray before the glass. A decal on an intact wall would fail.
   centre.x=b.x-.04;centre.z=-.002;
   ray.set(centre,new T.Vector3(.5,0,-1).normalize());
   const jamb=ray.intersectObjects(local,false)[0];
   assert.ok(jamb&&Math.abs(jamb.point.x-b.x)<1e-5&&jamb.face!.normal.x<-.99)
  }
 }
 return panes.length
}

for(const q of ['low','high'] as const)test('Housing finish '+q+': limits, recesses, light, rewind and removal',()=>{
 const street=createStreet(q),blocks=new Neighbours(q);
 const root=street.root;
 const court=root.getObjectByName('adjoining_houses') as T.Mesh;
 const nodes=[court,...blocks.root.children] as T.Mesh[];
 const before=nodes.map(o=>[o.geometry,o.material] as const);
 const safe:{o:T.Mesh;g:T.BufferGeometry;m:T.Material|T.Material[]}[]=[];
 root.traverse(o=>{if(o instanceof T.Mesh&&o!==court)safe.push({o,g:o.geometry,m:o.material})});
 const triangles=()=>nodes.reduce((n,o)=>n+o.geometry.index!.count/3*(o instanceof T.InstancedMesh?o.count:1),0);
 const total=triangles(),kit=createNeighbourFinish(root,blocks.root,q);
 try{
  // Charge every instance, even though only a subset is ever submitted.
  const budget=q==='high'?6000:2400;
  assert.ok(triangles()-total<=budget);
  // Even the maximum change in a comparison with two sun shadow passes.
  const delta=nodes.map((o,i)=>(o.geometry.index!.count-before[i][0].index!.count)/3);
  const extra=nodes.slice(1).reduce((n,o,i)=>n+(o as T.InstancedMesh).count*Math.max(0,delta[i+1]),0);
  assert.ok(2*(2*delta[0]+extra)<=budget);
  for(const [i,o] of nodes.entries()){
   const owner=o.name.startsWith('rooms_')?i-1:i;
   assert.ok(before[owner][0].boundingBox!.clone().expandByScalar(1e-5).containsBox(o.geometry.boundingBox!));
  }
  assert.equal(geometry([court],true),640);
  for(let j=0;j<3;j++)assert.equal(geometry(nodes.slice(1+j*2,3+j*2),false),[9,16,12][j]);
  assert.equal(blocks.root.children.length,6);
  assert.equal(new Set(nodes.map(o=>o.material)).size,3);
  assert.throws(()=>createNeighbourFinish(root,blocks.root,q));
  for(const {o,g,m} of safe){assert.equal(o.geometry,g);assert.equal(o.material,m)}
  const cam=new T.PerspectiveCamera(56,16/9,.116,238);
  const state=(t:number)=>{
   cam.position.set(t<40?-18.3:-44.1,t<40?34.17:41.23,t<40?6.33:20.6);
   cam.lookAt(-1,18,-22);cam.updateMatrixWorld(true);
   blocks.apply(streetAt({view:historyView(t)}),cam);
   const rooms=nodes[4].material as T.MeshBasicMaterial;
   assert.equal(rooms.color,(before[4][1] as T.MeshBasicMaterial).color);
   return {rooms:rooms.color.toArray(),visible:nodes.slice(1).map(o=>{
    const mesh=o as T.InstancedMesh;
    return Array.from(mesh.instanceMatrix.array.slice(0,mesh.count*16))
   })}
  };
  const morning=state(33.5),fire=state(120.8);
  assert.notDeepEqual(fire.rooms,morning.rooms);
  assert.deepEqual(state(33.5),morning);
  let releases=0;
  for(const res of new Set([...nodes.map(o=>o.geometry),...nodes.map(o=>o.material as T.Material)])){
   res.addEventListener('dispose',()=>releases++)
  }
  kit.dispose();kit.dispose();
  assert.equal(releases,10);
  nodes.forEach((o,i)=>{assert.equal(o.geometry,before[i][0]);assert.equal(o.material,before[i][1])})
 }finally{kit.dispose();blocks.dispose();street.dispose()}
})
