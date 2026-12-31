import {Group,Vector4} from 'three';
import type {Frame,View} from '../contracts';
import {LAST_TICK} from '../contracts';
import {chronicleSource,type Flow} from '../director/transport';
import {CONTAIN_FIRE_THRESHOLD,DOSE_REPAIRABLE,HEAT_DAMAGE_ONSET} from '../sim/constants';
import {getRunTelemetry} from '../sim/telemetry';
import {ease} from './cloth';
import {embroiderFire} from './embers';

// Dose and heat are zone readings. Neither the painted burn pattern nor
// its propagation within one cloth is an extra simulation channel.
export function threadReading(out:Vector4,v:Readonly<View>,live?:Flow,still?:Frame){
 const night=v.era==='night',ruin=v.era==='ruin';
 out.set(0,0,0,0);
 if(!night&&!ruin)return -1;
 const frame=live?.frame??still??(ruin&&!v.device?chronicleSource().at(LAST_TICK):undefined);
 if(!frame)return -1;
 const stage=frame.zones.stage;
 const rewind=live&&!v.device&&v.time<8?live.scale:1;
 const loss=Math.max(0,stage.dose-DOSE_REPAIRABLE.stage)*rewind;
 if(!loss)return 0;
 const source=live?(getRunTelemetry(live.run)?.fire[frame.tick]??0):0;
 const heat=live?ease((stage.heat-HEAT_DAMAGE_ONSET.stage)/.41)*ease((source-CONTAIN_FIRE_THRESHOLD)/.54)*live.scale:0;
 out.set(loss,heat,heat>0?live!.phase:0,Number(ruin||v.fall.stage>.45));
 return loss
}

export function drapeFire(root:Group,theatre?:Group){
 const signal=new Vector4(),binding=embroiderFire(root,theatre,signal);
 return {
  update(v:Readonly<View>,live?:Flow,still?:Frame){binding.mount();return threadReading(signal,v,live,still)},
  reset(){signal.set(0,0,0,0)},
  dispose:binding.dispose
 }
}
