import {Group,type PerspectiveCamera} from 'three';
import {SITE,type Quality} from '../contracts';
import {applyPersonMaterials,createPerformerMaterials,disposePerformerMaterials} from '../theatre/performerMaterials';
import {railTopY} from '../railRepair/profile';
import {ease,clamp,lerp} from '../director/math';
import {contacts} from './contact';
import {makeHand} from './hands';

/** Mount directly in Stage.scene. Coordinates are relative to the same
 * chisel stroke as the first scene. A seek (including a late arrival in
 * the second shot) only depends on the clock and the saved decision.
 * The engine has already eased yieldFraction over the chosen 0.68 s. */
export function createAfterHands(q:Quality){
 const root=new Group();root.name='shared_rail';root.position.set(...SITE.notch);
 root.visible=false;
 // The same small periodic fabric sample serves both sets of knuckles.
 const bank=createPerformerMaterials('low');applyPersonMaterials(bank,'today');
 const viewer=makeHand(q,false,bank),other=makeHand(q,true,bank),pad=contacts();
 root.add(viewer.hand,other.hand,pad.mesh);
 let dead=false;
 function apply(_camera:PerspectiveCamera,t:number,yieldFraction:number,active:boolean){
  if(dead)return;
  root.visible=active&&Number.isFinite(t);
  if(!root.visible)return;
  const u=t<10||!Number.isFinite(yieldFraction)?0:clamp(yieldFraction);
  // Lift before crossing the raised glue seam. The fingertips carry
  // weight on either side of the repair, never on a brass pin.
  const lift=4*u*(1-u),breathe=Math.sin(t*1.93+.2);
  const x=.001+.014*lift+.004*u,z=-.014-.081*u;
  const level=.018*lift,turn=.024+.074*u+.048*lift+.008*breathe;
  viewer.hand.position.set(x,railTopY(x)+level+.00075*u,z);
  viewer.hand.rotation.y=turn;
  viewer.flex(.08+.041*breathe+.56*lift+.19*u);
  pad.viewer.set(x,z,level,turn);
  // The neighbouring hand approaches from a separate seat. Its index
  // pauses above the wood, only taking the spot after the first hand
  // has made room. No decision is also a complete landing.
  const reach=ease(7,9.86,t),hover=1-ease(9.72,10.65,t),toCut=ease(.24,1,u);
  const spare=1-reach,arc=4*toCut*(1-toCut);
  const near=lerp(-.006,-.009,toCut)+.093*spare+.011*arc;
  const along=lerp(.059,.008,toCut)+.298*spare;
  const high=.057*spare+.012*hover+.023*reach*spare+.014*arc;
  const easeWrist=1.145-.167*spare+.041*toCut+.011*Math.cos(t*1.57-.21);
  other.hand.visible=t>=7;
  // The pad rolls just inside the V. The 10- and 16-sided sections
  // meet the triangulated near lip at slightly different depths.
  const seat=q==='high'?.00095:.000967;
  other.hand.position.set(near,railTopY(near)+high-seat*toCut**6,along);
  other.hand.rotation.y=-easeWrist;
  other.flex(.056+.033*Math.sin(t*2.15)+.43*hover+.30*arc+.10*spare);
  pad.other.set(near,along,high,-easeWrist)
 }
 function dispose(){
  if(dead)return;
  dead=true;root.visible=false;root.removeFromParent();root.clear();
  viewer.dispose();other.dispose();pad.dispose();disposePerformerMaterials(bank)
 }
 return {root,apply,dispose}
}
