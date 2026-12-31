export function clamp(x:number,lo=0,hi=1){return Math.min(hi,Math.max(lo,x))}
export function ease(a:number,b:number,x:number){const f=clamp((x-a)/(b-a));return f*f*(3-2*f)}
export function lerp(a:number,b:number,w:number){return a+(b-a)*w}
export function ramp(a:number,b:number,x:number){return clamp((x-a)/(b-a))}
export function pulse(a:number,b:number,c:number,d:number,t:number){return ease(a,b,t)*(1-ease(c,d,t))}
export function seeded(seed:number){
  let x=seed|0;
  return ()=>{x=Math.imul(x,1664525)+1013904223|0;return (x>>>0)/4294967296};
}
export const clockString=(s:number)=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
