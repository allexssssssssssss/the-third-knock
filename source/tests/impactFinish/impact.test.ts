import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {LAST_TICK,NIGHT,type Run,type View} from '../../src/contracts';
import {simulate} from '../../src/sim';
import {viewFor} from '../../src/app/experiment';
import {fractureAt} from '../../src/kinetics/fracture';
import {createTheatre} from '../../src/theatre';
import {LampWreck} from '../../src/director/lampWreck';
import {CrystalOptics} from '../../src/director/crystalOptics';
import {releaseTimes} from '../../src/director/fracture';
import {ImpactFinish} from '../../src/impactFinish';

const trial=simulate(NIGHT),saved=simulate({...NIGHT,work:'hire',fabric:'treated'});
const final=viewFor(trial,LAST_TICK);
type Surface=T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
type Program=Parameters<T.MeshStandardMaterial['onBeforeCompile']>[0];

function shader(material:T.MeshStandardMaterial){
 const program={vertexShader:T.ShaderLib.standard.vertexShader,
  fragmentShader:T.ShaderLib.standard.fragmentShader,uniforms:{}} as Program;
 material.onBeforeCompile(program,{} as T.WebGLRenderer);
 return program
}

function shape(mesh:Surface){
 const g=mesh.geometry;
 const m=mesh instanceof T.InstancedMesh?mesh.instanceMatrix.array:null;
 return {mesh:mesh.uuid,geometry:g.uuid,visible:mesh.visible,groups:g.groups.length,
  attributes:Object.keys(g.attributes),position:g.getAttribute('position').array.slice(),
  normal:g.getAttribute('normal').array.slice(),instances:m?.slice(),transform:mesh.matrixWorld.toArray()}
}

function mapFrom(material:T.MeshStandardMaterial):T.DataTexture {
 return shader(material).uniforms.impactMap.value
}

