import {Vector4,type Camera,type Matrix4} from 'three';
import {LAST_TICK,type Run,type Quality} from '../contracts';
import {staveZ,tank,waterCentre} from '../cooperage/section';
import {RAKE_ANGLE} from '../protection/geom';
import {getRunTelemetry} from '../sim';
import {localWaterAt} from '../waterRecord';

const bounded=(r:number)=>Math.max(0,Math.min(1,r));
type Draw={full:number;empty:number;reserve:ArrayLike<number>};
const segments=new WeakMap<Run,Draw|null>();

/** Seek only where the local reserve actually changes. Many earlier ticks
 * mean "full", and up to half the film can mean "empty". A tap on either
 * plateau must never jump. A deliberate drag can reach both boundary ticks. */
export function drawSegment(run:Run){
 if(segments.has(run))return segments.get(run)!;
 const state=localWaterAt(run,LAST_TICK),r=getRunTelemetry(run)?.service?.reserve;
 let segment:Draw|null=null;
 if(state?.installed&&state.startTick!=null&&state.depletedTick!=null&&r){
  const full=state.startTick-1,empty=state.depletedTick;
  let ok=full>=0&&full<empty&&r[full]===1&&r[empty]===0;
  for(let i=full+1;ok&&i<=empty;i++)ok=r[i]!<r[i-1]!;
  if(ok)segment={full,empty,reserve:r}
 }
 segments.set(run,segment);
 return segment
}

/** Nearest measured tick, including the fractional draw of the last stroke. */
export function strokeFor(s:Draw,fraction:number){
 if(!Number.isFinite(fraction))return null;
 const r=bounded(fraction);
 let lo=s.full,hi=s.empty;
 while(hi-lo>1){
  const mid=(lo+hi)>>>1;
  if(s.reserve[mid]!>=r)lo=mid;
  else hi=mid
 }
 return s.reserve[lo]!-r<=r-s.reserve[hi]!?lo:hi
}

type Point={x:number;y:number;w:number};
export type StaveLine={full:Point;empty:Point};
const P=new Vector4(),s=Math.sin(RAKE_ANGLE),c=Math.cos(RAKE_ANGLE);

// The reflected level on the front stave lies in the same horizontal plane
// as the top of the water disk. Ignore the little ripples around its centre.
export function chalkPoint(q:Quality,fraction:number,dx=-.13){
 const z=staveZ(dx,q);
 return {x:tank.x+dx,y:waterCentre(fraction)+(tank.cap+(z-tank.z)*s)/c,z}
}

export function projectStave(q:Quality,matrix:Matrix4,eye:Camera,width:number,height:number){
 function at(r:number):Point|null{
  const {x,y,z}=chalkPoint(q,r);
  P.set(x,y,z,1).applyMatrix4(matrix).applyMatrix4(eye.matrixWorldInverse).applyMatrix4(eye.projectionMatrix);
  if(!(P.w>0&&Math.abs(P.z)<P.w))return null;
  return {x:(1+P.x/P.w)*width*.5,y:(1-P.y/P.w)*height*.5,w:P.w}
 }
 const full=at(1),empty=at(0);
 if(!full||!empty||empty.y-full.y<60)return null;
 return {full,empty}
}

export function markAt({empty:a,full:b}:StaveLine,fraction:number){
 const r=bounded(fraction),u=r*b.w/((1-r)*a.w+r*b.w);
 return {x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u}
}

// Invert the perspective divide. A screen midpoint is not half a tank.
export function fractionAt({empty:a,full:b}:StaveLine,x:number,y:number){
 const dx=b.x-a.x,dy=b.y-a.y;
 const u=bounded(((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy));
 return (u*a.w)/((1-u)*b.w+u*a.w)
}
