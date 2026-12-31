import test from 'node:test';
import assert from 'node:assert/strict';
import {Mesh,Vector3,Raycaster,Points} from 'three';
import {SITE} from '../../src/contracts';
import {Cast,chalkLift} from '../../src/director/actors';
import {Lens,storyCamera,returnToRail} from '../../src/director/camera';
import {SnapCord,cordHeight} from '../../src/director/snapCord';
import {ruleGeometry,ruleTexture} from '../../src/theatre/chalkRule';
import {createTheatre} from '../../src/theatre';
import {historyView} from '../../src/director/score';

test('pigment follows both faces of the post without a protruding white block',()=>{
 const g=ruleGeometry(),p=g.getAttribute('position'),tex=ruleTexture(),data=tex.image.data;
 for(let i=0;i<p.count;i++){
  assert.ok(Math.abs(p.getX(i)-SITE.chalk[0])<.001||Math.abs(p.getZ(i)-.435)<.001);
 }
 assert.ok(data?.length);
 let mid=0,empty=0,bright=0;
 for(let j=3;j<data.length;j+=4){
  if(data[j]>200)bright++;
  else if(data[j]>35)mid++;
  else if(!data[j])empty++
 }
 assert.ok(mid>4500&&empty>60000&&bright>1100);
 tex.dispose();g.dispose()
});
test('the line stays moored, follows the real pinch and releases reversible chalk dust',()=>{
 const cord=new SnapCord(),lens=new Lens(),cast=new Cast('high');
 const thread=cord.group.getObjectByName('carpenter.line') as Mesh;
 const cloud=cord.group.getObjectByName('carpenter.chalk-dust') as Points;
 const dust=()=>Array.from(cloud.geometry.getAttribute('position').array);
 try{
  for(let i=0;i<=48;i++){
   const t=13.945+i*.038,lift=chalkLift(t);
   lens.set(storyCamera(t),1280,720);cast.apply(lens.camera,t,'past');
   cast.group.updateMatrixWorld(true);cord.apply(t,lift);
   const contact=cast.hands[0].root.getObjectByName('contact_cord_pinch')!.getWorldPosition(new Vector3());
   const p=thread.geometry.getAttribute('position'),n=p.count;
   const ring=(k:number)=>{
    const v=new Vector3();
    for(let j=0;j<8;j++)v.add(new Vector3().fromBufferAttribute(p,k+j));
    return v.divideScalar(8)
   };
   for(const e of [ring(0),ring(n-8)])assert.ok(Math.abs(e.y-SITE.chalk[1])<1e-6);
   if(t<=15.78)assert.ok(ring(8*67).distanceTo(contact)<.001);
   assert.ok(Math.abs(cordHeight(5.93,t,lift)-ring(8*67).y)<1e-6)
  }
  cord.apply(16.052,0);assert.ok(cloud.visible);const before=dust();
  cord.apply(14,0);assert.ok(!cloud.visible);
  cord.apply(16.052,0);assert.deepEqual(dust(),before);
  cord.apply(17.13,0);assert.ok(!cloud.visible)
 }finally{
  cast.dispose();cord.group.traverse(n=>{if(n instanceof Mesh||n instanceof Points){n.geometry.dispose();n.material.dispose()}})
 }
});
test('raked boards meet the flat apron all the way to the chalked jamb',()=>{
 const theatre=createTheatre('low');
 try{
  theatre.apply(historyView(14));const deck=theatre.root.getObjectByName('stage_floor') as Mesh;
  assert.ok(deck);deck.updateWorldMatrix(true,true);
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0));
  for(let i=0;i<50;i++)for(const z of [-.02,-.009,-.003,-.0002,.0002,.01,.05]){
   ray.ray.origin.set(-6.29+i*12.58/49,1,z);
   const first=ray.intersectObject(deck,false)[0];
   assert.ok(first);assert.ok(Math.abs(first.point.y-Math.max(0,-z/24))<.00001)
  }
 }finally{theatre.dispose()}
});
for(const q of ['low','high'] as const)test(q+' / the epilogue returns to the same contact point after the phone leaves',()=>{
 const lens=new Lens(),cast=new Cast(q);
 try{
  for(const [width,height] of [[1280,720],[390,844],[740,360]]){
   lens.set(returnToRail(3.88),width,height);
   cast.apply(lens.camera,3.88,'present');cast.group.updateMatrixWorld(true);
   const p=lens.project(SITE.notch);
   assert.ok(p.on&&Math.abs(p.x-.5)<.09&&Math.abs(p.y-.5)<.15);
   // The rig origin sits inside the pad and rolls past the V. Measure
   // actual visible skin vertices against exactly the same 5 mm limit.
   const finger=cast.hands[0].root.getObjectByName('finger_index_skin') as Mesh;
   assert.ok(finger?.isMesh);
   let shown=false;cast.group.traverseVisible(o=>{if(o===finger)shown=true});assert.ok(shown);
   const point=new Vector3(),notch=new Vector3(...SITE.notch);
   const v=finger.geometry.getAttribute('position');
   let distance=Infinity;
   for(let i=0;i<v.count;i++){
    point.fromBufferAttribute(v,i).applyMatrix4(finger.matrixWorld);
    distance=Math.min(distance,point.distanceTo(notch))
   }
   assert.ok(distance<.005,'No fingertip within 5 mm of the cut: '+distance)
  }
 }finally{cast.dispose()}
});
