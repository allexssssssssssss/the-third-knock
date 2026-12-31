import {SITE,type XYZ} from '../contracts';
import type {Shot} from '../director/camera';

export type ForecastFocus='mark-first'|'smoke-first'|null;
export interface ForecastInput {
  width:number; height:number;
  clear:{x:number;y:number;width:number;height:number};
  elapsed:number; focus:ForecastFocus; focusAge:number;
  stable:boolean; lang:'en'|'ru';
}
export type Projection={x:number;y:number;on:boolean};
export type Project=(point:XYZ)=>Projection;

function ease(t:number){
  const u=Math.min(1,Math.max(0,t));
  return u*u*(3-2*u);
}
function drop(i:ForecastInput){
  return i.stable?1:ease(i.elapsed/1.4);
}
const fraction=(u:number)=>.55-.22*(1-u);

// Across the first tier, eye 1.60 m above its floor, just behind the left rail.
// The optical axis stays level through the right jamb. A small lens shift and
// push follow the descent. Use a focal length in CSS px even on a stacked UI.
export function forecastPose(i:ForecastInput):{camera:Shot;closure:number}{
  const u=drop(i),r=i.clear;
  const focal=Math.max(1,Math.min(r.width*1.14,r.height*(1.13+.26*u)));
  return {camera:{pos:[-7.34,4.7,9.53],look:[SITE.chalk[0],4.7,SITE.chalk[2]],
    roll:0,mask:0,frameHeight:1,fov:360/Math.PI*Math.atan(.5*i.height/focal),
    viewCentre:[(r.x+r.width*.47)/i.width,(r.y+r.height*(.49-.08*u))/i.height]},
    closure:fraction(u)};
}

/** Front arris of the bottom beam (proscenium.ts), inner face of the
 * chalk rule and crown of the mahogany moulding (finish/chisel.ts).
 * Stop before the return, which is hidden by the gilt surround. */
export function forecastTargets(i:ForecastInput){
  const y=SITE.portalHeight*(1-fraction(drop(i)));
  const [x,h]=SITE.chalk;
  const [a,b,z]=SITE.notch;
  return {edgeStart:[1.45,y,.2],edge:[3.9,y,.2],edgeEnd:[6.14,y,.2],
    // The straight guide can cover the datum at z=.15. The same chalk
    // stripe reappears beyond its front face at z=.20, at unchanged y.
    chalk:SITE.chalk,exposed:[x-.0007,h,.207],turn:[x-.0007,h,.425],
    probe:SITE.boxProbe,railStart:[a-.058,b-.002,z-1],rail:[a-.058,b-.002,z],railEnd:[a-.058,b-.002,z+1],
    interior:[7.8,4.65,z]} satisfies Record<string,XYZ>;
}

type P={x:number;y:number};
const gold='#ffe1a0',ivory='#fff8e4',ink='#120b0a';
const mix=(a:P,b:P,u:number):P=>({x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u});
const shift=(p:P,x:number,y:number):P=>({x:p.x+x,y:p.y+y});
const limit=(n:number,a:number,b:number)=>Math.max(a,Math.min(n,b));

/** All anchor projections are whole-window fractions. Only typography and
 * the clip use the free rectangle. No animation clock or selected result. */
