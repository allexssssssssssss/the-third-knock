import {high,low} from './glassCurve.generated';

const word=(s:string,k:number)=>s.charCodeAt(k)|(s.charCodeAt(k+1)<<8);
const signed=(s:string,k:number)=>(word(s,k)<<16)>>16;
const tangent=(a:number,b:number)=>a*b<=0?0:2*a*b/(a+b);

/** Evaluate a packed row. Times are 1/256 of hall, ordinates signed
 * quarter-millimetres from whole. Neighbouring secants of opposite signs
 * share a zero tangent, so a change of support cannot overshoot either key. */
export function readLevel(s:string,start:number,end:number,x:number,whole:number,broken:number){
 let left=start,right=end;
 while(left<right){
  const k=left+3*Math.floor((right-left)/6);
  if(s.charCodeAt(k)<=x)left=k+3;else right=k
 }
 const i=left-3,j=left;
 const a=i<start?0:s.charCodeAt(i),b=j>=end?256:s.charCodeAt(j);
 const y=i<start?whole:whole+signed(s,i+1)/4000,z=j>=end?broken:whole+signed(s,j+1)/4000;
 if(y===z)return y;
 const width=b-a,u=(x-a)/width,v=1-u,d=(z-y)/width;
 let m=0,n=0;
 if(i>=start){
  const t=i===start?0:s.charCodeAt(i-3);
  const p=i===start?whole:whole+signed(s,i-2)/4000;
  m=tangent((y-p)/(a-t),d)
 }
 if(j<end){
  const t=j+3===end?256:s.charCodeAt(j+3);
  const p=j+3===end?broken:whole+signed(s,j+4)/4000;
  n=tangent(d,(p-z)/(t-b))
 }
 return y+u*u*(3-2*u)*(z-y)+width*u*v*(m*v-n*u)
}

/** The live geometry owns both endpoint contacts. Ignore the table for
 * other layouts and unknown support IDs, including unadorned test rooms. */
export function glassLevel(total:number,index:number,hall:number,whole:number,broken:number):number{
 if(!Number.isFinite(whole))return Number.isFinite(broken)?broken:0;
 if(!Number.isFinite(broken)||!(hall>0))return whole;
 if(hall>=1)return broken;
 const s=total===279?high:total===133?low:'';
 const fallback=whole*(1-hall)+broken*hall;
 if(!s||!Number.isInteger(index)||index<0||index>=total)return fallback;
 const start=word(s,index*2),end=word(s,index*2+2);
 if(start===end||signed(s,start)!==Math.round(whole*4000)||signed(s,start+2)!==Math.round(broken*4000))
  return fallback;
 return readLevel(s,start+4,end,hall*256,whole,broken)
}
