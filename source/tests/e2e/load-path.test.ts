import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {FPS,LAST_TICK,NIGHT,SITE} from '../../src/contracts';
import {simulate,DOSE_LOST} from '../../src/sim';
import {GRAVITY_MPS2 as gravity,debrisSupportHeight,fractureAt} from '../../src/kinetics';
import {frameJoint,framePose,tearStrength,tie} from '../../src/director/roofFrame';
import {strip,placeStrip,pose,roofs} from '../../src/director/roofMotion';
import {DomeSkin} from '../../src/director/domeSkin';
import {LampWreck,contactTime} from '../../src/director/lampWreck';
import {streetAt} from '../../src/director/streetTime';
import {historyView} from '../../src/director/score';
import {viewFor} from '../../src/app/experiment';
import {OneChange} from '../../src/app/oneChange';
import {landmark,structureAt} from '../../src/app/roofReading';
import {createTheatre} from '../../src/theatre';
const sides=[-1,1],covers=['hall','stage'] as const;
const close=(a:number,b:number,e=.000001)=>assert.ok(Math.abs(a-b)<e,Math.abs(a-b)+' discrepancy between '+a+' and '+b);
const control=simulate({...NIGHT}),trial=simulate({...NIGHT,store:'depot'});

test('trusses keep the same joint until release, then follow gravity to their own floor',()=>{
 const m=new T.Matrix4(),p=new T.Vector3(),other=new T.Matrix4();
 for(const c of covers)for(const side of sides)for(let i=0;i<=8;i++){
  const j=frameJoint(c,side,i),cut=j.delay+j.split,r=roofs[c];
  assert.equal(j.fixed,i===0||i===8);
  assert.equal(tearStrength(j,cut),0);assert.equal(tearStrength(j,cut+.4),j.fixed?0:1);
  assert.deepEqual(framePose(j,cut-.001,false,m,1),framePose(j,cut-.001,true,other,1));
  assert.ok(framePose(j,cut+1e-8,true,m,1).elements.every((x,k)=>Math.abs(x-other.elements[k])<.03));
  if(j.fixed){assert.deepEqual(framePose(j,-1,true,m),framePose(j,8,true,other,1));continue}
  const y=(u:number)=>p.set(j.cx,j.cy,0).applyMatrix4(framePose(j,cut+u,true,m,1)).y;
  close((y(.3)-2*y(.2)+y(.1))/.01,-gravity);
  const hit=cut+j.hit;
  let bottom=Infinity;
  for(const x of [j.cut,tie])bottom=Math.min(bottom,p.set(x,0,0).applyMatrix4(framePose(j,hit,true,m)).y);
  close(bottom,j.bed);
  for(let n=0;n<=360;n++){
   framePose(j,n/60,true,m,1);close(m.determinant(),1);
   for(const x of [j.cut,tie])for(const y of [0,j.rise*x/tie]){
    p.set(x,y,0).applyMatrix4(m);
    assert.ok(p.y>=j.bed-.000002&&Math.abs(p.x)<14.51);
    assert.ok(p.z>=r.start-r.span&&p.z<=r.start)
   }
  }
  assert.deepEqual(framePose(j,6,true,m,1),framePose(j,16,true,other,1));
  framePose(j,.8,true,m,1);assert.deepEqual(framePose(j,6,true,m,1),other)
 }
});

test('all 512 slate groups inherit their hinge velocity, retain a wall edge or come to rest',()=>{
 let held=0,detached=0;
 for(const c of covers)for(const side of sides)for(let i=0;i<32;i++)for(let k=0;k<4;k++){
  const a=strip(c,side,i,k,32),at=(t:number)=>placeStrip(a,t,pose(),1);
  const end=at(6);assert.deepEqual(end,at(20));
  if(a.anchor||a.stopped){
   held++;assert.equal(end.drop,0);assert.ok(end.y>16);
   if(a.anchor)close(end.x+side*a.length*.5*Math.cos(end.angle),side*a.originX);
   continue
  }
  detached++;
  const loose=a.delay+.212+.213*a.bell+.076*a.seed;
  const p=at(loose),before=at(loose-.00001),after=at(loose+.00001);
  for(const key of ['x','y'] as const)close((after[key]-p[key])*1e5,(p[key]-before[key])*1e5,.001);
  close((at(loose+.3).y-2*at(loose+.2).y+at(loose+.1).y)/.01,-gravity);
  assert.ok(end.y>.91&&end.y<1.4);
  assert.equal(end.twist,0);assert.equal(end.angle,0)
 }
 assert.ok(held>128&&detached>330);assert.equal(held+detached,512)
});

