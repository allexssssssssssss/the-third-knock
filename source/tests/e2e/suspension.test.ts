import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {NIGHT,SITE,type Run} from '../../src/contracts';
import {simulate} from '../../src/sim';
import {viewFor} from '../../src/app/experiment';
import {debrisSupportHeight,GRAVITY_MPS2 as g,LAMP_FREEFALL_SEC} from '../../src/kinetics';
import {createTheatre} from '../../src/theatre';
import {historyView,fallTime} from '../../src/director/score';
import {releaseTimes} from '../../src/director/fracture';
import {ease} from '../../src/director/math';
import {Cascade} from '../../src/director/cascade';
import {LampWreck,CrownPose,contactTime} from '../../src/director/lampWreck';
import {suspensionTime} from '../../src/director/suspension';
import {SuspensionMotion,STRANDS,LINKS,STRIDE,LINK,LENGTH,SETTLED,thickness} from '../../src/director/suspensionMotion';

const near=(x:number,y:number,eps=1e-9)=>assert.ok(Math.abs(x-y)<eps,x+' vs '+y);
const crown=new CrownPose();
const point=new T.Vector3();
const control=simulate({...NIGHT}),legacy=simulate({...NIGHT,legacyRoof:true});
const spared=simulate({...NIGHT,store:'depot'});

test('released leads bend independently before contact, retain length and carry downward speed across it',()=>{
 const motion=new SuspensionMotion(),start=motion.sample(-LAMP_FREEFALL_SEC).slice();
 const previous=start.slice();
 let spread=0;
 for(let i=0;i<=300;i++){
  const t=(i/300-1)*LAMP_FREEFALL_SEC,p=motion.sample(t);
  let left=Infinity,right=-Infinity;
  for(let s=0;s<STRANDS;s++){
   const base=s*STRIDE,end=base+STRIDE-3;
   const r=s===4?0:.22,a=s*Math.PI/2+Math.PI/4;
   near(p[base],r*Math.cos(a));near(p[base+1],3.15);near(p[base+2],r*Math.sin(a));
   let length=0;
   for(let k=base+3;k<=end;k+=3){
    near(start[k],start[base]);near(start[k+2],start[base+2]);near(start[k+1],3.15+LINK*(k-base)/3);
    const d=Math.hypot(p[k]-p[k-3],p[k+1]-p[k-2],p[k+2]-p[k-1]);
    near(d,LINK);length+=d;
    assert.ok(Math.hypot(p[k]-previous[k],p[k+1]-previous[k+1],p[k+2]-previous[k+2])<.012)
   }
   near(length,LENGTH);
   if(t>-.1)assert.ok(Math.hypot(p[end]-start[end],p[end+2]-start[end+2])>.045);
   left=Math.min(left,p[end]);right=Math.max(right,p[end])
  }
  if(i===240)assert.ok(right-left>1);
  spread=right-left;previous.set(p)
 }
 assert.ok(spread>1.35&&spread<2);
 const at=motion.sample(0).slice(),before=motion.sample(-.01).slice(),after=motion.sample(.01).slice();
 const adjacent=motion.sample(1e-7);
 for(let i=0;i<at.length;i++)near(at[i],adjacent[i],.000005);
 for(let s=0;s<STRANDS;s++){
  const k=(s+1)*STRIDE-2;
  const incoming=(before[k]-at[k])*100+g*(LAMP_FREEFALL_SEC-.005);
  near(incoming,g*LAMP_FREEFALL_SEC,.23);
  near((at[k]-after[k])*100,incoming,1.4)
 }
 assert.deepEqual(motion.sample(-LAMP_FREEFALL_SEC),start)
});

