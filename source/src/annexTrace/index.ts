import {FPS, LAST_TICK, type Run} from '../contracts';
import {galleryAt} from '../sim/galleries';
import {getRunTelemetry} from '../sim/telemetry';
import {stackAt} from '../stackflow';

export type Trace = {
  id:string;
  room:'foyer'|'dance'|'vestibule'|'staircase'|'library';
  x:number; z:number; y:number; radius:number;
  ru:string; en:string;
};

type Point = Pick<Trace,'x'|'y'|'z'>;
type Reading = {point:Point; ru:string; en:string};

// Coordinates are local to each set. Radius is plan distance to the surface,
// not eye-to-object distance. The default point is on the unbroken object.
export const traces:readonly Trace[] = Object.freeze([
  Object.freeze({id:'foyer-slab',room:'foyer',x:-7.28,y:5.95,z:-.45,radius:2.65,
    ru:'Потолочная плита',en:'Ceiling panel'}),
  Object.freeze({id:'dance-mirror',room:'dance',x:2.61,y:2.51,z:-3.8,radius:2.6,
    ru:'Зеркало',en:'Rehearsal mirror'}),
  Object.freeze({id:'vestibule-lintel',room:'vestibule',x:0,y:3.37,z:-2.754,radius:2.85,
    ru:'Над дверью',en:'Door lintel'}),
  Object.freeze({id:'staircase-sconce',room:'staircase',x:3.0075,y:9.03,z:2.04,radius:2.48,
    ru:'Над бра',en:'Above the sconce'}),
  Object.freeze({id:'library-volume',room:'library',x:-2.665,y:1.62,z:-.446,radius:1.35,
    ru:'Наклонённый том',en:'Leaning volume'})
]);

// First panel only. Follow the X rotation and scale of slab_0 in annex/foyer.
// Its underside is seen overhead. The back is 127 mm higher on the parquet.
function slab(t:Trace,collapse:number):Point {
  if(collapse<=.28)return t;
  const p=Math.min(1,(collapse-.28)/.31)**2;
  const tilt=-.32*Math.sin(Math.PI*p),s=Math.sin(tilt),c=Math.cos(tilt);
  const x=t.x*(1-.088*p)+(-6.5*.088-.12)*p;
  const y=t.y*(1-p)-t.z*(1-.19*p)*s;
  const z=t.z*(1-.19*p)*c-.23*p;
  const back=y<1.61?.127:0;
  return Object.freeze({x,y:y+back*c,z:z+back*s});
}

const mirrorBacking=(t:Trace)=>Object.freeze({x:t.x,y:t.y,z:t.z+.022});

// The corresponding lights on the two flights share z = 2.04. Read the
// deposited layer above each lamp, not current smoke or a per-pixel colour.
const lowerY=9.03-2*(1.6+2.04*1.6/2.85);
const deposit=(run:Run,y:number)=>Math.round(stackAt(run,LAST_TICK,y).soot*100);

