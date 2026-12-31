import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {BufferGeometry,Group,Mesh,Raycaster,Triangle,Vector3} from 'three';
import type {Quality} from '../../src/contracts';
import {createLoftCourses} from '../../src/loftCourses';
import {ATTIC_Z,buildAttic} from '../../src/protection/attic';
import {createProtectionMaterials,disposeProtectionMaterials} from '../../src/protection/materials';

function visible(group:Group){
 const meshes:Mesh[]=[];
 group.traverseVisible(o=>{if(o instanceof Mesh)meshes.push(o)});
 return meshes
}
function digest(g:BufferGeometry){
 const hash=createHash('sha256');
 for(const a of Object.values(g.attributes))hash.update(new Uint8Array(a.array.buffer));
 if(g.index)hash.update(new Uint8Array(g.index.array.buffer));
 return hash.digest('hex')
}
const near=(a:number,b:number)=>assert.ok(Math.abs(a-b)<.00001,a+' expected '+b);
function fixture(q:Quality){
 const m=createProtectionMaterials(q),a=buildAttic(m,q);
 a.apply(true,0,false);
 const source=visible(a.wallGroup),saved=source.map(o=>digest(o.geometry));
 const courses=createLoftCourses(a.wallGroup,q);
 a.group.add(courses.root);a.group.updateMatrixWorld(true);
 const working=courses.root.getObjectByName('courses_masonry');
 assert.ok(working instanceof Mesh);
 const g=working.geometry as BufferGeometry;
 function show(p:number){
  courses.apply(p);
  return visible(courses.root)
 }
 function done(){
  courses.dispose();
  for(const geo of a.geometries)geo.dispose();
  disposeProtectionMaterials(m)
 }
 return {a,m,source,saved,courses,show,g,done}
}

