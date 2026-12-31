import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Vector4} from 'three';
import {LAST_TICK,NIGHT} from '../../src/contracts';
import {simulate} from '../../src/sim';
import {viewFor} from '../../src/app/experiment';
import {historyView} from '../../src/director/score';
import {atmosphere} from '../../src/director/air';
import {glassLighting} from '../../src/director/glassLight';
import {ashWash,exposureLoss,modelMorning,stripLoss} from '../../src/director/afterlight';
import {createTheatre} from '../../src/theatre';

const base=simulate(NIGHT),other=simulate({...NIGHT,work:'hire'});
test('The two trials share sunrise even if the hall roofs fail at different times',()=>{
 let last=0,opening=0,wash=0;
 for(let tick=0;tick<=LAST_TICK;tick++){
  const a=viewFor(base,tick),b=viewFor(other,tick),d=modelMorning(a);
  assert.equal(modelMorning(b),d);
  assert.ok(Math.abs(atmosphere(a,base.at(tick)).day-.89*d)<1e-10);
  const x=exposureLoss(a),cool=ashWash(a);
  assert.ok(x>=opening-1e-8&&x-opening<.06,'exposure at '+tick);
  assert.ok(d>=last&&d-last<.01);
  assert.ok(cool>=wash-1e-8&&cool-wash<.01);
  opening=x;wash=cool;last=d
 }
 assert.equal(last,1);assert.equal(opening,1);assert.equal(wash,1);
 assert.equal(stripLoss(historyView(1.87)),0);
 assert.equal(stripLoss(historyView(28.6)),0);
 assert.equal(stripLoss(historyView(149.2)),1)
});

for(const q of ['low','high'] as const)test(q+' | status alone cannot remove the gilt, timber, velvet or change the light in the glass',()=>{
 const scene=createTheatre(q);
 try{
  const v=viewFor(base,1654);
  assert.equal(v.era,'ruin');
  const held={...v,era:'night' as const};
  const frame=base.at(1654);
  const appearance=(a:typeof v)=>{
   scene.apply(a);
   const names:string[]=[];
   scene.root.traverseVisible(o=>{if('isMesh' in o)names.push(o.name)});
   const lighting=glassLighting(a,atmosphere(a,frame),undefined,new Vector4());
   return {names,lighting,wash:ashWash(a),loss:exposureLoss(a),dress:stripLoss(a)}
  };
  const full=appearance(v);
  assert.deepEqual(appearance(held),full);
  assert.ok(full.wash<.05);
  assert.equal(full.dress,1);
  assert.equal(full.names.includes('proscenium_gilt'),false);
  const justBefore=appearance(viewFor(base,1653));
  assert.ok(justBefore.dress>.999);
  const intact=appearance(viewFor(base,0));
  assert.equal(intact.loss,0);
  assert.ok(intact.names.includes('proscenium_gilt'));
  assert.ok(intact.names.includes('proscenium_velvet_panels'));
  assert.deepEqual(appearance(v),full)
 }finally{scene.dispose()}
});
