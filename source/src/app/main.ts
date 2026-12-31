import '@fontsource/cormorant-garamond/latin-600.css';
import '@fontsource/cormorant-garamond/latin-ext-600.css';
import '@fontsource/cormorant-garamond/cyrillic-600.css';
import '@fontsource/cormorant-garamond/latin-500-italic.css';
import '@fontsource/cormorant-garamond/cyrillic-500-italic.css';
import '@fontsource/manrope/latin-500.css';
import '@fontsource/manrope/cyrillic-500.css';
import '@fontsource/manrope/latin-700.css';
import '@fontsource/manrope/cyrillic-700.css';
import '../ui/style.css';
import '../ui/studio.css';
import '../ui/drop.css';
import '../ui/dispatch.css';
import '../ui/watch.css';
import '../ui/places.css';
import '../ui/finding.css';
import '../ui/first.css';
import '../ui/memory.css';
import '../ui/premiere.css';
import '../ui/retryHint.css';
import '../ui/oneChange.css';
import '../apertureStudy/study.css';
import '../ui/roomRecord.css';
import '../ui/trussPlate.css';
import '../ui/walk.css';
import '../ui/inspection.css';
import '../ui/ways.css';
import '../ui/plumb.css';
import '../ui/beamMark.css';
import '../ui/floorSheet.css';
import '../ui/encore.css';
import '../atlas/city.css';
import '../folio/folio.css';
import '../phonautograph/press.css';
import '../inquiry/inquiry.css';
import '../ui/openingPlate.css';
import '../vision/style.css';
import PaintWorker from '../finish/scenery.worker.ts?worker&inline';
import LibraryWorker from '../libraryroom/worker.ts?worker&inline';
import StrikeWorker from '../director/strike.worker.ts?worker&inline';
import {startPainting} from '../finish/paintBatch';
import {Company,openingSettings} from './company';
import {contest} from '../ui/print';

// Let the printed playbill reach the screen before building geometry.
// Background tabs may suppress frame callbacks entirely.
function firstPaint(){
 if(document.hidden)return Promise.resolve();
 return new Promise<void>(resolve=>{
  let observer:PerformanceObserver|undefined;
  const finish=()=>{observer?.disconnect();clearTimeout(limit);resolve()};
  const limit=setTimeout(finish,320);
  if(typeof PerformanceObserver!=='undefined'&&PerformanceObserver.supportedEntryTypes?.includes('paint')){
   observer=new PerformanceObserver(entries=>{
    if(entries.getEntriesByName('first-contentful-paint').length)finish()
   });
   observer.observe({type:'paint',buffered:true})
  }else requestAnimationFrame(()=>requestAnimationFrame(finish))
 })
}
async function start(){
 try{
  const params=new URLSearchParams(location.search);
  const preview=document.querySelector('meta[name="ttk-vision"][content="1"]');
  const dedicated=['demo','judge','hands','premiere'].some(key=>params.get(key)==='1');
  const vision=!location.hash&&!dedicated&&(params.has('vision')?params.get('vision')==='1':!!preview);
  if(contest)params.set('lang','en');
  else if(!params.has('lang')){
   if(document.querySelector('meta[name="ttk-ru"][content="1"]'))params.set('lang','ru');
   else if(document.querySelector('meta[name="ttk-en"][content="1"]'))params.set('lang','en')
  }
  const tour=!location.hash&&!dedicated&&(params.get('explore')??document.querySelector('meta[name="ttk-explore"]')?.getAttribute('content'));
  const visit=tour==='before'||tour==='after';
  if((visit||vision)&&!params.has('fresh'))params.set('fresh','1');
  const profile=openingSettings(params);
  const paint=startPainting(profile.prefs.quality==='high'?512:256,typeof Worker==='function'?()=>new PaintWorker():undefined);
  await firstPaint();
  const company=new Company(params,profile);
  await Promise.all([
   paint.then(route=>performance.mark('ttk-paint-'+route)),
   company.linked.then(()=>performance.mark('ttk-linked'))
  ]);
  if(typeof Worker==='function'){
   company.stage.libraryWorker=()=>new LibraryWorker();
   company.stage.strikes.worker=()=>new StrikeWorker()
  }
  if(!profile.replay&&company.g.mode==='story'){
   if(visit)company.explore(tour,params.get('landmark')??document.querySelector('meta[name="ttk-landmark"]')?.getAttribute('content'));
   else if(vision)await company.visitPremiere()
  }
  company.start();
  performance.mark('ttk-frame');
  for(const font of ['600 22px "Cormorant Garamond"','700 13px Manrope','500 15px Manrope']){
   void document.fonts.load(font,!contest&&document.documentElement.lang==='ru'?'Третий удар · 1873':'The third knock · 1873').catch(()=>{})
  }
 }catch(e){
  console.error(e);
  const detail=contest?'WebGL 2 is required to enter the theatre.':'WebGL 2 required. · Для этой сцены нужен WebGL 2.';
  const retry=contest?'Reload':'Reload · Обновить';
  const ui=document.getElementById('ui')!;
  ui.innerHTML='<div class="failure" role="alert"><h1>The Third Knock</h1><p>'+detail+'</p><button class="action" onclick="location.reload()">'+retry+'</button></div>';
  const print=document.querySelector('#opening-plate .lamp-print');
  if(print)ui.firstElementChild!.prepend(print)
 }finally{
  document.getElementById('opening-plate')?.remove()
 }
}
void start()
