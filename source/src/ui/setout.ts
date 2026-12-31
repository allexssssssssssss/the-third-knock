import {SITE} from '../contracts';
import {timberCutMask} from '../director/camera';
import {clearHand} from './handMask';
import {rows,ordinate,portals,threshold} from '../finish/survey';
import type {Stage} from '../director/stage';
import {ease,lerp,pulse} from '../director/math';
import {lastStroke,paperPoint,railPoint,unfold} from '../director/setout';
import {HALL_PLAN as hall,sampleHorseshoeArc} from '../theatre/geometry';

type P={x:number;y:number};
const chalk='#fff4d2',ocher='#f9c476',vermilion='#ff9774',faint='#ecc694';
const tiers=[[4.05,0],[7.15,.18],[10.25,.36],[13.30,.52]] as const;
const curve=(offset:number)=>sampleHorseshoeArc(offset,{arcSteps:36,flankSteps:6});
const first=curve(0),back=curve(2.13),outer=curve(2.40);
const courses=tiers.map(([,offset])=>curve(offset));
const traced=Array.from({length:65},(_,i)=>railPoint(i/64));

/** A new carpenter's working drawing, derived from the built horseshoe.
 * A wash follows the linework only. The real cut, hand and sightline are
 * left open. The floor plan itself becomes the line of the balcony. */
