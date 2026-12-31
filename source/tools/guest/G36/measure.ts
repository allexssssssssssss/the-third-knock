import {createHash} from 'node:crypto';
import {strict as assert} from 'node:assert';
import {Box3,Mesh,Vector3 as V} from 'three';
import {visitPose,party} from '../../../src/vision/path';
import {pulse} from '../../../src/director/math';
import {createBoxGuest} from '../../../src/boxGuests';
import {FLOOR_Y} from '../../../src/boxpassage/collision';
import type {Quality} from '../../../src/contracts';
import {audit} from '../../../tests/boxGuests/audit';

function distance(a:Box3,b:Box3){
 return Math.max(a.min.x-b.max.x,b.min.x-a.max.x,a.min.y-b.max.y,b.min.y-a.max.y,a.min.z-b.max.z,b.min.z-a.max.z)
}
export function check(role:'lady'|'usher',q:Quality){
 const stock=audit(role,q);
 const {root,apply,dispose}=createBoxGuest(role,q),lady=role==='lady';
 const [x,z,yaw]=party[role];root.position.set(x,FLOOR_Y,z);root.rotation.y=yaw;
 const get=(name:string)=>root.getObjectByName(name) as Mesh;
 const head=get('portrait'),held=get('hold_hand'),free=get('free_hand');
 const parts=root.children[0].children as Mesh[];
 const digest=()=>{
  const h=createHash('sha256');
  for(const m of parts){
   h.update(JSON.stringify(m.matrixWorld.elements));
   for(const a of Object.values(m.geometry.attributes))h.update(a.array)
  }
  return h.digest('hex')
 };
 const frames=[],hashes:string[]=[];
 const envelope=new Box3(),a=new Box3(),b=new Box3(),v=new V();
 let gap=Infinity,wall=1,light=1;
 const pose=(i:number)=>{
  const t=i/60,k=lady?pulse(.73,2.65,3.81,4.65,t):pulse(1.45,3.9,4.95,5.78,t);
  apply(t,k);root.updateMatrixWorld(true);return k
 };
 for(let i=0;i<=360;i++){
  const k=pose(i),t=i/60;
  hashes.push(digest());
  const p=visitPose(t);
  envelope.setFromObject(root,true);
  wall=Math.min(wall,12.018-envelope.max.x);
  light=Math.min(light,distance(envelope,new Box3(new V(11.82,4.69,8.255),new V(12.08,5.07,8.645))));
  assert(Math.abs(envelope.min.y-FLOOR_Y)<1e-6);
  a.setFromObject(free,true);b.makeEmpty();
  const [start,end]=held.userData.grip.prop;
  for(let j=start;j<end;j++)b.expandByPoint(v.fromBufferAttribute(held.geometry.attributes.position,j).applyMatrix4(held.matrixWorld));
  gap=Math.min(gap,distance(a,b));
  if(i%30===0||i===169||i===269){
   const gaze=new V(0,0,1).transformDirection(head.matrixWorld);
   const target=new V(...p.shot.pos).sub(v.setFromMatrixPosition(head.matrixWorld));
   frames.push({t,k,visible:p.guestVisible,offAxisDegrees:gaze.angleTo(target)*180/Math.PI,gaze,prop:b.getCenter(new V())})
  }
 }
 for(let i=360;i>=0;i--){pose(i);assert.equal(digest(),hashes[i])}
 for(let i=0;i<=360;i++){pose(i);assert.equal(digest(),hashes[i])}
 const eye=head.userData.eyes[0];
 function sample(k:number){
  apply(.5,k);
  return [head.geometry.attributes.position.getX(eye),head.rotation.y,get('torso').rotation.y]
 }
 const initial=sample(0),early=sample(.16);
 assert(early[0]!==initial[0]&&initial[2]===early[2]);
 assert(gap>0&&wall>0&&light>0);
 dispose();return {stock,wall,light,gap,frames,initial,early,replays:722}
}