test('the five cut ends descend with the lamp velocity, then settle without stretching',()=>{
 const motion=new SuspensionMotion();
 near(LENGTH,5.65);
 for(const sec of [.012,.03,.05,.10]){
  const p=motion.sample(sec);
  const free=3.15+5.65-g*(LAMP_FREEFALL_SEC+sec/2)*sec;
  for(let s=0;s<5;s++)near(p[(s+1)*STRIDE-2],free,.105)
 }
 for(const branch of ['fallen','standing','story'] as const){
  const previous=motion.sample(0).slice();
  let peak=0,speed=0,bed=Infinity,reach=0,top=-Infinity;
  const rate=300;
  for(let frame=1;frame<=rate*(branch==='story'?6:SETTLED);frame++){
   const t=frame/rate;
   const hall=branch==='fallen'?1:branch==='standing'?0:historyView(125.7+t*2.45/LAMP_FREEFALL_SEC).fall.hall;
   const p=motion.sample(t,hall);crown.at(t);
   speed=0;
   for(let s=0;s<STRANDS;s++){
    const base=s*STRIDE,a=s*Math.PI/2+Math.PI/4,r=s===4?0:.22;
    crown.socket(point,Math.cos(a)*r,Math.sin(a)*r);
    near(point.x,p[base]);near(point.y,p[base+1]);near(point.z,p[base+2]);
    let length=0;
    for(let k=base;k<base+STRIDE;k+=3){
     const x=p[k],y=p[k+1],z=p[k+2];
     const floor=debrisSupportHeight(x,SITE.lamp[2]+z,'roof');
     const clearance=SITE.lampStopBottom+y-thickness(s)-floor;
     bed=Math.min(bed,clearance);
     reach=Math.max(reach,Math.hypot(x,z));
     speed=Math.max(speed,rate*Math.hypot(x-previous[k],y-previous[k+1],z-previous[k+2]));
     if(t>=.55)top=Math.max(top,y);
     if(k>base){
      const d=Math.hypot(x-p[k-3],y-p[k-2],z-p[k-1]);
      near(d,LINK);length+=d
     }
     // A zero chord would reverse the skin normal at the fold.
     if(k>=base+6)assert.ok(Math.hypot(x-p[k-6],y-p[k-5],z-p[k-4])>.12)
    }
    near(length,5.65)
   }
   if(t>.55)assert.ok(speed<8,'late link speed '+speed+' at '+t+' s in '+branch);
   previous.set(p);peak=Math.max(peak,speed)
  }
  assert.ok(peak<22&&speed<.01);
  assert.ok(reach>2&&reach<4.25&&top<2.87);
  if(branch==='standing')assert.ok(bed>.74&&bed<.85);
  else assert.ok(bed>.16&&bed<.32)
 }
 const rest=motion.sample(SETTLED).slice(),curl=motion.sample(.21941).slice();
 assert.deepEqual(motion.sample(180),rest);
 assert.deepEqual(new SuspensionMotion().sample(.21941),curl);
 assert.deepEqual(motion.sample(.21941),curl)
});

