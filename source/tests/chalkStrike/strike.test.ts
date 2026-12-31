import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Mesh,Raycaster,Vector3,type BufferGeometry,type MeshStandardMaterial} from 'three';
import {createChalkStrike} from '../../src/chalkStrike';
import {centre,face,level,peg,radius,strike,tack} from '../../src/chalkStrike/motion';
import {SITE,type Quality,type View} from '../../src/contracts';
import {Air,atmosphere} from '../../src/director/air';
import {historyView,StoryClock,toShort} from '../../src/director/score';
import {Cast} from '../../src/director/actors';
import {Lens,storyCamera} from '../../src/director/camera';
import {createTheatre} from '../../src/theatre';

type Surface=Mesh<BufferGeometry,MeshStandardMaterial>;
function close(a:number,b:number,e=.000001){assert.ok(Math.abs(a-b)<=e,a+' vs '+b)}
function scene(q:Quality){
 const air=new Air(),theatre=createTheatre(q),root=theatre.root;
 const mark=root.getObjectByName('chalk_mark') as Surface;
 const original=mark.material;
 const rope=air.group.getObjectByName('carpenter.line') as Mesh;
 const install=()=>createChalkStrike(root,air.group,q);
 const effect=install();
 const rig=air.group.getObjectByName('carpenter.chalk-return') as Surface;
 const beam=root.getObjectByName('proscenium_timber_frame') as Mesh;
 const sides=q==='high'?8:6,half=q==='high'?10:6;
 const pose=(t:number,story=true,v:View=historyView(t))=>{
  theatre.apply(v);air.apply(atmosphere(v),v,720,story);effect.apply(v,story)
 };
 function ring(target:Mesh,i:number,n=sides){
  const p=target.geometry.getAttribute('position'),sum=new Vector3(),v=new Vector3();
  for(let k=0;k<n;k++)sum.add(v.fromBufferAttribute(p,i*n+k));
  return sum.multiplyScalar(1/n)
 }
 return {air,theatre,mark,beam,rig,original,rope,ring,half,sides,install,effect,pose,
  dispose(){effect.dispose();air.dispose();theatre.dispose()}}
}
test('portrait framing keeps both nails and the grip on the same board',()=>{
 const lens=new Lens();
 for(const [w,h] of [[320,568],[360,740],[390,844],[428,926],[768,1024],[1280,720]]){
  for(const stable of [false,true])for(const t of [14,15.54,15.78,15.84,16.04]){
   lens.set(storyCamera(t,stable,w/h),w,h);
   const pinch=lens.project([5.93,t===15.54?.77:.55,peg]);
   const start=lens.project(SITE.chalk),end=lens.project([face,level,tack]);
   assert.ok(pinch.on&&start.on&&end.on);
   assert.ok(pinch.x>.1&&pinch.x<start.x&&end.x>start.x&&end.x<.97)
  }
 }
});
for(const q of ['high','low'] as const){
 test(q+' / existing pinch, bridled return, real wood contact, no penetration or stretched tie',()=>{
  const a=scene(q),cast=new Cast(q),lens=new Lens();
  try{
   const {half,sides,ring,rig,rope,beam}=a;
   const line=rig.geometry.getAttribute('position');
   const tie=2*half+1,eye=ring(rope,78,8).x;
   const span=Math.hypot(face-radius-eye,centre-peg);
   let maxBow=0,maxElongation=0;
   for(let j=0;j<=240;j++){
    const t=13.95+j*.01;a.pose(t);
    const start=ring(rig,0),middle=ring(rig,half),end=ring(rig,2*half);
    close(start.z,peg);close(end.z,tack);close(start.y,level);close(end.y,level);
    const dist=face-radius-middle.x;
    maxBow=Math.max(maxBow,dist);
    maxElongation=Math.max(maxElongation,start.distanceTo(middle)/(centre-peg)-1);
    if(t>=15&&t<=15.62)assert.ok(dist>.02);
    if(t>15.625&&t<15.775)assert.ok(dist>.001);
    if(t>15.79&&t<15.83)assert.ok(dist>.002);
    for(let i=0;i<tie*sides;i++)assert.ok(line.getX(i)<face+.000001);
    const eyePoint=ring(rope,78,8);
    close(eyePoint.distanceTo(ring(rig,tie)),0);
    close(middle.distanceTo(ring(rig,tie+8)),0);
    let len=0;
    for(let i=tie;i<tie+8;i++)len+=ring(rig,i).distanceTo(ring(rig,i+1));
    close(len,span,.000003);
    if(j%10===0&&t<strike){
     lens.set(storyCamera(t),1280,720);cast.apply(lens.camera,t,'past');
     cast.group.updateMatrixWorld(true);
     const hand=cast.hands[0].root.getObjectByName('contact_cord_pinch')!.getWorldPosition(new Vector3());
     close(hand.distanceTo(ring(rope,67,8)),0,.0001)
    }
   }
   assert.ok(maxBow>.023&&maxBow<.04);
   assert.ok(maxElongation<.04);
   a.pose(strike);beam.updateWorldMatrix(true,false);rig.updateWorldMatrix(true,false);
   const ray=new Raycaster(new Vector3(),new Vector3(1,0,0));
   for(let i=0;i<=2*half;i++){
    const point=new Vector3().fromBufferAttribute(line,i*sides).applyMatrix4(rig.matrixWorld);
    ray.ray.origin.copy(point).addScaledVector(ray.ray.direction,-.08);
    const wood=ray.intersectObject(beam,false)[0];
    assert.ok(wood);close(wood.point.distanceTo(point),0);
    close(point.y,SITE.chalk[1])
   }
   const base=rig.geometry.drawRange.count;
   a.pose(15.84);assert.ok(rig.geometry.drawRange.count>base);
   for(let i=line.count-(q==='high'?128:64);i<line.count;i++)assert.ok(line.getX(i)<face-.002);
   a.pose(16.36);assert.equal(rig.geometry.drawRange.count,base)
  }finally{cast.dispose();a.dispose()}
 });
 test(q+' / pigment between nails only, seek, short cut, split isolation and teardown',()=>{
  const a=scene(q);
  try{
   const {mark,original,rig,air,pose}=a;
   const source=original.map!.image as {data:Uint8Array,width:number,height:number};
   const bytes=source.data.slice();
   pose(14);const first=mark.material;
   const pre=(first.map!.image as typeof source).data;
   const alpha=(z:number,post:boolean)=>{
    const u=(z-peg+.262)/(.435-peg+.239+.262);
    return (post?bytes:pre)[4*(source.width*(source.height/2)+Math.floor(u*source.width))+3]
   };
   assert.equal(alpha(.28,false),0);assert.ok(alpha(.28,true)>50);
   assert.equal(alpha(peg,false),alpha(peg,true));
   for(let k=3;k<pre.length;k+=4)if(pre[k]!==bytes[k]){
    const z=peg-.262+((Math.floor(k/4)%source.width+.5)/source.width)*(.435-peg+.239+.262);
    assert.ok(z>=peg&&z<tack+.004&&pre[k]<bytes[k])
   }
   const snap=()=>[...['position','normal','color'].map(k=>rig.geometry.getAttribute(k).array.slice()),
    rig.geometry.drawRange.count];
   pose(strike-.0001);assert.equal(mark.material,first);
   pose(strike);assert.equal(mark.material,original);
   const long=new StoryClock({quick:false,replay:false});
   long.jump();long.act();long.jump();long.act();long.jump();
   assert.equal(long.hold,'line');
   long.drag(.84,true);pose(long.t);
   assert.equal(long.t,14);assert.equal(mark.material,first);
   long.drag(.87,true);pose(long.t);
   assert.equal(long.t,15.8);assert.equal(mark.material,original);
   const play=new StoryClock({quick:true,replay:false,premiere:true});
   play.advance(248/30);pose(play.t);assert.equal(mark.material,first);
   play.advance(1/30);pose(play.t);assert.equal(mark.material,original);
   pose(15.84);const prior=snap();
   for(const t of [5.8,53.85,69.53,125.66,154,17.4,8.78,15.58,15.8]){
    pose(t);
    if(t<11||t>=18.4)assert.equal(rig.visible,false);
    if(t>=strike||t<6.85)assert.equal(mark.material,original);
    pose(15.84);assert.deepEqual(snap(),prior)
   }
   for(const quick of [8.04,8.16,8.24,8.32,8.47]){
    const t=toShort(quick);pose(t);
    assert.equal(mark.material,t<strike?first:original)
   }
   pose(14,false);assert.equal(mark.material,original);assert.equal(rig.visible,false);
   pose(14,true,{...historyView(14),device:{fit:.92,closure:.34,jammed:false}});
   assert.equal(mark.material,original);assert.equal(rig.visible,false);
   pose(14);assert.deepEqual(source.data,bytes);
   const gone=[rig.geometry,rig.material,first,first.map!].map(o=>{
    const record={n:0};o.addEventListener('dispose',()=>record.n++);return record
   });
   a.effect.dispose();a.effect.dispose();
   assert.ok(gone.every(x=>x.n===1));
   assert.equal(mark.material,original);assert.deepEqual(source.data,bytes);
   assert.equal(air.group.getObjectByName(rig.name),undefined);
   const second=a.install();
   try{
    second.apply(historyView(14),true);
    assert.deepEqual((mark.material.map!.image as typeof source).data,pre);
    assert.ok(air.group.getObjectByName(rig.name)?.visible)
   }finally{second.dispose()}
   assert.equal(mark.material,original)
  }finally{a.dispose()}
 })
}
