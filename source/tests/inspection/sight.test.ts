import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import {LAST_TICK,NIGHT,type Quality} from '../../src/contracts';
import {Game} from '../../src/app/session';
import {Inspection,finds,type Find} from '../../src/app/inspection';
import {Walk,walkable} from '../../src/app/walk';
import {viewFor} from '../../src/app/experiment';
import {createTheatre} from '../../src/theatre';
import {WorkingStage,wingView} from '../../src/director/workingStage';
import {FirstTier} from '../../src/director/firstTier';
import {createStaircase} from '../../src/staircase';
import {createAnnex} from '../../src/annex';
import {annexState} from '../../src/director/galleryStage';

const find=(id:string)=>finds.find(f=>f.id===id)!;

// One completed comparison supplies both physical arrangements. No verdict,
// price or count of other findings is built into these visibility checks.
function visit(entry:string,quality:Quality='low'){
 const game=new Game({quick:true,replay:false},{lang:'en',quality,stable:true,audio:false},()=>{});
 game.pair.input={...NIGHT,work:'hire',fabric:'treated'};
 assert.ok(game.pair.run('smoke-first'));
 game.pair.seek(LAST_TICK);
 const tour=new Inspection(game,'finish');
 const w=new Walk('house',false,0,tour);
 assert.ok(w.visit(entry));
 function stand(x:number,z:number){
  assert.ok(walkable(w.room,x,z)&&tour.permits(w.room,x,z),'No standing room at '+[x,z]);
  w.stop();w.relocate(x,z);
 }
 return {tour,w,stand};
}

// Cast at the material point itself. A projection through an intervening
// canvas, door or stair slab is not an unobstructed view. The notch anchor
// sits inside a small cut, hence 3 cm of travel past the nominal point.
function firstSurface(w:Walk,f:Find,...roots:T.Object3D[]){
 const p=w.tour!.point(f),eye=new T.Vector3(...w.shot.pos);
 const aim=new T.Vector3(p.x,p.y,p.z).sub(eye);
 const cast=new T.Raycaster(eye,aim.clone().normalize(),.02,aim.length()+.03);
 const meshes:T.Mesh[]=[];
 for(const root of roots){
  root.updateMatrixWorld(true);
  root.traverseVisible(o=>{
   if(o instanceof T.Mesh&&o.material.visible!==false&&(!o.material.transparent||o.name==='hero_notch'))meshes.push(o);
  });
 }
 const hit=cast.intersectObjects(meshes,false)[0];
 assert.ok(hit,'Missing surface for '+f.id);
 return hit.object.name;
}

// A guide can name an occluded object on the plan. It must bring the eye
// to the visible side before "inspect" becomes available.
function follow(w:Walk,tour:Inspection,f:Find){
 tour.approach(w,f,true);
 for(let i=0;i<900&&w.walking;i++)w.advance(1/30);
 assert.ok(!w.walking&&!tour.blocked&&tour.close(w,f),f.id+' not reached');
}

test('Space closes the open note even if the other nearby object now has priority',()=>{
 const {tour,w,stand}=visit('house/front');
 tour.switch(w,'base',true);
 stand(-.54,5.24);
 assert.ok(tour.close(w,find('lamp'))&&tour.close(w,find('rail')));
 assert.ok(tour.examine(w,undefined,true));
 const first=tour.reading!,ledger=[...tour.found];
 assert.ok(first&&tour.found.has(first.id));
 tour.examine(w,undefined,true);
 assert.deepEqual([...tour.found],ledger);
 assert.equal(tour.reading,null);
});

test('The rail notch is hidden by the closed door and visible through the opening',()=>{
 const {tour,w}=visit('box/threshold');
 const theatre=createTheatre('low'),filter=new T.ShaderMaterial();
 const tier=new FirstTier(theatre.root,'low',filter,s=>s);
 const notch=find('notch');
 function surface(){
  const view=viewFor(tour.run,LAST_TICK);
  theatre.apply(view);tier.show(view,w.door.value,tour.run,LAST_TICK);
  return firstSurface(w,notch,theatre.root,tier.model.root);
 }
 try{
  assert.equal(surface(),'hero_door_leaf_wood');
  assert.equal(tour.visible(w,notch),false);
  for(let i=0;i<120&&!w.door.open;i++)w.advance(1/60);
  assert.equal(surface(),'hero_notch');
  assert.equal(tour.visible(w,notch),true);
  assert.equal(tour.close(w,notch),false,'The visitor is still across the passage');
  assert.ok(w.visit('box/threshold'));
  follow(w,tour,notch);
  assert.equal(surface(),'hero_notch');
  assert.equal(tour.close(w,notch),true);
 }finally{tier.dispose();filter.dispose();theatre.dispose()}
});

