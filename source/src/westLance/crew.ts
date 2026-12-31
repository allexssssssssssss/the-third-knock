import * as T from 'three';
import {orientLimbBetween,solveTwoBoneIK} from '../brigade/geom';
import {type Frame,V} from './form';
import {grips,terrace} from './line';
import {coat,glove,leg,portrait,shoe,sleeve} from './uniform';

const along=V(0,0,1);
const upper=.332,lower=.304,thigh=.443,calf=.431;
const specs=[
 {x:-21.636,z:6.405,h:.854,yaw:.569,lean:.299,feet:[[-21.345,6.208,.225],[-21.886,6.601,.731]]},
 {x:-22.637,z:6.364,h:.775,yaw:.674,lean:.424,feet:[[-22.375,6.146,.139],[-23.034,6.544,.604]]}
];

// The wrists and shoes are the fixed ends of each chain. The torso shifts
// against the reaction at the nozzle, with less load at the second pair.
export function operator(batch:Frame,id:number){
 const cfg=specs[id];
 const piece=(name:string)=>batch.part((id?'tender_':'lance_')+name);
 const chest=piece('coat'),head=piece('head');
 coat(chest,id);portrait(head,id);
 const torso=chest.node,skull=head.node;
 const systems=[-1,1].map((s,i)=>{
  const label=i?'rear':'lead';
  const up=piece('arm_'+label),fore=piece('forearm_'+label),grip=piece('hand_'+label);
  const thighPart=piece('thigh_'+label),calfPart=piece('shin_'+label),boot=piece('boot_'+label);
  sleeve(up,id,false,upper);sleeve(fore,id,true,lower);
  leg(thighPart,false,thigh);leg(calfPart,true,calf);shoe(boot);
  const r=id?.042:.017;
  glove(grip,r,i);grip.node.position.set(...grips[id][i]);
  // The carpus sits behind the palm pad. Both wrists approach at
  // an angle even though all fingers curl around the same long axis.
  const wrist=grip.node.position.clone().add(i?V(-.065,-.021,-r-.055):V(-.043,0,-r-.054));
  const [x,z,yaw]=cfg.feet[i];boot.node.position.set(x,terrace,z);boot.node.rotation.y=-yaw;
  return {
   arm:up.node,fore:fore.node,thigh:thighPart.node,calf:calfPart.node,wrist,
   upper:V(-.012,.429,s*.186),shoulder:V(),
   hip:V(),socket:V(.002,.008,s*.103),ankle:V(x,terrace+.092,z),
   knee:V(),elbow:V(),reach:i?V(-.57,-.65,-.046):V(-.38,-.8,-.3),stride:V(.97,-.18,.381+s*.26)
  };
 });
 return (time:number,flow:number)=>{
  const u=time*Math.PI*2-(id?.38:.71),breath=Math.sin(time*2.31+id*.93);
  const pressure=flow*(.91+.063*Math.sin(u)+.028*Math.sin(2*u));
  const bend=cfg.lean+(id?.056:.078)*pressure+.009*breath;
  torso.position.set(cfg.x-.027*pressure,terrace+cfg.h-.023*pressure+.004*breath,cfg.z+.008*pressure);
  torso.rotation.set(-.015,-cfg.yaw+.019*breath,-bend,'YXZ');
  skull.position.set(.003,.509,0).applyQuaternion(torso.quaternion).add(torso.position);
  skull.rotation.set(.016*breath,(id?-.149:.392)+.048*Math.sin(time*1.115+id*.71),
   (id?-.138:.22)+.027*breath-.031*pressure,'YXZ');
  for(const j of systems){
   j.hip.copy(j.socket).applyQuaternion(torso.quaternion).add(torso.position);
   solveTwoBoneIK(j.hip,j.ankle,j.stride,thigh,calf,j.knee);
   orientLimbBetween(j.thigh,j.hip,j.knee,along);orientLimbBetween(j.calf,j.knee,j.ankle,along);
   j.shoulder.copy(j.upper).applyQuaternion(torso.quaternion).add(torso.position);
   solveTwoBoneIK(j.shoulder,j.wrist,j.reach,upper,lower,j.elbow);
   orientLimbBetween(j.arm,j.shoulder,j.elbow,along);orientLimbBetween(j.fore,j.elbow,j.wrist,along);
  }
 };
}
