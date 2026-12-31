import test from 'node:test';
import assert from 'node:assert/strict';
import {Walk,walkRooms,entrances,walkBounds,walkable} from '../../src/app/walk';
import {canWalkLibrary,libraryViews,EYE_Y,ROOM_HALF_W,ROOM_HALF_D} from '../../src/libraryroom';
import {FPS} from '../../src/contracts';
import {setLang,type Lang} from '../../src/ui/print';
import {walkPage,updateWalk} from '../../src/ui/walk';

const near=(a:number,b:number,eps=1e-9)=>assert.ok(Math.abs(a-b)<eps,a+' ≠ '+b);
test('the eighth plan matches the eye, direction and vertical lens of each public A15 view',()=>{
 const w=new Walk('library',false);
 assert.equal(walkRooms[7],'library');
 assert.deepEqual(entrances('library').map(e=>e.id),['door','desk','shelves']);
 assert.deepEqual(walkBounds('library'),[-ROOM_HALF_W,-ROOM_HALF_D,ROOM_HALF_W,ROOM_HALF_D]);
 for(const {id,eye,target} of libraryViews){
  assert.ok(w.visit('library/'+id));
  const initial=w.shot;
  assert.deepEqual(initial.pos,eye);
  const d=target.map((n,i)=>n-eye[i]),length=Math.hypot(...d);
  initial.look.forEach((n,i)=>near(n-eye[i],d[i]/length));
  assert.equal(initial.fov,id==='door'?54:52);
  assert.equal(w.passage,null);
  const key=w.pose;
  w.changeLight();assert.notEqual(w.pose,key);assert.deepEqual(w.shot,initial);
  w.look(2,-1);w.zoom(-100);assert.equal(w.shot.fov,36);
  w.home();assert.deepEqual(w.shot,initial);
  w.zoom(100);assert.equal(w.shot.fov,83)
 }
 for(let i=-80;i<=80;i++)for(let j=-66;j<=66;j++){
  const x=i*.04,z=j*.04;
  assert.equal(walkable('library',x,z),canWalkLibrary(x,z))
 }
 for(const [x,z] of [[0,-.55],[.42,.25],[-2.85,.1],[-2.4,1.75],[2.75,1.2],[1.5,2.2],[2.8,-1.8],[2,-2.3],[-.75,2.54]]){
  assert.equal(walkable('library',x,z),false)
 }
});

test('walk from door to desk and shelves without a cut, including sprint and long frames',()=>{
 for(const dt of [1/120,1/20,.25]){
  const w=new Walk('library',true,615);
  const step=()=>{
   w.advance(dt);
   assert.ok(canWalkLibrary(w.x,w.z));
   assert.equal(w.shot.pos[1],EYE_Y);
   assert.equal(w.passage,null)
  };
  for(const i of [1,2,0]){
   const [x,,z]=libraryViews[i].eye;
   w.look(Math.atan2(x-w.x,w.z-z)-w.yaw,0);
   w.key('KeyW',true);
   for(let n=0;n<500&&Math.hypot(x-w.x,z-w.z)>.15;n++)step();
   w.stop();assert.ok(Math.hypot(x-w.x,z-w.z)<=.15);
   assert.equal(w.entry,0)
  }
  for(const [id,yaw] of [['shelves',-Math.PI/2],['door',Math.PI]] as const){
   w.visit('library/'+id);w.look(yaw-w.yaw,0);
   w.key('ShiftLeft',true);w.key('KeyW',true);
   for(let n=0;n<1.5/dt;n++)step();
   if(id==='shelves')near(w.x,-2.32,.043);
   else near(w.z,2.365,.043)
  }
 }
});

