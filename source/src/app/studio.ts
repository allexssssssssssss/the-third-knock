import {selected,protections,type Inputs} from '../contracts';
import {stations,type Game,type Station} from './session';

/** The same commands are used by mouse, keyboard, recorded demo and QA.
 * Only a real edit invalidates the prediction. Old trial codes are read-only records.
 * Every revised estimate uses the current measures and receipt format. */
function valid<T extends string>(v:string,items:readonly T[]):v is T{return items.some(k=>k===v)}
export const isStation=(value:string):value is Station=>valid(value,stations);
export function change(i:Readonly<Inputs>,a:string,b:string):Inputs|null{
 const {seating,aisles,drape,legacyRoof,...original}=i;
 original.period='1873';
 if(valid(a,protections)){
  if(b==='keep')delete original[a];
  else if(b===selected[a])Object.assign(original,{[a]:b});
  else return null;
  return original
 }
 switch(a){
  case 'work':if(!valid(b,['accept','hire','delay'] as const))return null;original.work=b;break;
  case 'care':if(!valid(b,['inspect','repair','neglect'] as const))return null;original.care=b;break;
  case 'fabric':if(!valid(b,['treated','ordinary'] as const))return null;original.fabric=b;break;
  case 'fit':if(!valid(b,['0','1','2']))return null;original.initialFit=[.5,2/3,1][Number(b)];break;
  default:return null
 }
 return original
}
export function applyDecision(g:Game,a:string,b:string){
 if(!g.unlocked||g.mode!=='ledger'||g.overlay)return false;
 const p=g.pair,c=change(p.input,a,b);
 if(!c)return false;
 const keys=['work','care','fabric','store','water','attic','initialFit'] as const;
 if(!keys.some(k=>c[k]!==p.input[k]))return false;
 p.input=c;p.guess=null;return true
}
