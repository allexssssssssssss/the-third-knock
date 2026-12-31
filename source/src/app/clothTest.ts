import {FPS,type Fabric} from '../contracts';
import {exposeFabric} from '../sim/thermal';

/** Side-by-side workshop exercise. Fixed high normalized heat and a fully
 * lowered test piece isolate the fabric from the track and room history.
 * No runs, predictions or historical values come from this swatch. */
export const exposure=Object.freeze({seconds:6,heat:.94,closure:1});
function swatch(fabric:Fabric){
 const sample={char:0,breachFrac:0};
 for(let tick=0;tick<exposure.seconds*FPS;tick++)
  exposeFabric(sample,fabric,exposure.heat,exposure.closure);
 return Object.freeze(sample)
}
export const samples=Object.freeze({ordinary:swatch('ordinary'),treated:swatch('treated')});
