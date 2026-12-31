import {LAST_TICK,type Frame,type View} from '../contracts';
import {ease,ramp} from '../director/math';
import {chronicleSource,type Flow} from '../director/transport';
import {CONTAIN_FIRE_THRESHOLD,DOSE_LOST,DOSE_REPAIRABLE,HEAT_DAMAGE_ONSET} from '../sim/constants';
import {getRunTelemetry} from '../sim/telemetry';

type Paint={apply(damage:number,glow:number):void};

// Read the thermal dose accumulated by the stage. These are art direction
// anchors for the painted flats, never an estimate of the area burned.
// The fire curtain has its own cloth and its own independent channel.
export function burnFront(dose:number){
 const x=ramp(DOSE_REPAIRABLE.stage,2*DOSE_LOST.stage,dose);
 return .5*(x+x*x*(3-2*x))
}

// Both sides of the comparison reuse the same material. Always write both
// uniforms, including a clean scene reached by seeking straight out of fire.
export function dressFlats(layer:Paint,v:View,stock:boolean,live?:Flow,still?:Frame){
 if(!stock||v.era!=='night'&&v.era!=='ruin')return layer.apply(0,0);
 const frame=live?.frame??still??(v.era==='ruin'&&!v.device?chronicleSource().at(LAST_TICK):undefined);
 if(!frame)return layer.apply(0,0);
 const stage=frame.zones.stage;
 const damage=burnFront(stage.dose);
 if(!live||damage<=0)return layer.apply(damage,0);
 // Only the prologue rewinds the material. The cut to dawn leaves its holes.
 const reverse=!v.device&&v.time<8;
 const fire=getRunTelemetry(live.run)?.fire[frame.tick]??0;
 const glow=ease(CONTAIN_FIRE_THRESHOLD,1,fire)*ease(HEAT_DAMAGE_ONSET.stage,.75,stage.heat);
 layer.apply(reverse?damage*live.scale:damage,glow*live.scale)
}
