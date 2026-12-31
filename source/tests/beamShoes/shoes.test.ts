import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {EMPTY_VIEW,LAST_TICK,NIGHT,SITE,type Run,type View} from '../../src/contracts';
import {createTheatre} from '../../src/theatre';
import {createJambFinish} from '../../src/jambFinish';
import {createBeamShoes} from '../../src/beamShoes';
import {simulate} from '../../src/sim';
import {viewFor} from '../../src/app/experiment';
import {headroom,plumbToe,plumbStand} from '../../src/app/plumb';
import {eyeY} from '../../src/director/walkFloor';
import {positionTrace,traces} from '../../src/afterTrace';

type V=T.Vector3;
type Iron=T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
type Side={a:V;b:V;stock:number};
const get=(p:T.BufferAttribute|T.InterleavedBufferAttribute,i:number)=>new T.Vector3().fromBufferAttribute(p,i);
const id=(p:V)=>p.toArray().join(',');
const near=(x:number,y:number,d=1e-6)=>Math.abs(x-y)<d;
const base=simulate(NIGHT),own=simulate({...NIGHT,work:'hire'}),treated=simulate({...NIGHT,work:'hire',fabric:'treated'});
const closed=simulate({...NIGHT,work:'hire',care:'repair'});
const beamTrace=traces.find(f=>f.id==='beam')!;
function faces(g:T.BufferGeometry){
 const pos=g.getAttribute('position'),ix=g.index;
 const point=(i:number)=>get(pos,ix?ix.getX(i):i);
 return Array.from({length:(ix?.count??pos.count)/3},(_,i)=>new T.Triangle(point(i*3),point(i*3+1),point(i*3+2)))
}
function topology(g:T.BufferGeometry,beam:T.BufferGeometry){
 const sets:T.Triangle[][]=[[],[],[]],all=faces(g),parent=faces(beam);
 const n=g.getAttribute('normal'),tags=g.getAttribute('shoeStock');
 const openings=new Map<string,Side>(),visited=new Set<string>(),unique=new Set<string>();
 const normal=new T.Vector3();
 let dot=1,minArea=Infinity,free=Infinity;
 for(const [i,t] of all.entries()){
  const ps=[t.a,t.b,t.c],stock=tags.getX(i*3);
  assert.ok(stock===0||stock===1||stock===2);
  assert.ok(!(ps.some(p=>p.x< -5.31)&&ps.some(p=>p.x> -5.09)));
  assert.ok(ps.every(p=>Math.abs(p.x+5.2)>.11));
  // No hidden back plates or competing fragments on the parent surface.
  assert.ok(ps.some(p=>p.z<-.0101));
  assert.ok(!ps.every(p=>near(p.z,-.014))||stock===0);
  assert.ok(!ps.every(p=>near(p.z,-.0212))||stock===1);
  const key=ps.map(id).sort().join('/');
  assert.ok(!unique.has(key));unique.add(key);
  t.getNormal(normal);
  minArea=Math.min(minArea,t.getArea());
  sets[stock].push(t);
  for(let j=0;j<3;j++){
   const k=i*3+j,v=get(n,k);
   dot=Math.min(dot,normal.dot(v));assert.ok(near(v.length(),1));
   assert.equal(stock,tags.getX(k));
   const a=ps[j],b=ps[(j+1)%3];
   free=Math.min(free,Math.abs(a.x+5.2));
   const line=id(a)+'>'+id(b),reverse=id(b)+'>'+id(a);
   assert.ok(!visited.has(line),'co-directed or duplicate edge');
   visited.add(line);
   if(!openings.delete(reverse))openings.set(line,{a,b,stock})
  }
 }
 assert.ok(minArea>1e-10);assert.ok(dot>.005,'inverted normal '+dot);
 // All boundary edges must meet their actual support over the whole span.
 const scratch=new T.Vector3(),seats=[0,0,0,0];let error=0,spans=0;
 for(const {a,b,stock} of openings.values()){
  const target=stock===0?0:stock===1?1:near(a.z,-.014)?2:3;
  const z=[-.01,-.014,-.014,-.0212][target];
  assert.ok(near(a.z,z)&&near(b.z,z));
  seats[target]++;
  const bed=target===0?parent:target===3?sets[1]:sets[0];
  const middle=a.clone().lerp(b,.5);
  const samples=[a,b,middle];
  // The straight edges of each cover plate bridge a 6 mm joint.
  // Check seating at both arrises and verify the recess between them.
  if(stock===1&&Math.abs(a.x-b.x)>.20){
   const depth=Math.min(...bed.map(t=>t.closestPointToPoint(middle,scratch).distanceTo(middle)));
   assert.ok(near(depth,.003));
   samples.pop();
   for(const dx of [-.0031,.0031]){
    const p=middle.clone();p.x+=dx;samples.push(p)
   }
   spans++
  }
  for(const p of samples){
   let d=Infinity;
   for(const t of bed)d=Math.min(d,t.closestPointToPoint(p,scratch).distanceTo(p));
   error=Math.max(error,d)
  }
 }
 assert.ok(error<5e-7,'floating seat '+error);
 assert.equal(spans,8);
 return {triangles:all.length,counts:sets.map(s=>s.length),dot,minArea,seats,spans,error,free}
}

