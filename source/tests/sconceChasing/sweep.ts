import assert from 'node:assert/strict';
import {Mesh,Vector3 as V,Box3} from 'three';
import {ClothMotion} from '../../src/app/clothMotion';
import {rodPose} from '../../src/director/rodPose';
import {inBoxWalk} from '../../src/app/boxDoor';
import {createLinenProbe} from '../../src/linenProbe';
import {CAMERA_RADIUS} from '../../src/boxpassage/collision';

export const eyes=[new V(10.61,4.69,5.28),new V(10.64,4.69,9.25)];
export function sweep(q:'high'|'low',boxes:Box3[]){
 const probe=createLinenProbe(q);
 const [pad,knot,pole]=probe.root.children as Mesh[];
 const tip=new V(),end=new V(),a=new V(),b=new V(),p=new V();
 let lo=Infinity,hi=-Infinity;
 function radius(m:Mesh){
  let r=0;
  const pos=m.geometry.attributes.position;
  for(let i=0;i<pos.count;i++){
   p.fromBufferAttribute(pos,i);
   if(m===pole){lo=Math.min(lo,p.y);hi=Math.max(hi,p.y);p.y=0}
   if(m===pad){p.y*=1.052;p.z*=1.029}
   r=Math.max(r,p.length())
  }
  return r
 }
 const cloth=radius(pad),tie=radius(knot),wood=radius(pole);
 // All five fixtures lie inside x >= X, y <= Y. Discarding Z gives
 // a conservative lower bound even when passing between the cups.
 const X=Math.min(...boxes.map(o=>o.min.x)),Y=Math.max(...boxes.map(o=>o.max.y));
 const gap=(v:V)=>Math.max(X-v.x,v.y-Y);
 const rows=[];
 for(const side of [0,1] as const){
  const z0=side?9.25:5.25;
  let positions=0,poses=0,eyeGap=Infinity,padGap=Infinity,knotGap=Infinity,poleGap=Infinity;
  function scan(eye:V){
   if(!inBoxWalk(eye.x,eye.z)||Math.hypot(eye.x-12.08,eye.z-z0)>1.62)return;
   positions++;
   for(const box of boxes)eyeGap=Math.min(eyeGap,box.distanceToPoint(eye)-CAMERA_RADIUS);
   const rub=new ClothMotion();rub.take(side,false);
   for(let i=0;i<180;i++){
    rub.advance(1/120);
    if(!rodPose(tip,end,eye,rub))continue;
    poses++;probe.pose(tip,end,0,rub.press);
    padGap=Math.min(padGap,gap(tip)-cloth);
    a.addVectors(tip,knot.position);
    knotGap=Math.min(knotGap,gap(a)-tie);
    b.set(0,hi*pole.scale.y,0).applyQuaternion(pole.quaternion).add(a);
    p.set(0,lo*pole.scale.y,0).applyQuaternion(pole.quaternion).add(a);
    // Minimum of max(two affine functions) on the actual stave axis.
    const t=(X+Y-p.x-p.y)/(b.x+b.y-p.x-p.y);
    poleGap=Math.min(poleGap,gap(p)-wood,gap(b)-wood);
    if(t>0&&t<1)poleGap=Math.min(poleGap,gap(p.lerp(b,t))-wood)
   }
  }
  scan(eyes[side]);assert(poses>0);
  for(let i=0;i<27;i++)for(let j=-27;j<=27;j++)scan(new V(10.46+.055*i,4.69,z0+.055*j));
  const row={z0,positions,poses,eyeGap,padGap,knotGap,poleGap};
  assert(poses>10000&&Math.min(eyeGap,padGap,knotGap,poleGap)>0,JSON.stringify(row));
  rows.push(row)
 }
 probe.dispose();
 return {radii:{cloth,tie,wood},rows}
}