for(const q of ['low','high'] as const){
 test(q+' courses have continuous solid beds up to both shoulders, the arch and the ridge',()=>{
  const {source,show,g,done}=fixture(q);
  const ray=new Raycaster();
  function top(ms:Mesh[],x:number){
   ray.set(new Vector3(x,24,ATTIC_Z),new Vector3(0,-1,0));
   const hit=ray.intersectObjects(ms,false)[0];
   assert.ok(hit,'open top at '+x);
   return hit.point.y
  }
  function face(ms:Mesh[],side:number,x:number,y:number){
   ray.set(new Vector3(x,y,ATTIC_Z+side),new Vector3(0,0,-side));
   const hit=ray.intersectObjects(ms,false)[0];
   assert.ok(hit,'missing face at '+[x,y,side]);
   return hit
  }
  try{
   const caps=[-9.22,-8.48,-6.87,-4.49,-2.82,.035,2.84,4.49,7.01,8.49,9.2];
   const full=caps.map(x=>top(source,x));
   let previous=0;
   for(let step=1;step<28;step++){
    const ms=show(step/28);
    assert.equal(ms.length,step<9?1:2);
    assert.ok(g.drawRange.count>previous&&g.drawRange.count%36===0);
    previous=g.drawRange.count;
    const bed=16.72+step*.22;
    near(top(ms,.035),Math.min(bed,22.62));
    for(const [i,x] of caps.entries()){
     const y=top(ms,x);
     assert.ok(y<=full[i]+.00001&&y>=Math.min(bed,full[i])-.181,'height '+[x,step,y]);
     for(const side of [-1,1]){
      const front=face(ms,side,x,y-.025);
      assert.ok(Math.abs(front.point.z-ATTIC_Z)>=.1699)
     }
    }
    if(step<=11){
     const front=face(ms,1,.021,bed-.015);
     assert.ok(front.uv);near(front.uv.x,.021/2.2);near(front.uv.y,(bed-.015)/2.2)
    }
   }
   const partial=show(.4);
   near(top(partial,.035),19.14);
   for(const side of [-1,1]){
    for(let i=0;i<=160;i++){
     const angle=.002+i/160*(Math.PI-.004),x=3.05*Math.cos(angle),y=16.71+1.39*Math.sin(angle);
     const hit=face(partial,side,x,y),original=face(source,side,x,y);
     near(hit.point.z,original.point.z);
     assert.ok(hit.uv&&original.uv);
     near(hit.uv.x,original.uv.x);near(hit.uv.y,original.uv.y)
    }
    for(const x of [-7.6,-2.4,0,2.4,7.6])near((face(partial,side,x,18.42).point.z-ATTIC_Z)*side,.315)
   }
   near(top(show(.85),.035),21.78);near(top(show(1),.035),22.81)
  }finally{done()}
 });

 test(q+' all stones are closed solids, dressed elements retain their original triangles and UVs',()=>{
  const {a,g,show,done}=fixture(q);
  try{
   const idx=g.index,p=g.getAttribute('position'),normal=g.getAttribute('normal'),uv=g.getAttribute('uv');
   assert.ok(idx);
   const pos=(i:number)=>new Vector3().fromBufferAttribute(p,idx.getX(i));
   const tri=new Triangle(),n=new Vector3();
   const src=a.survivingWall.geometry;
   // Check the full 36-index records, regardless of their new installation order.
   function identity(geo:BufferGeometry,i:number){
    const result:number[]=[];
    for(let k=i;k<i+36;k++){
     const j=geo.index?geo.index.getX(k):k;
     for(const key of ['position','normal','color','uv']){
      const attr=geo.getAttribute(key);
      for(let c=0;c<attr.itemSize;c++)result.push(attr.getComponent(j,c))
     }
    }
    return result.join(',')
   }
   const pieces=new Map<string,number>();
   const counts=Array.from({length:28},(_,s)=>{show(s/28);return g.drawRange.count});
   for(let i=0;i<counts[27];i+=36){
    const edges=new Set<string>();
    for(let j=i;j<i+36;j+=3){
     tri.set(pos(j),pos(j+1),pos(j+2)).getNormal(n);
     assert.ok(tri.getArea()>1e-9);
     for(let c=0;c<3;c++){
      const v=idx.getX(j+c),a=pos(j+c),b=pos(j+(c+1)%3);
      assert.ok(n.dot(new Vector3().fromBufferAttribute(normal,v))>.9999);
      const ab=a.toArray()+'>'+b.toArray(),ba=b.toArray()+'>'+a.toArray();
      if(!edges.delete(ba))edges.add(ab)
     }
    }
    assert.equal(edges.size,0,'unsealed stone '+i);
    const v=idx.getX(i);
    if(uv.getY(v)<.1&&uv.getY(v)>0){
     pieces.set(identity(g,i),counts.findIndex(count=>count>i))
    }else{
     for(let j=i;j<i+36;j++){
      const v=idx.getX(j),x=p.getX(v),y=p.getY(v),z=p.getZ(v);
      near(uv.getX(v),(normal.getX(v)?z:x)/2.2);
      near(uv.getY(v),(normal.getY(v)?z:y)/2.2)
     }
    }
   }
   const wedges=q==='high'?25:17;
   let last=0;
   for(let i=0;i<wedges;i++){
    const start=36*(10+2*i),grout=pieces.get(identity(src,start)),stone=pieces.get(identity(src,start+36));
    assert.ok(stone&&grout===stone);
    if(i<=wedges/2)assert.ok(stone>=last,'unseated wedge');
    else assert.ok(stone<=last,'unseated wedge');
    last=stone
   }
   for(let i=0;i<18;i++)assert.equal(pieces.get(identity(src,(10+2*wedges+i)*36)),9)
  }finally{done()}
 });

 test(q+' the source wall owns its materials and final geometry before and after rewind and disposal',()=>{
  const {a,m,source,saved,courses,show,g,done}=fixture(q);
  let shared=0,owned=0;
  for(const obj of [...source.map(o=>o.geometry),m.masonry,m.iron])obj.addEventListener('dispose',()=>shared++);
  g.addEventListener('dispose',()=>owned++);
  try{
   assert.equal(visible(courses.root).length,0);
   for(const p of [0,-1,NaN,1/28-1e-8])assert.equal(show(p).length,0);
   const order=show(.4),initial=g.drawRange.count,hash=digest(g);
   assert.equal(show(.85).length,2);
   const full=show(1);
   assert.equal(full.length,3);
   for(const [i,o] of full.entries()){
    assert.notEqual(o,source[i]);
    assert.equal(o.geometry,source[i].geometry);assert.equal(o.material,source[i].material);
    assert.equal(o.castShadow,source[i].castShadow);assert.equal(o.receiveShadow,source[i].receiveShadow);
    assert.deepEqual(o.matrixWorld.elements,source[i].matrixWorld.elements)
   }
   show(0);
   const back=show(.4);assert.equal(back.length,order.length);
   for(const [i,o] of order.entries())assert.equal(o,back[i]);
   assert.equal(g.drawRange.count,initial);assert.equal(digest(g),hash);
   assert.equal(show(1.1).length,3);
   courses.dispose();courses.dispose();courses.apply(.4);
   assert.equal(courses.root.parent,null);assert.equal(visible(courses.root).length,0);
   assert.equal(shared,0);assert.equal(owned,1);
   assert.deepEqual(source.map(o=>digest(o.geometry)),saved);
   assert.ok(source.every(o=>o.parent===a.wallGroup&&o.visible&&o.geometry.drawRange.count===Infinity))
  }finally{done()}
 })
}