function visible(mesh:T.Mesh){
 for(let o:T.Object3D|null=mesh;o;o=o.parent)if(!o.visible)return false;
 return true
}
function cast(eye:V,p:V,beam:Iron){
 const dir=p.clone().sub(eye);
 const r=new T.Raycaster(eye,dir.clone().normalize(),.028,dir.length()+.07);
 return r.intersectObject(beam,true)[0]
}
function read(g:T.BufferGeometry){
 const attrs=Object.values(g.attributes);
 return attrs.map(a=>[a.count,'version' in a?a.version:a.data.version,a.array.slice()])
}
function snapshot(t:ReturnType<typeof createTheatre>,beam:Iron,v:View){
 t.apply(v);t.root.updateMatrixWorld(true);
 const box=new T.Box3().setFromObject(beam,true);
 return [visible(beam),...beam.matrixWorld.elements,...box.min.toArray(),...box.max.toArray(),
  ...beam.material.color.toArray(),beam.material.metalness,beam.material.roughness]
}
function sample(run:Run){
 const jam=run.events.find(e=>e.kind==='jam')?.tick??run.markTick??400;
 return [0,1,132,203,jam-1,jam,jam+1,720,1291,LAST_TICK].map(t=>viewFor(run,t))
}
const poses=[EMPTY_VIEW,...sample(base),...sample(own),...sample(treated),...sample(closed)];
for(const quality of ['high','low'] as const){
 test('Measured contact, winding, budget, appearance and release · '+quality,ctx=>{
  const theatre=createTheatre(quality),getMesh=(key:string)=>theatre.root.getObjectByName(key) as Iron;
  const beam=getMesh('device_bottom_beam'),wedge=getMesh('device_jam_wedge'),guide=getMesh('device_right_guide_channel');
  const jamb=createJambFinish(theatre.root,quality);
  const original=beam.material,geo=beam.geometry,before=read(geo),previous=beam.children.slice(),hook=original.onBeforeCompile;
  const refs=poses.map(v=>snapshot(theatre,beam,v));
  const module=createBeamShoes(beam,quality),shoe=module.root,g=shoe.geometry,m=shoe.material;
  try{
   assert.equal(shoe.parent,beam);assert.equal(shoe.children.length,0);assert.equal(shoe.userData.evidence,'invented');
   assert.notEqual(m,original);assert.equal(shoe.matrixAutoUpdate,false);
   assert.ok(!Array.isArray(m)&&!m.transparent&&m.depthWrite&&m.depthTest&&!m.polygonOffset);
   assert.equal(g.groups.length,0);assert.equal(g.index,null);
   const fit=topology(g,geo),sides=quality==='high'?10:7;
   assert.ok(fit.triangles<=(quality==='high'?4200:2200));
   assert.equal(fit.seats[1],32);assert.equal(fit.seats[2],14*sides);assert.equal(fit.seats[3],16*sides);
   const bytes=Object.values(g.attributes).reduce((a,b)=>a+b.array.byteLength,0);
   const bbox=g.boundingBox!;
   assert.ok(bbox.min.z>-.04&&bbox.max.z<-.0099&&bbox.min.y>.06&&bbox.max.y<.24);
   const copy=read(g);
   let wedgeClear=Infinity,guideClear=Infinity,offset=Infinity;
   type Shader=Parameters<T.MeshStandardMaterial['onBeforeCompile']>[0];
   const shader={...T.ShaderLib.standard,uniforms:{...T.ShaderLib.standard.uniforms}} as Shader;
   m.onBeforeCompile(shader,{} as T.WebGLRenderer);
   assert.ok(shader.fragmentShader.includes('shBand')&&shader.fragmentShader.includes('shContact'));
   assert.ok(shader.vertexShader.includes('attribute float shoeStock;'));
   assert.ok(!/Math\.|NaN|undefined|gl_FragDepth/.test(shader.fragmentShader));
   const states=new Set<number>();
   for(const index of [...poses.keys(),10,1,7,0,10]){
    const v=poses[index];
    assert.deepEqual(snapshot(theatre,beam,v),refs[index]);
    assert.deepEqual(shoe.matrixWorld.elements,beam.matrixWorld.elements);
    assert.equal(visible(shoe),visible(beam));assert.equal(visible(shoe),!!v.device);
    assert.equal(original.onBeforeCompile,hook);assert.equal(beam.material,original);assert.equal(beam.geometry,geo);
    (m.onBeforeRender as ()=>void)();
    assert.ok(m.color.equals(original.color)&&m.color!==original.color);
    states.add(m.color.getHex());
    if(!v.device)continue;
    const b=new T.Box3().setFromObject(shoe,true);
    guideClear=Math.min(guideClear,new T.Box3().setFromObject(guide,true).min.x-b.max.x);
    if(wedge.visible)wedgeClear=Math.min(wedgeClear,new T.Box3().setFromObject(wedge,true).min.x-b.max.x);
    const pos=g.getAttribute('position');
    for(let i=0;i<pos.count;i++)offset=Math.min(offset,Math.abs(get(pos,i).applyMatrix4(shoe.matrixWorld).x-plumbToe.x));
   }
   assert.ok(offset>.11&&wedgeClear>.3&&guideClear>.4);
   assert.ok(states.size>1);
   const eye=new T.Vector3(plumbStand.x,eyeY('backstage',plumbStand.x,plumbStand.z),plumbStand.z);
   for(const run of [base,own,treated,closed]){
    theatre.apply(viewFor(run,LAST_TICK));
    const hit=positionTrace(beamTrace,run);
    assert.equal(cast(new T.Vector3(0,1.7575,-3.3),new T.Vector3(hit.x,hit.y,hit.z),beam)?.object,beam);
    const y=plumbToe.y+headroom(run);
    for(const dx of [-.1,0,.1]){
     const p=new T.Vector3(plumbToe.x+dx,y+.006,plumbToe.z);
     assert.equal(cast(eye,p,beam)?.object,beam)
    }
   }
   assert.deepEqual(read(g),copy);assert.deepEqual(read(geo),before);
   const disposed=[0,0,0,0];
   [g,m,geo,original].forEach((a,i)=>a.addEventListener('dispose',()=>disposed[i]++));
   module.dispose();module.dispose();
   assert.deepEqual(disposed,[1,1,0,0]);assert.deepEqual(beam.children,previous);
   const again=createBeamShoes(beam,quality);
   try{assert.deepEqual(read(again.root.geometry),copy)}finally{again.dispose()}
   ctx.diagnostic(JSON.stringify({quality,bytes,poses:poses.length,states:states.size,wedgeClear,guideClear,offset,...fit}))
  }finally{module.dispose();jamb.dispose();theatre.dispose()}
 })
}
