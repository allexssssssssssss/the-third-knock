import {LAST_TICK,ZONES,type Run,type Zone} from '../contracts';
import {instrument} from '../engineering/instrument';
import {CONTAIN_FIRE_THRESHOLD,CONTAIN_MAX_HALL_HEAT,CONTAIN_MAX_ROOF_HEAT} from '../sim/constants';

/** Present one sufficient reason for a failed return. Only the signed run
 * decides whether the company can return. The date and budget decide the
 * commission separately. Loss of a room takes precedence over containment. */
export type ReturnState='return' | Zone | 'breach' | 'fire' | 'hotHall' | 'hotRoof' | 'waiting';
export function returnState(run:Run):ReturnState{
 if(run.saved)return 'return';
 const f=run.at(LAST_TICK);
 const lost=ZONES.find(z=>f.zones[z].damage==='lost');
 if(lost)return lost;
 const m=instrument(run,LAST_TICK);
 if(m.breach>0)return 'breach';
 if(m.fire>CONTAIN_FIRE_THRESHOLD)return 'fire';
 if(f.zones.hall.heat>CONTAIN_MAX_HALL_HEAT)return 'hotHall';
 if(f.zones.roof.heat>CONTAIN_MAX_ROOF_HEAT)return 'hotRoof';
 return 'waiting'
}
