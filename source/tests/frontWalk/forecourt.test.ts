import {test} from 'node:test';
import assert from 'node:assert/strict';
import {NIGHT,LAST_TICK} from '../../src/contracts';
import {Game} from '../../src/app/session';
import {Walk} from '../../src/app/walk';
import {Inspection} from '../../src/app/inspection';
import {canStroll,frontBounds,frontEntries,frontEye,frontKnots,frontStrip,nearestFront,openKnots} from '../../src/frontWalk';
import {lengths,survey,switches} from '../../tools/frontWalk/check';

const game=new Game({quick:true,premiere:true,replay:false},{lang:'en',quality:'low',audio:false,stable:false},()=>{});
game.pair.input={...NIGHT,work:'hire',fabric:'treated'};
assert.ok(game.pair.run('smoke-first'));
game.pair.seek(LAST_TICK);
const runs=[game.pair.base,game.pair.choice];
assert.deepEqual(runs.map(r=>r.estimate.cost),[10,62]);

const close=(u:number,v:number,tol=1e-6)=>assert.ok(Math.abs(u-v)<tol,[u,v].join(' ≠ '));
const xy=({x,z}:{x:number;z:number})=>({x,z});

test('the pavement, recess and narrow return remain one strip on both visits',()=>{
 const [x0,z0,x1,z1]=frontBounds;
 const [pavement,porch]=frontEntries;
 assert.deepEqual(frontEntries.map(e=>e.id),['pavement','porch']);
 assert.equal(porch.yaw,Math.PI);
 for(const d of [false,true]){
  for(const [x,z] of [[x0-.01,1],[x1+.01,1],[0,z0-.01],[-10,z1+.01],[NaN,0],[-10,NaN],
    [Infinity,-Infinity],[-2.6,0],[-10.38,7.89]])assert.ok(!canStroll(x,z,d));
  for(const {x,z} of frontEntries)assert.ok(canStroll(x,z,d));
  for(let i=0;i<frontStrip.length;i++){
   const [x,a,b]=frontStrip[i];
   if(i)assert.ok(x>frontStrip[i-1][0]);
   assert.ok(b-a>.09);
   assert.ok(canStroll(x,a,d)&&canStroll(x,d?b:z1,d));
   assert.ok(!canStroll(x,a-.00001,d));
   if(d)assert.ok(!canStroll(x,b+.00001,d))
  }
  const line=d?frontKnots:openKnots;
  assert.deepEqual(line[0],xy(porch));
  assert.deepEqual(line.at(-1),xy(pavement));
  for(let i=1;i<line.length;i++){
   const a=line[i-1],b=line[i],dx=b.x-a.x,dz=b.z-a.z;
   const n=Math.ceil(Math.hypot(dx,dz)/.003);
   for(let j=0;j<=n;j++)assert.ok(canStroll(a.x+dx*j/n,a.z+dz*j/n,d))
  }
 }
 assert.ok(!canStroll(0,4.06)&&canStroll(0,4.06,false));
 const {intact,damaged}=lengths();
 assert.ok(intact.area>85&&damaged.area>30&&intact.route<damaged.route)
});

test('eye follows both nosings and the narrow vestibule joint in either direction',()=>{
 close(frontEye(0,-.35),.494+1.62);
 close(frontEye(0,.2),.4705+1.62);
 close(frontEye(-9.55,.655),.3305+1.62,.0005);
 close(frontEye(-9.55,7.18),.172+1.62);
 for(let i=-600;i<1420;i++){
  const a=frontEye(-9.55,i/1000),b=frontEye(0,(i+1)/1000);
  assert.ok(b<=a&&a-b<.00065);
  assert.equal(a,frontEye(0,i/1000))
 }
});

test('switching projects onto the nearest surviving edge and only moves occupied points',()=>{
 const {count,moved}=switches();
 assert.ok(count>30000&&moved>15000&&moved<count);
 const p=nearestFront(-8,6);
 assert.ok(p.x<-8.07&&p.z>5.99&&Math.hypot(p.x+8,p.z-6)<.09);
 assert.deepEqual(p,nearestFront(p.x,p.z));
 assert.deepEqual(nearestFront(NaN,-Infinity),xy(frontEntries[1]));
 const trip=new Inspection(game,'finish'),w=new Walk('forecourt',false,0,trip);
 for(const [x,z] of [[0,4.06],[-7.28,.422],[-8,6],[.72,7.25],[-9.55,7.18],[0,-.35]]){
  trip.switch(w,'before');w.relocate(x,z);
  assert.ok(w.walkTo([frontEntries[0]]));
  trip.switch(w,'base');
  assert.ok(!w.walking&&trip.fallenShelter);
  assert.deepEqual(xy(w),nearestFront(x,z));
  assert.equal(trip.shifted,!canStroll(x,z));
  const saved=xy(w);
  trip.switch(w,'after');
  assert.ok(!trip.fallenShelter&&!trip.shifted);
  assert.deepEqual(xy(w),saved)
 }
});

