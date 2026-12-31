import type {Walk} from '../app/walk';
import {LAST_TICK} from '../contracts';
import {galleryAt} from '../sim/galleries';
import {going,half} from '../staircase/route';
import type {Surface} from '../walkFoley';

/** Match the game material actually under the foot. Passage rubble follows
 * the same adjacent room as the rendered debris, never a new fire sensor. */
export function underfoot(w:Walk):Surface{
 const run=w.tour&&!w.tour.before?w.tour.run:undefined;
 const c=w.crossing;
 if(c){
  const hall=c.gate.hall;
  if(hall==='service')return 'stone';
  if(run?.at(LAST_TICK).zones[hall==='artists'?'stage':'hall'].damage==='lost')return 'plaster';
  if(hall==='pit'&&Math.abs(c.x)<.676)return 'carpet';
  return hall==='landing'?'boards':'stone'
 }
 switch(w.room){
  case 'forecourt':case 'staircase':return 'stone';
  case 'library':return Math.abs(w.x-.35)<1.43&&Math.abs(w.z+.35)<1.09?'carpet':'boards';
  case 'box':return 'carpet';
  case 'house':case 'backstage':
   return run?.at(LAST_TICK).zones[w.room==='house'?'hall':'stage'].damage==='lost'?'plaster':'boards';
  default:
   if(run&&galleryAt(run,w.room,LAST_TICK).collapse>.48)return 'plaster';
   return w.room==='vestibule'?'stone':'boards'
 }
}

type Contact={x:number;z:number};
export type Strike={surface:Surface;variation:number};
const point=(w:Walk)=>w.crossing??w;

/** Sample only the distance covered *inside* one world step. Going through
 * a portal or moving a survey pin can never count as a foot landing.
 * Holds no reference to a walk once the frame is over. */
export class Stride{
 private x=0;private z=0;
 private origin?:Contact;
 private room?:Walk['room'];
 private variation=0;
 private progress=0;
 private rest=0;
 reset(){
  this.progress=this.rest=this.variation=0;this.room=this.origin=undefined
 }
 begin(w:Walk){
  if(w.watch||w.tour?.replay||w.tour?.plumb){this.reset();return}
  const pos=point(w);
  this.x=pos.x;this.z=pos.z;
  this.room=w.room;this.origin=pos
 }
 end(w:Walk,dt:number):Strike|undefined{
  const from=this.origin,p=point(w);
  this.origin=undefined;
  if(!from||p!==from||this.room!==w.room||!(dt>0)||w.watch||w.tour?.replay||w.tour?.plumb){
   this.progress=this.rest=0;return
  }
  const dx=p.x-this.x,dz=p.z-this.z,distance=Math.hypot(dx,dz);
  if(!Number.isFinite(distance)||distance>.49){this.progress=this.rest=0;return}
  const speed=distance/Math.min(dt,.17);
  if(speed<.08){
   this.rest+=dt;
   if(this.rest>.24)this.progress=0;
   return
  }
  this.rest=0;
  // Establish weight within the first half stride. On the flights we use
  // each physical nosing. A lateral shuffle still has its ordinary length.
  const flat=.72+.14*Math.max(0,speed-1.7);
  const flight=!w.crossing&&w.room==='staircase'&&Math.abs(p.z)<half;
  if(!this.progress)this.progress=.52;
  this.progress+=flight?Math.hypot(dx/flat,dz/going):distance/flat;
  if(this.progress<1)return;
  this.progress-=1;
  return {surface:underfoot(w),variation:this.variation++&3}
 }
}
