import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createPassageAftermath} from '../../src/passageAftermath';
import {createBoxPassage,FLOOR_Y,EYE_Y} from '../../src/boxpassage';
import {createPassageFilm} from '../../src/passageFilm';

type Mesh=T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const point=(o:Mesh,i:number,p=v())=>p.fromBufferAttribute(o.geometry.attributes.position,i).applyMatrix4(o.matrixWorld);

function triangles(o:Mesh,inspect:(a:T.Vector3,b:T.Vector3,c:T.Vector3,i:number,j:number,k:number)=>void){
  const g=o.geometry,index=g.index,a=v(),b=v(),c=v();
  for(let n=0;n<(index??g.attributes.position).count;n+=3){
    const i=index?index.getX(n):n,j=index?index.getX(n+1):n+1,k=index?index.getX(n+2):n+2;
    inspect(point(o,i,a),point(o,j,b),point(o,k,c),i,j,k);
  }
}

// Join coincident split-normal vertices too. Every island (including
// each individual curled strip) must have two distinct floor contacts.
function support(o:Mesh,below:(p:T.Vector3)=>number){
  const count=o.geometry.attributes.position.count,sets=Array.from({length:count},(_,i)=>i);
  const first=new Map<string,number>(),touch:number[]=[];
  function find(i:number){while(sets[i]!==i)i=sets[i]=sets[sets[i]];return i}
  for(let i=0;i<count;i++){
    const p=point(o,i),key=p.toArray().join('/'),prev=first.get(key);
    if(prev!==undefined){sets[i]=prev;continue}
    first.set(key,i);
    const gap=p.y-below(p);
    assert.ok(gap>=-1e-6);
    if(gap<1e-6)touch.push(i);
  }
  triangles(o,(_a,_b,_c,i,j,k)=>{sets[find(i)]=find(j);sets[find(k)]=find(j)});
  const contacts=new Map<number,number>();
  for(const id of touch){
    const k=find(id);
    contacts.set(k,(contacts.get(k)??0)+1);
  }
  const groups=new Set(sets.map(find));
  for(const id of groups)assert.ok((contacts.get(id)??0)>=2,o.name+' island '+id+' above floor');
  return groups.size;
}