test('a library cut pauses a running comparison without changing its clock, side or year',()=>{
 const w=new Walk('box',true,372);
 w.changeYear();assert.ok(w.openingYear);
 w.observe();w.switchSide();w.toggle();w.advance(.5);
 const tick=372+FPS/2;
 assert.equal(w.tick,tick);assert.ok(w.playing&&w.watch&&w.control);
 const before=w.id;
 for(const bad of ['library/front','library/door/house','house/library'])assert.equal(w.visit(bad),false);
 w.changeLight();assert.equal(w.id,before);
 assert.ok(w.visit('library/door'));
 assert.ok(!w.watch&&!w.playing&&w.libraryMorning);
 assert.equal(w.passage,null);
 w.observe();w.toggle();w.seek(99);w.switchSide();w.changeYear();w.advance(20);
 assert.deepEqual([w.watch,w.playing,w.tick,w.control,w.openingYear],[false,false,tick,true,false]);
 w.changeLight();assert.ok(!w.libraryMorning);
 w.visit('library/shelves');w.home();assert.ok(!w.libraryMorning);
 w.visit('box/rail');
 assert.ok(w.openingYear&&!w.watch);
 w.observe();assert.deepEqual([w.watch,w.tick,w.control],[true,tick,true]);
 w.toggle();w.advance(1);assert.equal(w.tick,tick+FPS);
 w.visit('library');assert.ok(w.libraryMorning);
 w.visit('house/east-pit');assert.ok(!w.libraryMorning&&!w.watch);assert.equal(w.passage,null);
 assert.equal(w.shot.fov,69)
});

// Exercise the public dialog update with CPU-only canvas sinks. Reading any
// experiment data while the library is displayed must fail this test.
function captions(lang:Lang){
 const prior=Object.getOwnPropertyDescriptor(globalThis,'document');
 const noop=()=>{};
 const ctx={beginPath:noop,moveTo:noop,lineTo:noop,stroke:noop,arc:noop,fillRect:noop,
  clearRect:noop,drawImage:noop,save:noop,restore:noop,translate:noop,rotate:noop,
  createRadialGradient:()=>({addColorStop:noop}),closePath:noop,fill:noop};
 const node=()=>({setAttribute:noop,dataset:{} as Record<string,string>,hidden:false,textContent:'',innerHTML:'',value:'',getContext:()=>ctx});
 const store=new Map<string,ReturnType<typeof node>>();
 const get=(name:string)=>{
  if(!store.has(name))store.set(name,node());
  return store.get(name)!
 };
 const page={...node(),classList:{toggle:noop},querySelector:get};
 const dialog={querySelector:()=>page} as unknown as HTMLElement;
 Object.defineProperty(globalThis,'document',{configurable:true,value:{documentElement:{},createElement:node}});
 try{
  setLang(lang);
  const w=new Walk('library',true);
  const html=walkPage(w);
  assert.equal(html.match(/<optgroup /g)?.length,9);
  assert.equal(html.match(/<option /g)?.length,28);
  assert.match(html,/value="backstage\/curtain"/);
  assert.match(html,/value="foyer\/east"/);
  assert.match(html,/rue Drouot/);
  assert.match(html,lang==='ru'?/Реконструкция.*Этаж и обстановка неизвестны/:/Reconstruction.*floor and furnishings are unknown/);
  const draw=()=>updateWalk(dialog,w,undefined as never);
  const notes=new Set<string>();
  for(const {id} of libraryViews){
   w.visit('library/'+id);draw();
   assert.equal(get('#walk-point').value,'library/'+id);
   assert.ok(get('.walk-trial').hidden&&get('.walk-observe').hidden&&get('.walk-column').hidden);
   assert.ok(!get('.walk-next').hidden&&!get('.walk-wing').hidden&&!get('.walk-quote').hidden);
   assert.match(get('.walk-quote small').textContent,lang==='ru'?/Автор реконструкции/:/Reconstruction designer/);
   notes.add(get('.walk-quote q').textContent);
   assert.equal(get('.walk-next').dataset.route,'night');
   w.changeLight();draw();
   assert.equal(get('.walk-next').dataset.route,'morning');
   assert.match(get('.walk-door label span').textContent,lang==='ru'?/Ночь/:/Night/);
   w.changeLight()
  }
  assert.equal(notes.size,3);
  assert.match([...notes].join(' '),lang==='ru'?/книжные.*перо.*каталоге.*Архивы.*заранее/:/bookcases.*quill.*catalogue.*archives.*moved out/);
  w.visit('foyer');draw();
  assert.ok(get('.walk-wing').hidden&&!get('.walk-next').hidden&&!get('.walk-observe').hidden);
  assert.equal(get('.walk-next').dataset.route,'staircase/upper');
  assert.match(get('.walk-quote small').textContent,lang==='ru'?/Машинист/:/stagehand/);
  w.visit('house');draw();assert.ok(get('.walk-next').hidden);
 }finally{
  setLang('ru');
  if(prior)Object.defineProperty(globalThis,'document',prior);else Reflect.deleteProperty(globalThis,'document')
 }
}
test('RU and EN identify the reconstruction, the three notes and the day/night control',()=>{
 captions('ru');captions('en')
});
