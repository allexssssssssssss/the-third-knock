import {test} from 'node:test';
import assert from 'node:assert/strict';
import {LAST_TICK,NIGHT} from '../../src/contracts';
import {Game} from '../../src/app/session';
import {Walk,entrances,walkable,walkRooms} from '../../src/app/walk';
import {Inspection,atFind,availableInspection,finds,type Find} from '../../src/app/inspection';
import {previewRoute,followPlan,roomStops,roomProjection,type Aim} from '../../src/app/floorSheet';
import {focusPlate} from '../../src/ui/floorDrawing';

function open(cost:10|62){
 const g=new Game({quick:true,premiere:true,replay:false},{lang:'ru',quality:'low',audio:false,stable:false},()=>assert.fail('unexpected story cue'));
 g.pair.input=cost===10?{...NIGHT}:{...NIGHT,work:'hire',fabric:'treated'};
 assert.ok(g.pair.run('smoke-first'));
 g.pair.seek(LAST_TICK);g.mode='pair';g.overlay='finish';
 assert.equal(g.pair.choice.estimate.cost,cost);
 assert.equal(availableInspection(g),'finish');
 const trip=new Inspection(g,'finish'),w=new Walk('house',false,0,trip);
 g.walk=w;g.overlay='walk';
 return {g,w,trip}
}
const pos=(p:{x:number;z:number})=>[p.x,p.z];
const clue=(id:string)=>finds.find(f=>f.id===id)!;
const here=(w:Walk)=>w.room+'/'+entrances(w.room)[w.entry].id;
const standing=(w:Walk)=>walkable(w.room,w.x,w.z)&&w.tour!.permits(w.room,w.x,w.z)&&
 (w.room!=='box'||w.door.allows(w.x,w.z));

function arrive(w:Walk){
 for(let f=0;f<1200&&w.walking;f++){
  w.advance(1/45);assert.ok(standing(w))
 }
 assert.ok(!w.walking)
}
test('The plate preserves the room axes, all landmarks and metre scale',()=>{
 const {w,trip}=open(10);
 for(const room of walkRooms){
  w.visit(room);
  for(const layer of ['before','after']){
   trip.switch(w,layer);
   for(const [width,height] of [[262,252],[706,440],[519,202],[254,390]]){
    const sheet=roomProjection(room,width,height);
    const stops=[...roomStops(w),...entrances(room)];
    for(const s of stops){
     const [a,b]=sheet.project(s.x,s.z);
     assert.ok(a>=12&&b>=12&&a<=width-12&&b<=height-12,room);
     for(const zoom of [1,1.8,3.2]){
      const view=focusPlate(w,width,height,zoom,w);
      const p=view.unproject(...view.project(s.x,s.z));
      assert.ok(Math.hypot(s.x-p.x,s.z-p.z)<1e-10);
      assert.equal(view.unit,sheet.unit*zoom)
     }
    }
   }
  }
 }
});

test('Trace and passage previews never collect, walk or consume time. All arrivals require confirmation',()=>{
 for(const cost of [10,62] as const){
  const {w,trip,g}=open(cost);
  for(const room of walkRooms){
   w.visit(room);
   for(const layer of ['after','before']){
    trip.switch(w,layer);
    for(const s of roomStops(w)){
     w.visit(room);
     const start=pos(w);
     const id=w.id;
     const r=previewRoute(w,s);
     assert.equal(id,w.id);assert.deepEqual(pos(w),start);
     assert.ok(!w.walking&&!trip.reading&&!trip.found.size);
     const result=followPlan(w,s,false,r.other);
     if(r.kind==='disconnected'&&r.other){
      assert.equal(result,'entry');
      assert.equal(here(w),r.other);assert.ok(!w.walking);
      const next=previewRoute(w,s);
      assert.ok(next.kind==='clear'||next.kind==='here',room+' '+r.other);
      assert.equal(followPlan(w,s,false),'walk')
     }else if(r.kind!=='here'&&r.kind!=='clear'){
      assert.equal(result,false);assert.deepEqual(pos(w),start);continue
     }else{
      assert.deepEqual(pos(w),start);
      assert.equal(result,'walk')
     }
     arrive(w);
     assert.equal(g.pair.tick,LAST_TICK);
     assert.equal(w.room,room);
     assert.ok(!trip.reading&&!trip.found.size);
     if(s.type==='trace'){
      assert.equal(trip.target,s.find);assert.ok(trip.close(w,s.find),room+' '+s.find.id)
     }else assert.equal(trip.link(w),trip.links(w)[s.index],room+'/'+s.to)
    }
   }
  }
 }
});