export function paintForecast(ctx:CanvasRenderingContext2D,i:ForecastInput,project:Project){
  const r=i.clear;
  if(r.width<1||r.height<1)return;
  const at=(p:XYZ)=>{
    const v=project(p);
    return {x:v.x*i.width,y:v.y*i.height,on:v.on};
  };
  const t=forecastTargets(i);
  const a=at(t.edgeStart),b=at(t.edgeEnd),c=at(t.chalk),e=at(t.exposed),d=at(t.turn);
  const l=at(t.railStart),m=at(t.rail),n=at(t.railEnd),v=at(t.probe),inside=at(t.interior);
  const size=Math.min(r.width,r.height),s=limit(size/545,.64,1.42);
  const small=size<400,tiny=size<205,ru=i.lang==='ru';
  const age=i.stable?1:Math.max(0,i.focusAge);
  const strength=ease(age/.19),travel=ease(age/.68);
  const gleam=strength*(1-ease((age-.52)/.25));
  const mark=i.focus==='mark-first'?strength:0,box=i.focus==='smoke-first'?strength:0;
  const weightA=1-.18*box,weightB=1-.18*mark;
  const alpha=ctx.globalAlpha;
  ctx.save();
  try{
    ctx.beginPath();ctx.rect(r.x,r.y,r.width,r.height);ctx.clip();
    ctx.lineJoin=ctx.lineCap='round';ctx.setLineDash([]);
    ctx.shadowOffsetX=ctx.shadowOffsetY=0;
    ctx.shadowColor=ink;ctx.shadowBlur=0;

    function line(from:P,to:P,width:number,color:string,opacity:number){
      ctx.beginPath();ctx.moveTo(from.x,from.y);ctx.lineTo(to.x,to.y);
      ctx.lineWidth=width;ctx.strokeStyle=color;ctx.globalAlpha=alpha*opacity;ctx.stroke();
    }
    function rule(from:P,to:P,w:number,k:number){
      line(from,to,w+(small?3:2),ink,(small?.79:.56)*k);line(from,to,w,gold,k);
    }
    function light(p:P,rx:number,ry:number,k:number){
      if(k<=0)return;
      ctx.save();ctx.translate(p.x,p.y);ctx.scale(rx,ry);
      const g=ctx.createRadialGradient(0,0,0,0,0,1);
      g.addColorStop(0,'#ffecb6');g.addColorStop(.4,'#ffbc5980');g.addColorStop(1,'#ed923300');
      ctx.fillStyle=g;ctx.globalAlpha=alpha*k;ctx.fillRect(-1,-1,2,2);
      ctx.restore();
    }
    function glint(p:P,k:number){
      light(p,17*s,17*s,(small?.6:.85)*k);
      if(small){
        line(shift(p,-5*s,0),shift(p,5*s,0),3.7,ink,.88*k);
        line(shift(p,0,-5*s),shift(p,0,5*s),3.7,ink,.88*k)
      }
      line(shift(p,-4*s,0),shift(p,4*s,0),1.6,ivory,k);
      line(shift(p,0,-4*s),shift(p,0,4*s),1.6,ivory,k);
    }
    // A soft ink shadow under type keeps the panel-free legends legible
    // across bright brass. Both destinations share exactly the same hand.
    function legend(text:string,p:P,k:number,selected:number,edge=false){
      const size=small?13:Math.max(edge?13:18,Math.round((edge?15:21)*s));
      ctx.font=(small||edge?'700 '+size+'px Manrope':'600 '+size+'px "Cormorant Garamond"');
      ctx.textAlign='center';ctx.textBaseline='middle';
      const w=Math.min(r.width-12,ctx.measureText(text).width);
      const x=limit(p.x,r.x+w/2+6,r.x+r.width-w/2-6);
      const y=limit(p.y,r.y+size*.7,r.y+r.height-size*.7);
      ctx.save();ctx.translate(x,y);ctx.scale(w*.89,size*1.48);
      const wash=ctx.createRadialGradient(0,0,0,0,0,1);
      wash.addColorStop(0,'#140c0af7');wash.addColorStop(.45,'#140c0ab8');wash.addColorStop(1,'#140c0a00');
      ctx.globalAlpha=alpha*k;ctx.fillStyle=wash;ctx.fillRect(-1,-1,2,2);ctx.restore();
      ctx.globalAlpha=alpha*k;ctx.fillStyle=ivory;
      ctx.shadowBlur=4;ctx.fillText(text,x,y,w+.2);ctx.shadowBlur=0;
      if(selected){
        ctx.globalAlpha=alpha*selected;ctx.fillStyle=gold;ctx.fillText(text,x,y,w+.2);
      }
      return {x,y:y+size*.75,w};
    }
    function label(text:string,target:P,k:number,selected:number,offset:number){
      if(tiny)return;
      const p=legend(text,shift(target,-offset,-(small?32:49*s)),k,selected);
      const elbow=shift(p,p.w*.5+4,0);
      rule(shift(p,-p.w*.5-2,0),elbow,1+selected*.8,k);
      rule(elbow,target,1+selected*.8,k);
    }

    if(a.on&&b.on){
      const middle=mix(a,b,.46);
      // A cool, raking reflection, tangent to the beam. Keep the wash
      // strictly on the upper side of its projected arris.
      const span=Math.hypot(b.x-a.x,b.y-a.y);
      if(span>1){
        ctx.save();
        ctx.translate(b.x,b.y);ctx.rotate(Math.atan2(b.y-a.y,b.x-a.x));
        ctx.scale(span,span*(.46+.47*drop(i)));
        const sheen=ctx.createRadialGradient(-.64,0,0,-.64,0,.68);
        sheen.addColorStop(0,'#cadbef');sheen.addColorStop(.52,'#adc7e2a0');sheen.addColorStop(1,'#789bbc00');
        ctx.globalAlpha=alpha*(.34*weightA+.15*mark);
        ctx.fillStyle=sheen;ctx.fillRect(-1.32,-.68,1.32,.68);ctx.restore();
      }
      rule(a,b,Math.max(1.2,1.25*s)+.8*mark,weightA);
      if(!tiny)legend(ru?'Занавес':'Fire curtain',shift(middle,0,small?-19:-26*s),weightA,mark,true);
      if(mark&&c.on){
        const lead=shift(c,0,-10*s);
        ctx.setLineDash([2*s,5*s]);rule(b,lead,1.4*s,.82*mark);ctx.setLineDash([]);
        if(gleam)glint(travel<.27?mix(a,b,travel/.27):mix(b,lead,(travel-.27)/.73),gleam);
      }
    }
    if(c.on&&e.on&&d.on){
      label(ru?(small?'Мел':'Меловая черта'):(small?'Chalk':'Chalk line'),c,weightA,mark,small?68:123*s);
      light(c,26*s,17*s,(small?.42:1)*(.50*weightA+.39*mark));
      rule(shift(c,0,-6*s),shift(c,0,6*s),2,weightA);
      // Gold leader at the contract point. White pigment only on the
      // exposed inner face, independent of the player's chosen fit.
      rule(c,e,1.4,weightA);
      rule(e,d,Math.max(2.6,3.4*s),weightA);
      line(e,d,Math.max(1.8,2.5*s),ivory,weightA);
      if(mark){
        light(mix(e,d,.5),15*s,7*s,(small?.32:.72)*mark);
        line(shift(e,1,2),shift(d,-1,2),1.1,ivory,.82*mark);
      }
    }
    if(l.on&&m.on&&n.on&&v.on){
      if(inside.on)light(inside,(n.x-l.x)*.65,(n.x-l.x)*.44,.06*weightB+.38*box);
      label(ru?(small?'Ложа':'Первая ложа'):(small?'Box':'First box'),v,weightB,box,small?66:(v.x-c.x)*(ru ? .63 : .60));
      rule(l,n,1.55*s+1.5*box,weightB);
      if(box)light(m,(n.x-l.x)*.56,9*s,.58*box);
      if(small)line(v,m,3.8,ink,weightB*.83);
      line(v,m,1.35,gold,weightB*.82);
      glint(v,weightB*(1-.65*box*gleam));
      if(box&&gleam)glint(travel<.7?mix(n,m,travel/.7):mix(m,v,(travel-.7)/.3),gleam);
    }
  }finally{ctx.restore()}
}