test('the warning is driven by accumulated exposure, not future losses',()=>{
 const sample=(tick:number)=>streetAt({run:control,view:viewFor(control,tick),frame:control.at(tick)});
 const heat=sample(1250),warning=sample(1510);
 assert.equal(sample(0).strain.hall,0);
 assert.ok(heat.strain.hall<warning.strain.hall&&warning.strain.hall<1);
 assert.ok(warning.release.hall<0);assert.equal(sample(1561).strain.hall,1);
 const p=strip('hall',1,14,3,32);
 const a=placeStrip(p,-2,pose(),0),b=placeStrip(p,-2,pose(),warning.strain.hall);
 assert.ok(a.y>b.y&&a.y-b.y<.35);assert.equal(b.fracture,0);
 assert.equal(sample(LAST_TICK).heat.roof,0)
});

for(const level of ['low','high'] as const){
 test(level+' / plaster, boards and light aperture restore on reverse seeks',()=>{
  const mat=new T.MeshStandardMaterial();
  const skin=new DomeSkin(level,mat),frame=new T.Mesh(new T.BoxGeometry(1,1,1),mat);
  const mask=skin.transmission(frame);
  const patch=skin.root.getObjectByName('plafond_fallen_plaster') as T.Mesh;
  const boards=skin.root.getObjectByName('plafond_split_laths') as T.InstancedMesh;
  try{
   const field=mask.image.data,clear=field.filter(x=>x!==0).length;
   assert.ok(clear>field.length*.14&&clear<field.length*.58);
   assert.equal(skin.leaves.length,72);
   assert.equal(skin.leaves.filter(a=>a.seat).length,24);
   for(const leaf of skin.leaves){
    const centre=(t:number)=>leaf.origin.clone().applyMatrix4(leaf.at(t));
    assert.deepEqual(leaf.at(leaf.delay),new T.Matrix4());
    if(leaf.seat){assert.ok(centre(6).y>14);continue}
    assert.ok(leaf.hit>2.19&&leaf.hit<4.2);
    const t=leaf.delay+.72;
    close((centre(t+.2).y-2*centre(t+.1).y+centre(t).y)/.01,-gravity);
    const place=centre(7);assert.ok(place.y>=debrisSupportHeight(place.x,place.z,'roof')-.08&&place.y<1.6);
    const last=centre(leaf.hit-1e-5);assert.ok(last.distanceTo(centre(leaf.hit+1e-5))<.001)
   }
   const snapshot=(t:number)=>{
    skin.apply(t);
    const a=patch.geometry.getAttribute('position').array;
    assert.ok(a.every(Number.isFinite)&&boards.instanceMatrix.array.every(Number.isFinite));
    return [a.slice(),boards.instanceMatrix.array.slice()]
   };
   const end=snapshot(8),rise=snapshot(0),fall=snapshot(2.95);
   assert.notDeepEqual(end,rise);assert.notDeepEqual(fall,rise);
   assert.deepEqual(snapshot(8),end);assert.deepEqual(snapshot(2.95),fall);assert.deepEqual(snapshot(0),rise)
  }finally{mask.dispose();skin.dispose();frame.geometry.dispose();mat.dispose()}
 });
 test(level+' / the chandelier deforms only on impact, including alternate and reverse views',()=>{
  const theatre=createTheatre(level),wreck=new LampWreck(theatre.root);
  const frame=theatre.root.getObjectByName('lamp_brass_frame') as T.Mesh;
  const glass=theatre.root.getObjectByName('lamp_crystal_prisms') as T.InstancedMesh;
  const snapshot=(time:number,isTrial=false)=>{
   const v=isTrial?viewFor(control,time):historyView(time);
   const impact=isTrial?fractureAt(control,time).lampSeconds:null;
   theatre.apply(v);wreck.apply(v,impact);
   const p=frame.geometry.getAttribute('position').array;
   assert.ok(p.every(Number.isFinite)&&glass.instanceMatrix.array.every(Number.isFinite));
   return [p.slice(),glass.instanceMatrix.array.slice()]
  };
  try{
   const clean=snapshot(0);
   assert.ok(contactTime(historyView(2.8),null)<0);
   for(const t of [2.8,3.5,125.68,125.7])assert.deepEqual(snapshot(t),clean);
   const hit=fractureAt(control,LAST_TICK).lampImpact!;
   assert.deepEqual(snapshot(Math.floor(hit),true),clean);
   const bent=snapshot(Math.ceil(hit)+4,true);
   assert.notDeepEqual(bent[0],clean[0]);assert.notDeepEqual(bent[1],clean[1]);
   const wreckage=snapshot(LAST_TICK,true);
   assert.deepEqual(snapshot(145.5),wreckage);
   assert.deepEqual(snapshot(2.8),clean);assert.deepEqual(snapshot(Math.ceil(hit)+4,true),bent);
   assert.deepEqual(snapshot(0),clean);assert.deepEqual(snapshot(159.7),wreckage);
   assert.ok((theatre.root.getObjectByName('lamp_body')!).position.y<=SITE.lampStopBottom+.000001)
  }finally{wreck.dispose();theatre.dispose()}
 })
}

