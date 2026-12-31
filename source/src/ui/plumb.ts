import {Vector3,type Camera} from 'three';
import {plumbToe,type Plumb} from '../app/plumb';
import type {Walk} from '../app/walk';
import {l,btn} from './print';

export function plumbPage(){
 const alt=l('Опустить отвес от бруса до пола','Lower the plumb bob from the beam to the floor');
 return '<div class="plumb" hidden>'+
  '<div class="drop-path" aria-hidden="true"><i class="drop-line"></i><i class="drop-cord"></i><b class="drop-zero"></b><i class="drop-other"></i><i class="drop-incisions"></i></div>'+
  '<button type="button" class="brass-bob" aria-label="'+alt+'" title="'+alt+'">'+
   '<svg viewBox="0 0 52 52" aria-hidden="true"><defs><linearGradient id="turned" x2="1" y2="0"><stop stop-color="#59321b"/><stop offset=".18" stop-color="#df9e4f"/><stop offset=".4" stop-color="#ffedba"/><stop offset=".63" stop-color="#d89640"/><stop offset=".89" stop-color="#794323"/><stop offset="1" stop-color="#f8c575"/></linearGradient></defs>'+
   '<circle cx="26" cy="26" r="23" fill="#180f0970" stroke="#ffe0a2" stroke-dasharray="2 3"/>'+
   '<path d="M22 18v-5h8v5l5 4v5l-9 12-9-12v-5z" fill="url(#turned)" stroke="#4e2c1b"/>'+
   '<path d="M18 23h16m-16 3h16" stroke="#774525"/><path d="M20 40l6 5 6-5" fill="none" stroke="#fff1ba" stroke-width="2"/></svg></button>'+
  '<output class="drop-val" aria-live="off"><span></span><small hidden></small></output>'+
  '<div class="drop-footer"><span role="status"></span>'+btn('dropLine','','drop-switch')+'</div></div>'
}

type Axis={floor:number;head:number;upperDepth:number;lowerDepth:number;plumb:Plumb;side:string;w:number;h:number};
const stems=new WeakMap<Element,Axis>();
export function fractionDown(a:Pick<Axis,'floor'|'head'|'upperDepth'|'lowerDepth'>,y:number){
 const span=a.floor-a.head;
 if(span<=0)return 1;
 const screen=Math.max(0,Math.min(1,(y-a.head)/span));
 return screen*a.upperDepth/(a.lowerDepth*(1-screen)+a.upperDepth*screen)
}
const vector=new Vector3();
const px=(v:number)=>v.toFixed(2)+'px';
function put(e:HTMLElement,s:string){if(e.textContent!==s)e.textContent=s}
export function drawPlumb(page:HTMLElement,w:Walk,camera?:Camera){
 const p=w.tour?.plumb;
 const holder=page.querySelector<HTMLElement>('.plumb')!;
 const active=!!p&&!!camera;holder.hidden=!active;page.classList.toggle('measuring',active);
 if(!p||!camera)return;
 const q=(sel:string)=>holder.querySelector<HTMLElement>(sel)!;
 const down=(h:number)=>{
  vector.set(plumbToe.x,plumbToe.y+h,plumbToe.z).project(camera);
  return innerHeight*(1-vector.y)*.5
 };
 const dist=(h:number)=>-vector.set(plumbToe.x,plumbToe.y+h,plumbToe.z).applyMatrix4(camera.matrixWorldInverse).z;
 const top=down(p.height),floor=down(0),point=down(p.height-p.length),x=innerWidth*(1+vector.x)*.5;
 const path=q('.drop-path'),bob=q('.brass-bob'),other=q('.drop-other'),val=q('.drop-val');
 path.style.left=px(x);path.style.top=px(top);path.style.height=px(floor-top);
 q('.drop-cord').style.height=px(point-top);
 bob.style.left=px(x);bob.style.top=px(point-13);
 bob.setAttribute('aria-disabled',String(p.done||p.moving));
 // A drag is already owned by Pointer Events. On touch displays do not
 // let Chromium interpret the release as a fling and swallow the next tap.
 if(!stems.has(bob))bob.addEventListener('touchstart',e=>{
  if(e.cancelable&&stems.get(bob)?.plumb.held)e.preventDefault()
 },{passive:false});
 stems.set(bob,{head:top,floor,upperDepth:dist(p.height),lowerDepth:dist(0),plumb:p,side:p.stamp,w:innerWidth,h:innerHeight});
 const n=(v:number)=>v.toFixed(2).replace('.',l(',','.'))+l(' м',' m');
 const alternate=p.heights[p.other];
 other.hidden=!p.otherDone||Math.abs(alternate-p.height)<.005;
 if(!other.hidden){
  other.style.top=px(down(alternate)-top);
  put(other,(p.stamp==='base'?l('У вас','Yours'):l('База','Base'))+' '+n(alternate))
 }
 const cuts=q('.drop-incisions');
 const key=[top,floor,p.height,innerHeight].join('/');
 if(cuts.dataset.key!==key){
  cuts.dataset.key=key;
  let ruler='';
  for(let i=1;i<p.height*4-.06;i++)
   ruler+='<i style="top:'+px(down(p.height-i*.25)-top)+'"></i>';
  cuts.innerHTML=ruler
 }
 val.style.left=px(x+33);val.style.top=px(point-8);
 const tilt=p.done&&!p.held&&Math.abs(p.height-p.minimum)>=.005;
 const foot=q('.drop-val small');
 foot.hidden=!tilt;val.classList.toggle('inclined',tilt);
 put(q('.drop-val span'),(tilt?l('Здесь ','Here '):'')+n(p.length));
 if(tilt)put(foot,l('Брус перекошен\nМин. ','Tilted beam\nMin. ')+n(p.minimum));
 holder.dataset.landed=String(p.done&&!p.held);
 const compare=p.comparison&&p.done&&!p.otherDone;
 const difference=p.heights.base-p.heights.after;
 const verdict=Math.abs(difference)<.005?l('Здесь зазор одинаков','Same gap here'):difference>0?
  l('У вас зазор меньше на '+n(difference),'Your gap is '+n(difference)+' smaller here'):
  l('У вас зазор больше на '+n(-difference),'Your gap is '+n(-difference)+' larger here');
 const hint=p.moving?l('Нить разматывается','Cord unwinding'):p.held?l('Отпустите груз','Release the weight'):
  !p.done?l('Тяните груз к полу','Drag the weight to the floor'):
  p.done&&p.otherDone?verdict:
  p.height===0?l('Брус на полу','The beam rests on the floor'):
  l('От бруса до настила ','Beam to floor here ')+n(p.height);
 put(q('.drop-footer span'),hint);
 const primary=q('.drop-switch');
 primary.setAttribute('aria-disabled',String(p.moving||p.held));
 put(primary,compare?(p.stamp==='base'?l('Замерить свой','Measure yours'):l('Замерить базу','Measure base')):
  p.done?l('Убрать отвес','Put away'):l('Отпустить груз','Drop weight'))
}