for(const hz of [30,120])test(hz+' Hz, walk to and from the portal, with real permissions and manual steering',()=>{
 const trip=new Inspection(game,'finish'),w=new Walk('forecourt',false,0,trip);
 for(const layer of ['before','base','after']){
  trip.switch(w,layer);
  assert.equal(trip.fallenShelter,layer==='base');
  const points=trip.fallenShelter?frontKnots:openKnots;
  for(const reverse of [true,false]){
   const route=reverse?[...points].reverse():points;
   assert.deepEqual(xy(w),route[0]);
   assert.ok(w.walkTo(route.slice(1),hz===120));
   let frames=0;
   while(w.walking&&frames++<hz*11){
    const {x,z}=w,h=w.shot.pos[1];
    w.advance(1/hz);
    assert.ok(canStroll(w.x,w.z,trip.fallenShelter));
    assert.ok(Math.hypot(w.x-x,w.z-z)<=1.95/hz);
    assert.ok(Math.abs(w.shot.pos[1]-h)<1.4/hz);
    assert.ok(w.shot.exterior&&w.shot.atEntrance&&!w.crossing)
   }
   assert.ok(!w.walking);
   assert.deepEqual(xy(w),route.at(-1))
  }
  const z=trip.fallenShelter?.422:4.06;
  w.relocate(-.822,z);w.yaw=-Math.PI/2;
  w.key('KeyW',true);
  for(let i=0;i<4.5*hz;i++)w.advance(1/hz);
  w.key('KeyW',false);w.stop();
  assert.equal(w.room,'forecourt');
  assert.ok(w.x< -7.9);close(w.z,z);
  w.home()
 }
});

for(const q of ['low','high'] as const)test(q+' assembled street, minimum clearance, ground, actual rays, horizon and rewind',()=>{
 const {samples,restored,camera}=survey(q,runs);
 assert.deepEqual(samples.map(s=>s.damaged),[false,true,false]);
 for(const {street,fall,damaged,closest,contact,centre,surfaces:a,skyline,boxLimits,tick} of samples){
  assert.equal(street,fall);
  assert.ok(closest>.27&&contact.seven_arcades.distance>.27);
  assert.ok(contact.curb_and_forecourt.distance>.47);
  assert.ok((boxLimits.laneway??0)>12&&(boxLimits.rentals??0)>25);
  if(tick)assert.ok((boxLimits.hoses??0)>4&&(boxLimits.brigade??0)>6&&contact.scaling_ladders.distance>3);
  assert.ok(centre.d>12&&centre.mesh==='vestibule_stairs');
  assert.equal(a.porch.mesh,'vestibule_stairs');close(a.porch.y,.494);
  close(a.lastStone.y,.494);close(a.joint.y,.172);
  close(a.firstTread.y,.4705);close(a.bottleneck.y,.4705);close(a.upper.y,.4705);
  close(a.lower.y,.3305);close(a.beforePaving.y,.3305);
  assert.equal(a.pavement.mesh,'curb_and_forecourt');
  close(a.paving.y,.172);close(a.pavement.y,.172);close(a.kerb.y,.18);
  assert.ok(a.bollard.y>.8);
  assert.equal(a.street.mesh,'paves');close(a.street.y,0);
  assert.ok(a.arch.y>5&&a.sky.mesh==='distant_sky');
  assert.equal(skyline.miss,0);assert.ok(skyline.far<100);
  if(damaged){
   assert.ok(contact.gallery_remains.distance>.27&&contact.torn_shelter.distance>1.5);
   assert.equal(a.across.mesh,'gallery_remains');assert.ok(a.across.y>.50);
   assert.equal(a.shelter.mesh,'torn_shelter');
   assert.ok((boxLimits.stone??0)>3.5)
  }else{
   assert.equal(a.across.mesh,'curb_and_forecourt');close(a.across.y,.172);
   assert.equal(a.shelter.mesh,'late_shelter');
   assert.ok(contact.panelled_doors.distance>.5)
  }
 }
 const {centre,surfaces}=samples[0];
 assert.deepEqual(restored,{centre,surfaces});
 for(const {far,radius} of camera)assert.ok(radius<.231&&far>150)
});
