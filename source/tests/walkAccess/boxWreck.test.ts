import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createTheatre} from '../../src/theatre';
import {canWalkBox,setBoxVisit} from '../../src/theatre/boxThreshold';
import {boxSeats,setBoxWreck} from '../../src/theatre/boxWreck';
import {EMPTY_VIEW,LAST_TICK,NIGHT,type View,type Quality} from '../../src/contracts';
import {simulate} from '../../src/sim';
import {viewFor} from '../../src/app/experiment';
import {Walk} from '../../src/app/walk';
import {Passages} from '../../src/finish/passages';
import {FirstTier} from '../../src/director/firstTier';
import {traceMoment} from '../../src/traceMoment';
import {SITE} from '../../src/contracts';

const run=simulate(NIGHT),after=viewFor(run,LAST_TICK);
const limits=[[8.22,4.01,8.84,4.68],[8.30,6.00,8.88,6.64]];
const fitted='hero_box_ruin_seats';
function make(q:Quality){
 const theatre=createTheatre(q),root=theatre.root,passages=new Passages(root,q);
 const shader=new T.ShaderMaterial(),tier=new FirstTier(root,q,shader,s=>s);
 const scene=new T.Group();scene.add(root,passages.root,tier.model.root);
 const obj=(name:string)=>root.getObjectByName(name) as T.Mesh;
 const swing=tier.model.root.getObjectByName('hero_door_pivot')!;
 const apply=(v:View,survey=true,door=1)=>{
  theatre.apply(v);passages.apply(v);
  tier.show(v,door);setBoxWreck(root,survey);scene.updateMatrixWorld(true)
 };
 function release(){
  tier.dispose();shader.dispose();passages.dispose();theatre.dispose();theatre.dispose()
 }
 return {root,scene,swing,apply,obj,release}
}

