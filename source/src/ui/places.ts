import {rackPercent} from '../rackTrace/reading';
import {reserveMark} from '../firePost';
import {mainViews,viewpoints,locationOf,isCrewView,isGallery,isStreet,focusOf,nextFocus,type PlaceKey,type Viewpoint, type Run} from '../contracts';
import type {Game} from '../app/session';
import {galleryAt,type GalleryReading} from '../sim/galleries';
import {roomFireVisible,SMOKE_READING,SUSTAINED_FLAME} from '../sim/gallerySignal';
import {cityWater,fadeAtDawn} from '../director/streetTime';
import {getRunTelemetry} from '../sim';
import {btn,cap,icon} from './print';
import {readPlan,type ComparisonPlan,type PlanReading} from './planReading';
import {seconds} from '../app/experiment';
import {rows,portals,ordinate} from '../finish/survey';

export function placeLabel(v:Viewpoint){
 if(isCrewView(v))return ({
  street4:'City pump',street5:'Fire ladder',
  street6:'Terrace',street7:'Side street'
 })[v];
 return ({
  house:'Balcony',guide:'Fire curtain',stage:'Stage',
  box:'Box',bird:'Dome',store:'Scenery',
  water:'Pump',attic:'Loft',doors:'Exits',
  foyer:'Foyer',vestibule:'Lobby',dance:'Dance room',
  backstage:'Backstage',street:'Street',court:'Court'
 })[locationOf(v)]
}
export function closer(v:Viewpoint){
 const room=locationOf(v);
 if(!isGallery(room)&&!isStreet(room)&&room!=='backstage')return '';
 const focus=focusOf(v);
 const title=room==='backstage'?['Spare sets','Workbench','Fly system'][focus]:
  room==='street'?['Muses','Entry','Fire crew','Ladder','Terrace','Side street','Corner'][focus]:
  room==='court'?['Roofs','Side','Front','Court','Both roofs','Both roofs'][focus]:
  focus===0?'Detail':focus===1?'Doorway':'Wide';
 return btn('place:'+nextFocus(v),title,'tool shift-room','aria-label="'+placeLabel(v)+' · '+title+'"')
}
function describe(v:PlaceKey){
 return ({
  house:'The whole house and the chandelier',
  guide:'Did the edge reach the chalk line?',
  stage:'Across the opening into the house',
  box:'When does the smoke arrive here?',
  bird:'Look down past the suspension',
  store:'Spare scenery beside the stage',
  water:'The lever, pistons and water supply',
  attic:'How hot does the roof get?',
  doors:'Passages from the stalls',
  foyer:'Windows and gallery ceiling',
  vestibule:'Inside the main entrance',
  dance:'The rehearsal room mirror',
  backstage:'Scenery lift, spare sets and workbench',
  street:'The theatre entrance and the city fire crew',
  court:'Do both roofs survive?'
 })[v]
}
const pins:Record<PlaceKey,[number,number]>={
 house:[50,78],guide:[64,39],stage:[48,23],box:[78,53],bird:[50,60],
 store:[21,28],water:[79,28],attic:[37,39],doors:[22,71],
 foyer:[70,89],vestibule:[30,89],dance:[59,8],street:[10,91],court:[8.8,49],backstage:[34,11]
};
const index=(v:PlaceKey)=>String(viewpoints.indexOf(v)+1).padStart(2,'0');
function plan(set:readonly PlaceKey[],current:PlaceKey,lead?:PlaceKey){
 const line=(s:string)=>'<path d="'+s+'"/>';
 const bench=rows.map(r=>{
  const side=(x:number,q:number)=>{
   const a=ordinate(r,x),b=ordinate(r,q);
   return line('M'+x+' '+a+' Q'+(x+q)/2+' '+(2*ordinate(r,(x+q)/2)-(a+b)*.5)+' '+q+' '+b)
  };
  return r.start?side(-r.end,-r.start)+side(r.start,r.end):side(-r.end,r.end)
 }).join('');
 const exits=portals.map(p=>'<g transform="translate('+p.x+' '+p.z+') rotate('+-p.yaw*180/Math.PI+')">'+
  line('M-1 0V2.3H1V0M-1 1H1 M-1 1.4H1M-1 1.8H1')+'</g>').join('');
 const slots=Array.from({length:5},(_,j)=>line('M-10 '+(-2.39*j-1.2)+'h4.25m11.5 0h4.25')).join('');
 const pointer=(v:PlaceKey)=>{
  const [x,y]=pins[v];return btn('place:'+v,index(v),'atlas-pin'+(v===lead?' is-lead':''),
   'style="left:'+x+'%;top:'+y+'%" aria-label="'+placeLabel(v)+'" aria-pressed="'+(v===current)+'" tabindex="-1"')
 };
 return '<div class="atlas-drawing"><svg viewBox="0 0 300 490" aria-hidden="true">'+
 '<defs><pattern id="fine-lines" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M10 0H0V10" fill="none" stroke="currentColor" stroke-width=".55" opacity=".17"/></pattern></defs>'+
 '<rect x="8" y="8" width="284" height="474" fill="url(#fine-lines)" stroke="currentColor"/>'+
 '<g stroke="currentColor" fill="none" transform="translate(150 191) scale(10)" stroke-width=".09">'+
 line('M-10 -12H10V0H-10Z M-9.9 -11.75H9.9 M-10 -17H10V-12M-10 -17V-12 M.1 -17V-12M6.2 -17V-12 M-8.45 0V10.3A8.45 10.42 0 0 0 8.45 10.3V0 M-7.12 .4V10.3A7.12 8.5 0 0 0 7.12 10.3V.4 M-5.8 1.32V3.82H5.8V1.32')+
 slots+'<g opacity=".67" stroke-width=".075">'+bench+exits+'</g>'+
 line('M-10.6 .2V22.6H10.6V.2M-12.3 23.1H12.3V26.5H-12.3Z M-10.6 21.4H-12.3V23.1M10.6 21.4H12.3V23.1')+
 '<g stroke-dasharray=".32 .24">'+line('M0 -17V27 M-11 10.3H11 M-6.4 .5H6.4')+'<circle cy="10.3" r="6.56"/></g></g>'+
 '<g font-size="11" text-anchor="middle" fill="currentColor" letter-spacing="2"><text x="150" y="86">'+'STAGE'+'</text>'+
 '<text x="150" y="472">RUE LE PELETIER</text></g></svg>'+
 set.map(pointer).join('')+'</div>'
}
function suggestion(survey:ComparisonPlan|null){
 const n=survey?.lead;
 if(!n)return '';
 const half=(name:string,value:string)=>'<span class="atlas-half"><small>'+name+'</small><strong>'+value+'</strong></span>';
 return btn('place:'+n.where,
  '<i>'+index(n.key)+'</i><span class="atlas-subject"><b>'+placeLabel(n.where)+'</b><small>'+n.title+'</small></span>'+
  half('Base design',n.a)+half('Your design',n.b)+icon('arr'),
  'atlas-jump','data-signal="'+n.reason+'" data-lead="'+n.key+'"')
}
function planRow(v:PlaceKey,current:PlaceKey,n?:PlanReading){
 const tag=placeLabel(v),explain=describe(v);
 const words=n?'<span class="atlas-note">'+n.title+' · <em>'+n.a+'</em> / <em>'+n.b+'</em></span>':'';
 const a11y=n?' aria-label="'+tag+'. '+explain+'. '+n.title+'. '+'Base design '+n.a+'. '+'Your design '+n.b+'"':'';
 return btn('place:'+v,'<i>'+index(v)+'</i><span><b>'+tag+'</b><small><span>'+explain+'</span>'+words+'</small></span>',
  'atlas-row','aria-pressed="'+(v===current)+'"'+a11y)
}
export function places(g:Game){
 const p=g.pair,set=p.choice.input.period?viewpoints:mainViews,current=locationOf(p.angle);
 const survey=readPlan(p.base,p.choice,p.tick,p.history);
 const lead=survey?.lead;
 const time=survey?'Trial · '+seconds(survey.tick)+' s':'Paris · 1873 · Diagram';
 return '<div class="atlas'+(lead?' has-lead':'')+'">'+plan(set,current,lead?.key)+'<article>'+
 cap(time)+'<h2>'+'Where will you watch?'+'</h2>'+
 (p.choice.input.period?btn('walk',icon('step')+'Explore on foot','atlas-explore'):'')+
 '<p>'+(lead?'Paused. Compare here or choose another viewpoint.':
 'Time is paused. Choose one viewpoint for both versions.')+'</p>'+
 suggestion(survey)+'<div class="atlas-list">'+set.map(v=>planRow(v,current,survey?.notes[v])).join('')+
 '</div><p class="fine">'+'Based on plans from 1821. Floors overlap. Smoke and heat in adjoining rooms are estimates.'+'</p></article></div>'
}

