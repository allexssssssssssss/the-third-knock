/** Third receipt generation. Missing keys mean the original condition in
 * the experiment. Do not map old choices of seats or cloth to new work. */
export const protections=['store','water','attic'] as const;
export type Protection=typeof protections[number];
export type Measures={
 period?:'1873';
 store?:'depot';water?:'pump';attic?:'partition';
};
export const measureCost:Readonly<Record<Protection,number>>=Object.freeze({store:8,water:12,attic:15});
export const selected:Required<Omit<Measures,'period'>>=Object.freeze({store:'depot',water:'pump',attic:'partition'});
export function nightOf(i:Readonly<Measures>){
 return i.period==='1873'||protections.some(k=>i[k]!==undefined)
}
export function equipment(i:Readonly<Measures>):Measures{
 if(!nightOf(i))return {};
 const v:Measures={period:'1873'};
 for(const k of protections){
  if(i[k]===undefined)continue;
  if(i[k]!==selected[k])throw new Error('Unknown measure '+k);
  Object.assign(v,{[k]:i[k]})
 }
 return v
}
export function protectionCost(i:Readonly<Measures>){
 return protections.reduce((sum,k)=>sum+(i[k]===selected[k]?measureCost[k]:0),0)
}
export function nightCode(i:Readonly<Measures>){
 const a=equipment(i);
 return a.period?protections.map(k=>a[k]?'1':'0').join(''):''
}
export function parseEquipment(code:string):Measures|null{
 if(!/^[01]{3}$/.test(code))return null;
 const a:Measures={period:'1873'};
 protections.forEach((k,n)=>{if(code[n]==='1')Object.assign(a,{[k]:selected[k]})});
 return a
}
