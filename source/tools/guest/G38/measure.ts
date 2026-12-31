import {footfall,type Surface} from '../../../src/walkFoley/index.ts';
export const surfaces:Surface[]=['boards','stone','carpet','plaster'];
export function measure(surface:Surface,variation:number){
 const a=footfall(surface,variation);
 let peak=0,sum=0,energy=0,change=0,peakAt=0;
 for(let i=0;i<a.length;i++){
  if(Math.abs(a[i])>peak){peak=Math.abs(a[i]);peakAt=i}
  sum+=a[i];energy+=a[i]*a[i];
  if(i)change+=(a[i]-a[i-1])**2
 }
 function rms(from:number,to:number,high=false){
  let e=0;
  for(let i=48*from;i<48*to;i++)e+=(a[i]-(high?(a[i-1]??0):0))**2;
  return Math.sqrt(e/((to-from)*48))
 }
 let echo=0;
 for(let lag=24*48;lag<31*48;lag++){
  let cross=0,tail=0;
  for(let i=1;i<16*48;i++){
   const raw=a[i]-a[i-1],delayed=a[i+lag]-a[i+lag-1];
   cross+=raw*delayed;tail+=delayed*delayed
  }
  echo=Math.max(echo,cross/Math.sqrt(tail))
 }
 const lengthMs=a.length/48;
 return {surface,variation,lengthMs,peak,dc:sum/a.length,rms:Math.sqrt(energy/a.length),
  onsetMs:a.findIndex(x=>Math.abs(x)>.01)/48,peakMs:peakAt/48,
  attack:rms(0,16),roll:rms(72,148),tail:rms(lengthMs-15,lengthMs),
  brightness:Math.sqrt(change/energy),grit:rms(50,225,true),
  reflection:echo/(rms(0,16,true)*Math.sqrt(16*48))}
}
