import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createStreet} from '../../src/street';
import {NIGHT,LAST_TICK,FPS,validView,nextFocus,locationOf,focusOf,type Viewpoint,type Run} from '../../src/contracts';
import {simulate,computeEstimate,getRunTelemetry} from '../../src/sim';
import {encodeReceipt,decodeReceipt} from '../../src/engineering/receipt';
import {END,GATES,historyView,screenTime,scoreTime,toShort} from '../../src/director/score';
import {viewFor,Experiment} from '../../src/app/experiment';
import {galleryCut} from '../../src/director/galleryStage';
import {streetAt,streetCut,outsideLens} from '../../src/director/streetTime';
import {RoofLine} from '../../src/director/roofLine';
import {half,placeStrip,strip,pose,openingAt} from '../../src/director/roofMotion';
import {arcPoint} from '../../src/director/streams';

const near=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-6,a+' ≠ '+b);
const core=simulate(NIGHT);
const moved=simulate({...NIGHT,store:'depot',water:'pump',attic:'partition'});
const protectedHouse=simulate({...NIGHT,work:'delay',care:'repair',fabric:'treated'});
const at=(r:Run,t:number)=>streetAt({view:viewFor(r,t),frame:r.at(t),run:r});
const played=(t:number)=>streetAt({view:historyView(t)});
test('street and yard retain distinct cameras, including both pitches and all four city crew views',()=>{
 const seen=new Set<number>();
 for(const v of ['street','court'] as const){
  let k:Viewpoint=v;
  for(let i=0;i<(v==='street'?7:4);i++){
   assert.equal(locationOf(k),v);assert.equal(focusOf(k),i);
   seen.add(outsideLens(v,i));assert.ok(validView(k,true));assert.ok(!validView(k,false));
   const code=encodeReceipt({input:NIGHT,guess:'smoke-first',angle:k,tick:809,split:.472});
   assert.equal(decodeReceipt(code)?.angle,k);k=nextFocus(k)
  }
  assert.equal(k,v)
 }
 for(const v of ['court5','court6'] as const)seen.add(outsideLens('court',focusOf(v)));
 assert.equal(seen.size,13);assert.equal(outsideLens('street',3),12);
 for(const bad of ['court0','street0','court7','street8','street77','street47','foyer4','court32'])assert.ok(!validView(bad,true))
});
test('exterior cuts never occupy the manual cues, reverse accurately or overlap the three interior rooms',()=>{
 for(const g of GATES)assert.equal(streetCut(g.at,false),null);
 for(let i=0;i<=END*30;i++){
  const t=i/30;
  near(scoreTime(screenTime(t)),t);
  if(streetCut(t,false)){
   assert.equal(streetCut(t,true)?.track,0);
   assert.equal(galleryCut(t,false),null)
  }
 }
 near(toShort(END,true),27);
 assert.ok(screenTime(154)>180&&screenTime(154)<219);
 for(const t of [25.44,33.5,39.5,111,120,122.88,132,140])assert.ok(streetCut(t,false));
 assert.equal(played(25.06).build,0);assert.ok(played(33.56).build>.53&&played(33.56).build<.666);
 assert.equal(played(40).build,1);assert.equal(played(40).age,0);
 assert.equal(played(110).age,1);
 const end=played(141);
 assert.ok(end.day>.76);assert.equal(end.water,0);
 assert.ok(Object.values(end.heat).every(x=>x===0));assert.equal(end.foyer.heat,0)
});
test('the interior tank never starts the street hoses or adds a second fire',()=>{
 const tr=getRunTelemetry(moved)!.service!;
 const k=tr.delivery.findIndex(x=>x>0);
 assert.ok(k>0);
 assert.equal(at(moved,k).water,0);
 for(let i=0;i<=LAST_TICK;i+=7){
  const a=at(core,i),b=at(moved,i);
  assert.equal(a.water,b.water);
  if(a.attack<=.32)assert.equal(a.water,0,'a stream needs a raised ladder');
  if(a.water>.01)assert.ok(a.attack>.32);
  assert.equal(a.day,b.day);assert.equal(a.lamps,b.lamps)
 }
 for(const r of [core,moved,protectedHouse]){
  const last=at(r,LAST_TICK);
  assert.deepEqual(last.heat,{stage:0,hall:0,roof:0});
  assert.equal(last.foyer.heat,0);assert.equal(last.water,0);assert.equal(last.lamps,0);
  assert.equal(last.release.stage>0,r.at(LAST_TICK).zones.stage.damage==='lost');
  assert.equal(last.release.hall>0,r.at(LAST_TICK).zones.roof.damage==='lost')
 }
 assert.equal(computeEstimate(moved.input).cost,45);assert.ok(protectedHouse.saved);
 assert.ok(at(moved,LAST_TICK).release.stage>0&&at(moved,LAST_TICK).release.hall<0);
 assert.equal(at(core,795).release.stage,0);
 near(at(core,1561).release.hall,0);near(at(core,1561+FPS).release.hall,1)
});
test('each roof starts with load loss, rotates about its own eaves and comes to rest on its side of the floor',()=>{
 for(const cover of ['stage','hall'] as const)for(const side of [-1,1])for(let i=0;i<32;i++)for(let j=0;j<4;j++){
  const p=strip(cover,side,i,j,32);
  const sample=pose(),home={...placeStrip(p,-1,sample)};
  assert.equal(openingAt(-1,cover,p.z,side),0);
  assert.equal(openingAt(5,cover,p.z,side),1);
  let last=home.y;
  for(let frame=0;frame<=360;frame++){
   placeStrip(p,frame/60,sample);
   const low=sample.y-p.length*.5*Math.abs(Math.sin(sample.angle))-.248-p.depth*.5*Math.abs(Math.sin(sample.twist));
   assert.ok(low>=.48);assert.ok(Math.abs(sample.y-last)<.423);last=sample.y;
   if(p.anchor){
    near(sample.x+side*p.length*.5*Math.cos(sample.angle),side*half);
    near(sample.y-p.length*.5*Math.sin(sample.angle),p.originY)
   }
  }
  const landed={...sample};
  if(p.stopped){
   // Now a few remnants have bearing on the surviving gable itself.
   assert.ok(p.edge-p.depth/2<=.54&&landed.y>=p.originY);
   near(landed.z,p.z);near(landed.drop,0)
  }else if(!p.anchor){assert.ok(landed.y<1.32);near(landed.twist,0);near(landed.angle,0)}
  assert.deepEqual(placeStrip(p,16,sample),landed);
  assert.deepEqual(placeStrip(p,0,sample),home)
 }
});
for(const q of ['low','high'] as const)test(q+' / real meshes restore after A-B-A at each break, intact roof despite hall loss, water endpoints',()=>{
 const model=createStreet(q),roof=new RoofLine(q,model.root);
 const crown=model.root.getObjectByName('stepped_crown')!;
 try{
  for(const [i,p] of model.jets.entries()){
   for(const u of [0,1])arcPoint(p,i,u).forEach((n,j)=>near(n,u?p.target[j]:p.start[j]));
   assert.ok(arcPoint(p,i,.5)[1]>(p.target[1]+p.start[1])/2)
  }
  const lostHall=at(core,1510);
  assert.ok(lostHall.fall.hall>0&&lostHall.release.hall<0);
  model.apply({...lostHall,fall:{...lostHall.fall,hall:1}});assert.ok(crown.visible);
  const sample=(run:Run,t:number)=>{
   const s=at(run,t);model.apply(s);roof.apply(s);
   return (roof.root.children as T.InstancedMesh[]).map(o=>{
    const n=o.count;
    assert.ok(o.instanceMatrix.array.slice(0,n*16).every(Number.isFinite));
    assert.ok(o.instanceColor!.array.slice(0,n*3).every(Number.isFinite));
    return {n,mat:o.instanceMatrix.array.slice(0,n*16),tint:o.instanceColor!.array.slice(0,n*3)}
   })
  };
  const frames=sample(core,0);assert.equal(frames[0].n,q==='high'?512:256);
  for(const t of [824,858,1240,1585,1612,1640,1800]){
   const a=sample(core,t);
   const b=sample(protectedHouse,t);
   assert.deepEqual(b[0].mat,frames[0].mat);
   assert.notDeepEqual(a[0].mat,b[0].mat);
   assert.deepEqual(sample(core,t),a)
  }
  assert.deepEqual(sample(core,0),frames)
 }finally{roof.dispose();model.dispose()}
});
test('roof replay uses the earliest observed support tick and ignores hall loss',()=>{
 for(const angle of ['court5','court6'] as const){
  assert.equal(locationOf(angle),'court');assert.equal(nextFocus(angle),'court2');
  assert.ok(!validView(angle,false)&&validView(angle,true));
  const saved=encodeReceipt({input:NIGHT,guess:'smoke-first',angle,tick:799,split:.5});
  assert.equal(decodeReceipt(saved)?.angle,angle)
 }
 const p=new Experiment();
 p.base=protectedHouse;p.choice=moved;
 assert.equal(p.roofCue('roof'),null);assert.equal(p.roofCue('stage'),1259);
 p.choice=core;
 assert.equal(p.roofCue('stage'),795);assert.equal(p.roofCue('roof'),1561);
 p.base=core;p.choice=moved;
 assert.equal(p.roofCue('stage'),795);assert.equal(p.roofCue('roof'),1561)
});
test('embers decay after the open fire without changing the measured source',()=>{
 const a=at(core,1613);
 assert.equal(a.heat.hall,0);assert.equal(a.heat.roof,0);assert.ok(a.embers.hall>.3);
 assert.ok(at(core,1648).embers.hall<a.embers.hall);
 for(const s of [played(34),played(141),at(core,0),at(core,LAST_TICK),at(moved,LAST_TICK)]){
  assert.deepEqual(s.embers,{hall:0,stage:0})
 }
});
