import {FPS,SITE,type XYZ} from '../contracts';
import {type Experiment,seen} from '../app/experiment';
import {chalkFace,witnessed} from '../app/sighting';
import {instrument} from '../engineering/instrument';
import {clamp,ease} from '../director/math';
import type {Project} from '../forecastCue';

type Place='box'|'guide';
type Guide={place:Place,at:{x:number;y:number},text:string,opacity:number,hit:boolean,current:boolean,level:number};
export function sightLines(p:Experiment,w:number,h:number,lang:'ru'|'en',project:Project){
 const angle=p.angle;
 const lines:Guide[]=[];
 if(angle!=='box'&&angle!=='house'&&angle!=='guide')return lines;
 const event=witnessed(p),time=p.tick/FPS;
 const since=event?(p.tick-event.at)/FPS:Infinity;
 const add=(place:Place,point:XYZ)=>{
  if(angle!=='house'&&angle!==place)return;
  const opening=1-ease(3.4,4.35,time);
  const moment=event?.target===place?1-ease(2.4,3.55,since):0;
  const opacity=angle==='house'?Math.max(opening,moment):1;
  if(opacity<=0)return;
  const {x,y,on}=project(point);
  // Only the player's side. Never change which experiment supplies a
  // reading just because a projected landmark crossed the divider.
  if(!on||x<=p.split||x>1||x*w<8||y*h<10||y*h>h-10)return;
  const box=place==='box',ru=lang==='ru';
  const hit=seen(box?p.choice.smokeTick:p.choice.markTick,p.tick);
  const mark=p.choice.at(p.tick);
  const probe=box?instrument(p.choice,p.tick):null;
  const level=probe?clamp(probe.box/probe.detect):clamp(mark.closure*SITE.portalHeight/(SITE.portalHeight-SITE.chalk[1]));
  const text=box?(ru?'Первая ложа':'First box'):(ru?'Меловая черта':'Chalk line');
  lines.push({at:{x:x*w,y:y*h},text,place,hit,current:probe?probe.box>=probe.detect:hit,level,opacity})
 };
 add('box',SITE.boxProbe);add('guide',chalkFace);
 return lines
}

type Label={x:number;y:number;to:number;width:number;side:number};
export function locateLine(g:Guide,w:number,h:number,cut:number,labelWidth:number,top:number,bottom:number):Label|null{
 const {x,y}=g.at;
 const left=cut+6,right=w-7;
 if(x<left+3||x>right+6||y<top+2||y>bottom-2)return null;
 const direction=g.place==='guide'?1:-1;
 const delta=Math.min(56,Math.max(33,h*.064)),margin=15;
 const side=x+labelWidth+margin<=right?1:-1;
 const px=side===1?x+margin:Math.max(left+2,x-margin-labelWidth);
 if(px<left||px+labelWidth>right)return null;
 const candidates=[direction,-direction];
 for(const d of candidates){
  const to=y+d*delta;
  if(to<top+21||to>bottom-8)continue;
  const edge=side===1?px:px+labelWidth;
  // A short diagonal rising to an ivory rule, like the forecast drawing.
  return {x:px,y:to,to:edge,width:labelWidth,side}
 }
 // Short landscape screens can have room beside the target but not
 // above it. Keep the leader inside this unobstructed strip.
 if(bottom-top>=27){
  const to=Math.min(bottom-6,Math.max(top+19,y+direction*15));
  if(Math.abs(to-y)>=4||Math.abs(px-x)>14)
   return {x:px,y:to,to:side===1?px:px+labelWidth,width:labelWidth,side}
 }
 return null
}

/** The front arris at z=.08+.12 on the physical lower shoe. A jam
 * rotates this beam. Its far end then has a different height. */
export function sightHem(p:Experiment,w:number,h:number,project:Project){
 if(p.sighting?.target!=='guide'||p.angle!=='guide')return null;
 const f=p.choice.at(p.tick);
 if(f.jammed||f.closure<.001||f.zones.stage.damage==='lost')return null;
 const b=project([6.14,f.gapM,.2]),a=project([5.4,f.gapM,.2]);
 if(!b.on||b.x*w<=p.split*w+16||b.x<=a.x)return null;
 const x=Math.max(p.split*w+6,a.x*w);
 const y=h*(a.y+(b.y-a.y)*(x/w-a.x)/(b.x-a.x));
 return {x,y,endX:b.x*w,endY:b.y*h}
}

