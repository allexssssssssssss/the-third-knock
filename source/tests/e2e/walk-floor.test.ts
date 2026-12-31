import assert from 'node:assert/strict';
import test from 'node:test';
import {SITE} from '../../src/contracts';
import {ordinate,portals,rows,seats,threshold} from '../../src/finish/survey';
import {BACKDROP_W,BACKDROP_Z,wingInnerX,WING_DEPTHS,WING_W} from '../../src/backstage/flats';
import {BENCH_ANCHOR} from '../../src/backstage/bench';
import {RIG_ARBOR_X,RIG_PINRAIL_X,RIG_Z} from '../../src/backstage/rigging';
import {stageFloorY} from '../../src/backstage/geom';
import {canStand,eyeY,floorEntries,floorGuides,floorPlan,floorRowLines,floorStart,type Floor} from '../../src/director/walkFloor';

const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-8,a+' ≠ '+b);

test('all marked entrances stand on playable floor with the requested look direction',()=>{
 for(const k of ['house','backstage'] as const){
  const starts=floorEntries(k),{bounds:[x0,z0,x1,z1]}=floorPlan(k);
  const {x,z,yaw}=starts[0]!;
  assert.deepEqual(floorStart(k),{x,z,yaw});
  assert.equal(new Set(starts.map(e=>e.id)).size,starts.length);
  assert.ok(Math.cos(yaw)<-.94,'main floor views face the auditorium along +Z');
  for(const e of starts){
   assert.ok(canStand(k,e.x,e.z),e.id);
   for(let d=.02;d<=1.1;d+=.02){
    assert.ok(canStand(k,e.x+d*Math.sin(e.yaw),e.z-d*Math.cos(e.yaw)),e.id+' forward '+d);
   }
   assert.ok(Number.isFinite(eyeY(k,e.x,e.z)));
   assert.ok(e.x>=x0&&e.x<=x1&&e.z>=z0&&e.z<=z1);
  }
  assert.ok(!canStand(k,x0-.001,z)&&!canStand(k,x1+.001,z));
  assert.ok(!canStand(k,x,z0-.001)&&!canStand(k,x,z1+.001));
  for(const n of [NaN,Infinity,-Infinity]){
   assert.equal(canStand(k,n,z),false);assert.equal(canStand(k,x,n),false);
  }
 }
 const names=floorEntries('house').map(e=>e.id);
 for(const p of portals)assert.ok(names.some(s=>s===p.id));
});

test('the real Debret seat rows, including rotated ends and front ranks, stay solid',()=>{
 for(const c of seats){
  const co=Math.cos(c.yaw),si=Math.sin(c.yaw);
  for(const dx of [-.5*c.w,0,.5*c.w])for(const dz of [-.18,0,.21]){
   const x=c.x+co*dx+si*dz,z=c.z-si*dx+co*dz;
   if(canStand('house',x,z))assert.fail('seat '+c.id+' row '+c.row.id+' at '+x+' '+z);
  }
 }
 for(let z=6.65;z<=18;z+=.02)assert.equal(canStand('house',0,z),false);
 for(let x=-5.4;x<=5.4;x+=.03)assert.equal(canStand('house',x,4.33),true);
 assert.ok(!canStand('house',0,3.85));
 for(const k of ['house','backstage'] as const)assert.ok(!canStand(k,0,0));
});

test('five real portals permit traversing seven actual treads and stop at the next landing',()=>{
 const eye=eyeY('house',0,5)-SITE.floor;
 for(const p of portals){
  for(let i=0;i<=7;i++){
   const v=i===0?0:1.155+.323*(i-1);
   const {x,z}=threshold(p,0,v);
   assert.ok(canStand('house',x,z),p.id+' step '+i);
   close(eyeY('house',x,z),p.floor+eye+p.rise*i/7);
  }
  for(const u of [-p.w*.5,p.w*.5]){
   const {x,z}=threshold(p,u,.6);
   assert.ok(!canStand('house',x,z),'jamb '+p.id);
  }
  const end=threshold(p,0,4.12);
  assert.ok(!canStand('house',end.x,end.z));
 }
 close(eyeY('house',0,5),SITE.floor+eye);
 assert.ok(eyeY('house',6.19,13.72)>eyeY('house',6.72,9.35));
});

test('the rake, reversible flats, support shoes, props, fly posts and backdrop use world coordinates',()=>{
 const eye=eyeY('house',0,5)-SITE.floor;
 for(const z of [-1,-3,-4.6,-7.2,-11.4,-15.6,-19,-21,-23]){
  close(eyeY('backstage',0,z),stageFloorY(z)+eye);
  assert.ok(canStand('backstage',0,z));
 }
 for(const sign of [-1,1]){
  for(const [i,z] of WING_DEPTHS.entries()){
   const inner=wingInnerX(i),middle=inner+WING_W*.5;
   for(let u=.01;u<WING_W;u+=.075)assert.ok(!canStand('backstage',sign*(inner+u),z));
   assert.ok(canStand('backstage',sign*(inner-.46),z));
   const shoes=i===3&&sign<0?[-.88]:[-.92,.92,.65];
   for(const offset of shoes)assert.ok(!canStand('backstage',sign*(middle+offset),z-1.48));
  }
  for(let i=1;i<10;i++)assert.ok(!canStand('backstage',sign*9.62,-.53-2.51*i));
  assert.ok(!canStand('backstage',sign*7.7,-2.08),'rack / pump');
  assert.ok(canStand('backstage',sign*8.2,BACKDROP_Z),'bypass');
 }
 for(let x=-BACKDROP_W*.5;x<=BACKDROP_W*.5;x+=.05)assert.ok(!canStand('backstage',x,BACKDROP_Z));
 for(const x of [RIG_ARBOR_X,RIG_PINRAIL_X])assert.ok(!canStand('backstage',x,RIG_Z));
 const b=BENCH_ANCHOR;
 for(const u of [-.9,0,.9,1.38]){
  const x=b.x+u*Math.cos(b.yaw),z=b.z-u*Math.sin(b.yaw);
  assert.ok(!canStand('backstage',x,z),'bench or saw horse');
 }
});

