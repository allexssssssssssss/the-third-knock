import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import * as T from 'three';
import {EMPTY_VIEW,FPS,LAST_TICK} from '../../src/contracts';
import {Passages} from '../../src/finish/passages';
import {coordinates,portals} from '../../src/finish/survey';
import {gasTiles} from '../../src/finish/pitField';

test('287 UV islands stay disjoint on the 512 square with independent gutters',()=>{
 const pixels=new Uint8Array(512*512);
 let faces=0;
 for(const axes of gasTiles){
  if(!axes)continue;
  for(let i=0;i<12;i+=4)for(const k of [0,1]){
   const start:number=axes[i+k];
   if(!start)continue;
   const left:number=start%512,top:number=Math.floor(start/512),w:number=axes[i+2],h:number=axes[i+3];
   assert(left>1&&top>1&&left+w<511&&top+h<511&&w>=3&&h>=3);
   for(let y:number=top-1;y<=top+h;y++)for(let x:number=left-1;x<=left+w;x++){
    const id:number=y*512+x;
    assert.equal(pixels[id],0);pixels[id]=1
   }
   faces++
  }
 }
 assert.equal(faces,287)
});
for(const q of ['low','high'] as const){
 test(q+' | the two opposing pit flights reuse a single bake and retain the live clock',()=>{
  const s=new Passages(new T.Group(),q);
  const walls=s.root.getObjectByName('staircase_landings') as T.InstancedMesh<T.BoxGeometry,T.MeshBasicMaterial>;
  const mat=walls.material,profile=walls.geometry.getAttribute('stairData');
  const origins=walls.geometry.getAttribute('stairOrigin');
  const planes=[...'XYZ'].map(c=>walls.geometry.getAttribute('gasFace'+c));
  const shader={uniforms:{},vertexShader:T.ShaderLib.basic.vertexShader,fragmentShader:T.ShaderLib.basic.fragmentShader} as Parameters<typeof mat.onBeforeCompile>[0];
  mat.onBeforeCompile(shader,{} as T.WebGLRenderer);
  const atlas=shader.uniforms.stairAtlas.value as T.DataTexture;
  const signal=shader.uniforms.stairState.value as T.Vector4;
  const m=new T.Matrix4();
  const sum=()=>createHash('sha256').update(atlas.image.data as Uint8Array).digest('hex');
  let released=0;atlas.addEventListener('dispose',()=>released++);
  try{
   assert.equal(atlas.format,T.RGFormat);assert.equal(atlas.generateMipmaps,false);
   assert.equal(atlas.image.width,512);assert.equal(atlas.image.height,512);
   // C72. The solid door head now blocks light in the Cycles bake.
   // 1024 samples, 15f3237c3edb861c5183ce0785ad6307951dfd1ce19a785c2d5ab8cd5b6ae402.
   const digest=sum();assert.equal(digest,'ba78cae68c79c068386e7816bbdd59b682934fcb1dc45015ee2b240f76a71c61');
   const sides:Map<string,string>[]=[new Map(),new Map()];
   let runner=0;
   for(let i=0;i<walls.count;i++){
    const p=portals.find(g=>Math.hypot(g.x-origins.getX(i),g.z-origins.getZ(i))<1e-5)!;
    const d=planes.flatMap(a=>[a.getX(i),a.getY(i),a.getZ(i),a.getW(i)]);
    if(p.key!=='pit'){assert(d.every(v=>v===0));continue}
    if(!d.some(v=>v>0))continue;
    walls.getMatrixAt(i,m);
    const c=new T.Vector3().setFromMatrixPosition(m);
    const {u,v}=coordinates(p,c.x,c.z);
    sides[+(p.x>0)].set(d.join(','),[Math.abs(u),c.y,v,profile.getW(i)].map(n=>Math.round(1000*n)).join('/'));
    if(profile.getW(i)===5){
     const a=planes[1],address=a.getX(i)+512*Math.floor(a.getW(i)/2)+Math.floor(a.getZ(i)/2);
     const data=atlas.image.data as Uint8Array;
     assert(a.getX(i)>0&&data[2*address+1]>15);
     runner++
    }
   }
   assert.equal(runner,14);assert.ok(sides[0].size>50);assert.deepEqual(sides[0],sides[1]);
   s.apply(EMPTY_VIEW);assert.equal(signal.z,1);
   s.apply({...EMPTY_VIEW,era:'night',time:LAST_TICK/FPS,fall:{...EMPTY_VIEW.fall,hall:1}});
   assert.equal(signal.z,0);
   s.apply(EMPTY_VIEW);assert.equal(signal.z,1);assert.equal(sum(),digest)
  }finally{s.dispose()}
  assert.equal(released,1);mat.dispose();assert.equal(released,1)
 });
 test(q+' | turned handrails lie on the surveyed axes and leave the walking strip clear',()=>{
  const s=new Passages(new T.Group(),q);
  try{
   assert.equal(s.root.children.length,5);
   const mesh=s.root.getObjectByName('open_door_leaves') as T.Mesh;
   const g=mesh.geometry,pos=g.getAttribute('position'),tag=g.getAttribute('gripStation');
   const axes=new Set<string>();
   let count=0;
   for(let i=0;i<pos.count;i++){
    if(tag.getX(i)<0)continue;
    const p=portals.find(k=>{
     const {u,v}=coordinates(k,pos.getX(i),pos.getZ(i));
     return Math.abs(u)<k.w/2&&v>.93&&v<3.31
    });
    assert(p);
    const {u,v}=coordinates(p,pos.getX(i),pos.getZ(i));
    axes.add(p.id+Math.sign(u));
    const centre=p.floor+.976+p.rise*(v-1)/2.24;
    assert(Math.abs(pos.getY(i)-centre)<.034);
    assert(Math.abs(Math.abs(u)-(p.w*.5-.089))<.033);
    count++
   }
   assert.equal(axes.size,10);assert(count>=390)
  }finally{s.dispose()}
 })
}
