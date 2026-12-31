import test from 'node:test';
import assert from 'node:assert/strict';
import {Walk,walkRooms,walkable,entrances,walkBounds} from '../../src/app/walk';
import {Game} from '../../src/app/session';
import {FPS,LAST_TICK} from '../../src/contracts';

const approx=(a:number,b:number,t=.0001)=>assert.ok(Math.abs(a-b)<t,a+' ≠ '+b);
const frames=(w:Walk,key:string,n:number,f=60)=>{
 w.key(key,true);
 for(let i=0;i<n;i++){
  w.advance(1/f);
  assert.ok(walkable(w.room,w.x,w.z));
  assert.ok(w.shot.pos.every(Number.isFinite))
 }
 w.key(key,false)
};
test('each room entry is clear and recoverable, unknown entries preserve the previous pose',()=>{
 const w=new Walk('house',false);
 const ids=new Set<string>();
 for(const k of walkRooms){
  const [x,z,right,end]=walkBounds(k);
  for(const e of entrances(k)){
   const id=k+'/'+e.id;
   assert.ok(!ids.has(id));ids.add(id);assert.ok(w.visit(id));
   assert.ok(walkable(k,e.x,e.z),id);assert.ok(x<=e.x&&e.x<=right&&z<=e.z&&e.z<=end);
   const a=w.shot;
   w.zoom(1000);w.look(3,5);frames(w,'KeyD',11);
   assert.ok(w.fov===83&&w.pitch<=1.37);
   w.home();assert.deepEqual(w.shot,a);
   w.observe();assert.equal(w.watch,false);
   for(const other of ['',k+'/bad','bad/'+e.id,id+'/'])assert.equal(w.visit(other),false);
   assert.deepEqual(w.shot,a)
  }
  for(const bad of [NaN,Infinity,-Infinity]){
   assert.ok(!walkable(k,bad,z));assert.ok(!walkable(k,x,bad))
  }
 }
 assert.equal(walkRooms.length,9);
 assert.equal(ids.size,28);
 assert.ok(ids.has('forecourt/porch')&&ids.has('forecourt/pavement'));
 assert.ok(ids.has('foyer/east')&&ids.has('backstage/curtain'));
 for(const point of ['door','desk','shelves'])assert.ok(ids.has('library/'+point));
 for(const point of ['rail','passage','lamp','threshold'])assert.ok(ids.has('box/'+point))
});
test('a straight walk in the foyer covers the same distance at 20, 60 or 120 Hz',()=>{
 for(const hz of [20,60,120]){
  const w=new Walk('foyer',true,840);
  const initial=w.x;
  frames(w,'KeyW',6*hz,hz);
  for(let i=0;i<hz;i++)w.advance(1/hz);
  approx(w.x-initial,6*1.63,.001);
  frames(w,'KeyW',25*hz,hz);
  const maxX=walkBounds('foyer')[2];
  assert.ok(w.x>maxX-.043&&w.x<=maxX);assert.equal(w.tick,840)
 }
});
test('the lobby and foyer are linked by two continuous flights, in both directions',()=>{
 const w=new Walk('vestibule',true,612);
 for(const ascending of [true,false]){
  assert.equal(w.passage,ascending?'staircase/lower':'staircase/upper');
  assert.ok(w.visit(w.passage!));
  const position=w.shot.pos;
  w.observe();assert.ok(w.watch);assert.equal(w.passage,null);
  frames(w,'KeyW',24);assert.deepEqual(w.shot.pos,position);
  w.observe();assert.ok(!w.watch);assert.deepEqual(w.shot.pos,position);
  const y0=w.shot.pos[1],key=ascending?'ArrowRight':'ArrowLeft';
  frames(w,'KeyW',224);assert.equal(w.passage,null);
  frames(w,'KeyW',272);frames(w,key,58);
  approx(w.shot.pos[1],4.81,.03);
  frames(w,'KeyW',123);frames(w,key,58);
  approx(w.shot.pos[1],4.81,.03);
  frames(w,'KeyW',495);approx(w.shot.pos[1]-y0,ascending?6.4:-6.4,.03);
  assert.equal(w.passage,ascending?'foyer':'vestibule');assert.ok(w.visit(w.passage!))
 }
 assert.equal(w.tick,612);
 assert.ok(w.visit('staircase/turn'));approx(w.shot.pos[1],4.81);assert.equal(w.passage,null);
 w.visit('staircase/lower');w.key('ShiftLeft',true);frames(w,'KeyD',75,12);
 assert.ok(w.x<0,'cannot cut across the central railing')
});
test('the observer has a separate clock and no movement in a collapsing room',()=>{
 const g=new Game({quick:true,replay:false,premiere:true},{lang:'en',quality:'high',stable:false,audio:false},()=>{});
 const p=g.pair;p.angle='foyer';p.playing=true;p.seek(293);p.split=.613;g.mode='pair';g.overlay='walk';
 const w=g.walk=new Walk(p.angle,true,p.tick);
 const trial=()=>JSON.stringify([p.input,p.base.input,p.choice.input,p.tick,p.rate,p.guess,p.angle,p.playing,p.split,g.lastCode,g.experimentCount]);
 const signature=trial();w.observe();w.toggle();assert.equal(w.passage,null);
 const at=w.shot.pos;
 w.key('KeyW',true);
 g.step(.5);assert.equal(w.tick,293+FPS/2);assert.equal(p.tick,293);
 w.switchSide();assert.equal(w.control,true);
 assert.ok(w.visit('staircase/upper'));assert.equal(w.room,'staircase');
 assert.equal(w.watch,true);assert.equal(w.tick,308);assert.equal(w.passage,null);
 assert.ok(w.visit('foyer'));assert.equal(w.room,'foyer');
 w.seek(1650);assert.ok(!w.playing);g.step(3);assert.equal(w.tick,1650);
 assert.deepEqual(at,w.shot.pos);w.toggle();g.step(11);
 assert.equal(w.tick,LAST_TICK);assert.ok(!w.playing);w.toggle();g.step(.5);assert.equal(w.tick,FPS/2);
 w.observe();assert.ok(!w.playing&&!w.watch);
 g.step(.5);assert.deepEqual(at,w.shot.pos);assert.equal(trial(),signature)
});
test('the ticket desk, the bench and the music stand form solid boundaries',()=>{
 const w=new Walk('vestibule',false);
 for(const [place,x,z] of [['vestibule/ticket',2.52,-.30],['dance/rest',-3.46,-1.45],['foyer/fan',-13.18,-1.88],['foyer/bust',-7.8,-1.91]] as const){
  w.visit(place);assert.ok(!walkable(w.room,x,z));
  w.key('ShiftRight',true);frames(w,'KeyW',3,8);
  assert.ok(w.z>z||Math.abs(w.x-x)>.7,place)
 }
});
