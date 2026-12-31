import {DataTexture,Mesh,MeshBasicMaterial,PlaneGeometry,RGBAFormat,UnsignedByteType,Euler,Vector3,Vector4,Quaternion} from 'three';
import {createCastLight} from '../crossingCast/light';
import {createCrossingPerson} from '../crossingCast';
import {createForetasteAsh} from './embers';
import {createBoxGuest} from '../boxGuests';
import {createFirstInvitation} from '../firstInvitation';
import {createPassageAftermath} from '../passageAftermath';
import {ease,pulse} from '../director/math';
import {historyView} from '../director/score';
import type {Stage,Take} from '../director/stage';
import type {Run} from '../contracts';
import {FLOOR_Y} from '../boxpassage/collision';
import {guestX,guestZ,runnerX,runnerZ,party,type VisitPose} from './path';

// The actor on the runner stands six millimetres higher than the guests.
function groundShade(){
 const n=64,data=new Uint8Array(n*n*4);
 for(let i=0;i<n*n;i++){
  const x=2*(i%n+.5)/n-1,z=2*(Math.floor(i/n)+.5)/n-1;
  data.fill(255,i*4,i*4+3);data[4*i+3]=Math.round(194*Math.pow(Math.max(0,1-x*x-z*z),2))
 }
 const map=new DataTexture(data,n,n,RGBAFormat,UnsignedByteType);map.needsUpdate=true;
 const mesh=new Mesh(new PlaneGeometry(.78,1.07),new MeshBasicMaterial({color:0x0d0403,map,transparent:true,depthWrite:false}));
 mesh.name='footfall_shadow';mesh.rotation.x=-Math.PI/2;mesh.userData.evidence='invented';
 const placed=[mesh];
 function place(x:number,z:number,width:number){
  const oval=mesh.clone();
  oval.position.set(x,FLOOR_Y+.001,z);
  oval.scale.set(width,width*.85,1);placed.push(oval);
  return oval
 }
 return {mesh,place,dispose(){for(const o of placed)o.removeFromParent();mesh.material.dispose();mesh.geometry.dispose();map.dispose()}}
}

// An imagined prelude. The people and the paper belong only to these
// memories. Trial telemetry is borrowed read-only for opacity and soot.
export function dressPassage(stage:Stage,record:Run){
 const shade=groundShade(),ticket=createFirstInvitation(stage.quality);
 const shift=new Vector3(),pose=new Euler(),tilt=new Quaternion();
 const ashes=createPassageAftermath(stage.quality),embers=createForetasteAsh(stage.quality);
 const guest=createCrossingPerson('guest',stage.quality);
 const runner=createCrossingPerson('runner',stage.quality);
 guest.root.name='blue_coat';runner.root.name='returning_stagehand';
 guest.root.position.set(guestX,FLOOR_Y,guestZ);
 const company=(['lady','usher'] as const).map(role=>{
  const [x,z,angle]=party[role],person=createBoxGuest(role,stage.quality);
  const foot=shade.place(x,z,role==='lady'?1.1:.81);
  person.root.position.set(x,FLOOR_Y,z);person.root.rotation.y=angle;
  person.root.name=role==='lady'?'fan_at_the_box':'box_attendant';
  stage.scene.add(person.root,foot);
  return {role,person,foot}
 });
 runner.root.position.set(runnerX,FLOOR_Y+.0065,runnerZ);runner.root.rotation.y=Math.PI;
 stage.scene.add(ticket.root,shade.mesh,guest.root,runner.root,ashes.root,embers.root);
 const castLight=createCastLight([guest.root,runner.root,...company.map(({person})=>person.root)]);
 const visitors=Array.from({length:4},()=>new Vector4(0,0,0,0));
 function frame(p:VisitPose){
  const {t,moment}=p;
  const damaged=moment==='ashes',warning=moment==='warning',alarm=moment==='alarm';
  guest.root.visible=p.guestVisible;runner.root.visible=p.runnerVisible;
  if(p.guestVisible)guest.apply(p.guestTime,.34*pulse(1.32,2.96,3.4,4.92,t));
  if(p.runnerVisible)runner.apply(p.runnerTime,p.actorLook);
  for(const {role,person,foot} of company){
   const visible=foot.visible=person.root.visible=p.guestVisible&&t<7.74;
   if(visible)person.apply(t,role==='lady'?pulse(.73,2.65,3.81,4.65,t):pulse(1.45,3.9,4.95,5.78,t))
  }
  const shadow=shade.mesh;
  shadow.visible=p.guestVisible||p.runnerVisible;
  shadow.position.set(p.guestVisible?guestX:runnerX,FLOOR_Y+(p.guestVisible?.001:.007),p.guestVisible?guestZ-1.12*p.guestTime:runnerZ+3.08*p.runnerTime);
  shadow.material.opacity=warning?.6:.91;
  castLight.apply(t,warning);
  visitors[0].set(guestX,guestZ-1.12*p.guestTime,.245,p.guestVisible?1.77:0);
  visitors[1].set(runnerX,runnerZ+3.08*p.runnerTime,.245,p.runnerVisible?1.73:0);
  for(let i=0;i<company.length;i++){
   const {root}=company[i].person;
   visitors[2+i].set(root.position.x,root.position.z,i===0?.323:.256,root.visible?(i===0?1.73:1.79):0)
  }
  embers.apply(p);
  ashes.apply(damaged?1:warning?.14+.24*ease(2,4.2,t):0);
  // The date remains registered to the same crease at the instant of
  // the cut. Drop the paper before the hand is needed at the latch.
  const wait=1-ease(0,1.73,t),read=pulse(4.35,5.48,6.35,7.54,t);
  const lift=wait+read+.27*pulse(1.73,2.3,2.88,3.23,t);
  const paper=ticket.root;
  // Fold the hand out of the actor's way below the frame.
  paper.visible=t<7.58&&(t<3.25||t>=3.95);
  if(paper.visible){
   stage.lens.set(p.shot,stage.canvas.clientWidth,stage.canvas.clientHeight);
   const camera=stage.lens.camera;
   const slope=Math.tan(camera.fov*Math.PI/360);
   const breath=.007*Math.sin(t*2.29);
   const x=Math.min(.16,.236*camera.aspect)*(.88-.48*lift)+breath;
   const z=.40-.035*lift;
   const down=(1.23-.84*lift)*slope*z;
   shift.set(x,-down-.008*Math.sin(p.travelM*8),-z);
   paper.position.copy(shift.applyQuaternion(camera.quaternion)).add(camera.position);
   tilt.setFromEuler(pose.set(-.47+.23*lift,-.24+breath*3,.12+.043*Math.sin(p.travelM*3)-.09*read,'YXZ'));
   paper.quaternion.copy(camera.quaternion).multiply(tilt);
   ticket.apply(damaged?1:warning?.72:0,.26+.58*pulse(1.91,2.47,5.74,6.83,t))
  }
  const take:Take={visitors,boxDoor:p.door,story:!damaged&&!warning,vision:moment,view:historyView(alarm?0:damaged?146.5:warning?121.4+1.17*t:39.27+.087*t)};
  if(warning||damaged){
   const tick=damaged?1800:Math.round(945+t*94);
   take.run=record;take.frame=record.at(tick);take.room=record.input;take.plate=damaged
  }
  stage.render(p.shot,take)
 }
 return {frame,dispose(){
  castLight.dispose();
  for(const {person} of company)person.dispose();
  ticket.dispose();guest.dispose();runner.dispose();shade.dispose();ashes.dispose();embers.dispose();stage.lens.reset()
 }}
}