function observe(t:Trace,run:Run):Reading {
  const point=t;
  // Same boundary as roomChronicle. Earlier receipts have no gallery record.
  if(!run.input.period||!getRunTelemetry(run))return {point,
    ru:'В этом опыте нет данных о помещении.',en:'This trial has no readings for this room.'};
  if(t.room==='staircase'){
    const high=deposit(run,t.y),low=deposit(run,lowerY);
    return {point,
      ru:`Копоть над бра по шкале модели — ${high}/100 наверху и ${low}/100 внизу.`,
      en:`The soot index above the lamps was ${high}/100 upstairs and ${low}/100 downstairs.`};
  }
  if(t.room==='library')return library;
  // The renderer reads the same per-run series. Its prefix maximum reports
  // a visible flame even when the sustained-flame threshold was never met.
  const end=galleryAt(run,t.room,LAST_TICK);
  if(t.room==='foyer'){
    if(end.collapse>=.59)return {point:slab(t,end.collapse),
      ru:'Эта часть потолка фойе теперь лежит на паркете.',
      en:'This piece of the foyer ceiling now lies on the parquet.'};
    if(end.collapse>.28)return {point:slab(t,end.collapse),
      ru:'К концу опыта плита сорвалась, но ещё не коснулась пола.',
      en:'The panel came loose. It was still falling when the trial ended.'};
    if(end.brightest!==null)return {point,
      ru:'В фойе было видно пламя. Эта плита потолка удержалась.',
      en:'Flames reached the foyer. This ceiling panel held.'};
    return {point,ru:'Плита осталась над головой. В фойе пламени не было видно.',
      en:'The panel stayed overhead. No flames were visible in the foyer.'};
  }
  if(t.room==='dance'){
    // lost_silver_0 exposes the backing in front of the true mirror plane.
    if(end.collapse>=.29)return {point:mirrorBacking(t),
      ru:'Здесь осыпалось зеркальное покрытие. Видны деревянные планки.',
      en:'The mirror lost its silvering here, exposing the wooden laths.'};
    if(end.brightest!==null)return {point,
      ru:'В зале было видно пламя, но зеркальное покрытие уцелело.',
      en:'Flames reached the rehearsal room. The mirror kept its silvering.'};
    return {point,ru:'Зеркальное покрытие уцелело. Планки за стеклом скрыты.',
      en:'The silvering survived. It still hides the wooden laths.'};
  }
  // annex/surface projects a soot plume onto this lintel at x=0. Flame and
  // smoke timings belong to the whole room, not to an individual door.
  const sootRU=end.soot>.05?'Копоть над дверью. ':'';
  const sootEN=end.soot>.05?'Soot on the lintel. ':'';
  const time=(tick:number)=>(tick/FPS).toFixed(2);
  if(end.brightest!==null){
    const sec=time(end.brightest);
    return {point,ru:sootRU+`Пик пламени в вестибюле пришёлся на ${sec.replace('.',',')} с опыта.`,
      en:sootEN+`Lobby flames were brightest ${sec} s into the trial.`};
  }
  if(end.arrived!==null){
    const sec=time(end.arrived);
    return {point,ru:sootRU+`Дым пришёл через ${sec.replace('.',',')} с от начала опыта. Огня не было видно.`,
      en:sootEN+`Smoke arrived ${sec} s into the trial. No flames were visible.`};
  }
  return {point,ru:'В вестибюле дым не достиг порога регистрации.',
    en:'Smoke stayed below the detection threshold in the lobby.'};
}

// The documented survival of the collection is independent of every Run.
// The particular binding and the actual layout are artistic interpretations.
const library:Reading={point:traces[4],
  ru:'Собрание библиотеки Оперы уцелело в служебном крыле со стороны улицы Друо.',
  en:'The Opera’s library collection survived in the wing on rue Drouot.'};

const byRun=new WeakMap<Run,Partial<Record<Trace['room'],Reading>>>();
function reading(t:Trace,run:Run):Reading {
  if(t.room==='library')return library;
  let cache=byRun.get(run);
  if(!cache)byRun.set(run,cache={});
  return cache[t.room]??(cache[t.room]=observe(t,run));
}

export function positionTrace(trace:Trace,run:Run,tick=LAST_TICK):Point {
  // Keep the cold observation cached even when scrubbing a moving panel.
  if(tick!==LAST_TICK&&(trace.room==='foyer'||trace.room==='dance')){
    if(!run.input.period||!getRunTelemetry(run))return trace;
    const {collapse}=galleryAt(run,trace.room,tick);
    if(trace.room==='foyer')return slab(trace,collapse);
    return collapse>=.29?mirrorBacking(trace):trace;
  }
  return trace.room==='foyer'||trace.room==='dance'?reading(trace,run).point:trace;
}

export function readTrace(id:string,run:Run,lang:'ru'|'en'):string {
  const trace=traces.find(t=>t.id===id);
  return trace?reading(trace,run)[lang]:'';
}
