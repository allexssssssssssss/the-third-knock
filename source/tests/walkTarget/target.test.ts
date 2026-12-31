import {test} from 'node:test';
import assert from 'node:assert/strict';
import {LAST_TICK,NIGHT} from '../../src/contracts';
import {Game} from '../../src/app/session';
import {Inspection} from '../../src/app/inspection';
import {Walk,entrances,walkable,walkBounds,walkRooms} from '../../src/app/walk';
import {walkTarget} from '../../src/walkTarget';

type Point={x:number;z:number};
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z);

function visit(cost:10|62){
 const g=new Game({quick:true,replay:false,premiere:true},{lang:'en',quality:'low',audio:false,stable:false},()=>{});
 g.pair.input=cost===10?{...NIGHT}:{...NIGHT,work:'hire',fabric:'treated'};
 g.pair.run('smoke-first');g.pair.seek(LAST_TICK);
 const tour=new Inspection(g,'finish'),w=new Walk('house',false,LAST_TICK,tour);
 return {tour,w}
}
const canWalk=(w:Walk,x:number,z:number)=>walkable(w.room,x,z)&&(!w.tour||w.tour.permits(w.room,x,z));
const snapshot=(w:Walk)=>[w.id,w.shot,w.door.value,w.walking,w.route.slice(),w.tour?.found.size];

function check(w:Walk,goal:Point,kind='clear'){
 const initial=snapshot(w);
 const result=walkTarget(w,goal.x,goal.z);
 assert.deepEqual(snapshot(w),initial,'preview must be pure');
 assert.equal(result.kind,kind,[w.room,w.x,w.z,goal.x,goal.z].join(' '));
 if(result.kind==='clear'){
  assert.ok(result.path.length);
  let length=0,from:Point=w;
  for(const p of result.path){
   assert.notEqual(p,w);
   const d=distance(from,p),n=Math.ceil(d/.003);
   assert.ok(d>0&&canWalk(w,p.x,p.z));
   for(let i=1;i<n;i++)
    assert.ok(canWalk(w,from.x+(p.x-from.x)*i/n,from.z+(p.z-from.z)*i/n),'cut a corner');
   length+=d;from=p
  }
  assert.equal(length,result.length);assert.deepEqual(from,{x:goal.x,z:goal.z});
 }
 return result
}

function travel(w:Walk,entry:string,x:number,z:number,hz:30|120){
 assert.ok(w.visit(entry));
 const startY=w.shot.pos[1],goal={x,z},result=check(w,goal);
 assert.ok(result.kind==='clear');
 const copy=result.path.slice(),room=w.room;
 assert.ok(w.walkTo(result.path,hz===120));
 let count=0,minZ=w.z,waiting=0,longest=0;
 while(w.walking){
  const a=w.x,b=w.z;
  w.advance(1/hz);
  const step=Math.hypot(a-w.x,b-w.z);
  waiting=step<1e-8?waiting+1:0;longest=Math.max(longest,waiting);
  assert.ok(step<=1.94/hz+1e-8&&canWalk(w,w.x,w.z));
  assert.ok(room!=='box'||w.door.allows(w.x,w.z));
  minZ=Math.min(minZ,w.z);
  assert.ok(++count<60*hz,'timeout in '+entry)
 }
 assert.ok(distance(w,goal)<1e-6,'stopped before the chosen point in '+entry);
 assert.deepEqual(result.path,copy);
 assert.ok(w.room===room&&!w.route.length&&!w.tour?.found.size);
 assert.equal(walkTarget(w,x,z).kind,'here');
 if(room==='staircase')assert.ok(minZ< -3.60&&w.shot.pos[1]-startY>6);
 if(room==='box')assert.ok(w.door.open&&longest>0&&longest/hz<=1.8);
 return result
}

for(const cost of [10,62] as const)test(cost+' coins, both layers, eight sets, real movement at 30 and 120 Hz',()=>{
 const {tour,w}=visit(cost);
 for(const layer of ['before','after'] as const){
  tour.switch(w,layer);assert.equal(tour.layer,layer);
  const fallen=cost===10&&layer==='after';
  const cases=[
   ['house/front',.5,4.7],['box/passage',7.93,5.33],['backstage/stage',0,-3.3],
   ['staircase/lower',1.68,4.62],['library/door',2,-1.70],['dance/dance',-4.24,-3.04],
   ['foyer/foyer',-17.12,-2.30],['vestibule/vestibule',17.45,-2.31],
  ] as const;
  for(const [entry,x,z] of cases){
   const slow=travel(w,entry,x,z,30);
   assert.deepEqual(travel(w,entry,x,z,120),slow,'repeated approach')
  }
  for(const [room,x,z] of [['house',1.3,5.1],['backstage',0,-10],['foyer',-7.33,-.60]] as const){
   assert.ok(w.visit(room));check(w,{x,z},fallen?'debris':'clear')
  }
  assert.ok(w.visit('foyer/foyer'));
  check(w,{x:13.74,z:.44},fallen?'disconnected':'clear');
  const stair=entrances('house').find(e=>e.id==='east-stair')!;
  assert.ok(w.visit('house/east-pit'));
  check(w,stair,fallen?'disconnected':'clear');
  w.visit('house/front');check(w,stair,fallen?'disconnected':'clear')
 }
});

test('far side of the backdrop and the tight turn in the house aisle',()=>{
 const {tour,w}=visit(10);
 const rear=travel(w,'backstage/curtain',0,-23.5,30);
 assert.ok(rear.path.some(p=>Math.abs(p.x)>7));
 tour.switch(w,'before');
 assert.ok(w.visit('house/east-stair'));
 w.relocate(5.1171,15.1916);
 const goal={x:5.6985,z:14.6968};
 const result=check(w,goal);
 assert.ok(result.kind==='clear'&&w.walkTo(result.path));
 for(let i=0;i<300&&w.walking;i++)w.advance(1/60);
 assert.ok(!w.walking&&distance(w,goal)<1e-6)
});

test('bounds, fixtures, no inspection, no snapping across a blocked point',()=>{
 const w=new Walk('house',false);
 const fixture={
  house:[1,10],box:[9.4,2.1],backstage:[9.62,-.9],vestibule:[2,0],
  staircase:[0,0],foyer:[-13.2,-2.30],dance:[-3.6,-1.4],library:[.62,.38],forecourt:[-2.6,0]
 };
 for(const room of walkRooms){
  w.visit(room);
  const [a,b,c,d]=walkBounds(room),[u,v]=fixture[room];
  for(const [x,z] of [[a-.001,w.z],[c+.001,w.z],[w.x,b-.001],[w.x,d+.001],
    [NaN,w.z],[w.x,NaN],[Infinity,w.z],[w.x,-Infinity],[Number.MAX_VALUE,0]])
   check(w,{x,z},'outside');
  check(w,{x:u,z:v},'fixture');check(w,w,'here')
 }
 w.visit('library/door');check(w,{x:-.72,z:1.88},'here');
 check(w,{x:-.72,z:1.86});
 w.visit('staircase/lower');w.relocate(-.8,0);
 check(w,{x:-.78,z:0},'fixture')
});

test('preview during a walk never steers or stops the player',()=>{
 const {w}=visit(62);w.visit('box/lamp');
 const result=check(w,{x:7.93,z:5.33});
 assert.ok(result.kind==='clear'&&w.walkTo(result.path));
 for(let i=0;i<8;i++)w.advance(1/30);
 check(w,{x:10.72,z:13.85});
 assert.ok(w.walking);
 w.key('KeyD',true);
 assert.ok(!w.walking&&!w.route.length)
})
