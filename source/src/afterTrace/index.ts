import {FPS,LAST_TICK,SITE,type Run} from '../contracts';
import {fractureAt} from '../kinetics/fracture';
import {instrument} from '../engineering/instrument';
import {PASSAGE_COUNT,samplePassage} from '../passageair';
import {passageAt} from '../app/passageReading';
import {postPoint,postNote} from '../firePost';
import {rackPoint,rackRadius} from '../rackTrace/pose';
import {rackNote} from '../rackTrace/reading';
import {benchNetY} from '../benchSupport/offset';
import {ease} from '../director/math';

type Point={x:number;y:number;z:number};
export type Trace=Point&{
 id:string;room:'house'|'backstage'|'box';radius:number;ru:string;en:string
};

// The front vertex shared by the 18- and 30-segment hoops, 300 degrees
// around the third brass ring. Use the same piece of metal on either side.
const ring={x:.765,y:1.82,z:-.765*Math.sqrt(3)};
function chandelier(drop:number,after:number,ruin:boolean,elapsed=LAST_TICK/FPS):Point {
 let {x,y,z}=ring;
 if(after>0){
  // lampWreck.crumple at this one vertex, outside both broken sectors.
  // CrownPose leans the whole frame even during the compression stroke.
  const crush=1-(1-Math.min(1,after/.153))**2;
  const low=ease(2.87,1.02,y),fold=-.032*Math.sqrt(.75)*low;
  x+=(x*fold-.095*low)*crush;
  y+=(.088*low-.17*y)*crush;
  z+=z*(fold+.067*low)*crush;
  const rock=Math.sin(13.2*after)*Math.exp(-3.7*after)*(1-ease(.92,1.6,after));
  const lean=ease(0,.36,after)+.43*rock;
  const ax=-.079*lean,az=.189*lean;
  const h=y*Math.cos(ax)-z*Math.sin(ax);
  z=y*Math.sin(ax)+z*Math.cos(ax)+.092*lean;
  y=x*Math.sin(az)+h*Math.cos(az)+.094*Math.abs(rock);
  x=x*Math.cos(az)-h*Math.sin(az)-.158*lean;
 }else if(!ruin){
  // theatre/eras, lamp_body. Its origin is the lowest crystal.
  const sway=.008*(1-drop);
  const ax=Math.sin(elapsed*.55)*sway,az=Math.cos(elapsed*.42)*sway;
  const h=x*Math.sin(az)+y*Math.cos(az);
  x=x*Math.cos(az)-y*Math.sin(az);
  y=h*Math.cos(ax)-z*Math.sin(ax);
  z=h*Math.sin(ax)+z*Math.cos(ax);
 }
 return {x:x+SITE.lamp[0],y:y+SITE.lampBottom+(SITE.lampStopBottom-SITE.lampBottom)*drop,z:z+SITE.lamp[2]};
}

// A bare corner of the actual oak slab, clear of the sliding plane and vice.
// Match backstage/bench's XYZ pose without importing its meshes.
function workbench(fall:number):Point {
 const k=fall<=.0001?0:fall*fall*(3-2*fall);
 const c=Math.cos(.1*k),s=Math.sin(.1*k),yaw=-.22,tilt=.03*k;
 const u=.58*c+.86*s,h=.86*c-.58*s,w=.35*Math.cos(yaw)-u*Math.sin(yaw);
 return {
  x:-4.85+u*Math.cos(yaw)+.35*Math.sin(yaw),
  y:17.35/24+benchNetY(fall)+h*Math.cos(tilt)-w*Math.sin(tilt),
  z:-17.35+h*Math.sin(tilt)+w*Math.cos(tilt)
 };
}

const wallZ=5.25;
export const sampleDistance=4;
const sootReadings=new WeakMap<Run,readonly [number,number]>();
/** Two points in the same simulated deposit field. These fractions
 * are independent of exposure, lamp power and wall shading. */
