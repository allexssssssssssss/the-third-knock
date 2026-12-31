import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {createTheatre} from '../../src/theatre';
import {auditCredits,catalogue} from '../../src/director/provenance';
import {Cast,blowHeight} from '../../src/director/actors';
import {Air} from '../../src/director/air';
import {BLOWS} from '../../src/director/score';
import {Lens,storyCamera} from '../../src/director/camera';
import {SITE} from '../../src/contracts';

test('catalogue separates measured spans, approximate meshes, staging and fictional protection',()=>{
 for(const q of ['low','high'] as const){
  const theatre=createTheatre(q),cast=new Cast(q),air=new Air();
  assert.throws(()=>auditCredits(theatre.root));
  catalogue(theatre.root,cast.group,air.group);
  const report=auditCredits(theatre.root);
  assert.equal(report.documented,0);
  assert.equal(theatre.root.userData.dimensions.evidence,'documented');
  assert.ok(report.estimate>25&&report.invented>8);
  for(const id of ['device_sheet','hero_notch'])assert.equal(theatre.root.getObjectByName(id)?.userData.evidence,'invented');
  assert.ok(auditCredits(cast.group).invented>40);assert.ok(auditCredits(air.group).invented>5);
  theatre.dispose();cast.dispose();air.dispose()
 }
});
test('no moving prop misses its mark, even after an unordered seek',()=>{
 const cast=new Cast('high'),lens=new Lens();
 for(const t of [154.53,22.53,69.53,22.53]){
  for(const dt of [-.24,0,.22]){
   lens.set(storyCamera(t+dt),1366,768);cast.apply(lens.camera,t+dt,'past');
   const tip=cast.group.getObjectByName('contact_baton_foot')!.getWorldPosition(new Vector3());
   const h=tip.y-SITE.notch[1];
   assert.ok(Math.abs(tip.x-SITE.notch[0])<.0001&&Math.abs(tip.z-SITE.notch[2])<.0001);
   assert.ok(dt===0?h>=0&&h<.005:h>.035)
  }
 }
 assert.ok(blowHeight(-.1)>blowHeight(0));
 for(const t of BLOWS)for(const w of [390,1440]){
  lens.set(storyCamera(t),w,820);
  assert.ok(lens.project(SITE.notch).on)
 }
 cast.dispose()
});
test('camera rounds the chandelier and section plane remains readable',()=>{
 for(let i=0;i<228;i++){
  const [x,y,z]=storyCamera(2.8+i*.01).pos;
  if(y<3.42)assert.ok(Math.hypot(x-SITE.lamp[0],z-SITE.lamp[2])>2.6);
 }
 for(const [w,h] of [[390,844],[1440,810],[812,375]]){
  const lens=new Lens();lens.set(storyCamera(99),w,h);
  for(const p of [[0,18.25,10.3],[0,-1,22],[0,19,-24]] as const)assert.ok(lens.project(p).on);
 }
})
