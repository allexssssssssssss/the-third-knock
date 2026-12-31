import {test} from 'node:test';
import assert from 'node:assert/strict';
import {LAST_TICK,NIGHT} from '../../src/contracts';
import {canStand,floorEntries,pitBend} from '../../src/director/walkFloor';
import {Walk} from '../../src/app/walk';
import {Inspection} from '../../src/app/inspection';
import {Game} from '../../src/app/session';
import {routes} from '../../tools/afterFloor/routes';
import {inspect,lead,step} from '../../tools/walkAccess/clearance';

const game=new Game({quick:true,replay:false,premiere:true},{lang:'ru',quality:'low',audio:false,stable:false},()=>{});
game.pair.input={...NIGHT,work:'hire',fabric:'treated'};
game.pair.run('smoke-first');game.pair.seek(LAST_TICK);
const runs=[game.pair.base,game.pair.choice] as const;
assert.deepEqual(runs.map(r=>r.estimate.cost),[10,62]);

for(const quality of ['low','high'] as const)test(quality+' real wood, velvet, lanterns and surviving obstacles leave a turning lane',()=>{
 for(const {layer,approaches} of inspect(quality,runs))for(const a of approaches){
  // The distance to a closed set changes by at most the length travelled.
  // Deduct half the sampling pitch, even at the sharpest corner.
  const where=[quality,layer,a.side].join(' ');
  assert.ok(a.seat.r-step/2>=.14,'seat '+where);
  assert.ok(a.bend.r-step/2>=.18,'lamp bracket or debris '+where);
  if(a.approach)assert.ok(a.approach.r-step/2>=.16,'approach '+where);
  if(a.rearWitness)assert.ok(a.rearWitness.r<.28,'recheck rear aisle '+where)
 }
});

test('the working bend passes the first rank and both returns, without exposing the orchestra pit',()=>{
 for(const side of [-1,1] as const){
  const line=pitBend(side);
  for(let i=1;i<line.length;i++){
   const [x,z]=line[i-1],[u,v]=line[i],n=Math.ceil(Math.hypot(u-x,v-z)/.002);
   for(let j=0;j<=n;j++)assert.ok(canStand('house',x+(u-x)*j/n,z+(v-z)*j/n))
  }
  for(const [x,z] of [[0,4.02],[4.35,4.02],[5.6,3.48],[5.81,3.22],[6.08,4.26],[6.8,4.55],[2.64,18.03]])
   assert.equal(canStand('house',x*side,z),false,[x,z].join(' '))
 }
});

test('the east bend still reaches the lamp after the collapse, no shortcut through the west slab',()=>{
 for(const run of [null,...runs]){
  const {entries}=routes('house',run,40);
  const group=(id:string)=>entries.find(e=>e.id===id)!.area;
  for(const e of floorEntries('house'))assert.ok(group(e.id)>0);
  for(const e of ['east-pit','west-pit','east-stair','west-stair','vestibule']){
   const expected=e==='east-pit'||e!=='vestibule'&&run!==runs[0];
   assert.equal(group(e)===group('front'),expected,e+' '+run?.estimate.cost)
  }
 }
});

test('walk the plotted return from the inspection point and back, with real per-step collisions',()=>{
 for(const layer of ['before','base','after'])for(const hz of [30,120]){
  const trip=new Inspection(game,'finish'),walk=new Walk('house',false,LAST_TICK,trip);
  trip.switch(walk,layer);
  for(const side of [-1,1] as const){
   if(layer==='base'&&side<0)continue;
   assert.ok(walk.visit('house/front'));
   const path=lead(side).map(([x,z])=>({x,z}));
   assert.deepEqual(path[0],{x:walk.x,z:walk.z});
   for(const leg of [path,[...path].reverse()]){
    assert.ok(walk.walkTo(leg.slice(1),hz===120));
    let count=0;
    while(walk.walking){
     const {x,z}=walk;
     walk.advance(1/hz);
     assert.ok(canStand('house',walk.x,walk.z)&&trip.permits('house',walk.x,walk.z));
     assert.ok(Math.hypot(walk.x-x,walk.z-z)<2.1/hz&&++count<12*hz)
    }
    assert.deepEqual({x:walk.x,z:walk.z},leg.at(-1));
   }
  }
 }
});