for(const q of ['low','high'] as const){
 test(q+' / standing in the collapsed box, the user can see and walk both ways',()=>{
  const {root,apply,obj,release,swing}=make(q);
  const wall=obj('auditorium_outer_shell'),wood=obj('hero_box_wood');
  const straight=wall.geometry,originalWood=wood.geometry;
  const ray=new T.Raycaster();
  const exit=(x:number,y:number,z:number,side:number)=>{
   ray.set(new T.Vector3(x,y,z),new T.Vector3(side,0,0));ray.near=.002;ray.far=1.86;
   return ray.intersectObject(wall,false)
  };
  try{
   // Cold first access with no pre-existing visit cache.
   apply(after,false);
   assert.equal(wall.geometry===straight,true);
   assert.equal(!!obj(fitted),false);
   assert.equal(exit(8.52,4.69,5.25,1).length,1,'reproduce the original one-sided wall');
   assert.equal(exit(10.3,4.69,5.25,-1).length,0);
   apply(after);
   assert.equal(wall.geometry!==straight,true);
   for(const z of [4.85,5.02,5.25,5.48,5.65])for(const y of [3.13,3.6,4.69,5.12]){
    assert.equal(exit(8.52,y,z,1).length,0,'exit blocked at '+[y,z]);
    assert.equal(exit(10.30,y,z,-1).length,0,'entry blocked at '+[y,z])
   }
   const opened=wall.geometry;
   const rect=new T.Box3().setFromObject(obj(fitted),true);
   assert.ok(rect.max.y<4.04);
   apply(after,true,0);
   ray.set(new T.Vector3(8.52,4.69,5.25),new T.Vector3(1,0,0));
   assert.ok(ray.intersectObject(swing,true).length>0,'closed leaf is still solid');
   apply(after,true,1);assert.equal(ray.intersectObject(swing,true).length,0);
   apply(EMPTY_VIEW);
   assert.ok(obj('hero_box_finishes').visible);
   assert.equal(wall.geometry===opened,true);
   assert.equal(obj(fitted).visible,false);
   apply(after);assert.equal(wall.geometry===opened,true);
   apply(after,false);assert.equal(wall.geometry===straight,true);
   assert.equal(wood.geometry===originalWood,true);
   setBoxVisit(root,false);
   for(const hz of [15,30,60,120])for(const sprint of [false,true]){
    const w=new Walk('box',false);w.visit('box/threshold');
    w.key('KeyW',true);if(sprint)w.key('ShiftLeft',true);
    for(let j=0;j<4*hz;j++){w.advance(1/hz);assert.ok(w.door.allows(w.x,w.z))}
    assert.ok(w.x<7.55&&w.door.open);
    w.key('KeyW',false);w.key('ShiftLeft',false);w.key('KeyS',true);
    for(let j=0;j<4*hz;j++){w.advance(1/hz);assert.ok(w.door.allows(w.x,w.z))}
    assert.ok(w.x>11.55&&!w.door.open)
   }
  }finally{release()}
 });

 test(q+' / remnant sits on all eight feet inside the original collision volumes',()=>{
  const {obj,apply,release,root}=make(q);
  let freed=0,visits=0;
  try{
   const view=(era:View['era'],build=1):View=>({...EMPTY_VIEW,era,build});
   for(const v of [EMPTY_VIEW,view('opera'),view('night'),view('timber'),view('timber',.32),
    view('repaired'),view('dismantled'),view('opera',.69),{...after,era:'timber'} as View]){
    apply(v);assert.equal(!!obj(fitted),false)
   }
   apply(after);const mesh=obj(fitted);
   assert.ok(mesh.visible&&mesh.parent===obj('hero_box_ruin_splinter'));
   assert.equal(mesh.userData.evidence,'invented');
   mesh.geometry.addEventListener('dispose',()=>freed++);
   const chips=mesh.geometry.getAttribute('position');
   assert.ok(chips.count/3<=(q==='high'?1500:1000));
   const pt=new T.Vector3(),feet=[new Set<string>(),new Set<string>()];
   const max=[0,0],min=[9,9];
   for(let j=0;j<chips.count;j++){
    pt.fromBufferAttribute(chips,j).applyMatrix4(mesh.matrixWorld);
    const k=pt.z<5.25?0:1;
    const [x0,z0,x1,z1]=limits[k];
    assert.ok(pt.x>=x0&&pt.x<=x1&&pt.z>=z0&&pt.z<=z1,JSON.stringify({j,k,p:pt.toArray()}));
    assert.ok(pt.y>=3.10-1e-6&&pt.y<4.04);
    max[k]=Math.max(max[k],pt.y);min[k]=Math.min(min[k],pt.y);
    if(Math.abs(pt.y-3.10)<1e-6){
     const [x,z,angle]=boxSeats[k],a=pt.x-x,b=pt.z-z;
     const u=a*Math.cos(angle)-b*Math.sin(angle),v=a*Math.sin(angle)+b*Math.cos(angle);
     feet[k].add([Math.sign(u),Math.sign(v)].join('/'))
    }
   }
   for(let k=0;k<2;k++){
    assert.equal(feet[k].size,4);assert.ok(max[k]-min[k]>.3);
    const [x,z]=boxSeats[k];
    assert.equal(canWalkBox(x,z),false);
    const ray=new T.Raycaster(new T.Vector3(x,4.69,z),new T.Vector3(0,-1,0));
    assert.ok(ray.intersectObject(mesh,false).length);
    assert.ok(Math.abs(ray.intersectObject(obj('hero_box_remnant'),false)[0].point.y-3.10)<.000001)
   }
   for(const z of [5.02,5.25,5.48]){
    const a=new T.Vector3(10.8,4.69,z),b=new T.Vector3(...SITE.notch);
    const ray=new T.Raycaster(a,b.sub(a).normalize());
    assert.equal(ray.intersectObject(mesh,false).length,0)
   }
   const onset=Array.from({length:LAST_TICK+1},(_,j)=>j).find(t=>viewFor(run,t).fall.hall>.55)!;
   assert.ok(onset>0);
   const cues=['notch','soot'].map(id=>traceMoment(id,run,'en')!);
   // Replay clips may start well before loss. Also visit ticks to either
   // side of the actual change, then seek back through the same sequence.
   for(const t of [LAST_TICK,...cues.flatMap(c=>[c.start,c.tick,c.end]),onset-1,onset,onset+1,onset-1,0,LAST_TICK]){
    const v=viewFor(run,t);apply(v);
    assert.ok(obj('hero_box_finishes').visible!==mesh.visible,'double or missing seat at '+t);
    assert.equal(mesh.visible,v.fall.hall>.55||v.era==='ruin');
    visits++
   }
   apply(after,false);assert.equal(mesh.visible,false);
   for(const era of ['timber','opera','night','repaired','dismantled'] as const){
    apply(view(era),false);assert.equal(mesh.visible,false)
   }
   apply(after);assert.ok(mesh.visible);assert.equal(obj(fitted)===mesh,true);
   assert.equal(root.getObjectsByProperty('name',fitted).length,1);
   if(process.env.ANNEX_REPORT)console.log(JSON.stringify({q,onset,visits,faces:chips.count/3,max,min,cues}))
  }finally{release()}
  assert.equal(freed,1)
 });

 test(q+' / only the damaged first-tier visit recesses the return at the next door',()=>{
  const {obj,apply,release,root}=make(q);
  const pier=obj('hall_ruin_stubs'),original=pier.geometry;
  const snapshot=original.getAttribute('position').array.slice();
  const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(-1,0,0),0,.92);
  const hit=(y:number,z=8.07,target=pier)=>{
   ray.ray.origin.set(10.25,y,z);
   return ray.intersectObject(target,false)[0]?.point.x
  };
  const intact=()=>[2.95,3.08,6.10,6.52,8].map(y=>hit(y));
  let released=0;
  try{
   apply(after,false);
   const outer=intact();
   assert.ok(outer.every(x=>x&&Math.abs(x-9.545)<.0001));
   assert.ok(Math.abs(hit(4.69)!-9.545)<.0001);
   apply(after);
   const cut=pier.geometry;
   assert.ok(cut!==original);
   cut.addEventListener('dispose',()=>released++);
   for(const attribute of ['position','normal','uv']){
    assert.ok(cut.getAttribute(attribute).array.every(Number.isFinite))
   }
   assert.deepEqual(intact(),outer);
   for(const z of [7.85,8.07,8.27])for(const y of [3.11,3.85,4.69,5.33,6.07]){
    assert.equal(hit(y,z),undefined);
    assert.ok(Math.abs(hit(y,z,obj('auditorium_outer_shell'))!-9.344)<.00001,'lining at '+[z,y])
   }
   apply(EMPTY_VIEW,false);
   assert.ok(pier.geometry===original);
   apply(after);assert.ok(pier.geometry===cut);
   setBoxVisit(root,false);assert.ok(pier.geometry===original);
   apply(after);apply(after,false);
   assert.ok(pier.geometry===original);
   assert.deepEqual(original.getAttribute('position').array,snapshot);
   apply(after);assert.ok(pier.geometry===cut)
  }finally{release()}
  assert.equal(released,1);
  assert.ok(pier.geometry===original)
 });
}
