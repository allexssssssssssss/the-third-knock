import type {Room,Measures} from '../contracts';
import {rows,portals,ordinate} from '../finish/survey';
import {l} from './print';
import {ATTIC_Z,WATER_ANCHOR,STORE_ANCHOR} from '../protection';

const f=(n:number)=>+n.toFixed(3);
const path=(d:string,properties='')=>'<path d="'+d+'" '+properties+'/>';
const title=(x:number,y:number,t:string,size=15)=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'">'+t+'</text>';
/** The arcs and wall apertures use the same survey as the rendered floor. */
export function drawing(i:Partial<Room>&Measures){
 const benches=rows.map(r=>{
  const part=(a:number,b:number)=>{
   const ya=ordinate(r,a),yb=ordinate(r,b);
   const mid=2*ordinate(r,(a+b)*.5)-(ya+yb)*.5;
   return 'M'+f(a)+' '+f(ya)+' Q'+f((a+b)*.5)+' '+f(mid)+' '+f(b)+' '+f(yb)
  };
  const d=r.start?part(-r.end,-r.start)+part(r.start,r.end):part(-r.end,r.end);
  let detail='';
  if(r.kind==='stalls'||r.kind==='wing'){
   const n=Math.max(1,Math.round((r.end-r.start)/.50));
   for(const sign of [1,-1])for(let j=0;j<=n;j++){
    const x=sign*(r.start+(r.end-r.start)*j/n);
    detail+='M'+f(x)+' '+f(ordinate(r,x)-.181)+'v.36'
   }
  }
  return '<g data-bench="'+r.id+'">'+path(d,'stroke-width=".24" opacity=".69"')+
   '<g transform="translate(0 .155)">'+path(d)+'</g>'+(detail?path(detail):'')+'</g>'
 }).join('');
 const exits=portals.map(p=>{
  const w=p.w*.5;
  let steps='';
  for(let a=.54;a<2.27;a+=.247)steps+='M'+(-w)+' '+f(a)+'h'+2*w;
  return '<g data-access="'+p.id+'" transform="translate('+f(p.x)+' '+f(p.z)+') rotate('+f(-p.yaw*180/Math.PI)+')">'+
   '<rect x="'+-w+'" y="-.31" width="'+2*w+'" height="2.88" fill="#182f3d" stroke="none"/>'+
   path('M'+-w+' -.32V2.66M'+w+' -.32V2.66'+steps)+
   path('M0 -.66V2.09m-.29-.4L0 2.09l.29-.4','stroke="#ffca84" stroke-width=".105"')+'</g>'
 }).join('');
 const cloth='M-6.3 -.14'+Array.from({length:27},()=> 'q.117 -.26 .234 0t.234 0').join('');
 const dash=(n:boolean)=>n?'#ffce7e':'#a6c0c8';
 // These marks are projections onto one sheet. The wall is above the arch.
 const sx=f(258+20*STORE_ANCHOR.x),sy=f(78+20*STORE_ANCHOR.z),wx=f(258+20*WATER_ANCHOR.x),wy=f(78+20*WATER_ANCHOR.z),ay=f(78+20*ATTIC_Z);
 const caption=(x:number,y:number,t:string,on:boolean)=>'<g fill="'+dash(on)+'" text-anchor="middle" font-weight="700">'+title(x,y,t,14)+'</g>';
 const store=!!i.store,pump=!!i.water,wall=!!i.attic;
 const equipment=
  '<g data-mark="store" transform="translate('+sx+' '+sy+')">'+
   path('M-17 -6H17M-17 0H17M-17 6H17','stroke="'+dash(store)+'" stroke-width="3"'+(store?' stroke-dasharray="3 3"':''))+
   (store?path('M-22 0H-51l8 -6M-51 0l8 6','stroke="#ffce7e" stroke-width="2"'):'')+'</g>'+
  '<g data-mark="water" transform="translate('+wx+' '+wy+')">'+
   '<circle r="10" fill="'+dash(pump)+'" fill-opacity="'+(pump?.97:.08)+'" stroke="'+dash(pump)+'" stroke-width="2"/>'+
   (pump?path('M-5 -3H5M0 -5V5','stroke="#183645" stroke-width="2"'):'')+'</g>'+
  '<g data-mark="attic" transform="translate(258 '+ay+')">'+
   path('M-188 0H188','stroke="'+dash(wall)+'" stroke-width="'+(wall?5.6:1)+'"'+(wall?'':' stroke-dasharray="6 4"'))+
   (wall?path('M-184 0H184','stroke="#303f41" stroke-width="2.6" stroke-dasharray="1 7"'):'')+
  '</g>';
 let subdivisions='';
 for(const d of [-1,1])for(let a=0;a<=10;a++){
  const k=a*Math.PI/20;subdivisions+='M'+f(d*7.12*Math.cos(k))+' '+f(10.3+8.5*Math.sin(k))+'L'+f(d*9.36*Math.cos(k))+' '+f(10.3+10.74*Math.sin(k));
 }
 for(const d of [-1,1])for(let n=0;n<6;n++)subdivisions+='M'+d*7.12+' '+f(1.16+n*1.51)+'h'+d*2.24;
 return '<figure class="blueprint"><svg viewBox="0 -92 516 660" role="img" aria-label="'+l('План нижнего яруса по Дебре','Ground floor after Debret')+'">'+
 '<defs><pattern id="laid" width="19" height="19" x="11" y="1" patternUnits="userSpaceOnUse"><path d="M0 19V0H19" fill="none" stroke="#d4eaf3" stroke-opacity=".15"/></pattern></defs>'+
 '<rect x="0" y="-92" width="516" height="660" fill="url(#laid)"/>'+
 '<g stroke="currentColor" fill="none"><path d="M13 -79H503V555H13Z M17 -75H499V551H17Z" opacity=".64"/>'+
 '<path d="M90 -44H426M90 -53V-34M426 -53V-34M87 -40l6 -8M423 -40l6 -8M51 78V518M45 78H65M45 518H65M47 82l8 -8M47 522l8 -8"/>'+
 path('M70 78V-12L446 -12V78M99 18L99 26M416 18V26M258 45V55','opacity=".68"')+equipment+
 '<g transform="translate(258 78) scale(20)" stroke-width=".05">'+
 path('M-6.3 0H-9.36V10.3A9.36 10.74 0 0 0 9.36 10.3V0H6.3M-7.12 .35V10.3A7.12 8.5 0 0 0 7.12 10.3V.35','stroke-width=".096"')+
 path(subdivisions,'opacity=".57"')+
 path('M-5.8 1.32V3.82H5.8V1.32 M-6.48 1.25H6.48M-6.3 .11H6.3')+benches+exits+
 path('M-8.6 10.3H8.6M0 -.7V21.9','opacity=".41" stroke-dasharray=".5 .18 .09 .18"')+
 '<circle cx="0" cy="10.3" r="1.83" stroke-dasharray=".12 .1"/><circle cx="0" cy="10.3" r=".25"/>'+
 path(cloth,'stroke="#e3b080" stroke-width=".062"')+
 '</g></g>'+
 caption(99,11,store?l('ВЫВЕЗЕНО','REMOVED'):l('ДЕКОРАЦИИ','SCENERY'),store)+
 caption(416,11,pump?l('ПОМПА','PUMP'):l('ДЕЖУРНЫЕ','WATCH'),pump)+
 caption(258,39,wall?l('СТЕНА НА ЧЕРДАКЕ','LOFT FIRE WALL'):l('ОБЩИЙ ЧЕРДАК','SHARED LOFT'),wall)+
 '<g fill="currentColor" text-anchor="middle" font-size="14" font-weight="700">'+
 title(258,-50,'16.80 m')+'<text transform="translate(42 298) rotate(-90)">22.00 m</text>'+
 title(258,11,l('СЦЕНА','STAGE'),13)+title(258,135,l('ОРКЕСТР','ORCHESTRA'),12)+
 title(258,531,l('НИЖНИЙ ЯРУС  ·  ПО ДЕБРЕ, 1821','GROUND FLOOR  ·  AFTER DEBRET, 1821'),14)+
 '</g></svg></figure>'
}