for(const q of ['low','high'] as const){
 test('The last painted wing blocks the bench and can interrupt a comparison ('+q+')',()=>{
  const {tour,w,stand}=visit('backstage/stage',q),bench=find('bench');
  const scene=new T.Scene(),theatre=createTheatre(q);scene.add(theatre.root);
  const wings=new WorkingStage(scene,q,theatre.root);
  function surface(){
   const view=viewFor(tour.run,LAST_TICK);
   theatre.apply(view);wings.pose(view,wingView(0,true));
   return firstSurface(w,bench,scene);
  }
  try{
   for(const side of ['base','after']){
    tour.switch(w,side,true);
    stand(-4.92,-15.24);
    assert.ok(tour.range(w,bench)<bench.radius);
    assert.equal(surface(),'stage_left_wings_canvas');
    assert.equal(tour.visible(w,bench),false);
    assert.equal(tour.close(w,bench),false);
    tour.examine(w,bench.id,true);
    assert.ok(!tour.reading&&!tour.found.has(bench.id));
    stand(-3.10,-15.92);
    assert.equal(surface(),'bench_body');
    assert.equal(tour.close(w,bench),true);
   }
   // The same observer sees the worktop in one result, but the inward
   // lean of the painted flat covers it in the other.
   stand(-3.607,-15.30);
   assert.equal(surface(),'bench_body');
   assert.ok(tour.examine(w,bench.id,true));
   tour.switch(w,'base',true);
   assert.equal(surface(),'stage_left_wings_canvas');
   assert.equal(tour.reading,null);
   assert.ok(tour.found.has(bench.id),'A closed note stays in the ledger');
   tour.switch(w,'after',true);
   assert.equal(surface(),'bench_body');
   assert.equal(tour.close(w,bench),true);
  }finally{wings.dispose();theatre.dispose()}
 });

 test('The upper sconce is behind masonry from below, clear from the landing ('+q+')',()=>{
  const {tour,w,stand}=visit('staircase/lower',q);
  const stairs=createStaircase(q),sconce=find('staircase-sconce');
  try{
   assert.equal(firstSurface(w,sconce,stairs.root),'stair_hall');
   assert.equal(tour.visible(w,sconce),false);
   follow(w,tour,sconce);
   assert.equal(firstSurface(w,sconce,stairs.root),'profiles');
   assert.ok(w.visit('staircase/turn'));
   assert.equal(firstSurface(w,sconce,stairs.root),'profiles');
   assert.equal(tour.visible(w,sconce),true);
   stand(1.68,2.04);
   assert.equal(firstSurface(w,sconce,stairs.root),'profiles');
   assert.ok(tour.close(w,sconce));
  }finally{stairs.dispose()}
 });
}

test('Foyer trim screens a distant ceiling panel. The bust gives a clear view of either position',()=>{
 const {tour,w}=visit('foyer/foyer'),slab=find('foyer-slab');
 const foyer=createAnnex('foyer','low');
 function surface(){
  const run=tour.run;
  const state=annexState('foyer',{view:viewFor(run,LAST_TICK),run,frame:run.at(LAST_TICK),plate:true});
  foyer.apply({...state,day:1,heat:0,smoke:0,glow:0,lampPower:0});
  return firstSurface(w,slab,foyer.root);
 }
 try{
  assert.equal(surface(),'gilding');
  assert.equal(tour.visible(w,slab),false);
  follow(w,tour,slab);
  assert.equal(surface(),'slab_0');
  assert.ok(w.visit('foyer/bust'));
  for(const side of ['after','base','after']){
   tour.switch(w,side,true);
   assert.equal(surface(),'slab_0');
   assert.equal(tour.close(w,slab),true);
  }
 }finally{foyer.dispose()}
});

test('The ticket desk hides the lintel until the guide steps around it',()=>{
 const {tour,w}=visit('vestibule/ticket'),lintel=find('vestibule-lintel');
 const lobby=createAnnex('vestibule','low');
 try{
  const run=tour.run;
  const state=annexState('vestibule',{view:viewFor(run,LAST_TICK),run,frame:run.at(LAST_TICK),plate:true});
  lobby.apply({...state,day:1,heat:0,smoke:0,glow:0,lampPower:0});
  assert.equal(firstSurface(w,lintel,lobby.root),'gilding');
  assert.equal(tour.visible(w,lintel),false);
  follow(w,tour,lintel);
  assert.equal(firstSurface(w,lintel,lobby.root),'joinery');
 }finally{lobby.dispose()}
});
