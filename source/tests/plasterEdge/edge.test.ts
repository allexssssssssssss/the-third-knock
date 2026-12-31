import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import {createAnnex} from '../../src/annex';
import {clean} from '../../src/annex/kit';
import {createFoyerRubble} from '../../src/foyerRubble';
import {createSlabSurface} from '../../src/slabSurface';
import {createFoyerChips} from '../../src/foyerChips';
import {createChipShade} from '../../src/chipShade';
import {createPlasterEdge} from '../../src/plasterEdge';
import {NIGHT,LAST_TICK,FPS,type Run} from '../../src/contracts';
import {simulate} from '../../src/sim';
import {galleryAt} from '../../src/sim/galleries';
import {traces,positionTrace} from '../../src/annexTrace';
import {traceMoment} from '../../src/traceMoment';
import {TraceReplay} from '../../src/app/traceReplay';
import {clearance,topology,shadowClearance} from './topology';

const fire=simulate(NIGHT),safe=simulate({...NIGHT,work:'hire',fabric:'treated'});
const clue=traces.find(t=>t.id==='foyer-slab')!,moment=traceMoment(clue.id,fire,'en')!;
const eye:[number,number,number]=[-9.7994114198,1.61,-.1961004653];
const replay=new TraceReplay(clue.id,fire,safe,false,'en',true,moment);
const replayView=replay.shot({pos:eye,look:[0,0,0],fov:69,roll:0,mask:0});
function camera(fov:number,look:readonly [number,number,number]){
 const cam=new T.PerspectiveCamera(fov,16/9,.02,100);
 cam.position.set(...eye);cam.lookAt(...look);cam.updateMatrixWorld();return cam
}
const atImpact=camera(replayView.fov,replayView.look);
const target=positionTrace(clue,fire);
const after=camera(69,[target.x,target.y,target.z]);
type Slab=T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
function meshes(root:T.Group){
 const out:T.Mesh[]=[];
 root.traverseVisible(o=>{if(o instanceof T.Mesh)out.push(o)});
 return out
}
function compile(m:T.MeshStandardMaterial){
 const {vertexShader,fragmentShader}=T.ShaderLib.standard;
 const s={vertexShader,fragmentShader,uniforms:{}} as Parameters<typeof m.onBeforeCompile>[0];
 m.onBeforeCompile(s,null!);return s.uniforms.chipAtlas.value as T.DataTexture
}
const vector=(p:{x:number;y:number;z:number})=>new T.Vector3(p.x,p.y,p.z);
function same(a:T.BufferGeometry,b:T.BufferGeometry){
 assert.deepEqual(a.index!.array,b.index!.array);
 for(const key of Object.keys(a.attributes))assert.deepEqual(a.attributes[key].array,b.attributes[key].array)
}
function hit(ray:T.Raycaster,scene:T.Group,slab:Slab){
 const h=ray.intersectObjects(meshes(scene),false)[0];
 assert.ok(h&&h.object===slab,'camera must hit slab first');
 return {point:h.point,hex:new T.Color().fromBufferAttribute(slab.geometry.attributes.color,h.face!.a).getHex()}
}
// Pixel-centred rays against the true mesh. Count only damaged west triangles,
// excluding the untouched rim, broad top and the old unmodified triangles.
function survey(s:Slab,cam:T.PerspectiveCamera){
 const box=new T.Box2(),uv=new T.Vector2(),ray=new T.Raycaster();
 const p=s.geometry.attributes.position,colors=s.geometry.attributes.color;
 const layers=new Set<number>(),contact=new T.Vector2(),color=new T.Color();
 let count=0,line=0,minX=Infinity,maxX=-Infinity;
 for(let y=376;y<=463;y++)for(let x=650;x<=855;x++){
  ray.setFromCamera(uv.set((x+.5)/640-1,1-(y+.5)/360),cam);
  const h=ray.intersectObject(s,false)[0];
  if(!h?.face||h.faceIndex!<65||Math.abs(h.face.normal.y)>.999)continue;
  const ids=[h.face.a,h.face.b,h.face.c];
  if(ids.every(i=>p.getX(i)===p.getX(0)))continue;
  box.expandByPoint(contact.set(x,y));count++;
  for(const id of ids){
   const hex=color.fromBufferAttribute(colors,id).getHex();layers.add(hex);
   if(hex===0x3e322b){line++;minX=Math.min(minX,x);maxX=Math.max(maxX,x);break}
  }
 }
 assert.ok(count>2000&&line>80&&maxX-minX>=58);
 return {pixels:count,undercut:line,span:maxX-minX+1,x:[box.min.x,box.max.x],y:[box.min.y,box.max.y],tones:layers.size}
}