export function bindPlumb(root:HTMLElement,current:()=>Walk|null,draw:()=>void,steady:()=>boolean){
 let drag:{axis:Axis;bob:HTMLElement;id:number;y:number}|null=null;
 function stop(drop=false){
  if(!drag)return;
  const {axis,bob,id}=drag;drag=null;
  const p=axis.plumb;
  if(current()?.tour?.plumb===p&&p.stamp===axis.side&&p.held){
   if(drop)p.drop(steady());else p.cancel();
   current()!.tour!.version++;
  }
  if(bob.hasPointerCapture(id))bob.releasePointerCapture(id);
  bob.classList.remove('held');
 }
 window.addEventListener('resize',()=>{if(drag){stop();draw()}});
 root.addEventListener('pointerdown',e=>{
  if(drag&&!drag.axis.plumb.held)stop();
  if(drag||e.button!==0||!e.isPrimary)return;
  const bob=(e.target as Element).closest<HTMLElement>('.brass-bob');
  const a=bob&&stems.get(bob),p=current()?.tour?.plumb;
  if(!a||!bob||!p||a.plumb!==p||a.side!==p.stamp||p.done||p.moving)return;
  e.preventDefault();bob.setPointerCapture(e.pointerId);bob.focus({preventScroll:true});
  bob.classList.add('held');drag={axis:a,bob,id:e.pointerId,y:e.clientY};
  p.pull(0);current()!.tour!.version++;draw()
 });
 root.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id)return;
  const {axis,y}=drag,t=current()?.tour,p=t?.plumb;
  if(!p||!t||!p.held||p!==axis.plumb||p.stamp!==axis.side||axis.w!==innerWidth||axis.h!==innerHeight){stop();draw();return}
  p.pull(fractionDown(axis,axis.head+e.clientY-y)*p.height);
  t.version++;draw()
 });
 for(const type of ['pointerup','pointercancel','lostpointercapture'] as const)root.addEventListener(type,e=>{
  if(e.pointerId!==drag?.id)return;
  const {axis:a}=drag;
  stop(type==='pointerup'&&a.w===innerWidth&&a.h===innerHeight);draw()
 });
 root.addEventListener('click',e=>{
  if(e.detail!==0||!(e.target as Element).closest('.brass-bob'))return;
  const t=current()?.tour,p=t?.plumb;
  if(!p||!t||p.moving||p.done||p.held)return;
  p.drop(steady());t.version++;draw()
 });
 return ()=>stop()
}