export function paintSighting(ctx:CanvasRenderingContext2D,p:Experiment,w:number,h:number,
 lang:'en'|'ru',stable:boolean,project:Project){
 const guides=sightLines(p,w,h,lang,project);
 if(!guides.length)return;
 const top=Math.max(h*.215,document.querySelector('.branch.right')?.getBoundingClientRect().bottom??0)+6;
 const bottom=Math.min(h*.78,document.querySelector('#bet')?.getBoundingClientRect().top??h)-8;
 if(bottom<top+20)return;
 const cut=p.split*w;
 const knob=document.querySelector('#divider i')?.getBoundingClientRect();
 const thumbY=knob?knob.top+knob.height/2:h*(h<=440?.42:w<=680?.42:.455);
 const occupied:Label[]=[];
 ctx.save();
 ctx.beginPath();ctx.rect(cut+3,top,w-cut-3,bottom-top);ctx.clip();
 ctx.lineJoin=ctx.lineCap='round';
 const compact=w<610||h<460;
 const fs=compact?14:Math.max(17,Math.min(23,.0145*w));
 ctx.font='600 '+fs+'px "Cormorant Garamond",Georgia,serif';
 ctx.textAlign='left';ctx.textBaseline='alphabetic';
 const ink='#170d08',gold='#ffd68a',light='#fff8e4';
 const line=(fromX:number,fromY:number,x:number,y:number,width:number,paint:string)=>{
  ctx.strokeStyle=paint;ctx.lineWidth=width;ctx.beginPath();
  ctx.moveTo(fromX,fromY);ctx.lineTo(x,y);ctx.stroke()
 };
 for(const g of guides){
  const {x,y}=g.at;
  const gap=x-cut;
  const withinKnob=Math.hypot(gap,y-thumbY)<29;
  if(withinKnob||gap<10||y<=top+3||y>=bottom-3)continue;
  const size=ctx.measureText(g.text).width+8;
  const label=locateLine(g,w,h,cut,size,top,bottom);
  const alpha=g.opacity*ease(9,24,gap);
  ctx.globalAlpha=alpha;
  const overlap=label&&occupied.some(o=>Math.abs(label.y-o.y)<fs+9&&o.x+o.width+6>label.x&&o.x<label.x+label.width+6);
  if(label&&!overlap){
   occupied.push(label);
   const {x:px,y:py,width:len,to}=label;
   const meter=!!p.sighting;
   ctx.shadowBlur=0;
   const k=9/Math.hypot(to-x,py-y),start=x+k*(to-x),rise=y+k*(py-y);
   line(start,rise,to,py,3.8,ink);line(px,py,px+len,py,3.7,ink);
   line(start,rise,to,py,1,gold);line(px,py,px+len,py,1,meter?'#ad9274':gold);
   if(meter){
    const fill=g.level*len;
    if(fill>.1)line(px,py,px+fill,py,2.4,light);
    line(px+len,py-2,px+len,py+3,1.3,light)
   }
   ctx.shadowColor='#080402';ctx.shadowBlur=4;ctx.fillStyle=light;
   ctx.lineWidth=2.6;ctx.strokeStyle='#120b0799';
   ctx.strokeText(g.text,px+4,py-5);ctx.fillText(g.text,px+4,py-5);
   ctx.shadowBlur=0
  }
  ctx.globalAlpha=alpha;
  const exact=g.place==='box'?p.choice.smokeTick:p.choice.markTick;
  const age=!g.hit||exact===null?Infinity:(p.tick-exact)/FPS;
  const r=(p.sighting?8:5.5)+(stable?0:4*(1-ease(0,.63,age)));
  // Leave the actual chalk or smoke visible inside the open diamond.
  for(const [color,width] of [[ink,3.8],[g.hit?light:gold,1.35]] as const){
   ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();
   if(g.place==='box')ctx.arc(x,y,r,0,Math.PI*2);
   else{ctx.moveTo(x-r,y);ctx.lineTo(x,y+r*.82);ctx.lineTo(x+r,y);ctx.lineTo(x,y-r*.82);ctx.closePath()}
   ctx.stroke()
  }
  if(g.current&&g.place==='box'){
   ctx.beginPath();ctx.arc(x,y,2,0,Math.PI*2);ctx.fillStyle=light;ctx.fill()
  }
  if(g.place==='guide'){
   const hem=sightHem(p,w,h,project);
   if(!hem||hem.endY<top+7||hem.endY>bottom-6)continue;
   const {x:x1,y:y1,endX:x2,endY:y2}=hem;
   const x0=Math.max(x1,cut+(Math.abs(thumbY-y2)<26?25:6));
   if(x2<x0+5)continue;
   const y0=y1+(y2-y1)*(x0-x1)/(x2-x1);
   for(const [color,width] of [[ink,3.8],[light,1.35]] as const){
    line(x0,y0,x2,y2,width,color);line(x2,y2-5,x2,y2+3,width,color)
   }
   const name=lang==='ru'?'Край занавеса':'Curtain edge';
   const len=ctx.measureText(name).width, ax=(x0+x2)*.5;
   const ay=(y0+y2)*.5,ty=ay-22;
   const nearThumb=ty-fs<thumbY+23&&ty>thumbY-23;
   const tx=Math.max(cut+(nearThumb?26:10),ax-len/2);
   if(ty-fs<top||tx+len>x-14||tx+len>w-10||Math.hypot(ax-cut,ay-thumbY)<26)continue;
   if(label&&Math.abs(label.y-ty)<fs+9&&label.x+label.width+5>tx&&label.x<tx+len+5)continue;
   line(ax,ay-3,ax,ty+5,3.3,ink);line(ax,ay-3,ax,ty+5,1.2,light);
   ctx.shadowBlur=4;ctx.shadowColor=ink;ctx.fillStyle=light;
   ctx.strokeStyle=ink;ctx.lineWidth=2.5;
   ctx.strokeText(name,tx,ty);ctx.fillText(name,tx,ty);ctx.shadowBlur=0
  }
 }
 ctx.restore()
}
