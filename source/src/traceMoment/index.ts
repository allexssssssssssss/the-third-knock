import {FPS,LAST_TICK,type Run} from '../contracts';
import {fractureAt} from '../kinetics/fracture';
import {landmark} from '../app/roofReading';
import {passageAt} from '../app/passageReading';
import {PASSAGE_COUNT,samplePassage} from '../passageair';
import {galleryAt,type Gallery} from '../sim/galleries';
import {getRunTelemetry} from '../sim/telemetry';
import {localWaterAt} from '../waterRecord';
import {dyingTick} from '../rackTrace/reading';
import {stackAt} from '../stackflow';
import {traces as main} from '../afterTrace';
import {traces as annex} from '../annexTrace';

export type TraceMoment=Readonly<{tick:number;start:number;end:number;title:string}>;
type Pair={ru:TraceMoment;en:TraceMoment};
const cache=new WeakMap<Run,Map<string,Pair|null>>();
const wallZ=main.find(t=>t.id==='soot')!.z;
const upperY=annex.find(t=>t.id==='staircase-sconce')!.y;

// Shift the whole 8 s window at the ends. A predicted event beyond the
// trial must never acquire a spurious timestamp at the last frame.
function clip(tick:number|null,ru:string,en:string,lead=3):Pair|null {
 if(tick===null||!Number.isInteger(tick)||tick<0||tick>LAST_TICK)return null;
 const span=8*FPS,start=Math.max(0,Math.min(tick-lead*FPS,LAST_TICK-span));
 const cue=(title:string)=>Object.freeze({tick,start,end:start+span,title});
 return {ru:cue(ru),en:cue(en)}
}

// For monotone observations only. Callers verify the final state first.
function first(reached:(t:number)=>boolean):number {
 let low=0,high=LAST_TICK;
 while(low<high){
  const mid=(low+high)>>>1;
  if(reached(mid))high=mid;else low=mid+1
 }
 return low
}

function structure(run:Run,zone:'roof'|'hall'|'stage'):Pair|null {
 const {kind,tick}=landmark(run,zone);
 if(kind==='loss'){
  if(zone==='roof')return clip(tick,'Крыша начинает рушиться','Roof collapse begins');
  if(zone==='hall')return clip(tick,'Зал начинает рушиться','Auditorium collapse begins');
  return clip(tick,'Сцена начинает рушиться','Stage collapse begins')
 }
 // A temperature maximum belongs to the zone, never to the object.
 if(run.at(tick).zones[zone].heat<=0)return null;
 if(zone==='roof')return clip(tick,'Пик жара под крышей','Peak roof heat',4);
 if(zone==='hall')return clip(tick,'Пик жара в зале','Peak auditorium heat',4);
 return clip(tick,'Пик жара на сцене','Peak stage heat',4)
}

function corridor(run:Run):Pair|null {
 const field=new Float32Array(4*PASSAGE_COUNT);
 let tick:number|null=null,peak=0;
 for(let t=0;t<=LAST_TICK;t++){
  samplePassage(run,t,field);
  const upper=passageAt(field,wallZ,0);
  if(upper>peak){peak=upper;tick=t}
 }
 return clip(tick,'Пик дыма над бра','Peak smoke above the sconce',4)
}

function gallery(run:Run,place:Gallery):Pair|null {
 const end=galleryAt(run,place,LAST_TICK);
 const collapse=(t:number)=>galleryAt(run,place,t).collapse;
 // Match slab_0's motion and lost_silver_0's first visible frame.
 if(place==='foyer'){
  if(end.collapse>=.59)return clip(first(t=>collapse(t)>=.59),'Плита ударяется о паркет','Panel hits the parquet',5);
  if(end.collapse>.28)return clip(first(t=>collapse(t)>.28),'Плита срывается','Ceiling panel falls');
  if(end.brightest!==null)return clip(end.brightest,'Пик пламени в фойе','Peak flames in the foyer',4);
  return clip(end.arrived,'Дым в фойе','Smoke reaches the foyer')
 }
 if(place==='dance'){
  if(end.collapse>=.29)return clip(first(t=>collapse(t)>=.29),'Осыпается покрытие зеркала','Mirror silvering flakes off');
  if(end.brightest!==null)return clip(end.brightest,'Пламя в репетиционном зале','Flames in the rehearsal room',4);
  return clip(end.arrived,'Дым в репетиционном зале','Smoke in the rehearsal room')
 }
 if(end.brightest!==null)return clip(end.brightest,'Пик пламени в вестибюле','Peak flames in the lobby',4);
 return clip(end.arrived,'Дым в вестибюле','Smoke reaches the lobby')
}

function select(id:string,run:Run):Pair|null {
 switch(id){
  case 'lamp':{
   // Contact and release are fractional. Select the first sampled frame
   // at or after the event, not the later stop on the pit floor.
   const {lampBenchContact,lampRelease}=fractureAt(run,LAST_TICK);
   if(lampBenchContact!==null&&lampBenchContact<=LAST_TICK)
    return clip(Math.ceil(lampBenchContact),'Люстра ударяет по скамьям','Chandelier strikes the benches',5);
   if(lampRelease!==null&&lampRelease<=LAST_TICK)
    return clip(Math.ceil(lampRelease),'Обрыв подвеса люстры','Chandelier suspension fails');
   return structure(run,'roof')
  }
  case 'rail':return structure(run,'hall');
  case 'bench':return structure(run,'stage');
  case 'rack':return clip(dyingTick(run),'Огонь ниже 50%','Fire below 50%',4);
  case 'post':{
   const water=localWaterAt(run,LAST_TICK);
   return water?.startTick!=null?clip(water.startTick,'Пуск насоса','Pump starts'):structure(run,'stage')
  }
  case 'post-empty':return clip(localWaterAt(run,LAST_TICK)?.depletedTick??null,'Бак пуст','Tank empty',5);
  case 'beam':{
   const jam=run.events.find(e=>e.kind==='jam');
   if(jam)return clip(jam.tick,'Занавес заклинило','Curtain jams',5);
   if(run.at(LAST_TICK).gapM===0)
    return clip(first(t=>run.at(t).gapM===0),'Брус касается пола','Beam reaches the floor',5);
   return null
  }
  case 'notch':return clip(run.smokeTick,'Дым у перил ложи','Smoke at the box rail');
  case 'soot':return getRunTelemetry(run)?corridor(run):null;
 }
 if(!run.input.period||!getRunTelemetry(run))return null;
 switch(id){
  case 'foyer-slab':return gallery(run,'foyer');
  case 'dance-mirror':return gallery(run,'dance');
  case 'vestibule-lintel':return gallery(run,'vestibule');
  case 'staircase-sconce':return clip(stackAt(run,LAST_TICK,upperY).arrival,
   'Дым на верхнем марше','Smoke on the upper flight');
  default:return null
 }
}

/** Integer simulation ticks, in the inspected Run only. The library has
 * documentary context, no fire trace. Cache both languages per object. */
export function traceMoment(id:string,run:Run,lang:'ru'|'en'):TraceMoment|null {
 if(id==='library-volume')return null;
 let byId=cache.get(run);
 if(!byId)cache.set(run,byId=new Map());
 let result=byId.get(id);
 if(result===undefined){
  result=select(id,run);
  byId.set(id,result)
 }
 return result?.[lang]??null
}
