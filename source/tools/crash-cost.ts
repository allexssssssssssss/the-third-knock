// Deterministic CPU-only replay. No draw, browser, global build or installation.
// node --expose-gc --import tsx tools/crash-cost.ts --before (original code)
// node --expose-gc --import tsx tools/crash-cost.ts --after
import * as T from 'three';
import assert from 'node:assert/strict';
import {createHash,type Hash} from 'node:crypto';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {NIGHT,SITE,type View,type Run,type Quality} from '../src/contracts';
import {simulate} from '../src/sim';
import {createTheatre} from '../src/theatre';
import {historyView} from '../src/director/score';
import {viewFor} from '../src/app/experiment';
import {releaseTimes} from '../src/director/fracture';
import {LampWreck,CrownPose} from '../src/director/lampWreck';
import {debrisSupportHeight,GRAVITY_MPS2 as gravity} from '../src/kinetics';
import {Cascade} from '../src/director/cascade';

const out='evidence/codex/c35-motion/';
type Pass={v:View,impact:number|null,story:boolean,h:number};
type Shot=Pass[];
const range=(n:number,shot:(i:number)=>Shot)=>Array.from({length:n},(_,i)=>shot(i));
const fixed=(t:number,run:Run,h=720):Pass=>{
 const v=viewFor(run,t);
 return {v,impact:releaseTimes(v,run,run.at(t)).lamp,story:false,h}
};
const history=(t:number,h=720):Pass=>{
 const v=historyView(t);
 if(t<4.8)v.fall.lamp*=.912; // Stage's frozen preview, above the benches.
 return {v,impact:null,story:true,h}
};
function script(){
 const base=simulate(NIGHT),other=simulate({...NIGHT,store:'depot'}),early=simulate({...NIGHT,care:'neglect',portalWidth:12});
 const A=(t:number,h?:number)=>fixed(t,base,h),B=(t:number,h?:number)=>fixed(t,other,h),C=(t:number)=>fixed(t,early);
 return {
  freeFall:range(30,i=>[A(1588+i)]),
  impact:range(30,i=>[A(1618+i)]),
  chronicle:range(30,i=>[history(125.7+(i+1)/60)]),
  splitImpact:range(30,i=>[A(1618+i),B(1618+i)]),
  splitBoth:range(30,i=>[A(1618+i),C(1618+i)]),
  settled:range(30,i=>[A(1740+i)]),
  splitSettled:range(30,i=>[A(1740+i),B(1740+i)]),
  splitPaused:range(30,i=>[A(1626,600+(i%2)*120),B(1626)]),
  restart:[
   [A(1800)],[A(0)],[B(1800),A(1800)],[A(1626),B(1626)],[A(1626)],[A(1617)],[B(1800)],
   [history(2.8)],[history(0)],[history(1.65)],[history(2.8)],[history(4.51)],[history(5.58)],
   [history(38.3)],[history(125.7)],[history(125.7001)],[history(125.86)],[history(126.81)],
   [history(128.01)],[history(129.49)],[history(129.5)],[history(130)],[history(133)],[history(151)],
   [A(1660)],[A(1692),C(1692)],[C(1692),A(1692)],[A(0)],[A(1800)],[A(0)]
  ]
 } satisfies Record<string,Shot[]>
}
export function motionRig(q:Quality){
 const theatre=createTheatre(q);
 globalThis.gc?.();
 const before=process.memoryUsage().arrayBuffers;
 const wreck=new LampWreck(theatre.root),cascade=new Cascade(theatre.root,q);
 const buffers=process.memoryUsage().arrayBuffers-before;
 const root=new T.Group();root.add(theatre.root,cascade.root);
 const node=(name:string)=>root.getObjectByName(name) as T.Mesh;
 const brass=node('lamp_brass_frame'),original=brass.geometry;
 const widgets=['lamp_chains','suspension_fallen','lamp_scattered_crystals','rosette_hub',
  'lamp_brass_frame','lamp_crystal_prisms','lamp_gas_globes','cascade_loose_prisms','cascade_sparks'].map(node);
 const draw=(p:Pass)=>{
  theatre.apply(p.v);cascade.apply(p.v,p.story,p.h,p.impact);wreck.apply(p.v,p.impact)
 };
 return {theatre,wreck,cascade,buffers,widgets,draw,brass,original,node,
  dispose(){wreck.dispose();cascade.dispose();theatre.dispose()}}
}
type Rig=ReturnType<typeof motionRig>;
function bytes(hash:Hash,a:T.TypedArray,end=a.length){
 hash.update(new Uint8Array(a.buffer,a.byteOffset,a.BYTES_PER_ELEMENT*end))
}
function record(hash:Hash,rig:Rig){
 hash.update(String(rig.cascade.root.visible));
 for(const m of rig.widgets){
  m.updateWorldMatrix(true,false);
  let visible=true;
  for(let p:T.Object3D|null=m;p;p=p.parent)visible=visible&&p.visible;
  const inst=m as T.InstancedMesh;
  const mat=m.material as T.MeshStandardMaterial;
  const fx=m.name==='cascade_sparks'?(m.material as T.ShaderMaterial).uniforms:null;
  hash.update(JSON.stringify([m.name,m.visible,visible,inst.count,mat.visible,mat.opacity,
   mat.color?.toArray(),mat.emissive?.toArray(),fx?.time.value,fx?.pixel.value,m.geometry.drawRange]));
  bytes(hash,new Float64Array(m.matrixWorld.elements));
  if(!visible)continue;
  for(const key of Object.keys(m.geometry.attributes).sort()){
   hash.update(key);bytes(hash,m.geometry.getAttribute(key).array)
  }
  if(m.geometry.index)bytes(hash,m.geometry.index.array);
  if(inst.instanceMatrix)bytes(hash,inst.instanceMatrix.array,16*inst.count);
  if(inst.instanceColor)bytes(hash,inst.instanceColor.array,3*inst.count)
 }
}
function traces(rig:Rig,cases:ReturnType<typeof script>){
 const hashes:Record<string,string>={};
 for(const [name,frames] of Object.entries(cases)){
  const hash=createHash('sha256');
  for(const pair of frames)for(const p of pair){
   rig.draw(p);record(hash,rig)
  }
  hashes[name]=hash.digest('hex')
 }
 return hashes
}
export function motionFingerprints(q:Quality){
 const cases=script(),rig=motionRig(q);
 try{return traces(rig,cases)}finally{rig.dispose()}
}
function profile(rig:Rig,frames:Shot[]){
 let total=0,w=0,c=0,house=0;
 const n=frames.length;
 for(let i=0;i<n;i++){
  const shot=frames[i],start=performance.now();
  for(let j=0;j<shot.length;j++){
   const p=shot[j],u=performance.now();
   rig.theatre.apply(p.v);
   const a=performance.now();
   rig.cascade.apply(p.v,p.story,p.h,p.impact);
   const b=performance.now();
   rig.wreck.apply(p.v,p.impact);
   const d=performance.now();
   house+=a-u;c+=b-a;w+=d-b
  }
  total+=performance.now()-start
 }
 return {theatre:house/n,cascade:c/n,wreck:w/n,motion:(c+w)/n,includingTheatre:total/n}
}
function counts(rig:Rig,frames:Shot[]){
 let normals=0,geometryUpdates=0,glassUpdates=0,colors=0,passes=0;
 // Interpose only during the untimed accounting walk. Track normal rebuilds,
 // dirty flags and retained geometry across transitions in the real theatre.
 const calculate=T.BufferGeometry.prototype.computeVertexNormals;
 const glass=rig.node('lamp_crystal_prisms') as T.InstancedMesh;
 const chips=rig.node('cascade_loose_prisms') as T.InstancedMesh;
 const original=rig.original;
 const versions=new Map<T.BufferGeometry,number>();
 T.BufferGeometry.prototype.computeVertexNormals=function(){
  if(this!==original)normals++;
  calculate.call(this)
 };
 try{
  for(const pair of frames)for(const p of pair){
   passes++;
   const g=glass.instanceMatrix.version,c=chips.instanceColor!.version;
   rig.draw(p);
   const geo=rig.brass.geometry;
   if(geo!==original){
    const v=(geo.getAttribute('position') as T.BufferAttribute).version;
    if(versions.get(geo)!==v)geometryUpdates++;
    versions.set(geo,v)
   }
   glassUpdates+=glass.instanceMatrix.version-g;
   colors+=chips.instanceColor!.version-c
  }
 }finally{T.BufferGeometry.prototype.computeVertexNormals=calculate}
 return {passes,geometryUpdates,normalCalls:normals,threeNormalVectorTemporaries:normals*8,glassUpdates,colors}
}
const median=(a:number[])=>a.slice().sort((a,b)=>a-b)[Math.floor(a.length/2)];
// Count only the payloads owned by the effect. The process-wide ArrayBuffer
// counter may drop when V8 releases an unrelated theatre from the warm-up.
function retained(rig:Rig){
 const sets=(rig.wreck as unknown as {glass:{mesh:T.InstancedMesh;source?:Float32Array;fallen?:Float32Array}[]}).glass;
 const lamp=rig.wreck as unknown as {folded:T.BufferGeometry;end:Float32Array};
 const wire=(rig.cascade as unknown as {fallen:{circle:Float64Array;motion:{track:Float32Array;points:Float64Array}}}).fallen;
 const size=(g:T.BufferGeometry)=>Object.values(g.attributes).reduce((a,v)=>a+v.array.byteLength,0)+(g.index?.array.byteLength??0);
 const loose=rig.node('cascade_loose_prisms') as T.InstancedMesh;
 const brass=size(lamp.folded)+lamp.end.byteLength;
 const cables=size(rig.node('suspension_fallen').geometry)+wire.circle.byteLength+wire.motion.points.byteLength;
 const particles=size(rig.node('cascade_sparks').geometry)+size(loose.geometry)+loose.instanceMatrix.array.byteLength+loose.instanceColor!.array.byteLength;
 const snapshots=sets.reduce((a,s)=>a+(s.source?.byteLength??0)+(s.fallen?.byteLength??0),0);
 const pendants=sets.reduce((a,s)=>a+s.mesh.count,0);
 return {shared:wire.motion.track.byteLength,brass,cables,particles,pendants,snapshots,
  perRigTypedBytes:brass+cables+particles+snapshots,sourceMatrices:snapshots?0:pendants}
}
function cost(q:Quality,cases:ReturnType<typeof script>){
 const rig=motionRig(q);
 try{
  const hashes=traces(rig,cases),costs:Record<string,Record<string,number>>={};
  const work:Record<string,ReturnType<typeof counts>>={};
  for(let j=0;j<2;j++)for(const frames of Object.values(cases))profile(rig,frames);
  globalThis.gc?.();
  const before=process.memoryUsage();
  for(const [name,frames] of Object.entries(cases)){
   const series=Array.from({length:7},()=>profile(rig,frames));
   const row=costs[name]={} as Record<string,number>;
   for(const key of Object.keys(series[0]) as (keyof typeof series[0])[]){
    row[key]=+median(series.map(s=>s[key])).toFixed(6)
   }
  }
  globalThis.gc?.();
  const after=process.memoryUsage();
  for(const [name,frames] of Object.entries(cases)){
   rig.draw(cases.restart.at(-1)![0]);
   work[name]=counts(rig,frames)
  }
  console.table(costs);console.table(work);
  return {quality:q,vertices:rig.original.getAttribute('position').count,buffers:rig.buffers,payload:retained(rig),
   retainedArrayBytes:after.arrayBuffers-before.arrayBuffers,retainedHeapBytes:after.heapUsed-before.heapUsed,
   hashes,costs,work}
 }finally{rig.dispose()}
}
// Repeat just the measured bottleneck in one process. Interleave the two
// implementations so changes in background load affect both. No reuse of
// a settled pose is allowed in this comparison.
function pairedFrame(q:Quality,shots:Shot[]){
 const rig=motionRig(q),pose=new CrownPose(),p=new T.Vector3(),unit=new T.Vector3(1,1,1);
 const frame=rig.wreck as unknown as {
  start:T.BufferAttribute;end:Float32Array;folded:T.BufferGeometry;
  sectors:{pivot:T.Vector3;center:T.Vector3;axis:T.Vector3;matrix:T.Matrix4;q:T.Quaternion;vertices:number[]}[];
  foldFrame(t:number,crush:number,tilt:T.Matrix4):void
 };
 const geo=frame.folded,src=frame.start,dst=geo.getAttribute('position') as T.BufferAttribute;
 // C34's loop from LampWreck.apply, with the exact two hinge transforms.
 const previous=(t:number)=>{
  const {tilt,crush}=pose.at(t);
  for(let j=0;j<src.count;j++){
   p.fromBufferAttribute(src,j);
   p.x+=(frame.end[3*j]-p.x)*crush;
   p.y+=(frame.end[3*j+1]-p.y)*crush;
   p.z+=(frame.end[3*j+2]-p.z)*crush;
   p.applyMatrix4(tilt);
   dst.setXYZ(j,p.x,p.y,p.z)
  }
  for(let k=0;k<2;k++){
   const {pivot,center,vertices,axis,q,matrix}=frame.sectors[k];
   const b=Math.min(t,.79+k*.14);
   center.copy(pivot).multiplyScalar(1+(.48-.16*b)*b);
   const bottom=debrisSupportHeight(center.x,SITE.lamp[2]+center.z,'roof')-SITE.lampStopBottom+.19;
   center.y=Math.max(bottom,pivot.y+(.23+.52*k)*b-.5*gravity*b*b);
   q.setFromAxisAngle(axis,(k?1:-1)*Math.min(b*2.77,1.53));
   matrix.compose(center,q,unit);
   for(const j of vertices){
    p.fromBufferAttribute(src,j).sub(pivot).applyMatrix4(matrix);
    dst.setXYZ(j,p.x,p.y,p.z)
   }
  }
  dst.needsUpdate=true;geo.computeVertexNormals()
 };
 const current=(t:number)=>{const {tilt,crush}=pose.at(t);frame.foldFrame(t,crush,tilt)};
 const times=shots.map(pair=>pair[0].impact!);
 const measure=(f:(t:number)=>void)=>{
  const t=performance.now();
  for(const age of times)f(age);
  return (performance.now()-t)/times.length
 };
 try{
  const normal=geo.getAttribute('normal');
  for(const t of times){
   previous(t);
   const pos=dst.array.slice(),norm=normal.array.slice();
   current(t);assert.deepEqual(dst.array,pos);assert.deepEqual(normal.array,norm)
  }
  measure(previous);measure(current);
  const old:number[]=[],now:number[]=[],ratios:number[]=[];
  for(let j=0;j<11;j++){
   if(j%2){now.push(measure(current));old.push(measure(previous))}
   else{old.push(measure(previous));now.push(measure(current))}
   ratios.push(old[j]/now[j])
  }
  return {quality:q,frames:times.length,passes:old.length,oldMs:median(old),newMs:median(now),
   pairedFactor:median(ratios),minimumFactor:Math.min(...ratios),payload:retained(rig)}
 }finally{rig.dispose()}
}
async function main(){
 if(process.argv.includes('--paired')){
  const shots=script().impact;
  const paired=[pairedFrame('low',shots),pairedFrame('high',shots)];
  await mkdir(out,{recursive:true});
  await writeFile(out+'paired.json',JSON.stringify(paired,null,2)+'\n');
  console.log(paired);
  return
 }
 const before=process.argv.includes('--before');
 const file=before?'before':'after';
 if(!before&&!process.argv.includes('--after'))throw new Error('Specify --before or --after');
 const cases=script();
 const first=motionRig('low');first.dispose(); // Shared trajectory and engine warm-up.
 const result={node:process.version,frames:30,repeats:7,units:'median ms per whole frame',
  low:cost('low',cases),high:cost('high',cases)};
 await mkdir(out,{recursive:true});
 if(!before){
  const original=JSON.parse(await readFile(out+'before.json','utf8'));
  for(const q of ['low','high'] as const)assert.deepEqual(result[q].hashes,original[q].hashes,q+' geometry, transforms, glass or light changed')
 }
 await writeFile(out+file+'.json',JSON.stringify(result,null,2)+'\n')
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();

// Permit independent inspection of an intentional lighting revision without
// replacing a geometry baseline or changing the sampler itself.
export {script as crashClips,record as recordDraw};
