import type {Protection} from '../contracts';

type Pin='joint'|Protection;
// Four little sections at the same scale on the workbench. Keep the
// contours heavier than the hatching, even when the legend shrinks.
const cuts:Record<Pin,[string,string]>={
 joint:[
 'M5 6H39V10H5ZM7 10V36M37 10V36M11 10V28H33V10M10 28H34V31H10ZM4 37H40M19 11V16M25 11V16M22 14V24M18.5 20.5L22 24L25.5 20.5',
 'M8 8H36M13 13V25M16 13V25M28 13V25M31 13V25M3 34H9M13 34H18M21 34H26M29 34H35M38 34H41'
 ],
 attic:[
 'M2 23L18 10M26 10L42 23M4 26L18 15M26 15L40 26M7 24V35H37V24M18 35V6H26V35M16 6H28M16 9H28M7 33L17 23M37 33L27 23M4 38H40',
 'M19 14H25M19 19H25M19 24H25M19 29H25M22 9V14M22 19V24M22 29V35M7 28H12M32 28H37'
 ],
 store:[
 'M7 9L25 5V29L7 33ZM11 12L21 10V24L11 26ZM11 22L15 17L21 21M25 11L30 10V31L26 32M30 15L35 14V33L8 38M4 32L8 38M35 33L40 36M4 39H40',
 'M18 14L18.6 14M9 29L22 26M27 14V28M32.5 18V30M19 33L19.5 34M14 34L14.5 35M24 32L24.5 33'
 ],
 water:[
 'M5 19H21L19 34H7ZM6 24H20M7 30H19M11 19V14H24V19M24 16H31V32H24ZM22 32H33V35H22ZM27.5 16V9M18 13L38 5M31 20H36Q40 20 40 24V26H37V24H31M4 38H40',
 'M10 26V28M13 26V28M16 26V28M27 19V29M38.5 29Q35 34 38.5 34Q42 34 38.5 29M26 6L17 10'
 ]
};
export function cut(k:Pin){
 const [edge,hatch]=cuts[k];
 return '<svg class="pin-cut" viewBox="0 0 44 44" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path stroke-width="1.85" d="'+edge+'"/><path stroke-width="1.16" opacity=".8" d="'+hatch+'"/></svg>'
}
export function tender(cost:number,caption:string,on:boolean){
 return '<em class="pin-price" title="'+caption+'"><span class="pin-coin" aria-hidden="true"></span>'+cost+'<span class="pin-unit">'+(on?' ✓':'')+'</span></em>'
}