for(const q of ['high','low'] as const)test('C55 '+q+' | sealed impact, same A/B contacts, support, G27 and replay',ctx=>{
 const model=createAnnex('foyer',q),root=model.root;
 const breach=createFoyerRubble(root,q),surface=createSlabSurface(root),chips=createFoyerChips(root,q);
 const shade=createChipShade(root,q);
 const panel=root.getObjectByName('slab_0') as Slab,original=panel.geometry;
 const debris=root.getObjectByName('rubble') as Slab;
 const material=panel.material,shader=material.onBeforeCompile,version=material.version;
 const map=compile(material),data=map.image.data.slice();
 const siblings=new Map<T.Mesh,T.BufferGeometry>();
 root.traverse(o=>{if(o instanceof T.Mesh&&o!==panel)siblings.set(o,o.geometry)});
 const edge=createPlasterEdge(root,q);assert.equal(createPlasterEdge(root,q),edge);
 let never=0,poses=0;
 const set=(collapse:number,cold=false,force=true)=>{
  if(force)model.apply({...clean,collapse,soot:.8,day:cold?1:0});
  breach.update(cold,collapse,.8);shade.update(collapse>=.92);edge.update(collapse);
  root.updateMatrixWorld(true);
  poses++;if(collapse<.59)never++;
  assert.equal(panel.geometry===original,collapse<.59);
  assert.ok(panel.material===material&&material.onBeforeCompile===shader&&material.version===version)
 };
 const step=(run:Run,tick:number,cold=false)=>{
  const state=galleryAt(run,'foyer',tick);
  model.apply({...state,time:tick/FPS,door:.56,day:cold?1:0,lampPower:0});
  set(state.collapse,cold,false)
 };
 try{
  assert.equal(moment.tick,1608);
  assert.equal(panel.geometry,original);
  for(const c of [0,.28,.2800001,.31,.44,.588,.589999999999,.59,.65,.92,1,0,1])set(c);
  const afterGeo=panel.geometry;
  assert.ok(afterGeo!==original);
  // Test the selector on both recorded histories in both directions. The
  // 40 poses below and above also update the real scene and its lighting.
  let visits=0;
  for(const run of [fire,safe]){
   for(const direction of [1,-1])for(let i=0;i<=LAST_TICK;i++){
    const tick=direction>0?i:LAST_TICK-i;
    edge.update(galleryAt(run,'foyer',tick).collapse);
    assert.ok(panel.geometry===(run===fire&&tick>=moment.tick?afterGeo:original));
    visits++
   }
  }
  edge.update(1);
  const {stats,patch}=topology(panel,original,q);
  const g27=shadowClearance(map.image as {data:Uint8Array;width:number;height:number},patch);
  const projected=survey(panel,atImpact);
  const witness=new T.Raycaster(),ndc=new T.Vector2();
  const rays=[];
  for(const [x,y,hex] of [[640,360,0x665141],[600,435,0x746758]]){
   step(fire,moment.tick);
   witness.setFromCamera(ndc.set((x+.5)/640-1,1-(y+.5)/360),atImpact);
   const now=hit(witness,root,panel);assert.equal(now.hex,hex);
   edge.apply(false);assert.equal(panel.geometry,original);
   const was=hit(witness,root,panel);assert.equal(was.hex,hex);
   assert.ok(now.point.distanceTo(was.point)<1e-8);
   rays.push({x,y,error:now.point.distanceTo(was.point),point:now.point.toArray()});
   edge.apply(true);assert.equal(panel.geometry,afterGeo)
  }
  let traceError=0;
  for(const run of [fire,safe])for(const tick of [0,1598,1603,1606,1607,1608,1611,LAST_TICK,0,1607,1608,LAST_TICK]){
   step(run,tick,tick===LAST_TICK);
   const point=vector(positionTrace(clue,run,tick)),local=panel.worldToLocal(point.clone());
   const sign=local.y>6?1:-1;
   const o=panel.localToWorld(local.clone().add(new T.Vector3(0,sign*.15,0)));
   witness.set(o,point.clone().sub(o).normalize());
   const result=witness.intersectObject(panel,false)[0];assert.ok(result);
   traceError=Math.max(traceError,result.point.distanceTo(point));
   if(panel.geometry!==original)assert.equal(panel.geometry,afterGeo)
  }
  assert.ok(traceError<1e-6);
  step(fire,LAST_TICK,true);
  const cold=survey(panel,after);
  witness.setFromCamera(ndc.set(0,0),after);
  const t=hit(witness,root,panel);
  assert.ok(t.point.distanceTo(vector(target))<1e-6);
  edge.apply(false);const unbroken=hit(witness,root,panel);
  edge.apply(true);assert.ok(t.point.distanceTo(unbroken.point)<1e-9);
  const a35=clearance(root.getObjectByName('foyer_rubble_solid') as T.Mesh,patch);
  const a36=clearance(debris,patch);
  assert.equal(map,compile(material));assert.deepEqual(map.image.data,data);
  for(const [mesh,g] of siblings)assert.ok(mesh.geometry===g);
  for(let i=0;i<32;i++){
   edge.apply(false);edge.update(i%2);assert.equal(panel.geometry,original);
   edge.apply(true);assert.equal(panel.geometry,i%2?afterGeo:original)
  }
  let freed=0;afterGeo.addEventListener('dispose',()=>freed++);
  edge.dispose();edge.dispose();edge.update(1);edge.apply(true);
  assert.equal(freed,1);assert.equal(panel.geometry,original);
  const reinstalled=createPlasterEdge(root,q);reinstalled.update(1);same(panel.geometry,afterGeo);
  const next=panel.geometry;next.addEventListener('dispose',()=>freed++);
  const changed=createPlasterEdge(root,q==='high'?'low':'high');assert.equal(freed,2);
  assert.equal(panel.geometry,original);changed.update(1);
  panel.geometry.addEventListener('dispose',()=>freed++);
  reinstalled.apply(false);assert.ok(panel.geometry!==original);
  const bytes=(g:T.BufferGeometry)=>Object.values(g.attributes).reduce((n,a)=>n+a.array.byteLength,g.index!.array.byteLength);
  ctx.diagnostic(JSON.stringify({quality:q,...stats,poses,never,visits,bytes:bytes(afterGeo),
   traceError,rays,projected,cold,a35,a36,g27}));
  shade.dispose();chips.dispose();surface.dispose();breach.dispose();model.dispose();
  assert.equal(panel.geometry,original);assert.equal(freed,3);changed.dispose();assert.equal(freed,3)
 }finally{
  edge.dispose();shade.dispose();chips.dispose();surface.dispose();breach.dispose();model.dispose()
 }
});
test('C55 skips absent and foreign geometry',()=>{
 const root=new T.Group();root.name='annex_foyer';
 const dummy=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial());
 dummy.name='slab_0';dummy.material.name='annex_chips';const before=dummy.geometry;
 try{
  for(const k of [false,true]){
   if(k)root.add(dummy);
   const edge=createPlasterEdge(root,'low');edge.update(1);edge.apply(true);
   assert.equal(dummy.geometry,before);edge.dispose()
  }
 }finally{before.dispose();dummy.material.dispose()}
})
