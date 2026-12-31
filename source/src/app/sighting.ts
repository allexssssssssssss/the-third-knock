import type {Experiment,Angle} from './experiment';
import type {Lens,Shot} from '../director/camera';
import {angles} from '../director/camera';
import {FPS,SITE,galleryViews,type GalleryPlace,type Protection,type Run,type XYZ} from '../contracts';
import {getRunTelemetry} from '../sim/telemetry';
import {roomChronicle,type RoomEntry} from '../roomChronicle';

type Eye=Pick<Lens,'yaw'|'pitch'|'zoom'>;
type Back={view:Angle;tick:number;history:boolean;split:number;eye:Eye;resultScroll:number|null};
export const phases=['smoke','flame','peak'] as const;
export type Phase=typeof phases[number];
export function moment(row:RoomEntry,event:Phase){
 return event==='smoke'?row.firstSmokeTick:event==='flame'?row.firstVisibleTick:row.brightestTick
}
type RoomJump={at:number;side:'a'|'b';event:Phase;token:string};
export type Sighting={back:Back}&(
 {target:Protection;work:true;room?:undefined}|
 {target:'box'|'guide';work?:undefined;room?:undefined}|
 {target:GalleryPlace;work?:undefined;room:RoomJump}
);
function returnPoint(p:Experiment,lens:Eye,resultScroll:number|null):Back{
 const {yaw,pitch,zoom}=lens;
 return {view:p.angle,tick:p.tick,split:p.split,history:p.history,eye:{yaw,pitch,zoom},resultScroll}
}

/** An outcome may look empty once the fuel is gone. Revisit the measured
 * instant for both sides on their shared clock, with no second simulation. */
export function inspectRoom(p:Experiment,lens:Eye,token:string,resultScroll:number){
 if(!p.finished||!p.choice.input.period||p.sighting)return false;
 const parts=token.split('-'),side=parts[1];
 const target=galleryViews.find(k=>k===parts[0]),event=phases.find(k=>k===parts[2]);
 if(!target||!event||(side!=='a'&&side!=='b')||parts.length!==3)return false;
 const log=roomChronicle(side==='a'?p.base:p.choice);
 if(!log.available)return false;
 const at=moment(log.byId[target],event);
 if(at===null)return false;
 const back=returnPoint(p,lens,resultScroll);
 p.seek(at);p.history=false;p.angle=target;p.split=.5;
 p.sighting={target,room:{at,side,event,token},back};
 lens.yaw=lens.pitch=0;lens.zoom=1;
 return true
}

// A point on pigment at the same elevation as SITE.chalk. The measuring
// datum itself sits in the thickness of the curtain from some angles.
export const chalkFace:XYZ=[SITE.chalk[0]+.06,SITE.chalk[1],.4507];

export function witnessed(p:Experiment){
 if(!p.answerReady)return null;
 const result=p.result!;
 const at=result.outcome==='smoke-first'?result.smokeTick:
  result.outcome==='neither'?null:result.markTick;
 if(at===null||at>p.tick)return null;
 return {at,target:result.outcome==='smoke-first'?'box' as const:'guide' as const}
}

/** Revisit the measured tick on the right, retaining a way back to
 * the paused picture, even when entered from the signed result. */
export function inspectPrediction(p:Experiment,lens:Eye,resultScroll:number|null){
 const hit=witnessed(p);
 if(!hit||p.sighting)return false;
 const back=returnPoint(p,lens,resultScroll);
 p.seek(hit.at);
 p.angle=hit.target;p.split=.5;p.sighting={target:hit.target,back};
 lens.yaw=lens.pitch=0;lens.zoom=1;
 return true
}
/** The balcony can point to a single change once the prediction has had
 * its own time on screen. Use the signed pair, never the editable ledger.
 * A mixed bill still has its leave-one-out replay on the ticket. */
function isolatedWork(a:Run,b:Run):Protection|null{
 const x=a.input,y=b.input;
 if(x.period!=='1873'||y.period!==x.period||x.work!==y.work||x.fabric!==y.fabric||
    x.care!==y.care||x.initialFit!==y.initialFit||x.portalWidth!==y.portalWidth||
    x.seed!==y.seed||x.legacyRoof!==y.legacyRoof||x.store||x.water||x.attic)return null;
 if(Number(!!y.store)+Number(!!y.water)+Number(!!y.attic)!==1)return null;
 return y.store?'store':y.water?'water':'attic'
}

export function workAt(p:Experiment){
 if(p.history)return null;
 if(p.sighting)return p.sighting.work?p.sighting.target:null;
 if(p.angle!=='house'||p.finished)return null;
 const event=witnessed(p);
 if(!event||p.tick<event.at+4*FPS)return null;
 const target=isolatedWork(p.base,p.choice);
 if(!target||!getRunTelemetry(p.base)?.service||!getRunTelemetry(p.choice)?.service)return null;
 return target
}

export function inspectWork(p:Experiment,lens:Eye){
 if(p.sighting)return false;
 const target=workAt(p);if(!target)return false;
 const back=returnPoint(p,lens,null);
 // Unlike revisiting the prediction, keep this exact tick on both sides.
 p.seek(p.tick);p.angle=target;p.split=.5;p.sighting={target,work:true,back};
 lens.yaw=lens.pitch=0;lens.zoom=1;return true
}

export function leavePrediction(p:Experiment,lens:Eye){
 const back=p.sighting?.back;
 if(!back)return;
 p.seek(back.tick);
 p.angle=back.view;p.history=back.history;p.split=back.split;
 Object.assign(lens,back.eye);
 return back
}

export function sightingLens(s:Sighting,aspect=16/9):Shot{
 if(s.work)return angles[s.target];
 const box=s.target==='box';
 // Keep both the iron hem and the stone in the player's half in portrait.
 const narrow=Math.max(0,Math.min(1,(1.05-aspect)/.48));
 return box?
  {...angles.box,look:SITE.boxProbe,fov:59,viewCentre:[.64,.455]}:
  {...angles.guide,pos:[5.62,.76,2.52],look:chalkFace,fov:40+22*narrow,viewCentre:[.718+.092*narrow,.47]}
}
