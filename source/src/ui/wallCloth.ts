import {Vector3,type Camera} from 'three';
import {drawLinen} from '../linenWitness';
import {readFind,secondSpot,sootTrace} from '../app/inspection';
import type {Walk} from '../app/walk';
import {l,btn} from './print';

const dab=()=>l('Коснуться стены','Touch the wall');
export const dabDot=()=>btn('traceDab','<span></span>','trace-dot trace-dab',
 'data-near="true" aria-label="'+dab()+'" title="'+dab()+'" hidden');
export const clothBack=()=>btn('traceReturn',l('Назад к бра','Back to lamp'),'trace-back','hidden');
export function clothPage(){
 const cloth='<canvas width="256" height="136" aria-hidden="true"></canvas>';
 return btn('traceSample',l('Пройти 4 м','Walk 4 m'),'trace-sample','hidden')+
  '<div class="wall-cloths" hidden><div>'+cloth+l('У бра','By the lamp')+'</div>'+
  '<div>'+cloth+l('В 4 м','4 m away')+'</div></div>'
}

function paint(canvas:HTMLCanvasElement,value:number|undefined,side:0|1){
 const stamp=String(value);
 if(canvas.dataset.sample===stamp)return;
 // Keep the raster path of these small swatches consistent across resizes.
 const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)return;
 canvas.dataset.sample=stamp;
 ctx.clearRect(0,0,canvas.width,canvas.height);
 if(value!==undefined)drawLinen(ctx,canvas.width,canvas.height,value,side)
}

const v=new Vector3();
export function showCloth(page:HTMLElement,w:Walk,camera:Camera|undefined,lang:'ru'|'en'){
 const t=w.tour!,sample=t.sample,waiting=sample&&!sample.taken&&!t.before;
 const near=t.reading===sootTrace&&!t.before,rub=t.swab;
 const q=(sel:string)=>page.querySelector<HTMLElement>(sel)!;
 const go=q('.trace-sample'),cloth=q('.wall-cloths'),touch=q('.trace-dab');
 go.hidden=!near||!t.close(w,sootTrace);
 q('.trace-back').hidden=!sample;
 cloth.hidden=!sample&&!near;
 if(!cloth.hidden){
  const pair=t.cloths,swatches=cloth.querySelectorAll('canvas');
  cloth.classList.toggle('single',!sample);
  // The left and right swatches acquire a stain in the same gesture
  // as the wall. Quantise progress to avoid redrawing on idle frames.
  const stain=(side:0|1)=>pair[side]*(Math.round(20*rub.amount(side))/20);
  paint(swatches[0],stain(0),0);
  paint(swatches[1],!sample||waiting&&!rub.dragging?undefined:stain(1),1)
 }
 let visible=false;
 if(waiting&&camera){
  v.set(secondSpot.x,secondSpot.y,secondSpot.z).project(camera);
  const x=(v.x+1)*innerWidth*.5,y=(1-v.y)*innerHeight*.5;
  if(v.z>-1&&v.z<1&&x>30&&x<innerWidth-30&&y>(innerWidth<760?143:99)&&y<innerHeight-(innerWidth<760?300:218)){
   touch.style.left=x.toFixed(2)+'px';touch.style.top=y.toFixed(2)+'px';
   v.set(secondSpot.x,secondSpot.y,secondSpot.z+.13).project(camera);
   touch.dataset.width=String(Math.max(32,Math.min(180,Math.abs((v.x+1)*innerWidth-2*x))));
   visible=true
  }
 }
 touch.hidden=!visible;
 touch.classList.toggle('guided',rub.dragging);
 if(sample)return {
  label:l('Копоть на стене','Soot on the wall'),
  action:waiting?dab():l('Закрыть','Close note'),
  note:t.before?l('До пожара обе пробы чистые.','Before the fire, both cloths are clean.'):
   waiting?visible?l('Проведите по метке вправо или нажмите на неё.','Swipe right on the mark or tap it.'):
    l('Коснитесь стены вторым лоскутом.','Touch the wall with the second cloth.'):
   readFind(sootTrace,t.run,lang)
 };
 if(near&&!t.previous&&t.cloths[0]>0)return {
  label:l(sootTrace.ru,sootTrace.en),action:null,
  note:l('На льне осталась копоть. А дальше по коридору?','Soot on the linen. What about further down the passage?')
 };
 return null
}

/** Tap, Space and the action button run the same stroke. A drag on the
 * highlighted patch additionally lets the player guide the cloth. */
export function bindCloth(root:HTMLElement,current:()=>Walk|null,draw:()=>void,still:()=>boolean){
 let contact:{node:HTMLElement;id:number;walk:Walk;x:number;width:number}|null=null;
 const cancel=()=>{
  const c=contact;if(!c)return;
  contact=null;c.walk.tour?.cancelCloth()
 };
 root.addEventListener('pointerdown',e=>{
  const node=(e.target as Element).closest<HTMLElement>('.trace-dab'),walk=current();
  if(!node||!walk||e.button!==0||!e.isPrimary||still()||!walk.tour?.sample||walk.tour.sample.taken)return;
  cancel();
  contact={node,id:e.pointerId,walk,x:e.clientX,width:Math.max(32,Number(node.dataset.width)||66)};
  node.setPointerCapture(e.pointerId)
 });
 root.addEventListener('pointermove',e=>{
  const c=contact;if(!c||e.pointerId!==c.id)return;
  if(c.walk!==current()||!c.node.isConnected||c.node.hidden){cancel();return}
  const dx=e.clientX-c.x,t=c.walk.tour!;
  if((dx>4||t.swab.dragging)&&t.slideCloth(dx/c.width))draw()
 });
 root.addEventListener('pointerup',e=>{
  const c=contact;if(!c||e.pointerId!==c.id)return;
  const t=c.walk.tour!;
  if(c.walk!==current()||!c.node.isConnected||c.node.hidden){cancel();return}
  contact=null;
  if(!t.swab.dragging)return;
  t.examine(c.walk,undefined,still());
  root.querySelector<HTMLElement>('#walk-pan')?.focus({preventScroll:true});draw()
 });
 const lost=(e:PointerEvent)=>{
  if(e.pointerId===contact?.id){cancel();draw()}
 };
 root.addEventListener('lostpointercapture',lost);
 root.addEventListener('pointercancel',lost);
 return cancel
}