for(const q of ['low','high'] as const){
 test('Cold control, interleaved trial, saved house and film retain their original meshes · '+q,ctx=>{
  const theatre=createTheatre(q),root=theatre.root;
  const wreck=new LampWreck(root),optics=new CrystalOptics(root,q);
  const surface=(name:string)=>root.getObjectByName(name) as Surface;
  const brass=surface('lamp_brass_frame'),glass=surface('lamp_crystal_prisms');
  const shards=surface('lamp_scattered_crystals');
  const targets=[brass,glass,shards];
  const rest=brass.geometry,metal=brass.material,cut=glass.material;
  const others=new Map<T.Mesh,T.Material|T.Material[]>();
  root.traverse(o=>{if(o instanceof T.Mesh&&!targets.includes(o as Surface))others.set(o,o.material)});
  assert.equal(shards.material,cut);
  const finish=new ImpactFinish(root);
  let borrowed=0,own=0;
  const borrowedDisposed=()=>borrowed++;
  const ownDisposed=()=>own++;
  const sky=shader(cut).uniforms.dropSky.value as T.DataTexture;
  const dependencies=[metal,cut,sky,rest,glass.geometry];
  for(const d of dependencies)d.addEventListener('dispose',borrowedDisposed);
  const unchanged=()=>{
   assert.equal(brass.material,metal);
   assert.equal(glass.material,cut);
   assert.equal(shards.material,cut)
  };
  function pose(r:Run,t:number){
   const v=viewFor(r,t);
   theatre.apply(v);
   wreck.apply(v,releaseTimes(v,r,r.at(t)).lamp);
   optics.apply(v,{t:v.time,fire:0,haze:0,smoke:0,evening:0,day:.96,ash:v.soot.hall,burn:0,glow:0});
   root.updateMatrixWorld(true);
   return v
  }
  try{
   const impact=Math.ceil(fractureAt(trial,LAST_TICK).lampImpact!);
   assert.ok(impact+1<LAST_TICK);
   for(const tick of [0,impact-2,impact,impact+1,LAST_TICK-1,LAST_TICK]){
    const v=pose(trial,tick);
    finish.apply(v,false);
    unchanged();
    if(tick!==LAST_TICK){finish.apply(v,true);unchanged()}
   }
   finish.apply(pose(saved,LAST_TICK),true);unchanged();
   assert.equal(brass.geometry,rest);
   finish.apply(final,true);unchanged(); // no folded mesh yet
   const v=pose(trial,LAST_TICK);
   assert.notEqual(brass.geometry,rest);
   assert.ok(shards.visible);
   const count=()=>{let draws=0,triangles=0;
    root.traverseVisible(o=>{
     if(!(o instanceof T.Mesh))return;
     draws+=Array.isArray(o.material)?o.geometry.groups.length:1;
     triangles+=(o.geometry.index?.count??o.geometry.getAttribute('position').count)*
      (o instanceof T.InstancedMesh?o.count:1)/3
    });return {draws,triangles}
   };
   const before=count(),snap=targets.map(shape);
   finish.apply(v,true,false);
   unchanged();
   finish.apply(v,true);
   const gold=brass.material,crystal=glass.material;
   assert.notEqual(gold,metal);assert.notEqual(crystal,cut);
   assert.equal(shards.material,crystal);
   assert.equal(gold.isMeshStandardMaterial,true);
   assert.equal(crystal.vertexColors,true);
   assert.equal(crystal.emissiveIntensity,0);
   assert.equal(gold.roughnessMap,metal.roughnessMap);
   const texture=mapFrom(gold);
   for(const owned of [gold,crystal,texture])owned.addEventListener('dispose',ownDisposed);
   const a=shader(gold),b=shader(crystal);
   assert.equal(mapFrom(crystal),texture);
   assert.equal(b.uniforms.dropLight.value,optics.light);
   assert.equal(b.uniforms.dropSky.value,sky);
   assert.match(a.vertexShader,/texelFetch\(impactMap/);
   assert.match(a.fragmentShader,/impactScore\(/);
   assert.match(b.fragmentShader,/sampleGlassSky\(impactReflection,2\.\)/);
   assert.match(b.fragmentShader,/dx\*incoming\.x\+dy\*incoming\.y/);
   assert.ok(b.fragmentShader.indexOf('outgoingLight=cutLight(')<b.fragmentShader.indexOf('outgoingLight+=rimLight'));
   assert.equal(b.fragmentShader.includes('#define CUT_DISPERSION'),q==='high');
   assert.notEqual(gold.customProgramCacheKey(),metal.customProgramCacheKey());
   assert.notEqual(crystal.customProgramCacheKey(),cut.customProgramCacheKey());
   assert.equal(shader(metal).uniforms.impactMap,undefined);
   assert.equal(shader(cut).uniforms.impactMap,undefined);
   assert.deepEqual(targets.map(shape),snap);
   assert.deepEqual(count(),before);
   for(const [object,material] of others)assert.equal(object.material,material);

   const version=texture.version,bytes=texture.image.data.slice();
   for(let i=0;i<80;i++)finish.apply(v,true);
   assert.equal(texture.version,version);
   finish.apply(v,true,false);unchanged();
   finish.apply(v,true);
   finish.apply({...v,device:null} as View,true);unchanged();
   finish.apply(v,true);
   finish.apply(pose(saved,LAST_TICK),true);unchanged();
   finish.apply(pose(trial,impact+4),false);unchanged();
   finish.apply(pose(trial,0),false);unchanged();
   finish.apply(pose(trial,LAST_TICK),true);
   assert.equal(brass.material,gold);assert.equal(glass.material,crystal);
   assert.deepEqual(texture.image.data,bytes);
   assert.deepEqual(targets.map(shape),snap);
   assert.deepEqual(count(),before);
   ctx.diagnostic(JSON.stringify({quality:q,drawDelta:count().draws-before.draws,
    triangleDelta:count().triangles-before.triangles,bytes:bytes.byteLength}));
   finish.dispose();finish.dispose();unchanged();
   assert.equal(own,3);assert.equal(borrowed,0);
   finish.apply(v,true);unchanged()
  }finally{
   for(const d of dependencies)d.removeEventListener('dispose',borrowedDisposed);
   finish.dispose();wreck.dispose();optics.dispose();theatre.dispose()
  }
 });

 test('Metal splits require real separation, cut glass ignores flat diagonals · '+q,ctx=>{
  const theatre=createTheatre(q),root=theatre.root;
  const wreck=new LampWreck(root),optics=new CrystalOptics(root,q);
  const finish=new ImpactFinish(root);
  try{
   const frame=root.getObjectByName('lamp_brass_frame') as Surface;
   const prism=root.getObjectByName('lamp_crystal_prisms') as Surface;
   const p=frame.geometry.getAttribute('position');
   theatre.apply(final);wreck.apply(final,fractureAt(trial,LAST_TICK).lampSeconds);
   finish.apply(final,true);
   const folded=frame.geometry.getAttribute('position');
   const data=mapFrom(frame.material).image.data;
   const original=new T.Vector3(),bent=new T.Vector3();
   let seams=0,highStrain=0,sharp=0,flat=0,hoop=0;
   const focus=new T.Vector3(.765,1.82,-.765*Math.sqrt(3));
   const coordinates=new Map<string,number[]>(),edges=new Set<number>();
   for(let i=0;i<p.count;i++){
    const key=original.fromBufferAttribute(p,i).toArray().map(n=>Math.round(n*1e4)).join('/');
    const group=coordinates.get(key)??[];
    group.push(i);coordinates.set(key,group)
   }
   for(const group of coordinates.values()){
    const top=original.fromBufferAttribute(folded,group[0]);
    if(group.some(i=>bent.fromBufferAttribute(folded,i).distanceTo(top)>.02)){
     for(const i of group)edges.add(i)
    }
   }
   for(let i=0;i<p.count;i++){
    const j=(256+i)*4;
    if(data[j]>127)highStrain++;
    // The particular ring being inspected is bent and polished at its
    // shoulder. Do not invent a broken seam at the camera's aim point.
    if(original.fromBufferAttribute(p,i).distanceTo(focus)<1e-6){
     assert.ok(data[j]>0&&data[j+2]>220);
     assert.equal(data[j+1],0);
     hoop++
    }
    if(data[j+1])seams++;
    assert.equal(data[j+1]===255,edges.has(i))
   }
   assert.ok(hoop>0);
   assert.ok(seams>0&&seams<p.count*.05);
   assert.ok(highStrain>0&&highStrain<p.count*.45);
   const count=prism.geometry.getAttribute('position').count;
   for(let i=0;i<count;i+=3)for(let k=0;k<3;k++){
    const j=4*i+k,sum=data[j]+data[j+4]+data[j+8];
    if(sum===765)flat++;
    else{assert.equal(sum,255);sharp++}
   }
   assert.equal(sharp+flat,count);
   assert.ok(sharp>0);
   assert.equal(flat>0,q==='high');
   ctx.diagnostic(JSON.stringify({quality:q,vertices:p.count,seams,highStrain,
    physicalGlassEdges:sharp/2,flatDiagonals:flat/2}))
  }finally{finish.dispose();wreck.dispose();optics.dispose();theatre.dispose()}
 })
}
