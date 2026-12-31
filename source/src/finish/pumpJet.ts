import {Group,Vector4,type Object3D} from 'three';
import {FPS,type Quality} from '../contracts';
import {makeWater} from '../director/spray';
import {mountedRoute} from '../protection/delivery';
import {tagEvidence} from '../protection/geom';

const maxSupply=.054;
export const pumpLoad=(reading:number)=>Math.min(1,Math.max(0,reading/maxSupply));

export function createPumpJet(scene:Object3D,rig:Object3D,q:Quality){
 const {tip,velocity,flight,normal}=mountedRoute(rig)!;
 // One flight and the longest mist lifetime in spray.ts, with room for
 // interpolation. The shader never has to read future or other-run events.
 const feed=new Float32Array(Math.ceil((flight+.77)*FPS)+2);
 const mouth=new Vector4(tip.x,tip.y,tip.z,.0108);
 const motion=new Vector4(velocity.x,velocity.y,velocity.z,flight);
 const hit=new Vector4(normal.x,normal.y,normal.z,1);
 const {uniforms,liquid,drops,runoff}=makeWater([{mouth,motion}],[hit],[],q,feed);
 // The municipal jets have runoff on facade stone. No vertical stain on a deck.
 runoff.material.dispose();runoff.geometry.dispose();
 const root=new Group();
 root.name='stage_handline';
 liquid.name='handline_jet';drops.name='handline_spray';
 root.add(liquid,drops);root.visible=false;
 tagEvidence(root,'Conjectural pump jet aimed through the model ignition point. Discharge timing from the selected run.');
 scene.add(root);
 uniforms.live.value=1;uniforms.reach.value=flight+.25;

 function apply(tick:number,history:ArrayLike<number>){
  let active=false;
  for(let i=0;i<feed.length;i++){
   const load=pumpLoad(history[tick-i]??0);
   feed[i]=load;
   if(load>0)active=true
  }
  root.visible=active;
  uniforms.phase.value=tick/FPS
 }
 function dispose(){
  root.removeFromParent();
  for(const p of [liquid,drops]){p.geometry.dispose();p.material.dispose()}
  root.clear()
 }
 return {root,apply,dispose}
}
