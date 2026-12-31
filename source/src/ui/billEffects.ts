import type {Run,Zone} from '../contracts';
import {effectKeys,knownEffects,measureEffect,type Effect} from '../app/billEffects';
import type {Game} from '../app/session';
import {l,btn,icon} from './print';

function rollback(r:Run,e:Effect){
 const sign=e.coins>0?'+':'−';
 const price=e.coins?' <small>'+sign+Math.abs(e.coins)+'</small>':'';
 return ({
  work:r.input.work==='hire'?l('Без второго мастера','Without the second carpenter'):l('Без отсрочки','Without the delay'),
  fabric:l('Без обработки полотна','Without cloth treatment'),
  care:l('Вернуть осмотр','Switch to inspection'),
  store:l('Без отдельного склада','Without a separate store'),
  water:l('Без насоса и бака','Without the pump and tank'),
  attic:l('Без стены на чердаке','Without the loft fire wall')
 })[e.key]+price
}
const zones=(list:Zone[])=>list.map(z=>({stage:l('сцена','stage'),hall:l('зал','hall'),roof:l('крыша','roof')})[z]).join(' + ');
export function effectText(e:Effect){
 if(e.lost.length)return l(e.lost.length===1?(e.lost[0]==='hall'?'Потерян ':'Потеряна '):'Потеряны ','Lost · ')+zones(e.lost);
 if(e.restored.length)return l('Можно восстановить · ','Can restore · ')+zones(e.restored);
 if(e.returnChange)return e.removed.saved?l('Труппа вернётся','Company returns'):l('Труппа не вернётся','No return');
 if(e.altered.length){
  const z=e.altered[0];
  return (e.removed.damage[z]==='intact'?l('Без повреждений · ','Intact · '):l('Нужен ремонт · ','Repair · '))+zones([z])
 }
 return l('Те же повреждения','Same damage states')
}
function readings(run:Run){
 const cache=knownEffects(run),keys=effectKeys(run);
 if(!keys.length)return '';
 const records=keys.map(k=>cache.get(k)).filter((v):v is Effect=>!!v);
 if(keys.length!==records.length)return '<p class="weigh">'+l('Проверяем каждую работу по отдельности…','Checking one change at a time…')+'</p>';
 // The three rows above are final physical states. An identical state need not
 // imply identical smoke or timing. Preserve access to the full proof below.
 const changed=records.filter(e=>e.altered.length||e.returnChange);
 const rows=changed.length?changed:records.length===1?records:[];
 if(!rows.length)return '<p class="weigh">'+l('По одной вернули исходные решения. Итог для трёх частей здания не изменился.','Reversing one choice at a time left all three final states unchanged.')+'</p>';
 return '<div class="weigh">'+l('Если отменить одну работу','Undo one change at a time')+'</div>'+
 rows.map(e=>btn('proof:'+e.key,'<span>'+rollback(run,e)+'</span><b>'+effectText(e)+icon('arr')+'</b>','item-effect')).join('')
}
export function costLinks(g:Game){
 const r=g.pair.choice;
 if(!effectKeys(r).length)return '';
 return '<div class="bill-effects" aria-live="polite">'+readings(r)+'</div>'
}
/** Only unusual receipts need a live comparison. Keep at most one on a
 * frame, scoped to this dialog and Run. Cache the endpoints, never a Run. */
export function mountCostLinks(dialog:HTMLElement,g:Game){
 const el=dialog.querySelector<HTMLElement>('.bill-effects');
 if(!el)return;
 const r=g.pair.choice,cache=knownEffects(r);
 const keys=effectKeys(r).filter(k=>!cache.has(k));
 if(!keys.length)return;
 let id:number|undefined;
 const step=()=>{
  if(!el.isConnected||g.overlay!=='finish'||g.pair.choice!==r)return;
  measureEffect(r,keys.shift()!);
  if(keys.length)id=requestAnimationFrame(step);
  else{el.innerHTML=readings(r);id=undefined}
 };
 id=requestAnimationFrame(step);
 return ()=>{if(id!==undefined)cancelAnimationFrame(id)}
}
