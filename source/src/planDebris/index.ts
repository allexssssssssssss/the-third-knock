import type {Run} from '../contracts';
import type {WalkRoom} from '../app/walk';
import {blockedContours} from './contour';

type Projection=(x:number,z:number)=>[number,number];

/** Draw in CSS pixels on the caller's paper and current DPR transform.
 * Only use for the final inspection. The projection preserves +X right,
 * +Z down. Path2D leaves the caller's current path untouched. */
export function drawBlockedInk(ctx:CanvasRenderingContext2D,room:WalkRoom,run:Run,
 project:Projection,unit:number):boolean{
 if(!(unit>0)||!Number.isFinite(unit))return false;
 const rings=blockedContours(room,run);
 if(!rings.length)return false;
 const outline=new Path2D();
 let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
 for(const ring of rings){
  for(let i=0;i<ring.length;i++){
   const [x,y]=project(ring[i].x,ring[i].z);
   if(i===0)outline.moveTo(x,y);else outline.lineTo(x,y);
   left=Math.min(left,x);right=Math.max(right,x);
   top=Math.min(top,y);bottom=Math.max(bottom,y)
  }
  outline.closePath()
 }

 // One pitch for all islands, aligned to the plan origin. The hatch is
 // measured normal to the stroke so that narrow cutouts remain legible.
 const hatch=new Path2D(),slope=1.18;
 const pitch=Math.max(3.55,Math.min(7.5,unit*.195))*Math.hypot(1,slope);
 const [x0,y0]=project(0,0);
 const phase=x0*slope+y0;
 const first=Math.floor((left*slope+top-phase)/pitch);
 const last=Math.ceil((right*slope+bottom-phase)/pitch);
 for(let i=first;i<=last;i++){
  const c=phase+i*pitch;
  hatch.moveTo(left-1,c-(left-1)*slope);
  hatch.lineTo(right+1,c-(right+1)*slope)
 }

 ctx.save();
 try{
  // Clip even the contour itself. The full ink width lies on the
  // obstructed side, including around islands of clear floor.
  ctx.clip(outline,'evenodd');
  ctx.lineJoin='round';ctx.lineCap='butt';ctx.setLineDash([]);
  ctx.shadowColor='transparent';
  ctx.fillStyle='rgba(153,64,25,0.12)';
  ctx.fillRect(left,top,right-left,bottom-top);
  ctx.strokeStyle='rgba(143,56,22,0.85)';
  ctx.lineWidth=Math.max(.76,Math.min(1.12,unit*.044));
  ctx.stroke(hatch);
  ctx.strokeStyle='#7d3219';
  ctx.lineWidth=Math.max(1.46,Math.min(2.42,unit*.095));
  ctx.stroke(outline)
 }finally{
  ctx.restore()
 }
 return true
}