for(const q of ['low','high'] as const)test('C68 | supported fragments, actual runner, door envelope, rewind | '+q,t=>{
  const corridor=createBoxPassage(q),film=createPassageFilm(corridor.root,q);
  const set=createPassageAftermath(q),holder=new T.Group(),root=set.root;
  const fixed=corridor.root.getObjectByName('corridor_static')!;
  const oak=fixed.getObjectByName('passage_oak_floor')!,carpet=fixed.getObjectByName('passage_woven_runner')!;
  const door=corridor.root.getObjectByName('hero_door_pivot')!;
  const ray=new T.Raycaster(v(),v(0,-1,0),0,.32);
  const below=(p:T.Vector3)=>{
    ray.ray.origin.set(p.x,FLOOR_Y+.28,p.z);
    const hit=ray.intersectObjects([oak,carpet],false)[0];
    assert.ok(hit,'no passage floor below '+p.toArray());
    return hit.point.y;
  };
  const strip=new Float32Array(12).fill(.37);
  function pose(u:number){
    corridor.apply({door:u,soot:.4,lamps:0,age:1,smoke:0,sootStrip:strip});
    film.apply(true);film.wipe(.75,.35);
    holder.updateMatrixWorld(true);
  }
  holder.add(corridor.root,root);
  try{
    assert.ok(!root.visible);
    set.apply(1);pose(0);
    const parts=root.children as Mesh[];
    const [wash,solid,loose]=parts;
    assert.equal(parts.length,3);
    assert.ok(parts.every(o=>o.isMesh&&o.material.emissive.getHex()===0));
    assert.ok(loose.material.forceSinglePass);
    assert.ok(wash.material.map?.isTexture&&!wash.material.depthWrite&&wash.material.polygonOffset);
    const map=wash.material.map as T.DataTexture;
    assert.ok(map.generateMipmaps);

    // The whole moving leaf, including knobs, in every orientation.
    // The radius is measured from the actual hinge. It protects angles
    // between the sampled poses as well as the endpoints.
    let radius=0,minY=Infinity;
    for(let i=0;i<=20;i++){
      pose(i/20);
      for(const child of door.children)if(child instanceof T.Mesh){
        for(let k=0;k<child.geometry.attributes.position.count;k++){
          const p=point(child as Mesh,k);
          radius=Math.max(radius,Math.hypot(p.x-door.position.x,p.z-door.position.z));
          minY=Math.min(minY,p.y);
        }
      }
    }
    assert.ok(radius>.85&&minY>FLOOR_Y+.009);
    const bounds=new T.Box3().setFromObject(root),box=new T.Box3();
    let nearest=Infinity;
    fixed.traverse(o=>{
      if(!(o instanceof T.Mesh)||o===oak||o===carpet)return;
      triangles(o as Mesh,(a,b,c)=>{
        box.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(c);
        const clearance=Math.max(box.min.x-bounds.max.x,bounds.min.x-box.max.x,
          box.min.y-bounds.max.y,bounds.min.y-box.max.y,box.min.z-bounds.max.z,bounds.min.z-box.max.z);
        nearest=Math.min(nearest,clearance);
        assert.ok(clearance>.008,o.name);
      });
    });
    assert.ok(Number.isFinite(nearest));
    let count=0,doorGap=Infinity,minDot=1;
    const levels=new Set<number>(),face=v(),u=v(),w=v(),normal=v();
    for(const o of parts){
      const n=o.geometry.attributes.normal;
      triangles(o,(a,b,c,i,j,k)=>{
        count++;
        box.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(c);
        const gap=Math.hypot(Math.max(0,box.min.x-door.position.x),
          Math.max(0,door.position.z-box.max.z,box.min.z-door.position.z))-radius;
        doorGap=Math.min(doorGap,gap);
        if(o!==wash)assert.ok(box.max.x<10.05||box.min.x>11.52);
        else{
          const p=v().add(a).add(b).add(c).divideScalar(3);
          const y=below(p);
          levels.add(Math.round((y-FLOOR_Y)*1e5));
          assert.ok(p.y-y>.00015&&p.y-y<.00021);
        }
        face.crossVectors(u.subVectors(b,a),w.subVectors(c,a));
        assert.ok(face.length()>1e-8);
        face.normalize();
        normal.fromBufferAttribute(n,i).add(u.fromBufferAttribute(n,j)).add(w.fromBufferAttribute(n,k));
        minDot=Math.min(minDot,normal.dot(face)/3);
      });
    }
    assert.deepEqual([...levels].sort((a,b)=>a-b),[0,500,600,645]);
    assert.ok(minDot>.05&&count<=(q==='high'?9000:5000));
    assert.ok(doorGap>.11);
    const fragments=support(solid,below),curls=support(loose,below);
    assert.ok(fragments>90&&curls>=8);


    // A line of sight from the walk towards the ruined far panel and
    // the paper by the return, independent of production camera timing.
    const lens=new T.PerspectiveCamera(55,16/9,.028,85),screen:number[][]=[];
    for(const [x,z,eyeZ] of [[9.72,3.85,8.34],[9.90,7.92,12.4],[11.69,10.68,14.62]]){
      ray.ray.origin.set(x,FLOOR_Y+.25,z);
      const pick=ray.intersectObjects([solid,loose],false)[0];
      assert.ok(pick);
      const eye=v(10.60,EYE_Y,eyeZ);
      const sight=new T.Raycaster(eye,pick.point.clone().sub(eye).normalize(),.028,eye.distanceTo(pick.point));
      assert.equal(sight.intersectObject(corridor.root,true).length,0);
      lens.position.copy(eye);lens.lookAt(10.60,4.62,5.25);lens.updateMatrixWorld();
      const p=pick.point.clone().project(lens);
      assert.ok(Math.abs(p.x)<.9&&Math.abs(p.y)<.9&&Math.abs(p.z)<1);
      screen.push([Math.round((1+p.x)*640),Math.round((1-p.y)*360)]);
    }
    t.diagnostic(JSON.stringify({q,count,fragments,curls,doorGap,nearest,minDot,map:map.image.data.byteLength,screen}));

    const version=map.version,buffers=parts.map(o=>o.geometry.attributes.position.array.slice());
    for(const amount of [0,.42,1,0,.42,-1,2,NaN,1]){
      const value=Number.isFinite(amount)?Math.max(0,Math.min(amount,1)):0;
      set.apply(amount);pose(1-value);
      assert.equal(root.visible,value>0);
      for(let i=0;i<parts.length;i++){
        assert.equal(parts[i].material.opacity,value);
        assert.deepEqual(parts[i].geometry.attributes.position.array,buffers[i]);
        assert.ok(parts[i].matrixWorld.equals(new T.Matrix4()));
      }
    }
    assert.equal(map.version,version);
    const repeat=createPassageAftermath(q);
    try{
      const copies=repeat.root.children as Mesh[];
      for(let i=0;i<parts.length;i++){
        const a=parts[i].geometry,b=copies[i].geometry;
        for(const key of Object.keys(a.attributes))assert.deepEqual(b.attributes[key].array,a.attributes[key].array);
        assert.deepEqual(a.index!.array,b.index!.array);
      }
      assert.deepEqual((copies[0].material.map as T.DataTexture).image.data,map.image.data);
    }finally{repeat.dispose()}
    let events=0;
    for(const m of parts){
      m.material.addEventListener('dispose',()=>events++);
      m.geometry.addEventListener('dispose',()=>events++);
    }
    map.addEventListener('dispose',()=>events++);
    set.dispose();set.dispose();set.apply(1);
    assert.equal(events,7);assert.equal(root.visible,false);
    assert.equal(root.parent,null);assert.equal(root.children.length,0);
    assert.equal(corridor.root.parent,holder);
  }finally{
    set.dispose();film.dispose();corridor.dispose();
  }
});