test('a cutaway follows the selected control only, including dose, breach, peak and precise jump back to the camera',()=>{
 const d=new OneChange(trial);
 d.toggleSheet();assert.ok(d.sheet);
 assert.deepEqual(d.studyMoment,{tick:1561,kind:'loss'});
 d.move('cue');assert.equal(d.tick,1561);
 for(const z of ['stage','hall','roof'] as const)for(const r of [d.trial,d.selected.control]){
  const m=landmark(r,z);
  let previous=0;
  for(let tick=0;tick<=LAST_TICK;tick++){
   const p=structureAt(r,tick,z);
   assert.equal(p.heat,r.at(tick).zones[z].heat);assert.equal(p.limit,DOSE_LOST[z]);
   assert.equal(p.dose>=p.limit,p.damage==='lost');assert.ok(p.dose>=previous);previous=p.dose;
   if(m.kind==='peak')assert.ok(p.heat<=r.at(m.tick).zones[z].heat);
   else if(tick===m.tick)assert.equal(p.damage,'lost')
  }
 }
 d.toggle();d.advance(105/FPS);assert.equal(d.tick,1666);
 assert.equal(structureAt(d.selected.control,d.tick,'roof').ex.opening,1);
 assert.equal(structureAt(d.trial,d.tick,'roof').ex.opening,0);
 d.locate('b');assert.equal(d.view,'roofs');assert.equal(d.tick,landmark(trial,'roof').tick);assert.ok(!d.running&&!d.sheet);
 d.toggleSheet();d.part='hall';d.locate('a');assert.equal(d.view,'house');assert.equal(d.tick,1482);
 assert.ok(d.running);d.advance(7.2);assert.equal(d.tick,1587);assert.ok(!d.running);
 d.toggleSheet();d.part='roof';d.locate('a',false);d.advance(10);
 assert.equal(d.tick,1561);assert.ok(!d.running);
 d.move('cue',true);d.advance(.5);assert.equal(d.tick,1576);
 d.seek(1561);d.advance(8);assert.equal(d.tick,1561);assert.ok(!d.running);
 d.move('cue',true);d.advance(.5);d.toggleSheet();d.advance(2);
 assert.ok(!d.running);assert.equal(d.tick,1576)

});
