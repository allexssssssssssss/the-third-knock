import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {EMPTY_VIEW,LAST_TICK,NIGHT,SITE,type View} from '../../src/contracts';
import {createTheatre} from '../../src/theatre';
import {historyView,knifeCue,BLOWS,screenTime,toShort} from '../../src/director/score';
import {Lens,storyCamera,timberCutMask} from '../../src/director/camera';
import {Cast} from '../../src/director/actors';
import {InteriorFinish} from '../../src/director/interiorFinish';
import {createMakerMark} from '../../src/makerMark';
import {Patina} from '../../src/finish/patina';
import {createNotchFinish} from '../../src/notchFinish';
import {createNotchLight} from '../../src/notchLight';
import {batonFootAt,crownTopLocal,railSurfaceAt} from '../../src/strike/rail';
import {simulate} from '../../src/sim';
import {viewFor} from '../../src/app/experiment';

const [X,Y,Z]=SITE.notch;
const down=new T.Vector3(0,-1,0);
const near=(a:number,b:number,epsilon=.000005)=>assert.ok(Math.abs(a-b)<epsilon,a+' / '+b);
const control=simulate(NIGHT);
const peak=(x:number)=>Y+crownTopLocal(x-X);

test('Only the historical timber route uses the uncut surface, with a covered transition in Quick',()=>{
 const {begin,end,quickCut}=knifeCue;
 near(screenTime(end)-screenTime(begin),2.40);
 assert.equal(timberCutMask(quickCut),1);
 near(toShort(toShort(quickCut,true)),quickCut);
 for(const quick of [false,true]){
  const exit=quick?quickCut:end;
  for(const t of [0,5.6,6.8499,exit,52.3,69.53,154,164,exit])assert.equal(historyView(t,quick).blankRail,undefined);
  for(const t of [6.85,9.48,BLOWS[0],21.36,begin-.01,exit-.00001,9.48])assert.equal(historyView(t,quick).blankRail,true)
 }
 assert.equal(historyView(28).blankRail,undefined);
 assert.equal(historyView(28,true).blankRail,true);
});

