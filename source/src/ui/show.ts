import {rackStand} from '../rackTrace/pose';
import {postStand} from '../firePost';
import {plumbLens} from '../app/plumb';
import {benchLens,closeup} from '../traceCloseup';
import type {Game} from '../app/session';
import {returnToRail,angles,storyCamera,plates,yardShots} from '../director/camera';
import {Stage,type Take} from '../director/stage';
import {historyView,openingYear,BLOWS,screenTime,joineryAt,knifeCue,daybreakAt,libraryAt,rehearsalAt} from '../director/score';
import {boxShot,boxTake} from '../director/encore';
import {daylight,viewFor} from '../app/experiment';
import {wingsCut,wingView} from '../director/workingStage';
import {streetCut,outsideLens} from '../director/streetTime';
import {type Run,EMPTY_VIEW,LAST_TICK,SITE,focusOf,isGallery,isStreet,locationOf} from '../contracts';
import {galleryCut,portalShot} from '../director/galleryStage';
import {ease,clamp,pulse} from '../director/math';
import {l} from './print';
import {sightingLens} from '../app/sighting';
import {paintSighting} from './sighting';
import {drawAirRoute} from './airRoute';
import {paintBench} from './workshop';
import {paintDrop} from './drop';
import {showOrder} from './dispatch';
import {setOutVisible,workingCentre} from '../director/setout';
import {drawSettingOut} from './setout';
import {studioView,drawPins} from './studio';
import {forecastPose,paintForecast,type ForecastInput} from '../forecastCue';
import {canvas2d} from './dossier';
import {instrument} from '../engineering/instrument';
import {paintTrace,traceBox,TRACE_FADE_END} from './sootTrace';

