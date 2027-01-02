// Short cuts from the game's original mono recordings. Leave the paper
// audible before the first cut and keep the ruined passage free of voices.
// The floor, clock and hit in the main story still own their original cues.
export type Fragment={
 key:'seats'|'leaf'|'page'|'rush'|'creak'|'wind'|'crystal'|'crash';
 offset:number;length:number;gain:number;fade:number;
};
export const handle:Fragment={key:'creak',offset:.008,length:.94,gain:.46,fade:.13};
export const audition:Fragment={key:'page',offset:.20,length:.54,gain:.22,fade:.13};
export const across:readonly (Fragment&{at:number})[]=[
 {at:0,key:'seats',offset:1.11,length:2.03,gain:.36,fade:.28},
 {at:.36,key:'leaf',offset:.15,length:1.13,gain:.23,fade:.18},
 {at:1.76,key:'rush',offset:2.41,length:.94,gain:.44,fade:.21},
 {at:2.66,key:'creak',offset:.04,length:.73,gain:.28,fade:.13},
 {at:2.9,key:'rush',offset:4.9,length:1.56,gain:.46,fade:.28},
 {at:4.21,key:'seats',offset:4.12,length:1.43,gain:.37,fade:.17},
 {at:5.36,key:'wind',offset:1.38,length:1.24,gain:.51,fade:.29},
 {at:6.30,key:'leaf',offset:.84,length:1.2,gain:.31,fade:.24},
 {at:8.35,key:'seats',offset:.87,length:4.93,gain:.38,fade:.62},
 {at:13.32,key:'rush',offset:2.21,length:1.34,gain:.48,fade:.24},
 {at:14.38,key:'seats',offset:1.06,length:2.68,gain:.51,fade:.33},
 {at:16.76,key:'rush',offset:4.54,length:1.34,gain:.53,fade:.25},
 {at:17.82,key:'seats',offset:.36,length:2.44,gain:.34,fade:.36},
 {at:18.41,key:'crystal',offset:.03,length:3.34,gain:.48,fade:.73},
 {at:20.24,key:'rush',offset:.77,length:8.59,gain:.43,fade:1.78}
];
// The hinge is triggered by hand. A seek, a reversal or a jump past
// the end of a sound must never replay a succession of missed cues.
export function crossing(from:number,to:number,play:(cut:Fragment)=>void){
 if(!(to>from))return;
 for(const item of across){
  if(from>item.at||to<=item.at)continue;
  const late=Math.max(0,to-item.at-.075);
  if(late>=item.length-.015)continue;
  play(late?{...item,offset:item.offset+late,length:item.length-late}:item)
 }
}
