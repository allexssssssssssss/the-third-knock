import type {Game} from '../app/session';
import {LAST_TICK,type Run} from '../contracts';
import {getRunTelemetry} from '../sim/telemetry';
import {impulse} from '../audio/impulse';
import {thirdEcho,type ThirdEcho} from '../thirdEcho';
import {WINDOW_MS} from './measurement';

// The unreflected staff sample lasts 185 ms. Start the lens on the very next sample.
export const ECHO_WINDOW_MS=185+WINDOW_MS/2;

// A copied Run loses its sidecar. Missing fabric readings must not be heard as an intact curtain.
function recorded(run:Run){
 const data=getRunTelemetry(run);
 return !!data&&Number.isFinite(data.breach?.[LAST_TICK])&&Number.isFinite(data.stageFabric?.[LAST_TICK]);
}
export function echoReady(g:Game){
 return g.mode==='pair'&&g.pair.finished&&recorded(g.pair.base)&&recorded(g.pair.choice);
}

/** Only the dedicated instrument opened from a completed trial can read the two outcomes. */
export function afterFire(g:Game){
 return g.overlay==='acoustic'&&g.afterEcho&&echoReady(g) ? g.afterEcho : null;
}

type Pair<T> = readonly [T,T];
export function outcomes(g:Game):Pair<ThirdEcho>|null{
 const setting=afterFire(g);
 if(!setting)return null;
 const {listener,lining}=setting;
 return [thirdEcho(g.pair.base,listener,lining),thirdEcho(g.pair.choice,listener,lining)];
}

export function strips(g:Game):Pair<Float32Array>{
 const pair=outcomes(g);
 return pair ? [pair[0].samples,pair[1].samples] :
  [impulse('opera',g.listener,g.pair.finish),impulse(g.acousticRoom,g.listener,g.pair.alternativeFinish)];
}
