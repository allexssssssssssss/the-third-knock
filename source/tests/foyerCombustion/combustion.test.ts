import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {NIGHT,LAST_TICK,FPS,type Run} from '../../src/contracts';
import {simulate} from '../../src/sim';
import {galleryAt} from '../../src/sim/galleries';
import {roomFirePower,VISIBLE_TONGUE} from '../../src/sim/gallerySignal';
import {GalleryStage,annexState} from '../../src/director/galleryStage';
import {chronicleSource,type Transport} from '../../src/director/transport';
import {nightReading} from '../../src/director/nightClock';
import {historyView} from '../../src/director/score';
import {viewFor} from '../../src/app/experiment';
import {exposure,station,hem,rise} from '../../src/foyerCombustion/field';

const classic=simulate(NIGHT);
const depot=simulate({...NIGHT,store:'depot'});
const spared=simulate({...NIGHT,work:'hire',care:'inspect',fabric:'treated'});
const story=chronicleSource();
const sample=(r:Run,t:number)=>galleryAt(r,'foyer',t);
const heat=(r:Run,t:number)=>exposure(r,sample(r,t));

test('an immutable prefix of the existing room flame, including a cold first seek, not damage from soot',()=>{
 for(const r of [classic,story,depot,spared]){
  const last=heat(r,LAST_TICK),events=JSON.stringify(r.events);
  let seconds=0;
  for(let t=0;t<=LAST_TICK;t++){
   const s=sample(r,t),p=roomFirePower(s.glow,s.collapse,5);
   if(p>VISIBLE_TONGUE)seconds+=p/(FPS*roomFirePower(1,0,5));
   assert.equal(exposure(r,s),seconds);
   if(t%57===0)assert.equal(heat(r,LAST_TICK),last)
  }
  assert.equal(last,seconds);
  assert.equal(JSON.stringify(r.events),events)
 }
 assert.ok(heat(story,nightReading(121.34).tick)>3);
 assert.ok(heat(story,nightReading(126.78).tick)>10);
 assert.ok(heat(classic,1800)>7.8);
 assert.equal(heat(depot,1800),0);
 assert.ok(sample(depot,1800).dose>6&&sample(depot,1800).soot>.9);
 assert.equal(heat(spared,1800),0)
});

const camera=new T.PerspectiveCamera();
const gas={uniforms:{roomBounds:{value:new T.Vector4()},roomOpenings:{value:new T.Vector2()},
 fallAgeA:{value:0},spillA:{value:new T.Vector4()}}} as unknown as Transport;
const compile=(m:T.Material)=>{
 const base=m instanceof T.ShaderMaterial?m:T.ShaderLib.standard;
 const code={vertexShader:base.vertexShader,fragmentShader:base.fragmentShader,uniforms:{...base.uniforms}} as Parameters<T.Material['onBeforeCompile']>[0];
 m.onBeforeCompile(code,{} as T.WebGLRenderer);
 return code
};
const get=(g:GalleryStage,name:string)=>g.model.root.getObjectByName(name) as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
const apply=(g:GalleryStage,run:Run,n:number,plate=false)=>g.apply({view:viewFor(run,n),run,frame:run.at(n),plate},camera,gas,'A');
const pose=(g:GalleryStage,t:number)=>g.apply({view:historyView(t)},camera,gas,'A');

