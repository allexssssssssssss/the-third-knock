import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Mesh,Group,BufferGeometry,Vector3 as V,Box3,Raycaster,ShaderLib,MeshStandardMaterial} from 'three';
import {createBoxPassage} from '../../src/boxpassage';
import {SCONCE_POSITIONS_Z as centres} from '../../src/boxpassage/collision';
import {createPassageFilm} from '../../src/passageFilm';
import {createSconceChasing} from '../../src/sconceChasing';
import {eyes,sweep} from './sweep';

function hash(g:BufferGeometry){
 const h=createHash('sha256').update(JSON.stringify(g.userData));
 for(const a of Object.values(g.attributes))h.update(a.array);
 if(g.index)h.update(g.index.array);
 return h.digest('hex')
}
function verify(old:BufferGeometry,g:BufferGeometry,glass:boolean,boxes:Box3[]){
 const {spans,evidence,basis}=g.userData.sconceChasing;
 assert(evidence==='invented'&&basis);
 assert.deepEqual(spans.map((s:{z:number})=>s.z),centres);
 const src=old.attributes.position;
 // The mask's two fasteners now overlap the relief footprint. Verify them
 // as original geometry even where the old spatial filter would skip them.
 const [from,to]=glass?[0,0]:old.userData.sconceRange;
 if(!glass){
  assert(from>0&&from<to&&to<=src.count);
  assert([624,368].includes((to-from)/(3*centres.length)))
 }
 let kept=0;
 for(let i=0;i<src.count;i++){
  if(i>=from&&i<to){
   assert(src.getX(i)>11.81&&src.getY(i)>4.69&&src.getY(i)<5&&centres.some(z=>Math.abs(z-src.getZ(i))<.195));
   continue
  }
  for(const [name,a] of Object.entries(old.attributes)){
   const b=g.attributes[name];
   for(let j=0;j<a.itemSize;j++)assert(Object.is(a.array[i*a.itemSize+j],b.array[kept*a.itemSize+j]))
  }
  kept++
 }
 assert.equal(spans[0].start,kept);
 const seen=new Set<string>(),v=new V();
 for(const a of Object.values(g.attributes))assert(a.array.every(Number.isFinite));
 for(const [index,{z,start,count}] of spans.entries()){
  for(let i=start;i<start+count;i+=3){
   const tri=[];
   for(let k=i;k<i+3;k++){
    assert(Math.abs(v.fromBufferAttribute(g.attributes.normal,k).length()-1)<1e-5);
    v.fromBufferAttribute(g.attributes.position,k);
    assert(v.x>=11.82&&v.x<=12.080001&&Math.abs(v.z-z)<.195&&v.y>=4.70&&v.y<5.064);
    boxes[index].expandByPoint(v);tri.push(v.toArray().join(','))
   }
   const key=tri.sort().join('/');
   assert(!seen.has(key));seen.add(key)
  }
 }
 return {before:src.count/3,retained:kept/3,after:g.attributes.position.count/3,added:(g.attributes.position.count-src.count)/3}
}
function seats(stock:BufferGeometry,metal:Mesh,glass:Mesh,boxes:Box3[],n:number){
 const p=stock.attributes.position,v=new V();
 let maxGap=0,contacts=0;
 for(const [i,z] of centres.entries())for(const s of [-1,1]){
  const axis=z+s*.135;
  const rings=[new Set<string>(),new Set<string>()];
  for(let k=0;k<p.count;k++){
   v.fromBufferAttribute(p,k);
   if(Math.abs(v.z-axis)>.05)continue;
   boxes[i].expandByPoint(v);
   const top=v.y>5.06;
   if(!top&&v.y>4.926)continue;
   const m=top?glass:metal,span=m.geometry.userData.sconceChasing.spans[i];
   const key=v.toArray().join(',');
   if(rings[+top].has(key))continue;
   rings[+top].add(key);
   let gap=Infinity;
   const u=new V();
   for(let j=span.start;j<span.start+span.count;j++)
    gap=Math.min(gap,u.fromBufferAttribute(m.geometry.attributes.position,j).distanceTo(v));
   maxGap=Math.max(maxGap,gap);contacts++
  }
  for(const ring of rings)assert.equal(ring.size,n);
  for(let j=0;j<9;j++){
   const r=j===8?0:.038,t=j*Math.PI/4;
   const ray=new Raycaster(new V(11.88+r*Math.cos(t),5.1,axis+r*Math.sin(t)),new V(0,-1,0),0,.045);
   assert.equal(ray.intersectObjects([metal,glass]).length,0)
  }
 }
 assert(maxGap<.000002,String(maxGap));
 return {contacts,maxGap,clearMouthRays:90}
}
function uniforms(m:Mesh){
 const mat=m.material as MeshStandardMaterial;
 const shader={...ShaderLib.standard,uniforms:{...ShaderLib.standard.uniforms}};
 mat.onBeforeCompile(shader as never,null as never);
 return shader.uniforms
}
export function audit(q:'high'|'low',draw?:(root:Group,b:boolean)=>void){
 const model=createBoxPassage(q),root=model.root,film=createPassageFilm(root,q);
 const find=(name:string)=>root.getObjectByName('passage_'+name) as Mesh<BufferGeometry,MeshStandardMaterial>;
 const metal=find('brass_and_mark'),glass=find('sconce_globes'),wall=find('plaster_shell');
 const flame=find('sconce_flames'),halo=find('sconce_halos');
 const a=metal.geometry,b=glass.geometry;
 const nodes:(typeof metal)[]=[];root.traverse(o=>{if(o instanceof Mesh){assert(!Array.isArray(o.material));nodes.push(o)}});
 const original=nodes.map(m=>({m,g:m.geometry,h:hash(m.geometry),mat:m.material,hook:m.material.onBeforeCompile,data:JSON.stringify(m.userData)}));
 const strip=Float32Array.from({length:12},(_,i)=>i/12);
 function state(){
  return [0,1].flatMap(age=>[0,1].map(lamps=>{
   model.apply({age,lamps,door:0,smoke:.2,soot:.7,sootStrip:strip});film.wipe(.32,.81);
   for(const m of [metal,wall])assert.deepEqual(uniforms(m).uSootStrip.value,strip);
   assert.deepEqual(uniforms(wall).uPassageWipe.value.toArray(),[.32,.81]);
   assert.equal(flame.visible,!!lamps);
   return [glass.material.emissive.getHex(),glass.material.emissiveIntensity,flame.material.color.getHex(),halo.visible,halo.material.opacity]
  }))
 }
 const baseline=state();root.updateMatrixWorld(true);draw?.(root,false);
 const sw=createSconceChasing(root,q);
 const c=metal.geometry,d=glass.geometry;
 assert(c!==a&&d!==b);assert.deepEqual(state(),baseline);
 const boxes=centres.map(()=>new Box3());
 const brass=verify(a,c,false,boxes),tulips=verify(b,d,true,boxes);
 const delta=brass.added+tulips.added;assert(delta<=(q==='high'?10000:3600));
 const fit=seats(b,metal,glass,boxes,q==='high'?16:10);
 const opaque=nodes.filter(o=>!o.material.transparent||o===glass);
 const views=eyes.map((eye,i)=>{
  const z=i?8.45:5.25;
  function ray(x:number,y:number,u:number){
   const hit=new Raycaster(eye,new V(x,y,u).sub(eye).normalize()).intersectObjects(opaque)[0];
   assert(hit);return hit
  }
  const checks=[[12.045,4.84,z],[12.057,4.939,z],[12.057,4.741,z],
    ...[-1,1].flatMap(s=>[[11.88,4.91,z+.135*s],[11.88,5,z+.135*s],[11.88,5.062,z+.135*s]])];
  // Aim at the front edge, not through the near wall towards the axis.
  for(const k of [5,8]){
   const target=new V(...checks[k]),dir=eye.clone().sub(target);dir.y=0;
   const near=target.addScaledVector(dir.normalize(),q==='high'?.0456:.044);
   checks[k]=near.toArray()
  }
  const details=checks.map(([x,y,u])=>{
   const h=ray(x,y,u);
   return {name:h.object.name,point:h.point.toArray(),rim:h.object===glass&&h.faceIndex!*3>=b.attributes.position.count}
  });
  assert(details[5].rim&&details[8].rim,JSON.stringify(details));
  assert(details.every((o,k)=>o.name===((k<3||k===3||k===6)?metal:glass).name),JSON.stringify(details));
  for(const offset of [-.112,0,.112])assert(ray(12.08,5.68,(i?9.25:5.25)+offset).object===wall);
  return {eye:eye.toArray(),z,details,clearWipeRays:3}
 });
 const clearance=sweep(q,boxes);draw?.(root,true);
 sw.apply(false);assert(metal.geometry===a&&glass.geometry===b);
 assert.equal(createSconceChasing(root,q),sw);
 for(let i=0;i<4;i++){sw.apply(false);sw.apply(true)}
 assert(metal.geometry===c&&glass.geometry===d);
 let count=0;root.traverse(o=>{if(o instanceof Mesh)count++});assert.equal(count,nodes.length);
 let disposed=0;
 for(const g of [c,d])g.addEventListener('dispose',()=>disposed++);
 sw.dispose();sw.dispose();sw.apply(true);assert.equal(disposed,2);
 for(const {m,g,h,mat,hook,data} of original){
  assert(m.geometry===g&&m.material===mat&&mat.onBeforeCompile===hook);
  assert.equal(hash(g),h);assert.equal(JSON.stringify(m.userData),data)
 }
 const ext=createSconceChasing(root,q);glass.geometry.dispose();ext.dispose();
 assert(metal.geometry===a&&glass.geometry===b);
 const last=createSconceChasing(root,q);film.dispose();model.dispose();last.dispose();
 assert(metal.geometry===a&&glass.geometry===b);
 return {q,brass,tulips,delta,meshes:count,boxes,fit,views,clearance,lightAB:baseline,originals:original.map(o=>[o.m.name,o.h])}
}
