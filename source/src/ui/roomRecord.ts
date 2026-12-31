import type {Experiment} from '../app/experiment';
import {seconds} from '../app/experiment';
import {moment,phases,type Phase} from '../app/sighting';
import {roomChronicle,type RoomEntry} from '../roomChronicle';
import {btn,icon,l} from './print';
import {placeLabel} from './places';

const phaseName=(k:Phase)=>k==='smoke'?l('Первый дым','First smoke'):
 k==='flame'?l('Первое пламя','First flame'):l('Пик огня','Peak flame');
const clock=(t:number)=>seconds(t,2).replace('.',l(',','.'))+l(' с',' s');
const who=(side:'a'|'b')=>side==='a'?l('Базовый проект','Base design'):l('Ваш проект','Your design');

function cell(side:'a'|'b',row:RoomEntry,event:Phase){
 const tick=moment(row,event);
 if(tick===null)return '<td class="rr-none">'+(event==='peak'?'—':
  event==='flame'?l('Без огня','No flame'):l('Ниже порога','Below threshold'))+'</td>';
 const label=[placeLabel(row.id),who(side),phaseName(event),clock(tick)].join(' · ');
 return '<td>'+btn('roomTime:'+row.id+'-'+side+'-'+event,clock(tick),'rr-time','aria-label="'+label+'"')+'</td>'
}

export function roomRecord(p:Experiment){
 if(!p.finished||!p.choice.input.period)return '';
 const a=roomChronicle(p.base),b=roomChronicle(p.choice);
 if(!a.available||!b.available)return '';
 const rows=a.rooms.map(left=>{
  const right=b.byId[left.id];
  return '<tbody><tr><th scope="rowgroup" colspan="3">'+placeLabel(left.id)+'</th></tr>'+
   phases.filter(k=>k!=='peak'||left.brightestTick!==null||right.brightestTick!==null).map(k=>
    '<tr><th scope="row">'+phaseName(k)+'</th>'+cell('a',left,k)+cell('b',right,k)+'</tr>').join('')+'</tbody>'
 }).join('');
 const roof=(t:number|null)=>'<td>'+(t===null?l('Устояла','Held'):clock(t))+'</td>';
 return '<details class="room-record"><summary><span>'+icon('camera')+
  l('Дым и огонь за пределами зала','Smoke and fire beyond the hall')+'</span></summary>'+
  '<p>'+l('Выберите время, чтобы увидеть оба проекта в один момент. Секунды от начала опыта. Влияние соседних помещений оценено приближённо.',
  'Choose a time to see both designs at that instant. Times are seconds into the trial. Spread to nearby rooms is an estimate.')+'</p>'+
  '<table><thead><tr><th scope="col">'+l('Событие','Event')+'</th><th scope="col">'+who('a')+'</th><th scope="col">'+who('b')+'</th></tr></thead>'+
  rows+'<tfoot><tr><th scope="row">'+l('Потеря опоры крыши зала','Hall roof support lost')+'</th>'+roof(a.roofLostTick)+roof(b.roofLostTick)+'</tr></tfoot></table></details>'
}

export function roomNotice(p:Experiment){
 const s=p.sighting;
 if(!s?.room)return '';
 const {side,event,at}=s.room;
 const place=placeLabel(s.target);
 // Scrubbing can leave the chosen instant. Never imply that a past flame is still visible.
 if(p.tick!==at)return '<small>'+place+'</small><span>'+l('Один момент для обоих проектов','Both designs at the same instant')+'</span>';
 return '<small>'+place+' · '+who(side)+'</small><span>'+phaseName(event)+' · '+clock(at)+'</span>'
}
