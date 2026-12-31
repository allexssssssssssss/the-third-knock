import {LAST_TICK,SITE,type Run} from '../contracts';

/** Downstage coordinates are positive Z. This station is on the stage
 * face of the lower flange, just to the right of the left guide. */
export const beamX=-6.14,beamZ=-.04;
export type BeamTravel=Readonly<{
 top:number;
 stop:number;
 /** Borrowed immutable samples in world Y, indexed by the Run's clock. */
 heights:Float64Array;
}>;

const cache=new WeakMap<Run,BeamTravel|null>();

function measure(run:Run):BeamTravel|null{
 const tail=run.at(LAST_TICK);
 if(!tail.jammed&&tail.gapM!==0)return null;
 // Match theatre/eras. The pivot rises when the beam jams. Intersect
 // its inclined lower edge with a fixed world X, not a local vertex.
 // At the plumb station (-5.20) the last step can go back up. Here all
 // six standard mechanisms descend strictly, including the jam tick.
 const angle=.012+.012*(1-run.estimate.finalFit);
 const rise=(SITE.portalWidth+.28)*.5*Math.sin(angle)+beamX*Math.tan(angle);
 const heights=new Float64Array(LAST_TICK+1);
 let top=-1;
 for(let tick=0;tick<=LAST_TICK;tick++){
  const frame=run.at(tick);
  const y=frame.gapM+(frame.jammed?rise:0);
  if(!Number.isFinite(y))return null;
  if(top<0){
   if(y<=10.85)top=tick;
  }else if(y>=heights[tick-1]){
   // Unsupported custom seeds or geometry can reverse on the last tick.
   // Preserve the physical positions and decline the inverse in that case.
   return null
  }
  heights[tick]=y;
  if(frame.jammed||frame.gapM===0){
   if(top<0||top===tick)return null;
   // The gate locks at the first contact. The remaining clock is flat.
   heights.fill(y,tick+1);
   return {top,stop:tick,heights}
  }
 }
 return null
}

/** The upper part of the travel is behind the proscenium. Keep the
 * entire clock for display but invert only the visible moving interval. */
export function beamTravel(run:Run):BeamTravel|null{
 const saved=cache.get(run);
 if(saved!==undefined)return saved;
 const result=measure(run);
 cache.set(run,result);
 return result
}

/** Nearest tick in descending world heights. A tie takes the earlier tick. */
export function beamTick(s:BeamTravel|null,y:number):number|null{
 if(!s||!Number.isFinite(y))return null;
 const h=s.heights;
 let lo=s.top,hi=s.stop;
 if(y>=h[lo])return lo;
 if(y<=h[hi])return hi;
 while(hi-lo>1){
  const mid=(lo+hi)>>>1;
  if(y>=h[mid])hi=mid;
  else lo=mid
 }
 return y>=(h[lo]+h[hi])*.5?lo:hi
}