for(const quality of ['low','high'] as const)test(quality+' / absolute cutover, both timelines, restored branches and no late disappearance',()=>{
 const theatre=createTheatre(quality),rig=new Cascade(theatre.root,quality),wreck=new LampWreck(theatre.root);
 const mesh=(name:string)=>theatre.root.getObjectByName(name) as T.Mesh;
 const intact=mesh('lamp_chains'),fallen=mesh('suspension_fallen'),frame=mesh('lamp_brass_frame');
 const clean=frame.geometry,skin=fallen.geometry;
 const initial=clean.getAttribute('position');
 const top:number[]=[];
 for(let i=0;i<initial.count;i++)if(Math.abs(initial.getY(i)-3.15)<1e-6)top.push(i);
 assert.ok(top.length>4);
 const sides=quality==='low'?5:8;
 const motion=new SuspensionMotion();
 const draw=(time:number,run?:Run,preview=false)=>{
  const v=run?viewFor(run,time):historyView(time);
  if(preview)v.fall.lamp*=.912;
  const impact=releaseTimes(v,run,run?.at(time)).lamp;
  const t=contactTime(v,impact),wireTime=suspensionTime(v,impact);
  theatre.apply(v);rig.apply(v,!run,720,impact);wreck.apply(v,impact);
  // The flexible skin follows release. Brass still waits for contact.
  assert.equal(fallen.visible,v.fall.lamp>0);
  assert.equal(fallen.geometry,skin);assert.equal(fallen.material,intact.material);
  if(t<=0)assert.equal(frame.geometry,clean);
  if(v.fall.lamp===0){
   assert.equal(intact.visible,true);
   near(intact.scale.y,5.65*(1-ease(.54,.89,v.fall.roof)));
   near(intact.position.y-intact.scale.y,SITE.lampBottom+3.15-(SITE.lampBottom-SITE.lampStopBottom)*v.fall.lamp);
   return null
  }
  assert.equal(intact.visible,false);
  assert.equal(fallen.parent,intact.parent);
  near(fallen.position.y,mesh('lamp_body').position.y);
  if(t>0)assert.notEqual(frame.geometry,clean);
  else near(wireTime,(Math.sqrt(v.fall.lamp)-1)*LAMP_FREEFALL_SEC);
  const bent=frame.geometry.getAttribute('position');
  // Check the actual upper stem vertices, not just the helper's result.
  crown.at(t);
  for(const i of top){
   crown.socket(point,initial.getX(i),initial.getZ(i));
   near(bent.getX(i),point.x,1e-6);near(bent.getY(i),point.y,1e-6);near(bent.getZ(i),point.z,1e-6)
  }
  const p=motion.sample(wireTime,v.era==='ruin'?1:v.fall.hall);
  const pos=skin.getAttribute('position'),norm=skin.getAttribute('normal');
  assert.equal(pos.count,STRANDS*(LINKS+1)*sides);
  for(let j=0;j<p.length/3;j++){
   let x=0,y=0,z=0;
   for(let i=j*sides;i<(j+1)*sides;i++){
    x+=pos.getX(i);y+=pos.getY(i);z+=pos.getZ(i);
    near(Math.hypot(norm.getX(i),norm.getY(i),norm.getZ(i)),1,1e-6);
    near(Math.hypot(pos.getX(i)-p[3*j],pos.getY(i)-p[3*j+1],pos.getZ(i)-p[3*j+2]),thickness(Math.floor(j/(LINKS+1))),1e-6)
   }
   near(x/sides,p[3*j],1e-6);near(y/sides,p[3*j+1],1e-6);near(z/sides,p[3*j+2],1e-6)
  }
  return [pos.array.slice(),norm.array.slice()]
 };
 try{
  for(const t of [0,.44,4.8,38,123.25])assert.equal(draw(t),null);
  for(const t of [2.8,3.5,3.94,4.32]){
   assert.deepEqual(draw(t,undefined,true),draw(fallTime(t),undefined,true));
   assert.deepEqual(draw(t),draw(fallTime(t)))
  }
  const air=draw(125.4),edge=draw(125.69999),touch=draw(125.7);
  assert.ok(air&&edge&&touch);assert.notDeepEqual(air,touch);
  for(let i=0;i<touch[0].length;i++)near(touch[0][i],edge[0][i],.00003);
  const curl=draw(126.04),rest=draw(151);
  assert.ok(curl&&rest);assert.notDeepEqual(curl,rest);
  assert.equal(rig.root.visible,false);assert.ok(fallen.visible);
  assert.equal(draw(1573,control),null);
  assert.ok(draw(1574,control));
  const flying=draw(1617,control);assert.ok(flying);
  assert.deepEqual(draw(1617,legacy),flying);
  const first=draw(1618,control);
  assert.ok(first);assert.notDeepEqual(first,rest);
  assert.deepEqual(draw(1618,legacy),first);
  assert.equal(draw(1800,spared),null);
  assert.deepEqual(draw(126.04),curl);
  assert.notDeepEqual(draw(1660,control),rest);
  assert.deepEqual(draw(1800,control),rest);
  assert.equal(rig.root.visible,false);assert.ok(fallen.visible);
  assert.deepEqual(draw(2.8),touch);
  assert.deepEqual(draw(125.4),air);
  assert.deepEqual(draw(1617,control),flying);
  assert.deepEqual(draw(1618,control),first);
  assert.deepEqual(draw(1800,legacy),rest);
  assert.equal(draw(0),null)
 }finally{
  wreck.dispose();rig.dispose();
  assert.equal(fallen.parent,null);
  theatre.dispose()
 }
});
