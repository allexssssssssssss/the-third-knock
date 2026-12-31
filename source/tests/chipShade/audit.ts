import assert from 'node:assert/strict';
import {Mesh,ShaderLib,RedFormat,UnsignedByteType,LinearFilter,Vector3,Matrix4,type DataTexture,type BufferGeometry,type MeshStandardMaterial} from 'three';
import {createAnnex} from '../../src/annex';
import {clean} from '../../src/annex/kit';
import {createFoyerRubble} from '../../src/foyerRubble';
import {createSlabSurface} from '../../src/slabSurface';
import {createFoyerChips,TRACE_SLAB_0,isInsideLandedSlab,LANDED_SLABS} from '../../src/foyerChips';
import {createChipShade} from '../../src/chipShade';
import {left,near,span,depth,bake} from '../../src/chipShade/mask';
import {simulate} from '../../src/sim';
import {galleryAt} from '../../src/sim/galleries';
import {NIGHT,LAST_TICK,type Quality} from '../../src/contracts';

function compile(m:MeshStandardMaterial){
 const {vertexShader,fragmentShader}=ShaderLib.standard;
 const shader={vertexShader,fragmentShader,uniforms:{}} as Parameters<typeof m.onBeforeCompile>[0];
 m.onBeforeCompile(shader,null!);
 return shader
}
function timeline(){
 return [NIGHT,{...NIGHT,work:'hire' as const,fabric:'treated' as const}].map((input,i)=>{
  const run=simulate(input);
  const c=(t:number)=>galleryAt(run,'foyer',t).collapse;
  assert.equal(run.estimate.cost,i?62:10);
  let first=-1;
  for(let t=0;t<=LAST_TICK;t++)if(c(t)>=.92){first=t;break}
  assert.equal(first<0,i===1);
  const ticks=first<0?[0,900,LAST_TICK,0]:[0,first-1,first,LAST_TICK,first-1,LAST_TICK];
  return {cost:run.estimate.cost,first,ticks,states:ticks.map(c)}
 })
}
const plans=timeline();
type Save=(g:BufferGeometry,map:DataTexture,q:Quality)=>void;
export function audit(q:Quality,save?:Save){
 const model=createAnnex('foyer',q),root=model.root;
 const breach=createFoyerRubble(root,q),surface=createSlabSurface(root),chips=createFoyerChips(root,q);
 const mesh=root.getObjectByName('rubble') as Mesh<BufferGeometry,MeshStandardMaterial>;
 const m=mesh.material,g=mesh.geometry,idx=g.index!;
 const original=m.onBeforeCompile,priorKey=m.customProgramCacheKey,base=m.customProgramCacheKey();
 const initial=compile(m);
 assert.ok(base.includes('annex_art_chips_foyer')&&base.includes('foyer-finish'));
 const objects=()=>{const ids:number[]=[];root.traverse(o=>{if(o instanceof Mesh)ids.push(o.id,o.geometry.id,o.material.id)});return ids};
 const before=objects();
 const install=()=>createChipShade(root,q);
 const start=performance.now(),handle=install(),firstMs=performance.now()-start;
 assert.ok(install()===handle);
 assert.deepEqual(objects(),before);
 const shader=compile(m),u=shader.uniforms;
 assert.equal(u.chipGround.value,0);
 assert.equal(u.slabHome.value,mesh.parent!.matrixWorld);
 for(const key of Object.keys(initial.uniforms))assert.equal(initial.uniforms[key]===u[key],true);
 assert.equal(m.customProgramCacheKey(),base+'/ttk/chip-shade-1');
 const fs=shader.fragmentShader,vs=shader.vertexShader;
 assert.equal(fs.split('texture2D(chipAtlas,').length,2);
 for(const s of ['float stains=grainA','float gilt=step','vec3 back=mix','air.x>=.92','vChipShade.z>.999'])assert.ok(fs.includes(s),s);
 assert.ok(vs.includes('inverse(slabHome)*modelMatrix')&&vs.includes('abs(normal.y)>.999')&&vs.includes('vSlab.x>.9999'));
 assert.ok(vs.indexOf('vSlab=vec3')<vs.indexOf('if(vSlab.x>.9999'));
 assert.ok(fs.indexOf('float chipContact')>fs.indexOf('#include <lights_fragment_end>'));
 const map=u.chipAtlas.value as DataTexture;
 const {data,width:w,height:h}=map.image;
 assert.ok(data instanceof Uint8Array);
 assert.equal(map.format,RedFormat);assert.equal(map.type,UnsignedByteType);
 assert.ok(!map.generateMipmaps&&!map.flipY&&map.minFilter===LinearFilter&&map.magFilter===LinearFilter);
 assert.equal(data.byteLength,w*h);assert.ok(w*h<=(q==='high'?256:128)*1024);
 const read=(x:number,z:number)=>data[Math.floor((z-near)*h/depth)*w+Math.floor((x-left)*w/span)];
 assert.equal(read(TRACE_SLAB_0[0],TRACE_SLAB_0[2]),0);
 assert.ok(read(-6.9,.68)>160);
 const states=[0,.919999999,.92,1,0,1,.91,.92,0,...plans.flatMap(p=>p.states)];
 for(const [i,collapse] of states.entries()){
  model.apply({...clean,collapse});
  breach.update(i%2===0,collapse,.8);
  handle.update(collapse>=.92);
  assert.equal(u.chipGround.value,Number(mesh.visible));
  assert.equal(u.chipGround.value,Number(collapse>=.92));
  assert.equal(u.chipAtlas.value===map,true)
 }
 model.apply({...clean,collapse:.92});
 handle.update(false);assert.equal(u.chipGround.value,0);
 handle.update(true);handle.apply(false);assert.equal(u.chipGround.value,0);
 handle.apply(true);assert.equal(u.chipGround.value,1);
 mesh.visible=false;handle.update(true);assert.equal(u.chipGround.value,0);
 mesh.visible=true;chips.apply(false);handle.update(true);assert.equal(u.chipGround.value,0);
 chips.apply(true);handle.update(true);assert.equal(u.chipGround.value,1);
 root.rotation.y=.72;root.position.set(13,1,-7);root.scale.setScalar(1.2);
 root.updateMatrixWorld(true);
 let receivers=0,error=0;
 for(const bay of LANDED_SLABS){
  const panel=root.getObjectByName('slab_'+bay.index) as Mesh;
  const local=new Matrix4().copy(u.slabHome.value).invert().multiply(panel.matrixWorld);
  const {position,normal}=panel.geometry.attributes;
  for(let i=0;i<position.count;i++){
   const p=new Vector3().fromBufferAttribute(position,i);
   if(Math.abs(p.y-6.077)>.0005||Math.abs(normal.getY(i))<=.999)continue;
   const predicted=new Vector3(.912*p.x+bay.ox,.127,.81*p.z+bay.oz);
   error=Math.max(error,p.applyMatrix4(local).distanceTo(predicted));receivers++
  }
 }
 assert.equal(receivers,128);assert.ok(error<1e-6);
 let inside=0,clear=0,shaded=0;
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const present=isInsideLandedSlab(left+(i+.5)*span/w,near+(j+.5)*depth/h);
  if(!present){assert.equal(data[j*w+i],0);continue}
  inside++;if(data[j*w+i])shaded++;else clear++
 }
 assert.ok(clear>inside*.4&&shaded>inside*.04);
 const pos=g.attributes.position;
 let samples=0,sum=0;
 for(let i=0;i<idx.count;i+=3){
  const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2);
  if(Math.max(...[a,b,c].map(k=>Math.abs(pos.getY(k)-.127)))>.00001)continue;
  const x=(pos.getX(a)+pos.getX(b)+pos.getX(c))/3,z=(pos.getZ(a)+pos.getZ(b)+pos.getZ(c))/3;
  if(!isInsideLandedSlab(x,z))continue;
  samples++;sum+=read(x,z)/255
 }
 assert.ok(samples>100&&sum/samples>.36,String(sum/samples));
 save?.(g,map,q);
 // Shuffle triangle order on a private copy.
 const clone=g.clone(),ids=clone.index!.array;
 for(let i=0,j=ids.length-3;i<j;i+=3,j-=3)
  for(let k=0;k<3;k++)[ids[i+k],ids[j+k]]=[ids[j+k],ids[i+k]];
 assert.ok(Buffer.from(bake(clone,q).data).equals(data));
 clone.translate(.15,0,0);
 assert.ok(!Buffer.from(bake(clone,q).data).equals(data));clone.dispose();
 let disposed=0;map.addEventListener('dispose',()=>disposed++);
 handle.dispose();handle.dispose();handle.update(true);
 assert.equal(disposed,1);assert.equal(u.chipGround.value,0);
 assert.ok(m.onBeforeCompile===original&&m.customProgramCacheKey===priorKey);
 assert.equal(compile(m).fragmentShader,initial.fragmentShader);
 const times:number[]=[];
 for(let i=0;i<9;i++){
  const t=performance.now(),next=install(),elapsed=performance.now()-t;
  if(i>=2)times.push(elapsed);
  next.dispose()
 }
 const last=install();assert.equal(compile(m).uniforms.chipGround.value,0);
 chips.dispose();assert.equal(m.onBeforeCompile===original,true);
 last.dispose();surface.dispose();breach.dispose();model.dispose();
 return {q,firstMs,times,medianMs:[...times].sort((a,b)=>a-b)[3],w,h,bytes:w*h,triangles:idx.count/3,
  samples,meanContact:sum/samples,inside,clear,shaded,receivers,error,states,plans,disposed}
}