export function stageTake(stage:Stage,g:Game,card=false,study?:ForecastInput){
 stage.prepareWings();
 const t=g.story.t,p=g.pair;
 if(!card&&g.overlay==='encore'&&g.encore){
  const shot=boxTake(g.encore.time,g.encore.shift,g.prefs.stable);
  const lens=boxShot(shot,stage.canvas.width/stage.canvas.height,g.prefs.stable);
  stage.render(lens,{view:{...daylight(),time:shot.time},room:p.choice.input,encore:shot});return
 }
 if(!card&&g.overlay==='walk'&&g.walk){
  const w=g.walk,clip=w.tour?.replay;
  const r=clip?.run??w.tour?.run??(w.control?p.base:p.choice),tick=clip?.tick??w.tick;
  if(w.crossing){
   const kind=w.crossing.gate.hall!;
   // The connectors are reconstructed spaces. Borrow a local palette
   // from their neighbouring rooms without inventing fire measurements.
   const zone=kind==='service'||kind==='artists'?'stage':'hall';
   const loss=w.tour&&!w.tour.before?r.at(LAST_TICK).zones[zone].damage:'intact';
   const shade=(loss==='lost'?1:loss==='intact'?0:.37)*(kind==='service'?.32:1);
   stage.renderHall(w.shot,kind,shade,{view:EMPTY_VIEW});return
  }
  const detail=w.tour?.reading;
  const notchFocus=!clip&&detail?.id==='notch'?w.tour?.focus??0:0;
  const benchFocus=!clip&&detail?.id==='bench'?w.tour?.focus??0:0;
  const aspect=stage.canvas.width/stage.canvas.height;
  const shot=clip?clip.shot(w.shot,innerWidth,innerHeight):benchFocus?benchLens(w.shot,benchFocus,aspect,innerHeight):
   notchFocus&&detail&&w.tour?closeup(detail.id,w.shot,w.tour.point(detail),notchFocus,aspect):w.shot;
  if(w.tour?.plumb)plumbLens(shot,innerHeight,innerWidth,w.tour.plumb.maxHeight);
  // Frame the station above the reading slip. Preserve the same pitch,
  // elevation and horizontal scale on both sides of the comparison.
  if(w.room==='backstage'&&detail?.id==='post'){
   const k=clip||g.prefs.stable?1:ease(0,1,w.tour!.postFocus);
   const full=ease(380,605,innerHeight);
   if(clip?.canFollow){
    const short=1-ease(320,700,innerHeight);
    // Match the projected faces and water in the space between the
    // controls. B can replace the pump with buckets without moving the eye.
    const line=clip.alongLine;
    shot.fov=clamp(shot.fov+(line?16*short:21*short-6),32,90);
    shot.viewCentre=line?[.61+.011*ease(.62,1.47,aspect),.421-.018*short]:[.5,.394+.023*short]
   }else{
    const air=clip?(.026+.024*(1-ease(435,670,innerHeight))*ease(302,405,innerHeight))*ease(.67,1,aspect):0;
    shot.fov=clamp(shot.fov-(clip?13:10)*ease(.77,1.31,aspect)*full*k,32,90);
    shot.viewCentre=[.5,.5-k*(.108+.073*(1-full)+air)]
   }
   if(aspect<.78){
    const fov=clamp(shot.fov+(1-clamp(aspect/.98))*41,29,91)*Math.PI/360;
    const min=clip?.alongLine?.456:.56;
    const span=Math.max(Math.tan(fov),min/Math.max(.22,aspect));
    shot.frameHeight=Math.tan(shot.fov*Math.PI/360)/span
   }
  }
  if(w.room==='backstage'&&detail?.id==='rack'){
   // The feet of the frame stay above the slip even on the empty side.
   const tall=ease(372,658,innerHeight);
   shot.fov=clamp(shot.fov-(clip?12:11)*ease(.76,1.34,aspect)*tall,34,90);
   shot.viewCentre=[.5,.345+.043*tall+.016*(1-ease(.5,1.3,aspect))]
  }
  // Keep the cut clear of the expanded note without changing the eye
  // position or the point used to compare the two designs.
  if(notchFocus&&shot.frameHeight){
   const y=innerHeight<480?.295:innerWidth<380?.337:innerHeight<620?.35:.416;
   shot.viewCentre=[.5,.5-(.5-y)*ease(.02,.85,notchFocus)]
  }
  // The trace replay has a private cursor. Keep the final score, walk
  // position and door pose untouched while sampling the original field.
  const take:Take=clip?
   {run:r,room:r.input,view:viewFor(r,tick),frame:r.at(tick),source:instrument(r,tick).fire}:
   w.tour&&!w.tour.before?
   {run:r,room:r.input,view:viewFor(r,LAST_TICK),frame:r.at(LAST_TICK),plate:true}:
   w.tour?{room:r.input,view:{...EMPTY_VIEW,age:1,device:{fit:r.estimate.finalFit,closure:0,jammed:false}}}:
   w.watch?
   {run:r,room:r.input,view:viewFor(r,tick),frame:r.at(tick),source:instrument(r,tick).fire}:
   {room:w.trial?p.choice.input:p.input,view:{...EMPTY_VIEW,age:1,device:{fit:w.trial?p.choice.estimate.finalFit:p.estimate.finalFit,closure:0,jammed:false}}};
  if(w.room==='forecourt'){
   // Same exterior and damage tracks as the split view. Never substitute
   // construction time zero for an intact house on the night of the fire.
   const at=w.watch?tick:w.tour&&!w.tour.before?LAST_TICK:0;
   stage.renderStreet(0,{run:r,frame:r.at(at),room:r.input,view:viewFor(r,at)},undefined,.5,0,0,shot)
  }else if(w.room==='library'){
    // Separate administrative wing. The observer has no simulated
    // branch or inferred public passage here.
    stage.renderLibrary(0,(w.tour?!w.tour.before:w.libraryMorning)?1:0,true,{view:{...EMPTY_VIEW,time:0,age:1}},shot)
   }else if(w.room==='box'){
   // The 1821 visit predates the player's proposed safety works.
   if(w.openingYear)stage.render(shot,{boxDoor:w.door.value,view:{...EMPTY_VIEW,age:0,time:43}});
   else stage.render(shot,{...take,boxDoor:w.door.value,boxSurvey:!!w.tour&&!w.tour.before,notchFocus,rub:take.plate?w.tour?.swab:undefined})
  }else if(w.room==='staircase')stage.renderStair(shot,take);
  else if(w.room==='house')stage.render(shot,{...take,atRail:!!w.tour&&!clip});
  else if(w.room==='backstage'){
   const near=Math.hypot(w.x-postStand.x,w.z-postStand.z);
   const postFill=w.tour?ease(5.3,1.65,near):0;
   const rackFill=w.tour?ease(4.0,1.6,Math.hypot(w.x-rackStand.x,w.z-rackStand.z)):0;
   stage.render(shot,{...take,wings:wingView(0,true),benchFocus,postFill,rackFill,
     beamLight:detail?.id==='beam'&&!clip&&!w.tour?.before?(w.tour?.plumb?'side':'front'):undefined})
  }
  else stage.renderGallery(w.room,0,take,undefined,.5,0,shot);
  return
 }
 if(!card&&g.overlay==='proof'&&g.proof){
  const d=g.proof,tick=d.tick,{control,key}=d.selected;
  const camera=d.view==='detail'?(key==='store'||key==='water'||key==='attic'?key:'guide'):'house';
  const inspect=camera==='guide'||camera==='house'?undefined:camera;
  const side=(run:Run):Take=>({run,room:run.input,view:viewFor(run,tick),frame:run.at(tick),source:instrument(run,tick).fire,inspect});
  const a=side(control),b=side(d.trial);
  if(d.view==='wings')stage.renderWings(wingView(0),a,b,d.fraction);
  else if(camera==='store')stage.renderWings(wingView(1,g.prefs.stable),a,b,d.fraction);
  else if(d.view==='roofs')stage.renderStreet(outsideLens('court',5),a,b,d.fraction);
  else stage.render(angles[camera],a,b,d.fraction);
  return
 }
 if(g.mode==='story'){
   const reading=g.options.quick?null:libraryAt(t);
   if(reading!==null){stage.renderLibrary(reading,1,g.prefs.stable,{view:historyView(t),story:true});return}
   const remnant=g.options.quick?null:daybreakAt(t);
   if(remnant!==null){stage.renderDaybreak(remnant,g.prefs.stable);return}
   const shop=g.options.quick?null:joineryAt(t);
   if(shop!==null){
    stage.renderJoinery(shop,g.prefs.stable,{view:historyView(t),story:true});return
   }
   const behind=g.options.quick&&!g.premiere?null:wingsCut(t,g.options.quick,g.prefs.stable);
   if(behind){
    const elapsed=g.options.quick?null:rehearsalAt(t);
    if(elapsed!==null){behind.rehearsal=elapsed;behind.steady=g.prefs.stable}
    stage.renderWings(behind,{view:historyView(t),story:true});return
   }
   if(!g.options.quick&&t>=knifeCue.begin&&t<knifeCue.end){
    stage.renderMark(screenTime(t)-screenTime(knifeCue.begin),g.prefs.stable,{view:historyView(t),story:true});return
   }
   const street=streetCut(t,g.prefs.stable);
   if(street&&!g.options.quick){
    stage.renderStreet(street.index,{view:historyView(t),story:true},undefined,.5,street.track,street.mask);return
   }
   const insert=galleryCut(t,g.prefs.stable);
   if(insert&&!g.options.quick){
    stage.renderGallery(insert.place,insert.index,{view:historyView(t),story:true},undefined,.5,insert.track);return
   }
   const canvas=stage.r.domElement;
   const shot=storyCamera(t,g.prefs.stable,canvas.clientWidth/Math.max(1,canvas.clientHeight));
   if(!g.premiere&&t>=29.82&&t<32.46){
    const c=stage.r.domElement;
    const center=workingCentre(c.clientWidth/Math.max(1,c.clientHeight));
    if(center<.5)shot.viewCentre=[center,.5]
   }
   stage.render(shot,{view:historyView(t,g.options.quick),story:true,drawing:!g.premiere,strikeTime:t,dust:g.story.hold==='step'?g.tickTime-t:0});return
 }
 if(g.mode==='memory'){
  stage.render(angles.house,{view:historyView(146.8),story:true});return
 }
 if(g.mode==='ledger'){
  const {camera,state}=studioView(g);
  if(study&&g.station==='forecast'&&state.device){
   const pose=forecastPose(study);
   state.device.closure=pose.closure;
   stage.render(pose.camera,{view:state,room:p.input,workLight:true});return
  }
  const probe=g.station==='joint'&&g.test.jet?{time:g.test.mist,gap:g.test.value.gapM}:undefined;
  const inspect=g.station==='store'||g.station==='water'||g.station==='attic'?g.station:undefined;
  stage.render(camera,{view:state,room:p.input,probe,inspect,dispatch:g.station==='store'?g.dispatchPull??0:undefined,courses:g.station==='attic'?g.dispatchPull??0:undefined,workLight:g.station==='joint'||g.station==='seam'||g.station==='service'||g.station==='forecast'});return
 }
 if(g.mode==='salvage'){
  stage.render(yardShots[g.yard],{view:daylight(true)});return
 }
 if(g.mode==='present'){
  stage.render(g.prefs.stable?returnToRail(3.19):returnToRail(g.epilogue),{view:{...daylight(),time:g.epilogue},present:true,room:p.choice.input});return
 }
 const right:Take={run:p.choice,room:p.choice.input,view:p.view('choice'),frame:p.choice.at(p.tick),source:instrument(p.choice,p.tick).fire};
 if(card){
  if(p.choice.saved)stage.render(plates.reopening,{view:daylight(),room:p.choice.input});
  else stage.render(right.frame!.zones.hall.damage==='lost'?plates.loss:plates.partial,{...right,plate:true});
  return
 }
 const left:Take=p.history?{view:p.view('history'),room:{}}:{run:p.base,room:p.base.input,view:p.view('control'),frame:p.base.at(p.tick),source:instrument(p.base,p.tick).fire};
 if(p.angle==='attic'||p.angle==='water'||p.angle==='store')left.inspect=right.inspect=p.angle;
 if(p.sighting?.target==='guide'&&p.angle==='guide')left.jambLight=right.jambLight=true;
 const location=locationOf(p.angle);
 if(location==='store'&&p.sighting?.work)stage.renderWings(wingView(1,g.prefs.stable),left,right,p.split);
 else if(location==='backstage')stage.renderWings(wingView(focusOf(p.angle),g.prefs.stable),left,right,p.split);
 else if(isGallery(location)){
  const visit=p.sighting?.room;
  const shot=visit&&location===p.sighting?.target?portalShot(location,visit.side,stage.canvas.width/stage.canvas.height):undefined;
  stage.renderGallery(location,focusOf(p.angle),left,right,p.split,0,shot)
 }
 else if(isStreet(location))stage.renderStreet(outsideLens(location,focusOf(p.angle)),left,right,p.split);
 else stage.render(p.sighting&&p.sighting.target===location?sightingLens(p.sighting,stage.canvas.width/stage.canvas.height):angles[location],left,right,p.split)
}
function mark(ctx:CanvasRenderingContext2D,x:number,y:number,rad:number,a:number){
 ctx.save();ctx.globalAlpha=a;ctx.shadowColor='#1d0b02';ctx.shadowBlur=7;ctx.strokeStyle='#ffe6ad';ctx.lineWidth=1.4;
 ctx.beginPath();ctx.arc(x,y,rad,0,Math.PI*2);ctx.stroke();
 ctx.translate(x,y);ctx.rotate(Math.PI/4);ctx.fillStyle='#ffe6ad';ctx.fillRect(-2.5,-2.5,5,5);ctx.restore()
}