/** Keep both entries of the same room in sight. The recommended jump
 * stays put while the pointer crosses the plan or focus moves down the key. */
export function bindPlan(dialog:HTMLElement){
 const atlas=dialog.querySelector<HTMLElement>('.atlas');
 if(!atlas)return;
 const pins=Array.from(atlas.querySelectorAll<HTMLElement>('.atlas-pin,.atlas-row'));
 let active:string|undefined;
 const reflect=(node:EventTarget|null)=>{
  const act=node instanceof Element?node.closest<HTMLElement>('.atlas-pin,.atlas-row')?.dataset.act:undefined;
  if(act===active)return;
  active=act;
  for(const el of pins)el.classList.toggle('is-reading',!!act&&el.dataset.act===act)
 };
 atlas.addEventListener('pointerover',e=>reflect(e.target));
 atlas.addEventListener('pointerleave',()=>reflect(atlas.querySelector(':focus-visible')));
 atlas.addEventListener('focusin',e=>reflect(e.target));
 atlas.addEventListener('focusout',e=>reflect(e.relatedTarget))
}
function galleryFire(a:GalleryReading,foyer=false){
 if(roomFireVisible(a)){
  if(a.glow>SUSTAINED_FLAME)return foyer?'Fire in foyer':'Flames';
  return foyer?'Foyer flickers':'Small flames'
 }
 if(a.brightest!==null)return foyer?'Earlier fire in foyer':'Flames earlier';
 return ''
}
/** Stand at the same location in both versions and read its local signals. */
export function localStatus(r:Run,t:number,view:Viewpoint,replayOffered=false){
 if(!r.input.period)return '';
 const telemetry=getRunTelemetry(r),s=telemetry?.service,f=r.at(t);
 const amount=(n:number)=>Math.round(100*n)+'%';
 if(!s)return '';
 const source=telemetry.fire[t]<=.012?'No stage flame':'Fire on stage';
 const place=locationOf(view);
 if(isStreet(place)){
  if(isCrewView(view)){
   const effort=s.response[t],water=cityWater(effort,fadeAtDawn(t));
   const action=effort<=.09?'Before pumping':
    effort<.50?'Laying the hose':water<.024?'Pump at rest':'Pumping water';
   if(view==='street4')return 'City fire crew'+'<br>'+action+'<br>'+'Outside the theatre budget';
   const nearby=view==='street5'?'Foyer heat '+amount(galleryAt(r,'foyer',t).heat):
    view==='street6'?'Hall roof heat '+amount(f.zones.roof.heat):
    'Stage heat '+amount(f.zones.stage.heat);
   return action+'<br>'+nearby;
  }
  const a=galleryAt(r,'foyer',t);
  if(place==='street')return (a.lost!==null?'Foyer ceiling lost':
   galleryFire(a,true)||(a.arrived!==null?'Smoke reached foyer':'Below smoke threshold'))+
   '<br>'+'Soot '+amount(a.soot)+'<br>'+'Heat '+amount(a.heat);
  const cover=(lost:boolean)=>lost?'support lost':'standing';
  return 'Stage roof · '+cover(f.zones.stage.damage==='lost')+
   '<br>'+'Hall roof · '+cover(f.zones.roof.damage==='lost')+'<br>'+source
 }
 if(isGallery(place)){
  const a=galleryAt(r,place,t);
  const damage=a.lost!==null?(place==='dance'?'Mirror cracked':
   place==='vestibule'?'Plaster damaged':'Ceiling failure'):'';
  const fire=replayOffered&&!roomFireVisible(a)?'':galleryFire(a);
  const smoke=a.arrived===null?'Below smoke threshold':
   a.smoke<SMOKE_READING?'Smoke has thinned':'Smoke';
  const effect=damage&&fire?damage+'<br>'+fire:damage||fire||smoke;
  return effect+'<br>'+'Heat '+amount(a.heat)+'<br>'+'Soot '+amount(a.soot)
 }
 if(view==='water'){
  const active=s.delivery[t]>0;
  const label=!r.input.water?'No extra pump':active?'Pumping':s.reserve[t]>0?'Pump ready':'Tank empty';
  return label+(r.input.water?'<br>'+'Water left '+reserveMark(s.reserve[t]):'')+'<br>'+source
 }
 if(place==='backstage'&&view!=='backstage2'){
  const detail=view==='backstage3'?'Workbench':'Scenery lift';
  return detail+'<br>'+'Stage smoke '+amount(f.zones.stage.smoke)+'<br>'+source
 }
 if(view==='store'||view==='backstage2')return (r.input.store?'Spare flats removed':'Spare flats here')+
  '<br>'+'Fuel remaining '+rackPercent(s.fuel[t]).replace('<','&lt;')+'<br>'+source;
 if(view==='attic'||view==='bird')return (r.input.attic?'Masonry wall':'Shared loft')+
  '<br>'+'Hall roof heat '+amount(f.zones.roof.heat)+'<br>'+
  (f.zones.roof.damage==='lost'?'Support failed':'Support holding');
 if(view==='doors')return 'Hall smoke '+amount(f.zones.hall.smoke)+'<br>'+'Hall heat '+amount(f.zones.hall.heat);
 return ''
}
