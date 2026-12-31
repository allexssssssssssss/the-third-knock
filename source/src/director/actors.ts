import {Group,Mesh,MeshStandardMaterial,PerspectiveCamera,Quaternion,Vector3,type Object3D} from 'three';
import {GloveCatch} from './gloveCatch';
import {createShaving} from '../firstEvening';
import type {Grip,Performer,Person} from '../contracts/actor';
import {SITE,type Quality} from '../contracts';
import {BATON_PITCH,createPerformer} from '../theatre/performer';
import {BLOWS,fallTime} from './score';
import {batonFootAt} from '../strike/rail';
export {blowHeight} from '../strike/rail';
import {penOnPlan,unfold} from './setout';
import {ease,lerp,pulse} from './math';

/** In-world contact points. Looking away from the rail never moves the strike. */
export const chalkLift=(t:number)=>.22*pulse(14,15,15.62,15.78,t);
const shoe={x:0,y:0,z:0,radius:0};
const pin=new Vector3(...SITE.notch);
const tilt=new Vector3();
const shaftInverse=new Quaternion().setFromAxisAngle(new Vector3(1,0,0),-BATON_PITCH);
// The small knock in the brass shoe faces (+.70,0,+.714) in stage space.
// Looking around cannot rotate its impression on the wood.
const strike=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),Math.atan2(.70,.714)).multiply(shaftInverse);
export class Cast{
 group=new Group();
 private screen?:MeshStandardMaterial;
 private readonly transfer:Group;
 private glove?:GloveCatch;
 private shaving?:ReturnType<typeof createShaving>;
 hands:[Performer,Performer];
 constructor(private readonly q:Quality){
  this.hands=[createPerformer(q),createPerformer(q,true)];
  this.group.name='family.performers';
  this.hands[0].root.traverse(node=>{
   if(node instanceof Mesh&&node.material?.name==='perf_phone_screen'){
    const screen=this.screen=node.material as MeshStandardMaterial;
    screen.emissiveMap=screen.map;screen.emissive.set(0x7491ac);
   }
  });
  this.transfer=this.hands[0].root.getObjectByName('prop_baton')!.clone() as Group;
  this.transfer.name='father_to_son';this.transfer.visible=false;
  this.group.add(this.hands[0].root,this.hands[1].root,this.transfer)
 }
 // An isolated performer owns the loose stitch on the glove only. The
 // snag and the broken end need a physical bearing in an attached box.
 bindGloveRail(theatre:Object3D){
  this.glove??=new GloveCatch(this.hands[0].root,this.q);
  this.glove.bind(theatre)
 }
 apply(c:PerspectiveCamera,t:number,act:'past'|'present'|null,oldRail=t<6.85,drawing=false){
  const [r,l]=this.hands;
  this.group.visible=!!act;r.root.visible=l.root.visible=this.transfer.visible=false;
  if(act==='past'&&t>=43.8&&t<45.98&&!this.shaving){
   this.shaving=createShaving(this.q,r);
   this.group.add(this.shaving.root)
  }
  this.shaving?.apply(c,act==='past'?t:-1);
  if(!act)return;
  const pose=(h:Performer,person:Person,grip:Grip,flex:number,pitch=0,roll=0)=>{
   const m=h.root;m.visible=true;h.apply({person,grip,flex,time:t});
   m.quaternion.copy(c.quaternion);m.rotateX(pitch);m.rotateZ(roll);
   return m
  };
  const near=(h:Group,x:number,y:number,d:number)=>h.position.set(x,y,-d).applyMatrix4(c.matrixWorld);
  const touch=(h:Performer,person:Person,grip:'point'|'palm',enter:number,offset:number,flex:number)=>{
   const m=pose(h,person,grip,flex,grip==='palm'?-.52:-.72,grip==='palm'?.11:.23);
   const z=1-enter;
   // A modern fingertip rolls onto the near rim of the cut. The centre of the
   // V would leave the pad suspended above the wood while the middle finger clips it.
   // The wipe draws both hands at the same clock position. Only the
   // older wood has a groove. Follow the pad's small flex on the blank.
   const onTop=person==='today'?.0061-.00110*Math.exp(-((offset/.004)**2)):
    grip==='palm'?.020:person==='carpenter'?.00565+.00009*(1-ease(5.9,6.85,t)):
    .00535-.0021*Math.exp(-((offset/.011)**2));
   const along=person==='today'?Math.hypot(offset,.0052):offset;
   // Enter from below the lower matte, then arch over the rolled edge.
   // The camera-space offset reaches zero before the finger traces the cut.
   m.position.copy(pin).add(tilt.set(.32,-.68,.25).applyQuaternion(c.quaternion).multiplyScalar(z*z));
   m.position.add(tilt.set(.16*z,onTop+.22*z,along+.23*z))
  };
  if(act==='present'){
   if(t<1.93){
    const k=ease(.58,1.89,t),m=pose(r,'today','phone',.46+.28*k,-.12+.46*k,-.13-.46*k);
    m.rotateY(-.94+.69*k);
    if(this.screen)this.screen.emissiveIntensity=2.5*(1-ease(.18,.6,t));
    near(m,.044+.215*k,.011-.36*k,.38+.09*k)
   }else touch(r,'today','point',ease(1.93,3.01,t),.056*(1-ease(2.93,3.82,t)),.17);
   return
  }
  if(t>=1.7&&t<4.8){
   const rise=ease(1.7,2.32,fallTime(t));
   const m=pose(r,'researcher','point',.67-.56*rise,-.05+.11*rise,.16);
   near(m,.126+.16*(1-rise),-.117-.37*(1-rise),.58)
  }else if(t>=5.16&&t<9.65){
   const w=ease(5.6,8,t);
   touch(r,oldRail?'researcher':'carpenter','point',pulse(5.16,5.59,8.22,9.61,t),.041-.086*w,.23+.21*w);
  }else if(t>=12.3&&t<17.95){
   const w=pulse(12.3,13.77,15.8,17.9,t);
   const m=pose(r,'carpenter','cord',.42+.55*w,-.08,-.35);
   m.position.set(5.93+.21*(1-w),SITE.chalk[1]+chalkLift(t)-.32*(1-w)-.32*(1-w)**2,SITE.chalk[2]+.42*(1-w));
   m.position.add(tilt.set(.7,-.49,.92).applyQuaternion(c.quaternion).multiplyScalar((1-w)**2))
  }else if(t>=26.75&&t<34.87){
   const k=pulse(26.75,28,33.14,34.85,t),w=ease(28,33.55,t);
   const m=pose(r,'carpenter','point',.47,-.28,.04);
   let x=lerp(-.136,.156,w),y=-.065+.08*Math.sin(w*Math.PI)-.52*(1-k);
   if(drawing&&t>=27.93&&t<32.46){
    const pen=penOnPlan(t,c.aspect),a=unfold(t);
    // Keep the tip on the ink, then on the actual rail. Inverse projection
    // also follows the off-axis portrait framing and any manual zoom.
    tilt.set(pen.x*2-1,1-pen.y*2,0).applyMatrix4(c.projectionMatrixInverse);
    tilt.multiplyScalar(-.49/tilt.z);
    const px=tilt.x,py=tilt.y;
    if(a>0){
     tilt.copy(pin).applyMatrix4(c.matrixWorldInverse);
     if(tilt.z<-.5){
      tilt.multiplyScalar(-.49/tilt.z);
      x=tilt.x;y=tilt.y
     }
    }
    const retreat=ease(31.52,32.45,t);
    x=lerp(px,x+.14*retreat,a);y=lerp(py,y-.46*retreat,a)
   }
   near(m,x,y,.49)
  }else if(t>=50&&t<55){
   const w=ease(50.4,53.67,t);
   const check=pulse(53.48,53.77,53.95,54.19,t);
   touch(r,'patron','palm',pulse(50.01,51.35,53.97,54.99,t),.14-.23*w+.018*Math.sin(w*8),
     .28+.45*pulse(52,52.5,53,53.65,t)+.34*check);
   r.root.rotateZ(-.043*check);
   this.glove?.apply(t)
  }else if(t>=55.36&&t<62.66){
   // Separate people share one axis for the entire gesture. The father only
   // opens his hand after the son's fingers have closed on the upper wrap.
   const meet=ease(55.43,58.24,t),take=ease(59.68,61.3,t),exit=ease(61.14,62.62,t);
   const reach=ease(57.29,59.12,t),accept=ease(58.67,59.49,t);
   const release=ease(59.68,60.51,t),pull=ease(60.05,61.55,t);
   const baton=this.transfer;
   baton.visible=true;
   baton.quaternion.copy(c.quaternion);baton.rotateZ(-.24+.18*take);baton.rotateX(.09-.14*take);
   const edge=.36*(ease(55.36,56.60,t)-1+ease(61.92,62.66,t));
   near(baton,-.072-.5*(1-meet)+.18*take+.42*exit+edge,-.31-.27*(1-meet)-.46*exit,.61);
   const father=pose(l,'father','rope',1-release);
   const son=pose(r,'stagehand','rope',accept);
   father.quaternion.copy(baton.quaternion).multiply(shaftInverse);
   son.quaternion.copy(father.quaternion);
   father.position.set(-.59*pull,.257-.21*pull,.17*pull).applyQuaternion(baton.quaternion).add(baton.position);
   // The thumb sweeps round the near edge of the shaft on the way in.
   const arc=.016*pulse(58.62,58.87,58.9,59.09,t);
   son.position.set(.62*(1-reach),.371-.34*(1-reach),.18*(1-reach)+arc).applyQuaternion(baton.quaternion).add(baton.position)
  }else if(t>=148.8&&t<151.76){
   // The grandson first recognises the cut by touch, then takes the staff.
   const pass=ease(149.92,150.69,t);
   touch(r,'researcher','point',pulse(148.83,149.79,151.17,151.74,t),
     .049-.046*pass,.23+.11*pass);
  }else{
   for(let i=0;i<3;i++){
    const dt=t-BLOWS[i];
    if(i===2?(dt< -2.77||dt>1.82):(dt< -3.87||dt>2.52))continue;
    const m=pose(r,(['carpenter','stagehand','researcher'] as const)[i],'baton',.66+.3*pulse(-.23,-.05,.18,.51,dt));
    m.quaternion.copy(strike);
    batonFootAt(dt,shoe,i as 0|1|2);
    m.position.set(shoe.x,shoe.y,shoe.z);
    break
   }
  }
 }
 dispose(){this.shaving?.dispose();this.glove?.dispose();for(const h of this.hands)h.dispose()}
}
