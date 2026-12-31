import assert from 'node:assert/strict';
import {test} from 'node:test';
import {statSync} from 'node:fs';
import * as T from 'three';
import {createAnnex,type AnnexState} from '../../src/annex';
import {clean} from '../../src/annex/kit';

type Study=T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
const x=-7.8,z=-1.99,seat=Math.fround(1.462);
const point=(attr:T.BufferAttribute|T.InterleavedBufferAttribute,i:number)=>new T.Vector3().fromBufferAttribute(attr,i);

function closed(g:T.BufferGeometry){
  const xyz=g.getAttribute('position'),normal=g.getAttribute('normal'),rgb=g.getAttribute('color');
  const ids=g.index!.array,n=xyz.count,edges=new Set<number>(),parent=Array.from({length:n},(_,i)=>i);
  const root=(i:number)=>{while(i!==parent[i])i=parent[i]=parent[parent[i]];return i};
  const positions=new Set<string>(),centre=new T.Vector3(x,1.78,z);
  let volume=0,lo=10,hi=0;
  assert.ok(ids instanceof Uint16Array&&ids.length/3<=14500);
  for(let i=0;i<n;i++){
    const p=point(xyz,i);
    assert.ok(p.y>=seat);
    assert.ok(Math.abs(point(normal,i).length()-1)<.00001);
    positions.add(p.toArray().join(','));
    lo=Math.min(lo,rgb.getX(i));hi=Math.max(hi,rgb.getX(i));
  }
  assert.equal(positions.size,n);
  assert.ok(lo>0&&hi-lo>.23,'the plaster still carries occlusion');
  for(let i=0;i<ids.length;i+=3){
    const a=ids[i],b=ids[i+1],c=ids[i+2],p=point(xyz,a);
    const face=point(xyz,b).sub(p).cross(point(xyz,c).sub(p));
    assert.ok(face.lengthSq()>1e-18);
    volume+=face.dot(p.sub(centre))/6;
    const smooth=point(normal,a).add(point(normal,b)).add(point(normal,c));
    assert.ok(face.dot(smooth)>0,'inverted surface normal at '+i/3);
    for(let j=0;j<3;j++){
      const u=ids[i+j],v=ids[i+(j+1)%3],edge=u*n+v;
      assert.ok(u<n&&v<n&&!edges.has(edge));
      edges.add(edge);parent[root(u)]=root(v);
    }
  }
  for(const e of edges)assert.ok(edges.has(e%n*n+Math.floor(e/n)),'open half-edge');
  assert.equal(new Set(parent.map(i=>root(i))).size,1,'detached fragments');
  assert.equal(n-edges.size/2+ids.length/3,2,'unwanted holes');
  assert.ok(volume>.045&&volume<.09,'closed material volume');
}

function support(item:Study,pedestal:Study,high:boolean){
  const xyz=pedestal.geometry.getAttribute('position');
  const contact=new Map<string,T.Vector3>();
  for(let i=0;i<xyz.count;i++){
    const v=point(xyz,i);
    if(v.y===seat&&Math.abs(Math.hypot(v.x-x,v.z-z)-.16)<1e-5)contact.set(v.toArray().join(','),v);
  }
  assert.equal(contact.size,high?32:16);
  const ray=new T.Raycaster();
  for(const v of contact.values()){
    // The existing moulding is a hollow turned profile. Its whole lip
    // must meet the underside, even on the side hidden from the walk.
    ray.set(v.clone().setY(seat-.018),new T.Vector3(0,1,0));
    const hit=ray.intersectObject(item,false)[0];
    assert.ok(hit&&Math.abs(hit.point.y-v.y)<1e-6);
  }
  const normal=new T.Vector3(Math.sin(-.544),0,Math.cos(-.544));
  const offset=new T.Vector3(normal.z,0,-normal.x);
  for(const h of [.088,.147,.221])for(const side of [-.152,-.084,0,.084,.152]){
    const centre=new T.Vector3(x,seat+h,z).addScaledVector(offset,side);
    const depths=[1,-1].map(sign=>{
      ray.set(centre.clone().addScaledVector(normal,sign*.8),normal.clone().multiplyScalar(-sign));
      const hit=ray.intersectObject(item,false)[0];
      assert.ok(hit);
      return .8-hit.distance;
    });
    assert.ok(depths[1]>.07&&depths[0]+depths[1]>.16,'missing rear or chest');
  }
}

for(const q of ['high','low'] as const)test(q+' / closed music study, support, soot, disappearance and rewind',()=>{
  const room=createAnnex('foyer',q);
  const mesh=(name:string)=>room.root.getObjectByName(name) as Study;
  const left=mesh('study_-7.8'),right=mesh('study_7.8'),g=left.geometry;
  let freed=0;
  g.addEventListener('dispose',()=>{freed++});
  try{
    assert.equal(left.material,right.material);
    assert.equal(left.material.map,null);
    assert.equal(left.material.side,T.FrontSide);
    assert.equal(left.userData.evidence,'invented');
    closed(g);
    support(left,mesh('joinery'),q==='high');
    const original=left.matrixWorld.clone(),data=g.getAttribute('position').array.slice();
    const fire:AnnexState={...clean,time:127.95,heat:.73,soot:.68,glow:.59,smoke:.8,collapse:.45};
    for(const pose of [clean,fire,{...fire,collapse:1},fire,clean]){
      room.apply(pose);
      assert.equal(left.visible,pose.collapse<.74);
      assert.equal(left.visible,right.visible);
      assert.equal(left.geometry,g);
      assert.ok(left.matrixWorld.equals(original));
      assert.deepEqual(g.getAttribute('position').array,data);
    }
  }finally{room.dispose();room.dispose()}
  assert.equal(freed,1);
});

test('local packed geometry and decoder stay under the source budget',()=>{
  const bytes=['music','musicData'].reduce((n,name)=>n+statSync(new URL('../../src/annex/'+name+'.ts',import.meta.url)).size,0);
  assert.ok(bytes<=150000);
});
