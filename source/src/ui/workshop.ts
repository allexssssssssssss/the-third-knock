import {jointDetail,type Shot} from '../director/camera';
import {onGuide} from '../director/workbench';
import type {Stage} from '../director/stage';
import type {Game} from '../app/session';
import {l,icon,btn} from './print';
import {clamp} from '../director/math';
import {computeEstimate} from '../sim';
export const fitFor=(g:Game)=>g.previewFit??g.pair.estimate.builtFit;
export const maxFit=(g:Game)=>computeEstimate({...g.pair.input,work:'hire'}).builtFit;
export const movedFit=(g:Game,dx:number)=>{
 const p=g.pair,f=p.estimate.builtFit,initial=p.input.initialFit,max=maxFit(g);
 return clamp(f-dx*Math.max(0,max-initial)/Math.min(112,innerWidth*.129),initial,max)
};
export function workshopCamera():Shot{
 const ledger=document.querySelector('.ledger')?.getBoundingClientRect();
 const compact=innerWidth<=690&&innerHeight>575;
 const width=ledger?.left??innerWidth*.55;
 const x=compact?.5:width/innerWidth/2;
 const y=compact?((ledger?.top??innerHeight*.2)+59)/(innerHeight*2):.475;
 return {...jointDetail,viewCentre:[x,y]}
}
export function bench(g:Game){
 const i=g.pair.input,e=g.pair.estimate,full=i.initialFit>=1,open=i.work==='accept';
 const price=computeEstimate({...i,work:'hire'}).cost-computeEstimate({...i,work:'accept'}).cost;
 const title=full?l('Стык уже готов','Already true'):open?l('Совместите метки','Line up the marks'):l('Сдвиньте стык','Slide the joint');
 const lead=full?l('Оплата ничего не изменит','Extra pay changes nothing'):open?
   l('Второй мастер · +','Second hand · +')+price+l(' мон.',' coins'):
   l('Вернуть как было','Undo extra work');
 return '<div class="workshop" id="bench">'+(full?'':btn('joint',icon('slip'),'grip','aria-label="'+title+' · '+lead+'"'))+
  '<div class="bench-legend"><span>'+l('Направляющая · 1821','Guide · 1821')+'</span><strong>'+title+'</strong><small>'+lead+'</small></div></div>'
}
export function paintBench(stage:Stage,g:Game,ctx:CanvasRenderingContext2D,w:number,h:number){
 const el=document.getElementById('bench');if(!el)return;
 const actual=fitFor(g),ready=maxFit(g),start=g.pair.input.initialFit;
 const upper=stage.lens.project(onGuide(actual,4.719)),joint=stage.lens.project(onGuide(1,4.595)),beg=stage.lens.project(onGuide(start,4.719)),end=stage.lens.project(onGuide(ready,4.719));
 const x=upper.x*w,y=upper.y*h;
 const narrow=w<=690&&h>575;
 el.style.left=x+'px';el.style.top=y+'px';el.hidden=!upper.on;
 const tag=el.querySelector<HTMLElement>('.bench-legend')!;
 const mid=narrow?w/2:(document.querySelector('.ledger')!.getBoundingClientRect().left/2);
 tag.style.left=(mid-x)+'px';tag.style.top=(h*.73-y)+'px';
 const status=el.querySelector('strong');
 if(status&&g.previewFit!==null)status.textContent=Math.round(g.previewFit*100)+'%';
 if(!upper.on||!joint.on||start===1)return;
 const a=Math.min(beg.x,end.x)*w,b=Math.max(beg.x,end.x)*w;
 if(!(b-a>4))return;
 ctx.save();ctx.strokeStyle='#f6deb0';ctx.lineWidth=1.3;ctx.setLineDash([5,5]);
 ctx.shadowBlur=4;ctx.shadowColor='#100a06';
 ctx.beginPath();ctx.moveTo(a-35,y);ctx.lineTo(b+35,y);ctx.stroke();
 ctx.beginPath();ctx.moveTo(joint.x*w,joint.y*h+38);ctx.lineTo(joint.x*w,y-39);ctx.stroke();
 ctx.setLineDash([]);ctx.beginPath();
 for(const u of [a,b]){ctx.moveTo(u,y-9);ctx.lineTo(u,y+9)}
 ctx.stroke();ctx.restore()
}
