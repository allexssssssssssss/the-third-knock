import {Quaternion,Vector3,type BufferGeometry,type Group,type Mesh,type MeshStandardMaterial,type Vector4} from 'three';
import type {Quality} from '../contracts';
import {pulse} from '../director/math';
import {openProfile,reshape} from './form';
import {finish} from './finish';

type Head=Mesh<BufferGeometry,MeshStandardMaterial>;
const co=Math.cos(openProfile),si=Math.sin(openProfile);

// Original focusPair projects both axes 11 mm beyond their centres.
// Recover the fixation from their disparity and project it in the new
// profile. Keep the two original eye vectors live for the base animator.
function refocus(pair:Vector4,gaze:Vector3,out:Vector4){
 const k=(pair.x-pair.z)/.06;
 if(k<=0)return out.copy(pair);
 const x=(pair.x+pair.z)*.5/k,z=.065+11/k;
 const u=co*x-si*z,scale=11/Math.max(.02,si*x+co*z-.065);
 const l=(u+.03)*scale,r=(u-.03)*scale,dy=gaze.z*scale/k;
 return out.set(l,dy+l*.079,r,dy-r*.079)
}

// His cue interpolates from the score to her face, then away again.
// The first actor's new profile moves the midpoint by 16.3 mm. Carry
// just that offset into the reader's original fixation in his own axes.
function response(reader:Head,partner:Head){
 const shift=new Vector3(),inv=new Quaternion();
 const {pupils,gaze,fixation}=reader.material.userData;
 return (t:number)=>{
  const weight=pulse(1.655,1.795,2.57,3.03,t);
  if(!weight)return;
  shift.set(.072*si,0,.072*(co-1)).multiplyScalar(weight)
   .applyQuaternion(partner.quaternion).applyQuaternion(partner.parent!.quaternion)
   .applyQuaternion(inv.copy(reader.parent!.quaternion).invert())
   .applyQuaternion(inv.copy(reader.quaternion).invert());
  const k=(pupils.x-pupils.z)/.062,ratio=11/(11+k*shift.z);
  const l=(pupils.x+shift.x*k)*ratio,r=(pupils.z+shift.x*k)*ratio;
  const y=(gaze.z+shift.y*k)*ratio;
  fixation.set(l,y+l*.034,r,y-r*.034)
 }
}

function prepare(head:Head,her:boolean,q:Quality){
 const source=head.geometry,paint=head.material;
 const geo=reshape(source,her),surface=finish(paint,q);
 const {pupils,gaze,fixation,respond}=surface.userData;
 head.geometry=geo;head.material=surface;
 function apply(t:number){
  if(her)refocus(pupils,gaze,fixation);
  else fixation.copy(pupils);
  // An almost imperceptible lift at the inner brow, shared with the
  // original beat of the exchange. No extra blink or change of pose.
  respond.value=her?pulse(1.35,1.90,2.29,2.82,t):pulse(1.72,2.12,2.41,2.95,t)
 }
 function dispose(){
  head.geometry=source;head.material=paint;
  geo.dispose();surface.dispose()
 }
 return {apply,dispose}
}

/** Mount on createRehearsal().root once. Apply *after* its pose in local
 * seconds, and detach before the rehearsal is released. */
export function createRehearsalFaces(rehearsalRoot:Group,q:Quality){
 function find(name:string){
  const head=rehearsalRoot.getObjectByName(name) as Head;
  if(!head?.isMesh||!head.material.userData.pupils||head.geometry.hasAttribute('portraitPart'))
   throw Error('Expected unmodified rehearsal portrait '+name);
  return head
 }
 const a=find('signal.head'),b=find('reader.head');
 const signal=prepare(a,true,q),reader=prepare(b,false,q);
 const reply=response(b,a);
 let dead=false;
 function apply(seconds:number){
  if(dead)return;
  const t=Number.isFinite(seconds)?seconds:0;
  signal.apply(t);reader.apply(t);reply(t)
 }
 function dispose(){
  if(dead)return;
  dead=true;signal.dispose();reader.dispose()
 }
 apply(0);
 return {apply,dispose}
}