export function drawSettingOut(stage:Stage,c:CanvasRenderingContext2D,w:number,h:number,t:number){
 const a=unfold(t),pen=lastStroke(t),aspect=w/h,scale=Math.max(.78,Math.min(1.42,h/745,w/650));
 const k=Math.min(h*.0243,w*.0339),opacity=ease(27.93,28,t)*(1-ease(31.91,32.45,t));
 if(!opacity)return;
 const onPaper=(x:number,z:number)=>{
  const p=paperPoint(x,z,aspect);return {x:w*p.x,y:h*p.y}
 };
 const project=(x:number,y:number,z:number)=>{
  const p=stage.lens.project([x,y,z]);return {x:p.x*w,y:p.y*h}
 };
 const point=(x:number,z:number,y:number=SITE.notch[1])=>{
  if(!a)return onPaper(x,z);
  if(a===1)return project(x,y,z);
  const u=onPaper(x,z),v=project(x,y,z);
  return {x:lerp(u.x,v.x,a),y:lerp(u.y,v.y,a)}
 };
 const draw=(pts:P[],start=true)=>{
  for(let i=0;i<pts.length;i++){
   const p=pts[i];if(i===0&&start)c.moveTo(p.x,p.y);else c.lineTo(p.x,p.y)
  }
 };
 const ink=(color:string,width:number,alpha:number,shade=false)=>{
  if(alpha<=0)return;
  if(shade){
   c.lineWidth=width*scale+1.9;c.globalAlpha=opacity*alpha*.64;c.strokeStyle='#1b0c05';c.stroke()
  }
  c.lineWidth=width*scale;c.globalAlpha=opacity*alpha;c.strokeStyle=color;c.stroke()
 };
 const circle=(p:P,r:number)=>{
  c.moveTo(p.x+r,p.y);c.arc(p.x,p.y,r,0,Math.PI*2)
 };
 c.save();c.lineJoin='round';c.lineCap='round';
 if(a<1){
  const center=onPaper(0,9.38);
  const field=c.createRadialGradient(center.x,center.y,3*k,center.x,center.y,15.2*k);
  field.addColorStop(0,'rgba(22,17,15,.53)');field.addColorStop(.68,'rgba(20,15,12,.44)');
  field.addColorStop(1,'rgba(20,15,12,0)');
  // The same wash occupies more of a narrow viewport. Bound its total coverage.
  const wash=Math.max(0,Math.min(.70,.000238*w*h/(k*k)-.18));
  c.globalAlpha=opacity*(1-a)*wash*(.54+.46*ease(320,390,w));c.fillStyle=field;c.fillRect(center.x-16*k,center.y-16*k,32*k,32*k);
  const shadow=1-ease(29.76,30.23,t),width=SITE.portalWidth/2;
  const line=(...p:[number,number][])=>draw(p.map(([x,z])=>onPaper(x,z)));
  // Centre lines, dividers and compass arcs. The rosette is the centre
  // of the rear curve, just as on the actual set.
  c.beginPath();line([0,-3.42],[0,21.98]);line([-11.85,hall.centerZ],[11.85,hall.centerZ]);
  c.setLineDash([6*scale,3*scale,1*scale,3*scale]);ink(faint,1,.65*shadow);c.setLineDash([]);
  const o=onPaper(0,hall.centerZ);
  c.beginPath();circle(o,k*.48);circle(o,k*.75);
  for(let i=0;i<12;i++){
   const theta=i*Math.PI/6;
   draw([.3,.96].map(r=>onPaper(r*Math.sin(theta),hall.centerZ+r*Math.cos(theta))))
  }
  ink(ocher,.94,.85*shadow);
  c.beginPath();
  // Orchestra, the apron and the rake of the long bench rows. Keep
  // the working sketch distinct from a measured seating inventory.
  line([-5.8,1.14],[5.8,1.14],[5.8,3.8],[-5.8,3.8],[-5.8,1.14]);
  for(let i=0;i<12;i++)line([i-5.5,1.85],[i-5.5,3.18]);
  // Use the bands of the same traced plan as the finished auditorium.
  // The pit spans the centre. Only the wings break either side of the pit.
  for(const row of rows)for(const side of [-1,1]){
   const rank=Array.from({length:9},(_,j)=>{
    const x=side*lerp(row.start,row.end,j/8);
    return onPaper(x,ordinate(row,x))
   });
   draw(rank)
  }
  ink(faint,1.12,.72*shadow,true);
  c.beginPath();
  for(const s of [-1,1]){
   const u=s*width;
   line([u,0],[u+s*3.24,0],[u+s*3.24,3.6],[u+s*.92,3.6],[u,.68],[u,0]);
   line([s*7,.70],[s*9.15,.70],[s*9.15,3.26],[s*7.84,3.26],[s*7,.70]);
   line([s*8.46,-3.4],[s*8.46,-.08]);line([s*8.84,-3.4],[s*8.84,-.08]);
   for(let j=0;j<3;j++)line([s*6.37,-.69-j*1.14],[s*9.94,-.69-j*1.14]);
   const p=onPaper(s*10.54,5.63);
   circle(p,.99*k);circle(p,.18*k);
   for(let j=0;j<14;j++){
    const u=j*Math.PI/7;
    draw([.18,.99].map(r=>onPaper(s*(10.54+r*Math.cos(u)),5.63+r*Math.sin(u))))
   }
  }
  line([-width,0],[width,0]);
  ink(ocher,1.3,.96*shadow,true);
  c.beginPath();
  for(const r of [back,outer])draw(r.map(p=>onPaper(p.x,p.z)));
  for(let i=0;i<first.length;i+=2){
   const p=first[i],q=back[i];line([p.x,p.z],[q.x,q.z])
  }
  ink(chalk,1,.91*shadow,true);
  // Treads of the five approaches connect the door axes to the ring.
  c.beginPath();
  for(const p of portals)for(let j=0;j<5;j++){
   const to=(u:number,v:number)=>{const a=threshold(p,u,v);return onPaper(a.x,a.z)};
   draw([to(-p.w*.46,.74+j*.28),to(p.w*.46,.74+j*.28)])
  }
  ink(ocher,1.35,.96*shadow,true);
  c.beginPath();
  for(let i=0;i<back.length-1;i++){
   const p=back[i],q=outer[i+1];
   const r=back[i+1];line([p.x,p.z],[lerp(p.x,q.x,.45),lerp(p.z,q.z,.45)]);
   line([lerp(p.x,r.x,.5),lerp(p.z,r.z,.5)],[q.x,q.z])
  }
  for(const s of [-1,1])for(let i=0;i<9;i++)line([s*(6.35+i*.33),.03],[s*(6.78+i*.33),.66]);
  ink(ocher,.86,.75*shadow)
 }
 // Only the first rail crosses the cut. The higher courses rise in the same
 // perspective as the 3D balconies. Their near returns stay behind the eye.
 if(a>0){
  const level=pulse(29.95,30.52,31.87,32.4,t),half=SITE.portalWidth/2;
  const frame=(x:number,y:number)=>project(x,y,0);
  c.beginPath();draw([frame(-half,0),frame(-half,SITE.portalHeight),frame(half,SITE.portalHeight),frame(half,0)]);
  ink(chalk,2.1,level*.96,true);
  c.beginPath();
  for(const side of [-1,1]){
   const x=side*half;
   draw([frame(x+.25*side,0),frame(x+.25*side,SITE.portalHeight+.25),frame(0,SITE.portalHeight+.25)]);
   draw([frame(x,.55),point(side*hall.baseHalfWidth,hall.flankStartZ)]);
   draw([frame(x,SITE.portalHeight),point(side*(hall.baseHalfWidth+.52),hall.flankStartZ,13.3)])
  }
  c.setLineDash([6*scale,3*scale]);ink(faint,1.14,.86*level);c.setLineDash([]);
  for(let i=0;i<tiers.length;i++){
   const [height]=tiers[i],course=courses[i];
   const alpha=pulse(30.06+.21*i,30.49+.21*i,31.19+.28*i,31.92+.19*i,t);
   if(alpha<=0)continue;
   c.beginPath();
   for(const side of [-1,1]){
    const list=course.slice(0,7);
    if(i>0)draw(list.map(p=>project(side*p.x,height,p.z)));
    draw(list.map(p=>project(side*p.x,height-.94,p.z)));
    for(let j=0;j<list.length;j+=2){
     const p=list[j];
     draw([project(side*p.x,height,p.z),project(side*p.x,height-.94,p.z)])
    }
   }
   ink(i>1?chalk:ocher,1.7,.91*alpha,true)
  }
 }
 c.beginPath();draw(first.map(p=>point(p.x,p.z)));
 ink(chalk,1.8,.78*(1-ease(30.82,31.78,t)),true);
 const end=point(SITE.notch[0],SITE.notch[2]);
 const focus=1-ease(31.44,32.32,t);
 c.beginPath();
 draw([point(hall.baseHalfWidth,hall.heroZStart),point(hall.baseHalfWidth,hall.heroZEnd)]);
 ink(vermilion,3,focus,true);
 const stop=railPoint(pen),head=point(stop.x,stop.z);
 if(pen>0){
  c.beginPath();
  draw([...traced.slice(0,Math.floor(pen*64)+1).map(p=>point(p.x,p.z)),head]);
  ink('#fff9dc',2.55,1-ease(30.52,31.66,t),true)
 }
 c.beginPath();circle(end,6*scale);circle(end,2.1*scale);
 ink(chalk,1.35,focus,true);
 if(a<1){
  c.beginPath();circle(head,9.5*scale);
  ink(chalk,1.4,1-a,true)
 }
 c.restore();
 clearHand(c,w,h,stage.lens.camera,stage.cast.hands[0].root,1-timberCutMask(t))
}
