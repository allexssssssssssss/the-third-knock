import {test} from 'node:test';
import assert from 'node:assert/strict';
import {FPS,LAST_TICK,NIGHT,SITE,type Run} from '../../src/contracts';
import {simulate} from '../../src/sim';
import {canStand,floorEntries,floorStart} from '../../src/director/walkFloor';
import {debrisAllows,nearestDebrisFree} from '../../src/afterFloor';
import {routes} from '../../tools/afterFloor/routes';

const ten=simulate({...NIGHT});
const forty=simulate({...NIGHT,work:'hire'});
const sixtyTwo=simulate({...NIGHT,work:'hire',fabric:'treated'});
const sixtyFour=simulate({...NIGHT,work:'hire',fabric:'treated',care:'neglect',water:'pump'});
const plans=[ten,forty,sixtyTwo,sixtyFour];

test('both sides of a live comparison retain eye clearance from the tilted roll',()=>{
 for(const z of [-3.079,-2.98,-2.71,-2.70,-2.65,-2.43,-2.401]){
  assert.ok(!canStand('backstage',-6.219,z)&&!canStand('backstage',-6.2,z));
  assert.ok(!canStand('backstage',-5.981,z));
  // At the two deepest positions the first wing already blocks both sides.
  assert.equal(canStand('backstage',-5.98,z),z>=-2.71);
  assert.equal(canStand('backstage',6.2,z),z>=-2.71)
 }
 assert.ok(canStand('backstage',-6.2,-2.4));
 assert.ok(canStand('backstage',-4.45,-2.67))
});

test('The broken fitting and the hall are independent of scenery and stored flats',()=>{
 assert.deepEqual(plans.map(run=>run.estimate.cost),[10,40,62,64]);
 const [x,,z]=SITE.lamp;
 assert.equal(canStand('house',x,z),false); // already inside the stall rows
 for(const [a,b] of [[x,z],[-2.49,9.3],[2.65,11],[1.7,12.38],[-.5,7.99],[-4.53,11.75],[0,20.9]]){
  assert.equal(debrisAllows(ten,'house',a,b),false);
  for(const run of [forty,sixtyTwo,sixtyFour])assert.equal(debrisAllows(run,'house',a,b),true)
 }
 // The tests below use the original walkable floor on both sides.
 for(const [a,b] of [[0,-9.8],[1.1,-10.9],[-1,-10.9],[0,-12.1],[-3.9,-14.9],[5.3,-4]]){
  assert.ok(canStand('backstage',a,b),[a,b].join(','));
  for(const run of plans)assert.equal(debrisAllows(run,'backstage',a,b),run.estimate.cost>=62,[run.estimate.cost,a,b].join(','))
 }
 // Live playback can move the roll while the visitor stays put. Its
 // swept guard is stronger than the stock-only debris mask below.
 for(const run of plans)assert.equal(debrisAllows(run,'backstage',-6.2,-2.65),run.estimate.cost>=62);
 const depot={...forty,input:{...forty.input,store:'depot' as const}};
 assert.equal(debrisAllows(depot,'backstage',-6.2,-2.65),true);
 assert.equal(debrisAllows(depot,'backstage',1.1,-10.9),false);
 assert.equal(debrisAllows(ten,'backstage',1,-6.56),false);
 assert.equal(debrisAllows(forty,'backstage',1,-6.56),true);
 for(const run of plans){
  // Behind the cloth, between the two prop feet. A large box would seal it.
  for(const [a,b] of [[0,-10.83],[-2.7,-10.3],[0,-1.6],[-3.1,-15.92],[0,-3.3]]){
   assert.ok(canStand('backstage',a,b)&&debrisAllows(run,'backstage',a,b))
  }
  for(const room of ['box','doors','street','gallery',''])
   assert.equal(debrisAllows(run,room,x,z),true)
 }
});

test('A later loss cannot retroactively put the ceiling and the lamp underfoot',()=>{
 const partial=(age:number):Run=>({...ten,events:ten.events.filter(e=>e.kind==='lost'&&e.zone==='roof')
  .map(e=>({...e,tick:LAST_TICK-Math.round(age*FPS)}))});
 const early=partial(.3),impact=partial(3),latched=partial(6);
 assert.ok(debrisAllows(early,'house',0,SITE.lamp[2]));
 assert.ok(!debrisAllows(impact,'house',0,SITE.lamp[2]));
 const f=floorStart('house');
 assert.ok(debrisAllows(impact,'house',f.x,f.z));
 assert.ok(!debrisAllows(latched,'house',f.x,f.z));
 assert.ok(debrisAllows(early,'house',0,SITE.lamp[2]))
});

test('Local correction preserves all valid starts and avoids the pocket at the rail',()=>{
 const front=floorStart('house');
 assert.ok(!debrisAllows(ten,'house',front.x,front.z));
 for(const run of plans)for(const room of ['house','backstage'] as const)for(const e of floorEntries(room)){
  const p=nearestDebrisFree(run,room,e.x,e.z);
  assert.ok(p&&canStand(room,p.x,p.z)&&debrisAllows(run,room,p.x,p.z));
  const d=Math.hypot(p.x-e.x,p.z-e.z);
  assert.ok(d<=1.4);
  assert.equal(d>0,run===ten&&e.id==='front')
 }
 assert.equal(nearestDebrisFree(ten,'house',0,SITE.lamp[2]),null);
 assert.equal(nearestDebrisFree(ten,'backstage',NaN,0),null);
 assert.deepEqual(nearestDebrisFree(ten,'box',1,3),{x:1,z:3});
 const p=nearestDebrisFree(ten,'backstage',0,-9.6);
 assert.ok(p&&Math.hypot(p.x,p.z+9.6)<.7&&debrisAllows(ten,'backstage',p.x,p.z))
});

test('Flood on real floors connects the entrances to the traces and preserves unburned aisles',()=>{
 for(const r of plans)for(const room of ['house','backstage'] as const){
  const {areas,entries,views,base,available,reached}=routes(room,r);
  const component=(id:string)=>entries.find(e=>e.id===id)!.area;
  for(const entry of entries){
   assert.ok(entry.area>0,entry.id);
   assert.ok(areas.find(a=>a.id===entry.area)!.m2>.9,entry.id)
  }
  assert.equal(base>available,room==='house'?r===ten:r===ten||r===forty);
  if(room==='backstage'){
   assert.equal(reached,available);
   assert.ok(views.every(v=>v.area===component('stage')))
  }else{
   for(const v of views.filter(v=>v.id==='ring'||v.id==='orchestra'))assert.equal(v.area,component('front'));
   assert.equal(views.find(v=>v.id==='foyer')!.area,component('vestibule'));
   for(const side of ['east','west'])assert.equal(component(side+'-pit')===component(side+'-stair'),r!==ten);
   assert.notEqual(component('vestibule'),component('front'));
   if(r!==ten)assert.equal(reached,available)
  }
 }
});