/** Same world-space plane as the WebGL cut. Lines and physical anchors agree even in portrait. */
function survey(stage:Stage,ctx:CanvasRenderingContext2D,w:number,h:number,t:number){
 const o=stage.lens.project([0,0,0]),m=stage.lens.project([0,0,1]);
 const k=w*(m.x-o.x);if(k<=0)return;
 const p=ease(95,98,t),lift=(1-p)*Math.min(53,.083*h);
 ctx.save();ctx.globalAlpha=pulse(94.75,95,105.23,105.55,t);
 ctx.translate(w*o.x,h*o.y-lift);ctx.scale(k,-k);
 const stroke=(xy:number[][],width=1.4,ink='#f5deb3')=>{
  ctx.lineWidth=width/k;ctx.strokeStyle=ink;ctx.beginPath();
  xy.forEach(([z,y],i)=>i?ctx.lineTo(z,y):ctx.moveTo(z,y));ctx.stroke()
 };
 const label=(s:string,z:number,y:number,ink='#ffe9c1',align:CanvasTextAlign='center')=>{
  ctx.save();ctx.translate(z,y);ctx.scale(1/k,-1/k);ctx.font='700 '+(w<600?11:13)+'px Manrope';
  const lw=ctx.measureText(s).width;ctx.textAlign=align;
  ctx.fillStyle='#160f0aea';ctx.fillRect(align==='center'?-lw/2-6:align==='right'?-lw-6:-6,-15,lw+12,21);
  ctx.fillStyle=ink;ctx.fillText(s,0,0);ctx.restore()
 };
 ctx.fillStyle='rgba(27,20,12,.42)';ctx.fillRect(-24,-8.43,46,34.37);
 ctx.shadowBlur=3;ctx.shadowColor='#1b1009';
 stroke([[-24,1],[-24,22.05],[0,22.05],[0,13.8],[0,0],[-24,1]],1.5);
 stroke([[-24,22.05],[-24,25.22],[0,25.22],[0,22.05]],1);
 stroke([[-24,1],[-24,-7.41],[0,-7.41],[0,0]]);
 for(const y of [-2.47,-4.94]){
  stroke([[-24,y],[0,y]],.7);
  for(let j=0;j<7;j++)stroke([[-1-j*3.5,y],[-3-j*3.5,y+2.47]],.7);
 }
 for(let i=0;i<10;i++)stroke([[-1-2.4*i,-7.41],[-1-2.4*i,-8.32]],1.6);
 if(w>560){
  label(l('Три трюма','Three cellar levels'),-12,-5.46);
  label(l('Колосники','Fly loft'),-12,22.57)
 }
 stroke([[0,14.3],[2.7,16.5],[6.1,17.8],[10.3,18.25],[14,18],[18,16.7],[22,14],[22,-1],[0,-1],[0,0]]);
 stroke([[10.3,18.25],[10.3,12.15],[9,10.45],[10.3,9.45],[11.6,10.45],[10.3,12.15]]);
 stroke([[.66,16.4],[.66,22.42],[9.56,22.42],[9.56,23.82],[9.33,23.82]]);
 stroke([[11.28,23.82],[11.05,23.82],[11.05,22.42],[20.22,22.42],[20.22,16.35]]);
 stroke([[8.97,18.3],[9.55,20.06],[9.55,22.47],[11.05,22.47],[11.05,20.06],[11.63,18.3]]);
 for(const side of [-1,1]){
   const at=10.3+3.25*side;
   ctx.beginPath();ctx.arc(at,19.55,.48,0,Math.PI*2);ctx.stroke();
   stroke([[at,20.03],[10.3+side,20.03],[10.3+side*.25,18.27]],.88)
 }
 for(let i=0;i<4;i++){
  const y=3.7+i*3.16;
  stroke([[16.9-i*.28,y+.6],[17.1-i*.28,y-.07],[22,y-.07]],1)
 }
 for(let i=1;i<7;i++)stroke([[-i*3.33,18],[-i*3.33,15.2]],.8);
 stroke([[.3,.1],[1,.38],[1.55,-.9],[3,-.98],[15,.5],[21,2.68]]);
 if(t>=98){
  const ink='#9ff4e9';
  drawAirRoute(ctx,k,t-98);
  label(l('Гипотеза · путь воздуха','Hypothesis · airflow'),-8.1,14,ink);
  if(w>620)label(l('Вытяжка ↑','Exhaust ↑'),14.85,20.76,ink)
 }else{
  ctx.setLineDash([4/k,4/k]);stroke([[-2.7,-lift/k],[2.7,-lift/k]],2,'#91f5ec');
  stroke([[-.001,-1-lift/k],[0,2.65-lift/k]],2,'#91f5ec');ctx.setLineDash([]);
  label(l('Разрез по оси сцены','Centre section'),-11,11.6)
 }
 label(l('Сцена','Stage'),-13.4,3.2);
 label(l('Зал','House'),10.4,3.2);
 ctx.restore()
}
function stepMark(stage:Stage,ctx:CanvasRenderingContext2D,w:number,h:number,time:number){
 const view=stage.lens.project([.41,-.991,11.38]);if(!view.on)return;
 const rad=clamp(w*.046,22,66);
 ctx.save();ctx.translate(view.x*w,view.y*h);ctx.rotate(-.26);ctx.scale(1,.32);
 const g=ctx.createRadialGradient(0,0,1,0,0,rad*1.72);
 g.addColorStop(0,'rgba(252,201,123,.37)');g.addColorStop(1,'rgba(250,176,66,0)');
 ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,rad*1.72,0,2*Math.PI);ctx.fill();
 ctx.strokeStyle='rgba(255,217,141,.93)';ctx.lineWidth=1.75;
 ctx.globalAlpha=.74+.19*Math.cos(time*3.05);
 ctx.beginPath();ctx.ellipse(0,0,rad*.75,rad*.71,0,0,Math.PI*2);ctx.stroke();
 ctx.lineWidth=2.3;ctx.beginPath();ctx.moveTo(-.28*rad,.07*rad);ctx.lineTo(0,-.26*rad);ctx.lineTo(.28*rad,.07*rad);ctx.stroke();ctx.restore()
}
export function paint(stage:Stage,g:Game,canvas:HTMLCanvasElement,study?:ForecastInput){
 const {ctx,w,h}=canvas2d(canvas),t=g.story.t;
 if(g.overlay==='proof'||g.overlay==='walk'||g.overlay==='encore')return;
 if(g.mode==='ledger'){
  if(study&&g.station==='forecast')paintForecast(ctx,study,point=>stage.lens.project(point));
  else if(g.station==='seam')paintBench(stage,g,ctx,w,h);
  else if(g.station==='joint')paintDrop(stage,g,ctx,w,h);
  else if(g.station==='store'||g.station==='attic')showOrder(stage,g,w,h);
  else drawPins(stage,g,ctx,w,h);
  return
 }
 if(g.mode==='story'){
  const hold=g.story.hold;
  if(t>=2.8&&t<8&&!g.options.quick){
   const date=openingYear(t);
   const size=Math.min(54,Math.max(36,w*.045));
   ctx.save();ctx.globalAlpha=1-ease(7.19,7.98,t);ctx.textAlign='left';
   ctx.shadowColor='#120803';ctx.shadowBlur=8;ctx.fillStyle='#ffe5af';
   ctx.font='600 '+size+'px "Cormorant Garamond"';ctx.fillText(String(date),w*.045,h*.84);
   ctx.font='700 10px Manrope';ctx.fillText('P A R I S',w*.045+1,h*.84-size*.9);
   ctx.restore()
  }
  if(hold==='step'&&!g.story.cinema)stepMark(stage,ctx,w,h,g.tickTime);
  if(hold&&['scar','line','knock1','knock2'].includes(hold)){
   const m=stage.lens.project(hold==='line'?SITE.chalk:SITE.notch);
   if(m.on)mark(ctx,m.x*w,m.y*h,16+3*Math.sin(g.tickTime*3.6),.88)
  }
  if(g.premiere)return;
  if(setOutVisible(t))drawSettingOut(stage,ctx,w,h,t);
  if(t>=94.76&&t<105.55)survey(stage,ctx,w,h,t);
  // Keep the entire stroke, from the grip down to the cut in the wood,
  // clear of the recording drum. A question holds both the pen and the story.
  if(!hold)for(const hit of [1,2] as const){
   const age=t-BLOWS[hit];if(age<-.6||age>TRACE_FADE_END)continue;
   const {x,y,width,height}=traceBox(w,h);
   paintTrace(ctx,x,y,width,height,hit,age,g.prefs.lang)
  }
 }else if(g.mode==='pair'){
  paintSighting(ctx,g.pair,w,h,g.prefs.lang,g.prefs.stable,point=>stage.lens.project(point))
 }
}
