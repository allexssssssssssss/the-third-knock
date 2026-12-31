import {Vector3} from 'three';
import type {ClothMotion} from '../app/clothMotion';

const span=2.19;

/** Move the linen along the same shallow arc as the local mark on the
 * plaster. Rotate a rigid rod below it. The grip falls below the shot.
 * The rod is stage business, not part of the damage calculation. */
export function rodPose(tip:Vector3,handle:Vector3,eye:Vector3,rub:ClothMotion){
 const reach=rub.reach,side=rub.side;
 if(side===null||reach<.001)return false;
 const z=side?9.25:5.25;
 // Side views almost against the plaster put the bracket between the
 // camera and the handle. Only show the linen sample there.
 if(eye.x>11.26&&Math.abs(z-eye.z)<.87)return false;
 const travel=rub.amount(side),u=.224*travel-.112;
 // Flatten the peak of the reach without changing its two stops.
 const r=reach+.30*reach*(1-reach)*(1-2*reach);
 const arc=u*((side?.114:.087)-.46*u),lower=1-r;
 const rise=5.68+arc;

 // Choose one pulling side for the entire stroke. From an oblique
 // view the lower end must return on the observer's side of the mark,
 // otherwise it crosses the frame before the tip has been raised.
 const oblique=Math.abs(eye.z-z)>.96;
 const sideSign=(eye.z>z+.06?-1:1)*(oblique?-1:1);
 // Keep the tip outside the two glass tulips until it is above them.
 // The lower end turns out along the corridor as the tip is withdrawn.
 tip.set(12.07985-.88*lower,rise-1.65*lower**1.2,z+u+sideSign*(oblique?.26:-.425)*lower);

 // At full reach preserve the angles from the two inspection viewpoints.
 // Move the grip on a circle normal to X. Keeping X on a smooth path
 // avoids the singular speed of a hard limit on the swivel angle.
 const yaw=(oblique?.315:0)+Math.atan2((side?.33:.36)-sideSign*u,side?1.34:1.37);
 const d=span*Math.cos(.79),gripX=10.59*lower+r*(12.07985-d*Math.cos(yaw));
 const dx=tip.x-gripX,radius=Math.sqrt(span*span-dx*dx);
 const turn=.09*lower+r*Math.atan2(span*Math.sin(.79),d*Math.sin(yaw));
 handle.set(gripX,tip.y-radius*Math.sin(turn),tip.z+sideSign*radius*Math.cos(turn));
 return true
}