for(const q of ['high','low'] as const){
 test(q+' / one continuous crown, including UV and shading normal at both lips. Same profile as knife insert.',()=>{
  const theatre=createTheatre(q),knife=createMakerMark(q);
  const mesh=(name:string)=>theatre.root.getObjectByName(name) as T.Mesh;
  const rail=mesh('hero_box_timber'),mark=mesh('hero_notch'),cut=mark.geometry,original=mark.material;
  const cutter=knife.scene.getObjectByName('mark.valley') as T.Mesh;
  const ray=new T.Raycaster(new T.Vector3(),down,0,.055);
  let disposed=0;
  try{
   theatre.apply(historyView(9.48));
   assert.equal(mark.material,rail.material);assert.equal(mark.castShadow,true);
   const wood=mark.geometry,pos=wood.getAttribute('position');
   assert.notEqual(cut,wood);assert.equal(wood.index,null);
   wood.addEventListener('dispose',()=>disposed++);
   // Every uncut edge vertex is an existing stock vertex. A fresh wood
   // material and shared normals avoid a shading seam without an overlap.
   const stamp=(a:T.BufferAttribute|T.InterleavedBufferAttribute,i:number)=>[a.getX(i),a.getY(i),a.getZ(i)].join('/');
   const p=rail.geometry.getAttribute('position'),stock=new Map<string,number>();
   for(let i=0;i<p.count;i++)stock.set(stamp(p,i),i);
   for(let i=0;i<pos.count;i++){
    const j=stock.get(stamp(pos,i));
    assert.notEqual(j,undefined);
    for(const name of ['uv','normal']){
     const a=wood.getAttribute(name),b=rail.geometry.getAttribute(name);
     for(let c=0;c<a.itemSize;c++)near(a.getComponent(i,c),b.getComponent(j!,c),1e-6)
    }
   }
   // Oblique profile at random-access sample points. Require exactly one
   // upward surface across the inner opening as well as across its perimeter.
   const cloud=Array.from({length:419},(_,i)=>[X-.05173+.0864*((i*.61803398875)%1),Z-.023+.0454*((i*.36514837+.35461)%1)]);
   const heights=(meshes:T.Mesh[])=>cloud.map(([x,z])=>{
    ray.ray.origin.set(x,Y+.03,z);
    const h=ray.intersectObjects(meshes,false);
    assert.equal(h.length,1,'single surface at '+[x,z]);return h[0].point.y
   });
   const flat=heights([rail,mark]);
   assert.ok(flat.every((y,i)=>Math.abs(y-peak(cloud[i][0]))<.000003));
   // The insert shares the grain boundary and the final cut. At the
   // inlet its subdivided faces meet the same convex top.
   knife.apply(0);knife.scene.updateMatrixWorld(true);
   const stockRail=knife.scene.getObjectByName('mark.rail') as T.Mesh;
   heights([stockRail,cutter]).forEach((y,i)=>near(y,flat[i],.000001));
   theatre.apply(historyView(knifeCue.end));knife.apply(2.37);
   assert.equal(mark.material,original);assert.equal(mark.geometry,cut);
   assert.equal(mark.castShadow,false);
   const scored=heights([rail,mark]);
   assert.ok(flat.some((y,i)=>y-scored[i]>.007));
   heights([stockRail,cutter]).forEach((y,i)=>near(y,scored[i],.000001));
   for(const t of [6.85,53,21.36,29.81,34,37,52.3,69.53,154.53,9.48]){
    const v=historyView(t,true);theatre.apply(v);
    const clean=v.blankRail;
    assert.equal(mark.geometry,clean?wood:cut);
    assert.equal(mark.material,clean?rail.material:original);
    if(t===52.3)assert.equal(mesh('hero_notch_thread').visible,true)
   }
   assert.deepEqual(heights([rail,mark]),flat);
   // Modules which do not carry editorial data keep the historic cut.
   theatre.apply({...EMPTY_VIEW,time:21.36,era:'timber',build:0});
   assert.equal(mark.geometry,cut);assert.equal(mark.material,original);
  }finally{knife.dispose();theatre.dispose();theatre.dispose()}
  assert.equal(disposed,1)
 });

 test(q+' / rewind from survey, silk and modern lighting restores the same live stock and scar materials',()=>{
  const house=createTheatre(q),cast=new Cast(q);cast.group.visible=false;
  const patina=new Patina(house.root,cast),light=createNotchLight(house.root,q);
  const interior=new InteriorFinish(house.root,q),finish=createNotchFinish(house.root);
  const mark=house.root.getObjectByName('hero_notch') as T.Mesh;
  const timber=house.root.getObjectByName('hero_box_timber') as T.Mesh;
  const visit={view:viewFor(control,LAST_TICK),boxDoor:1,plate:true,run:control,frame:control.at(LAST_TICK),notchFocus:1};
  const before={view:{...EMPTY_VIEW},boxDoor:1,notchFocus:1};
  function sample(view:View,phase:'story'|'present'|'off',plate?:Parameters<typeof finish.apply>[0]){
   house.apply(view);interior.apply(view);patina.apply(view);finish.apply(plate);
   light.apply(phase,view.time);
   return {geo:mark.geometry.uuid,material:(mark.material as T.Material).uuid,casts:mark.castShadow}
  }
  try{
   const current=sample({...EMPTY_VIEW,time:3.8},'present');
   const silk=sample(historyView(52.1),'story');
   const archive=sample(historyView(154.53),'story');
   const smooth=sample(historyView(7.3),'story');assert.equal(mark.material,timber.material);
   const survey=sample(visit.view,'off',visit);
   const clean=sample(before.view,'off',before);
   assert.notEqual(smooth.geo,survey.geo);assert.equal(current.geo,archive.geo);assert.equal(archive.geo,survey.geo);
   for(let i=0;i<3;i++){
    // During the opening wipe Stage renders different ages at the same
    // clock value. A check of elapsed seconds alone would confuse them.
    assert.deepEqual(sample({...historyView(5.6),time:6.56},'story'),archive);
    assert.deepEqual(sample({...historyView(8),time:6.56},'story'),smooth);
    assert.deepEqual(sample(historyView(9.48),'story'),smooth);
    assert.deepEqual(sample(historyView(52.1),'story'),silk);
    assert.deepEqual(sample(visit.view,'off',visit),survey);
    assert.deepEqual(sample(historyView(22.53),'story'),smooth);
    assert.deepEqual(sample(before.view,'off',before),clean);
    assert.deepEqual(sample(historyView(28.91,true),'story'),smooth);
    assert.deepEqual(sample({...EMPTY_VIEW,time:3.8},'present'),current);
    assert.deepEqual(sample(historyView(154.53),'story'),archive)
   }
  }finally{finish.dispose();light.dispose();interior.dispose();cast.dispose();house.dispose()}
 });

 test(q+' / finger and first brass shoe meet the stock. Two subsequent blows keep their original support.',()=>{
  const cast=new Cast(q),lens=new Lens(),house=createTheatre(q);
  const ray=new T.Raycaster(new T.Vector3(),down,0,.06);
  const timber=house.root.getObjectByName('hero_box_timber') as T.Mesh;
  const mark=house.root.getObjectByName('hero_notch') as T.Mesh;
  const p=new T.Vector3();
  try{
   for(const t of [5.76,6.56,6.85,7.02,7.52,8.2,BLOWS[0]]){
    house.apply(t<6.85?{...historyView(8),time:t}:historyView(t));
    lens.set(storyCamera(t),1280,720);cast.apply(lens.camera,t,'past',false);cast.group.updateMatrixWorld(true);
    const shoe=t===BLOWS[0];
    const m=cast.hands[0].root.getObjectByName(shoe?'baton_brass':'finger_index_skin') as T.Mesh;
    const xyz=m.geometry.getAttribute('position');
    let gap=Infinity;
    for(let j=0;j<xyz.count;j++){
     p.fromBufferAttribute(xyz,j).applyMatrix4(m.matrixWorld);
     if(Math.abs(p.x-X)>.055||Math.abs(p.z-Z)>.064||p.y>Y+.008)continue;
     ray.ray.origin.set(p.x,Y+.03,p.z);
     const contact=ray.intersectObjects([mark,timber],false)[0];
     assert.ok(contact);
     gap=Math.min(gap,p.y-contact.point.y)
    }
    assert.ok(gap>-.000005&&gap<(shoe?.000005:.00045),'contact '+t+' gap '+gap)
   }
   for(const hit of [0,1,2] as const){
    const surface=railSurfaceAt(X,Z,{overUpper:false,y:0,nx:0,ny:0,nz:0},hit);
    const foot=batonFootAt(0,{x:0,y:0,z:0,radius:0},hit);
    if(hit===0){near(surface.y,Y+.002);near(surface.y,foot.y)}
    else {assert.ok(surface.y<Y-.005);near(foot.y,Y+.003)}
   }
  }finally{cast.dispose();house.dispose()}
 });
}
