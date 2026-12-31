import {explainDecisions,robustness,type DecisionKey} from '../engineering/lab';
import {drawMatrix,matrixReadout} from '../engineering/matrix';
import {instrument} from '../engineering/instrument';
import {LAST_TICK} from '../contracts';
import {seconds} from '../app/experiment';
import type {Game} from '../app/session';
import {btn,cap,icon,l,row} from './print';
import {job,cloth,upkeep,labelZone} from './pair';

const signed=(x:number,n=0)=>(x>0?'+':'')+x.toFixed(n);
export function lab(g:Game){
 const r=g.pair.choice,a=explainDecisions(r),grid=robustness(r),meters=instrument(r,LAST_TICK);
 const choice=(key:DecisionKey)=>key==='work'?job(r.input.work):key==='care'?upkeep(r.input.care):l('Полотно · ','Cloth · ')+cloth(r.input.fabric).toLowerCase();
 const prologue=a.changes.length?l('По очереди отменяем по одному решению. Все остальные условия остаются прежними. Изменения указаны относительно опыта без этого решения.','We undo one decision at a time, keeping the others. Each difference is measured against a run without that decision.'):
 l('Вы повторили исходный вариант. Ничего не изменилось.','You repeated the original setup. Nothing changed.');
 const list=a.changes.map(c=>{
  const effect=c.physicallyNull?l('Физического эффекта нет','No physical change'):c.necessary?l('Без этого театр потерян','Required to reopen'):c.savedWithout?l('Без этого театр уцелел бы','The house survives without it'):l('Само по себе зал не спасло','Did not secure a full save');
  return '<article class="change">'+cap(choice(c.key))+'<h3>'+effect+'</h3>'+
  row(l('Цена · срок','Price · delay'),signed(c.costDelta)+l(' мон.',' coins')+' / '+signed(c.daysDelta)+l(' дн.',' days'))+
  (c.physicallyNull?'':row(l('Доза сцены','Stage dose'),signed(c.deltaStageDose,2))+
    (c.deltaBoxTicks===null?'':row(l('Срок прихода дыма','Time to box smoke'),signed(c.deltaBoxTicks/30,2)+l(' с',' s')))+
    (c.firstTick===null?'':row(l('Первое отличие','First change'),seconds(c.firstTick,2)+l(' с',' s'))))+
  '</article>'
 }).join('');
 return cap(l('Вымышленная проверка · 60 с модели','Hypothetical test · 60 model seconds'))+
 '<h2>'+l('Что изменило исход?','What made a difference?')+'</h2>'+
 '<p class="lead">'+prologue+'</p><div class="changes">'+list+'</div>'+
 (r.saved?'<p class="pencil">'+l('Хватило бы следующего сочетания','A sufficient combination')+' — '+
   a.minimal.map(group=>group.map(choice).join(' + ')||l('исходный вариант','base setup')).join(l(' или ',' or '))+'.</p>':'')+
 row(l('Локализация очага','Containment'),a.containsTick===null?l('Не подтверждена','Unconfirmed'):seconds(a.containsTick,2)+l(' с',' s'))+
 row(l('Мощность очага в конце','Final source intensity'),meters.fire.toFixed(3))+
 row(l('Ближе всего к утрате','Nearest to loss'),labelZone(a.weakest)+' · '+(a.reserve<0?l('порог превышен','threshold exceeded'):l('запас ','margin ')+Math.round(a.reserve*100)+'%'))+
 '<p class="fine">'+l('Чтобы засчитать локализацию, источник должен оставаться на уровне 0,05 или ниже как минимум две секунды при соблюдении остальных условий модели. Порог придуман для игры.','The model requires source intensity at or below 0.05 for at least two seconds alongside its other conditions. This is an invented threshold.')+'</p>'+
 '<h3>'+l('А если мы ошиблись в размерах?','What if the dimensions are off?')+'</h3>'+
 '<canvas id="matrix" role="img"></canvas><p class="fine">'+l('Театр уцелел в ','The theatre survives in ')+grid.saved+l(' из ',' of ')+grid.total+
 l(' проверок. Меняем ширину проёма и начальную подгонку на ±8 процентных пунктов. Каждая проверка — отдельное допущение. Доля побед не показывает вероятность.',' trials. We vary portal width and starting fit by up to 8 percentage points. Each trial uses a different assumption. The count does not measure probability.')+'</p>'+
 '<div class="dialog-actions">'+btn('ledger',icon('pen')+l('Изменить решение','Revise decisions'),'action ink')+
 btn('analysis',l('К разрезу','Model section'),'action outline')+btn('finish',l('К финалу','Return to outcome'),'under')+'</div>'
}
export function paintMatrix(g:Game){
 const el=document.querySelector<HTMLCanvasElement>('#matrix');if(!el)return;
 const run=g.pair.choice,lang=g.prefs.lang,scale=Math.min(2,devicePixelRatio||1),w=el.clientWidth,h=el.clientHeight;
 el.width=Math.max(1,Math.round(w*scale));el.height=Math.max(1,Math.round(h*scale));
 const ctx=el.getContext('2d')!;ctx.setTransform(scale,0,0,scale,0,0);
 drawMatrix(ctx,w,h,run,lang);el.setAttribute('aria-label',matrixReadout(run,lang))
}
