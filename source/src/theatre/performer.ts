import {Group,Matrix4,Mesh,Object3D,Quaternion,Vector3,type BufferGeometry,type Material} from 'three';
import type {CreatePerformer,Pose} from '../contracts/actor';
import {clamp} from '../director/math';
import {coat,createAccessoryGeometries,createBatonGeometries,createPhoneGeometries} from './performerGeometry';
import {Digit,Palm,forearm} from './performerHand';
import {createPerformerMaterials,applyPersonMaterials,disposePerformerMaterials} from './performerMaterials';

export const BATON_PITCH=Math.atan2(.60,.80);
const axis=new Vector3(0,.8,.6);
function child<T extends Object3D>(parent:Object3D,node:T,name:string){
 node.name=name;parent.add(node);return node
}
function marker(parent:Object3D,name:string,x=0,y=0,z=0){
 const m=child(parent,new Object3D(),'contact_'+name);m.position.set(x,y,z);return m
}
function surface(parent:Object3D,name:string,g:BufferGeometry,m:Material){
 return child(parent,new Mesh(g,m),name)
}

/** All contact calculations happen inside the rig. The parent's world
 * transform is owned by the director, even when the hand is mirrored. */
export const createPerformer:CreatePerformer=(q,left=false)=>{
 const root=new Group();root.name=left?'performer_root_left':'performer_root_right';
 const mirror=child(root,new Group(),'performer_mirror');mirror.scale.x=left?-1:1;
 const rig=child(mirror,new Group(),'performer_rig_offset');
 const arm=child(rig,new Group(),'performer_arm_rig');
 const wrist=child(arm,new Group(),'performer_wrist');
 const mats=createPerformerMaterials(q),lining=coat(q,'linen'),jacket=coat(q,'period');
 const details=createAccessoryGeometries(lining,jacket);
 const armSkin=forearm(q);
 surface(arm,'performer_forearm',armSkin,mats.skinMat);
 const linen=surface(arm,'performer_cuff_linen',lining,mats.cuffMat);
 const rolled=surface(arm,'performer_cuff_rolled',coat(q,'roll'),mats.cuffMat);
 const period=surface(arm,'performer_sleeve_period',jacket,mats.sleeveMat);
 const modern=surface(arm,'performer_sleeve_modern',coat(q,'modern'),mats.sleeveMat);
 const buttons=surface(arm,'performer_cuff_button',details.cuffButtonGeo,mats.trimMat);
 const lace=surface(arm,'performer_lace_trim',details.laceTrimGeo,mats.trimMat);
 const palm=new Palm(q,mats.skinMat);wrist.add(palm.mesh);
 const tucks=surface(wrist,'performer_glove_pintucks',details.glovePintuckGeo,mats.threadMat);
 const thread=surface(wrist,'performer_snagged_thread',details.snaggedThreadGeo,mats.threadMat);
 const digits=Array.from({length:5},(_,i)=>new Digit(i,q,wrist,mats.skinMat,mats.nailMat));
 const ring=surface(digits[2].base,'performer_wedding_band',details.weddingBandGeo,mats.bandMat);
 const baton=child(rig,new Group(),'prop_baton'),b=createBatonGeometries(q);
 baton.rotation.x=BATON_PITCH;
 surface(baton,'baton_walnut',b.woodGeo,mats.batonWoodMat);
 surface(baton,'baton_brass',b.brassGeo,mats.batonBrassMat);
 surface(baton,'baton_wrap',b.velvetGeo,mats.batonVelvetMat);
 const foot=marker(baton,'baton_foot');
 marker(baton,'baton_dent',-.00068,.0021,.0138);
 const phone=child(wrist,new Group(),'prop_phone'),p=createPhoneGeometries(q);
 phone.position.set(-.006,.089,-.032);phone.rotation.set(0,Math.PI,-Math.PI/3);
 surface(phone,'phone_body',p.bodyGeo,mats.phoneBodyMat);
 surface(phone,'phone_screen',p.screenGeo,mats.phoneScreenMat);
 const phoneGrip=marker(phone,'phone_grip',0,-.01,0);
 const rail=marker(wrist,'palm_rail',-.008,.092,-.016);
 const pinch=marker(wrist,'cord_pinch'),handle=marker(wrist,'rope_axis',0,.077,-.032);
 const pin=new Vector3(),basis=new Matrix4(),hand=new Quaternion();
 const x=new Vector3(),y=new Vector3(),z=new Vector3();

 function local(target:Object3D){
  pin.set(0,0,0);
  for(let n=target;n!==rig;n=n.parent!){
   n.updateMatrix();pin.applyMatrix4(n.matrix)
  }
  return pin
 }

 function apply({person,grip,flex}:Readonly<Pose>){
  flex=clamp(flex);
  const modernDay=person==='today',work=person==='carpenter',glove=person==='patron';
  applyPersonMaterials(mats,person);
  period.visible=!modernDay;modern.visible=modernDay;
  period.position.y=work?-.09:0;
  linen.visible=!work&&!modernDay;rolled.visible=work;buttons.visible=linen.visible&&!glove;
  lace.visible=tucks.visible=thread.visible=glove;
  ring.visible=person==='father';baton.visible=grip==='baton';phone.visible=grip==='phone';
  switch(grip){
   case 'baton':case 'rope':{
    // Roll the fist about the staff, never the staff about the wrist. The
    // impulse then runs through the forearm rather than a bent carpus.
    const phi=grip==='baton'?(work?.895:person==='researcher'?.856:.937)+.112*(1-flex):
     (work?1.32:person==='researcher'?1.24:person==='father'?.91:1.45)+.24*(1-flex);
    x.copy(axis).negate();y.set(-Math.cos(phi),.6*Math.sin(phi),-.8*Math.sin(phi));
    hand.setFromRotationMatrix(basis.makeBasis(x,y,z.crossVectors(x,y)));
    if(grip==='rope')y.set(-.81,.61,-.33).normalize();
    else y.set(-.89,.53,-.28).normalize();
    x.addScaledVector(y,-x.dot(y)).normalize();
    arm.quaternion.setFromRotationMatrix(basis.makeBasis(x,y,z.crossVectors(x,y)));
    wrist.quaternion.copy(arm.quaternion).invert().multiply(hand);
    break
   }
   case 'palm':arm.rotation.set(-.46,-.18,.44);wrist.rotation.set(.16,.02,-.04);break;
   case 'cord':arm.rotation.set(-.30,-.28,.52);wrist.rotation.set(-.06,.10,0);break;
   case 'phone':arm.rotation.set(.16,-2.58,-1.04);wrist.rotation.set(-.08,.24,-.04);break;
   case 'point':arm.rotation.set(-.30,-.18,.48);wrist.rotation.set(-.11,.055,.01)
  }
  const trace=grip==='point'&&!glove;
  for(const digit of digits)digit.apply(grip,flex,digits[0].tip.position,glove,trace);
  palm.bend(wrist.quaternion,digits,grip==='baton'||grip==='rope',armSkin,trace,grip==='baton');
  pinch.position.lerpVectors(digits[0].tip.position,digits[4].tip.position,.5);
  const height=work?.289:person==='researcher'?.269:.318;
  baton.position.copy(local(handle)).addScaledVector(axis,-height);
  const contact=grip==='baton'?foot:grip==='rope'?handle:grip==='phone'?phoneGrip:
   grip==='palm'?rail:grip==='cord'?pinch:digits[0].tip;
  rig.position.copy(local(contact)).negate()
 }
 const geometries=new Set<BufferGeometry>();
 // Sample skin and dust once in a relaxed pose. This field crosses the
 // articulated wrist without a change of coordinate system or a sliding smear.
 apply({person:'carpenter',grip:'palm',flex:0,time:0});
 root.traverse(o=>{
  if(!(o instanceof Mesh))return;
  geometries.add(o.geometry);
  if(o.material===mats.skinMat&&!o.geometry.hasAttribute('actorRest')){
   const rest=o.geometry.getAttribute('position').clone();
   if(o===palm.mesh)palm.restBoundary(rest);
   o.geometry.setAttribute('actorRest',rest)
  }
 });
 apply({person:'carpenter',grip:'point',flex:.25,time:0});
 let disposed=false;
 return {root,apply,dispose(){
  if(disposed)return;
  disposed=true;
  for(const g of geometries)g.dispose();
  disposePerformerMaterials(mats)
 }}
}