export function wallSamples(run:Run):readonly [number,number]{
 const old=sootReadings.get(run);if(old)return old;
 const field=new Float32Array(PASSAGE_COUNT*4);
 samplePassage(run,LAST_TICK,field);
 const pair=[passageAt(field,wallZ,3),passageAt(field,wallZ+sampleDistance,3)] as const;
 sootReadings.set(run,pair);return pair
}
export const traces:readonly Trace[]=[
 {id:'lamp',room:'house',...chandelier(0,0,false),radius:3.85,ru:'Люстра',en:'Chandelier'},
 {id:'rail',room:'house',x:0,y:.08,z:4.02,radius:1.69,ru:'Барьер оркестра',en:'Orchestra rail'},
 {id:'bench',room:'backstage',...workbench(0),radius:1.88,ru:'Верстак',en:'Workbench'},
 {id:'beam',room:'backstage',x:0,y:SITE.portalHeight+.14,z:-.01,radius:3.8,ru:'Нижний брус',en:'Curtain beam'},
 {id:'post',room:'backstage',...postPoint(false,0),radius:2.25,ru:'Пожарный пост',en:'Fire watch'},
 {id:'rack',room:'backstage',...rackPoint(false,0),radius:rackRadius,ru:'Стойка декораций',en:'Scenery rack'},
 {id:'notch',room:'box',x:SITE.notch[0],y:SITE.notch[1],z:SITE.notch[2],radius:1.25,ru:'Зарубка',en:'Rail notch'},
 {id:'soot',room:'box',x:12.08,y:5.68,z:wallZ,radius:1.62,ru:'Над бра',en:'Above the sconce'}
];

// The velvet face is stripped only with both the bays and the roof.
// A stage loss alone leaves the upholstery on the orchestra side.
const stripped=(hall:number,roof:number)=>Math.min(hall,roof)>=.9;

/** Material position at a sampled frame. Defaults to the cold, final plate. */
export function positionTrace(trace:Trace,run:Run,tick=LAST_TICK):Point {
 if(trace.id==='beam'){
  const f=run.at(tick);
  const angle=f.jammed ? .012*(2-run.estimate.finalFit) : 0;
  // gapM is measured at the low end. Follow the centre of the canted
  // front face in proscenium.deviceBottomBeam, 14 cm above the pivot.
  return {x:-.14*Math.sin(angle),y:f.gapM+(SITE.portalWidth+.28)*.5*Math.sin(angle)+.14*Math.cos(angle),z:trace.z};
 }
 if(trace.id!=='lamp'&&trace.id!=='bench'&&trace.id!=='rail'&&trace.id!=='post'&&trace.id!=='rack')return trace;
 const t=run.at(tick).tick;
 const {fall,lampSeconds}=fractureAt(run,t);
 const ruin=fall.hall>.92&&fall.roof>.9;
 if(trace.id==='lamp')return chandelier(fall.lamp,lampSeconds??0,ruin,t/FPS);
 if(trace.id==='rack')return rackPoint(!!run.input.store,ruin?1:fall.stage);
 if(trace.id==='post')return postPoint(!!run.input.water,ruin?1:fall.stage);
 if(trace.id==='bench')return workbench(ruin?1:fall.stage);
 return stripped(fall.hall,fall.roof)?{x:trace.x,y:trace.y,z:3.96}:trace;
}

