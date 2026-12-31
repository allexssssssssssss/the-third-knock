import {LAST_TICK,SITE,type Inputs} from '../contracts';
import {computeEstimate} from '../sim/estimate';
import {createGateState,stepGate} from '../sim/gate';
import {normalizeSeed} from '../sim/prng';
import {sanitizePortalWidth} from '../sim/bounds';

/** A dry run of the 1873 mechanism. No fire or fabric damage, no new
 * predicted outcome. Driven by the same gate steps as the comparison. */
export type Motion={tick:number;closure:number;gapM:number;jammed:boolean};
export function dryRun(i:Inputs){
 const {finalFit}=computeEstimate(i),seed=normalizeSeed(i.seed);
 const state=createGateState({finalFit,seed,portalWidth:sanitizePortalWidth(i.portalWidth)});
 const track:Motion[]=[];
 for(let tick=0;tick<=LAST_TICK;tick++){
  if(tick)stepGate(state,tick,seed);
  const {closure,gapM,jammed}=state;
  track.push({tick,closure,gapM,jammed});
  if(jammed||gapM===0)break
 }
 return track
}