// The player can slide along each axis. A flood test using no diagonal
// shortcuts detects passages narrower than a normal movement substep.
function reachable(k:Floor,step:number){
 const {bounds:[a,b,c,d]}=floorPlan(k);
 const cols=Math.ceil((c-a)/step)+3,lines=Math.ceil((d-b)/step)+3;
 const n=cols*lines,labels=new Int32Array(n),queue=new Int32Array(n);
 const point=(i:number)=>[a+(i%cols-1)*step,b+(Math.floor(i/cols)-1)*step] as const;
 for(let i=0;i<n;i++){
  const [x,z]=point(i);
  if(!canStand(k,x,z))labels[i]=-1;
 }
 const groups:number[]=[];
 for(let j=0;j<n;j++){
  if(labels[j]!==0)continue;
  const id=groups.length+1;
  let to=1;queue[0]=j;labels[j]=id;
  for(let head=0;head<to;head++){
   const i=queue[head]!;
   for(const next of [i-1,i+1,i-cols,i+cols]){
    if(labels[next]!==0)continue;
    queue[to++]=next;labels[next]=id;
   }
  }
  groups.push(to*step*step);
 }
 const where=(x:number,z:number)=>labels[(Math.round((z-b)/step)+1)*cols+Math.round((x-a)/step)+1]!;
 return {groups,where};
}

test('both ends of the orchestra aisle reach the stairs around benches, while the rear vestibule is separate',()=>{
 for(const step of [.04,.042]){
  const {groups,where}=reachable('house',step);
  const locations=new Map(floorEntries('house').map(e=>[e.id,where(e.x,e.z)]));
  assert.equal(groups.length,2);
  assert.equal(new Set(locations.values()).size,2);
  assert.equal(locations.get('front'),locations.get('east-pit'));
  assert.equal(locations.get('front'),locations.get('west-pit'));
  assert.notEqual(locations.get('front'),locations.get('vestibule'));
  assert.ok([...locations.values()].every(v=>v>0));
  assert.equal(locations.get('west-pit'),locations.get('west-stair'));
  assert.equal(locations.get('east-pit'),locations.get('east-stair'));
  assert.ok(groups.reduce((n,a)=>n+a,0)>35);
  for(const p of portals){
   const q=threshold(p,0,3.35);
   assert.equal(where(q.x,q.z),locations.get(floorEntries('house').find(e=>e.id===p.id)!.id));
  }
 }
});

test('the stage is one continuous route around both ends of the painted backdrop and back to the portal',()=>{
 const {groups,where}=reachable('backstage',.042);
 assert.equal(groups.length,1);
 assert.ok(groups[0]!>380);
 for(const [x,z] of [[0,-1],[0,-21],[-8.5,-19.5],[8.5,-19.5],[5.97,-10.76],[-3.48,-18.97],[-8.96,-5.72]] as const){
  assert.equal(where(x,z),1,'backstage point '+x+' '+z);
 }
});

test('the small plan preserves both side passages and only draws guides over accessible floor',()=>{
 assert.deepEqual(floorGuides('backstage'),[]);
 const lines=floorGuides('house');
 assert.equal(lines.length,3+portals.length);
 for(const door of portals){
  assert.ok(lines.some(line=>line.some(([x,z])=>Math.hypot(x-door.x,z-door.z)<1e-7)),door.id);
 }
 for(const [j,line] of lines.entries())for(let n=1;n<line.length;n++){
  const [x0,z0]=line[n-1]!,[x1,z1]=line[n]!;
  const steps=Math.ceil(Math.hypot(x1-x0,z1-z0)/.01);
  for(let i=0;i<=steps;i++){
   const x=x0+(x1-x0)*i/steps,z=z0+(z1-z0)*i/steps;
   if(!canStand('house',x,z))assert.fail('guide '+j+' crosses a solid near '+x+' '+z);
  }
 }
});

test('seating lines follow the real curved ranks, split precisely at the orchestra',()=>{
 assert.deepEqual(floorRowLines('backstage'),[]);
 const lines=floorRowLines('house');
 assert.equal(lines.length,rows.length+rows.filter(r=>r.start>0).length);
 let index=0;
 for(const r of rows){
  const segments=r.start===0?[[-r.end,r.end]]:[[-r.end,-r.start],[r.start,r.end]];
  for(const [from,to] of segments){
   const line=lines[index++]!;
   close(line[0]![0],from!);close(line[line.length-1]![0],to!);
   for(const [x,z] of line){
    close(z,ordinate(r,x));
    assert.equal(canStand('house',x,z),false);
   }
  }
 }
});