test('Service point closed by rubble cannot be used even if within the old trigger radius',()=>{
 const {w,trip}=open(10);
 const landing=roomStops(w).find(s=>s.type==='gate'&&s.to==='backstage/curtain')!;
 assert.equal(previewRoute(w,landing).kind,'debris');
 const at=w.routeNear(landing,2.1,()=>true)!;
 assert.ok(w.walkTo(at));arrive(w);
 assert.ok(Math.hypot(w.x-landing.x,w.z-landing.z)<=2.1);
 assert.ok(!trip.link(w));
 trip.switch(w,'before');
 assert.equal(trip.link(w)?.to,'backstage/curtain')
});

test('Recheck the same point after changing layer. A new path and a new floor do not trigger a camera cut',()=>{
 const {w,trip}=open(62);
 w.visit('foyer/foyer');
 const p:Aim={x:12.3,z:.5,type:'floor'};
 assert.equal(previewRoute(w,p).kind,'clear');
 trip.switch(w,'base');
 const lost=previewRoute(w,p);assert.equal(lost.kind,'disconnected');assert.equal(lost.other,'foyer/east');
 assert.equal(followPlan(w,p,true),false);
 assert.equal(followPlan(w,p,true,'foyer/bust'),false);
 assert.equal(here(w),'foyer/foyer');
 trip.switch(w,'after');
 const origin=pos(w);
 assert.equal(followPlan(w,p,true),'walk');assert.deepEqual(pos(w),origin);
 const before=w.yaw;
 w.advance(.15);assert.notDeepEqual(pos(w),origin);
 w.look(.1,0);assert.ok(!w.walking);
 const stop=pos(w);w.advance(.5);assert.deepEqual(pos(w),stop);
 assert.equal(followPlan(w,p,true),'walk');
 arrive(w);assert.ok(Math.hypot(w.x-p.x,w.z-p.z)<.01);assert.ok(Math.abs(w.yaw-before-.1)<1e-8);
 assert.ok(!trip.reading&&!trip.found.size);
 assert.ok(!w.walkTo([{x:NaN,z:1}]));assert.ok(!w.walkTo([]));
 assert.ok(!w.walkTo([{x:550,z:55}]))
});
test('An ordinary walk from the budget or a paused trial has no result, no trace book and no fire controls on the sheet',()=>{
 for(const trial of [false,true]){
  const w=new Walk('house',trial,819);
  for(const room of walkRooms){
   w.visit(room);
   for(const p of roomStops(w)){
    w.visit(room);
    let r=previewRoute(w,p);
    if(r.kind==='disconnected'&&r.other){
     assert.equal(followPlan(w,p,true,r.other),'entry');
     r=previewRoute(w,p)
    }
    assert.ok(r.kind==='here'||r.kind==='clear',room+' '+JSON.stringify(p)+' '+r.kind);
    const start=pos(w);
    assert.equal(followPlan(w,p,true),'walk');
    assert.deepEqual(pos(w),start);
    for(let i=0;i<2200&&w.walking;i++){
     w.advance(1/60);
     assert.ok(walkable(w.room,w.x,w.z));
     if(w.room==='box')assert.ok(w.door.allows(w.x,w.z))
    }
    assert.ok(!w.walking);
    if(p.type==='gate'){
     assert.equal(p.index,w.entry);assert.ok(Math.hypot(w.x-p.x,w.z-p.z)<.11)
    }else{
     assert.ok(Math.hypot(w.x-p.x,w.z-p.z)<=p.find.radius+.0001,'arrival at '+p.find.id)
    }
    assert.equal(w.tour,undefined);assert.equal(w.tick,819);assert.ok(!w.watch)
   }
  }
  if(trial){
   w.visit('backstage/stage');
   const p=roomStops(w)[0];
   w.observe();assert.equal(followPlan(w,p,false),false);
   assert.equal(previewRoute(w,p).kind,'outside');
   assert.ok(!w.walkTo([{x:w.x,z:w.z}]));
   assert.ok(w.watch&&!w.walking)
  }
 }
});