for(const q of ['low','high'] as const){
 test(q+' / skirts, cords, pendants and pelmet only, both actual folded hems inside their flame bands',()=>{
  const g=new GalleryStage('foyer',q);
  try{
   const cloth=get(g,'amaranth_orange'),gold=get(g,'gilding');
   const tags=new Set<number>(),arrivals=new Set<number>();
   for(const o of [cloth,gold]){
    const p=o.geometry.getAttribute('position'),uv=o.geometry.getAttribute('uv');
    for(let i=0;i<p.count;i++){
     const part=Math.floor(uv.getX(i));
     tags.add(part);
     if(part<2){assert.equal(o,gold);continue}
     const x=p.getX(i),y=p.getY(i),z=p.getZ(i),bay=Math.round(x/5.2)*5.2;
     assert.ok(z>2.19&&z<2.81);
     if(part<=3){
      const delay=station(bay,Math.sign(x-bay));
      assert.ok(Math.abs(delay-uv.getY(i))<.00001);
      arrivals.add(uv.getY(i))
     }
     if(part===2){
      assert.equal(o,cloth);
      const u=(uv.getX(i)-2)*2.5;
      assert.ok(u>=0&&u<1.00001);
      if(y<.3){
       const fold=Math.cos(2*Math.PI*(4*u+.16*Math.sin(3*u)));
       const h=new T.Vector4();hem(h,0);
       assert.ok(Math.abs(y-(.22+.042*fold))<1e-5);
       assert.ok(Math.abs(x-bay-Math.sign(x-bay)*(1.91*u+h.x*(1-u)))<1e-5);
       assert.ok(Math.abs(z-(2.54+.137*fold*(1-.76*Math.exp(-(.36**2)/.017))-.065*Math.sin(u)))<1e-5)
      }
     }else if(part===3){
      assert.equal(o,gold);assert.ok(y>1&&y<2.1)
     }else if(part===4||part===5){
      assert.ok(y>4.1&&y<=5.151)
     }else assert.fail('unexpected textile marker '+part)
    }
   }
   assert.ok(tags.has(0)&&tags.has(2)&&tags.has(3)&&tags.has(4)&&tags.has(5));
   assert.equal(arrivals.size,14);
   const live=g.scene.getObjectsByProperty('name','stage-radiance') as T.Mesh<T.BoxGeometry,T.ShaderMaterial>[];
   assert.equal(live.length,7);
   const drapes=live.filter(o=>o.position.z>0);assert.equal(drapes.length,2);
   for(const [k,o] of drapes.entries()){
    const {lo,span}=o.material.uniforms;
    const box=new T.Box3(lo.value,lo.value.clone().add(span.value));
    const p=cloth.geometry.getAttribute('position'),uv=cloth.geometry.getAttribute('uv');
    let n=0;
    for(let j=0;j<p.count;j++){
     if(Math.floor(uv.getX(j))!==2||p.getY(j)>.3)continue;
     const x=p.getX(j);
     if(k===0?Math.abs(x+5.2)>2:Math.abs(x-2.6)>2.1)continue;
     assert.ok(box.containsPoint(new T.Vector3().fromBufferAttribute(p,j)));n++
    }
    assert.equal(n,2*(q==='high'?31:17));
    const shader=compile(o.material);
    assert.match(shader.fragmentShader,/float tearLine/);
    assert.match(shader.fragmentShader,/for\(int i=0;i<FIRE_STEPS/);
    assert.equal(o.material.defines?.FIRE_STEPS,q==='high'?19:9)
   }
  }finally{g.dispose()}
 });

 test(q+' / chapter, experiment, cold survey, reverse and a second trial restore the same field',()=>{
  const g=new GalleryStage('foyer',q);
  try{
   const uniforms=compile(get(g,'amaranth_orange').material).uniforms;
   const burn=uniforms.foyerBurn.value as T.Vector4;
   for(const name of ['gilding','leaf_0_-1','joinery','envelope','pavement']){
    const sh=compile(get(g,name).material);
    assert.equal(sh.uniforms.foyerBurn.value,burn);
    assert.ok(sh.fragmentShader.includes('foyerBurn.x'))
   }
   const live=g.scene.getObjectsByProperty('name','stage-radiance') as T.Mesh<T.BoxGeometry,T.ShaderMaterial>[];
   const vols=live.map(o=>compile(o.material).uniforms);
   const stamp=()=>[burn.toArray(),live.map(o=>o.visible),
    vols.map(u=>u.foyerLeft?[u.foyerLeft.value.toArray(),u.foyerRight.value.toArray()]:u.foyerLeaf.value.toArray())];
   pose(g,56.1);
   assert.deepEqual(burn.toArray(),[0,0,0,0]);
   assert.ok(live.every(o=>!o.visible));
   pose(g,126.78);const late=stamp();
   const state=annexState('foyer',{view:historyView(126.78)});
   const n=nightReading(126.78).tick;
   assert.equal(burn.x,heat(story,n));
   assert.equal(state.collapse<.01,true);
   assert.equal(sample(story,n).collapse,1);
   assert.ok(vols[5].foyerLeft.value.w===0&&vols[5].foyerRight.value.w===0);
   pose(g,121.86);const early=stamp();
   assert.ok(vols[5].foyerLeft.value.w>0&&vols[5].foyerRight.value.w>0);
   const riseAtA=(vols[5].foyerLeft.value as T.Vector4).y;
   assert.ok(riseAtA>vols[5].foyerRight.value.y);
   assert.ok(Math.abs(.22+4.9*riseAtA-rise*(burn.x-station(-5.2,-1)))<1e-5);
   apply(g,classic,1400);const peak=stamp();
   assert.ok(live.some(o=>o.visible));
   const elapsed=burn.x;
   apply(g,classic,1400,true);
   assert.equal(burn.x,elapsed);assert.equal(burn.w,0);
   assert.ok(live.every(o=>!o.visible));
   apply(g,classic,1800,true);
   assert.ok(burn.x>7.8&&burn.y>0&&burn.w===0);
   apply(g,depot,1800,true);
   assert.equal(burn.x,0);assert.ok(burn.y>.9);
   apply(g,spared,1800,true);assert.equal(burn.x,0);
   assert.ok(live.every(o=>!o.visible));
   for(let i=0;i<3;i++){
    pose(g,121.86);assert.deepEqual(stamp(),early);
    apply(g,classic,1400);assert.deepEqual(stamp(),peak);
    pose(g,126.78);assert.deepEqual(stamp(),late);
    pose(g,56.1);assert.deepEqual(burn.toArray(),[0,0,0,0]);
   }
  }finally{g.dispose()}
 });
}