/** One observation per object. No replay, assumed purchase or other run. */
export function readTrace(id:string,run:Run,lang:'ru'|'en'):string {
 const ru=lang==='ru';
 const number=(n:number,digits=1)=>ru?n.toFixed(digits).replace('.',','):n.toFixed(digits);
 const time=(tick:number)=>number(tick/FPS);
 switch(id){
  case 'lamp':{
   const {lampRelease,lampBenchContact}=fractureAt(run,LAST_TICK);
   if(lampBenchContact!==null&&lampBenchContact<=LAST_TICK)
    return ru?`Люстра ударила по скамьям через ${time(lampBenchContact)} с.`:`The chandelier struck the benches ${time(lampBenchContact)} s into the fire.`;
   if(lampRelease!==null&&lampRelease<=LAST_TICK)
    return ru?'Подвес оборвался. Люстра ещё не коснулась скамей.':'The suspension failed. The chandelier has yet to hit the benches.';
   const height=number(SITE.lampBottom,2);
   return ru?`Люстра на месте. Нижняя подвеска на ${height} м выше края сцены.`:`The lowest crystal still hangs ${height} m above the stage lip.`;
  }
  case 'rail':{
   const {fall}=fractureAt(run,LAST_TICK);
   const fabric=stripped(fall.hall,fall.roof)?(ru?'Бархат утрачен.':'The velvet is gone.'):(ru?'Бархат на месте.':'The velvet remains.');
   const hall=run.at(LAST_TICK).zones.hall.damage;
   const loss=run.events.find(e=>e.kind==='lost'&&e.zone==='hall');
   if(loss)return ru?`${fabric} Обрушение зала началось через ${time(loss.tick)} с.`:`${fabric} The auditorium began collapsing after ${time(loss.tick)} s.`;
   if(hall==='repairable')return ru?`${fabric} Зал можно восстановить.`:`${fabric} The auditorium can be repaired.`;
   return ru?`${fabric} Зал уцелел.`:`${fabric} The auditorium is intact.`;
  }
  case 'post':return postNote(run,lang);
  case 'rack':return rackNote(run,lang);
  case 'bench':{
   const loss=run.events.find(e=>e.kind==='lost'&&e.zone==='stage');
   if(loss){
    const slumped=fractureAt(run,LAST_TICK).fall.stage>.25;
    const sign=slumped?(ru?'Верстак перекосило. ':'The bench is askew. '):'';
    return ru?`${sign}Сцена начала рушиться через ${time(loss.tick)} с.`:`${sign}The stage began to collapse after ${time(loss.tick)} s.`;
   }
   if(run.at(LAST_TICK).zones.stage.damage==='repairable')
    return ru?'Столешница осталась ровной. Сцену можно восстановить.':'The worktop is still level. The stage can be repaired.';
   return ru?'Столешница осталась ровной. Сцена уцелела.':'The worktop is still level. The stage is intact.';
  }
  case 'beam':{
   const {gapM,closure}=run.at(LAST_TICK);
   if(closure<.001)return ru?'Брус остался наверху. Проём открыт.':'The beam stayed up. The opening is clear.';
   const gap=gapM<=0?(ru?'Брус дошёл до пола.':'The beam reached the floor.'):
    (ru?`У края бруса зазор ${gapM<.01?'<0,01':number(gapM,2)} м.`:`A ${gapM<.01?'<0.01':number(gapM,2)} m gap at the low end.`);
   const breach=instrument(run,LAST_TICK).breach;
   if(!breach)return ru?`${gap} Сквозного прогара в полотне нет.`:`${gap} The fabric did not burn through.`;
   const pct=breach<.01?'<1':Math.round(100*breach);
   return ru?`${gap} Прогорело ${pct}% опущенного полотна.`:`${gap} ${pct}% of the lowered fabric burned through.`;
  }
  case 'notch':{
   const tick=run.smokeTick;
   if(tick===null||tick>LAST_TICK)return ru?'За минуту у перил ложи заметного дыма не появилось.':'No detectable smoke reached the box rail in the first minute.';
   return ru?`У перил ложи дым стал заметен через ${time(tick)} с.`:`Smoke reached the box rail after ${time(tick)} s.`;
  }
  case 'soot':{
   // Relative P15 deposition, not surface colour, smoke density or mass.
   const [here,far]=wallSamples(run);
   if(here===0)return ru?'Над бра следов копоти от этого пожара нет.':'This fire left no soot above the sconce.';
   const less=Math.round(100*(1-far/here));
   if(less>0&&less<100)
    return ru?`В 4 м от бра по коридору след копоти на ${less}% слабее.`:`Four metres down the passage, the soot trace is ${less}% weaker.`;
   return ru?'Над бра остался след копоти от пожара.':'The fire left a trace of soot above the sconce.';
  }
  default:return '';
 }
}
