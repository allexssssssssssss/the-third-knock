import type {Game,Station} from './session';
import {measureCost} from '../contracts';
import {COINS} from './experiment';
import {entrances,walkable,type Walk} from './walk';
import {readFind,type Find} from './inspection';

type Topic=Extract<Station,'joint'|'service'|'store'|'water'|'attic'>;
type Link={station:Topic;ru:string;en:string};
// Questions direct the player to a possible intervention, never a promise
// of success. Keep the separately documented library outside the trial.
const questions:ReadonlyMap<string,Link>=new Map<string,Link>([
 ['lamp',{station:'attic',ru:'Если разделить чердак стеной, что станет с подвесом люстры?',en:'Would a fire wall in the attic keep the chandelier up?'}],
 ['post',{station:'water',ru:'На сколько хватит воды в баке, если поставить насос за кулисами?',en:'How long would a tank of water last with a backstage pump?'}],
 ['rack',{station:'store',ru:'Если вывезти запас, как скоро ослабеет огонь на сцене?',en:'How soon would the fire weaken if the spare sets were moved away?'}],
 ['beam',{station:'joint',ru:'Как изменится зазор под брусом, если выровнять направляющую?',en:'How much would a straighter track change the gap under the beam?'}],
 ['notch',{station:'joint',ru:'Как связан зазор под занавесом со временем, когда дым приходит в ложу?',en:'Would a different curtain gap change when smoke reaches the box?'}],
 ['rail',{station:'service',ru:'Зависит ли судьба бархата от обработки занавеса?',en:'Does treating the curtain affect the velvet on the rail?'}],
 ['bench',{station:'water',ru:'Как долго простоит верстак, если подать воду на сцену?',en:'Would pumping water on stage keep the bench level longer?'}],
 ['soot',{station:'water',ru:'Как подача воды на сцену повлияет на след копоти вдоль коридора?',en:'Would pumping water on stage change the soot pattern along the passage?'}],
 ['foyer-slab',{station:'attic',ru:'Удержится ли потолок в фойе, если разделить чердак стеной?',en:'Would a fire wall in the attic keep the foyer ceiling up?'}],
 ['dance-mirror',{station:'store',ru:'Если хранить декорации отдельно, уцелеет ли зеркало?',en:'Would storing the spare sets elsewhere help the mirror survive?'}],
 ['vestibule-lintel',{station:'store',ru:'Если вынести запасные декорации, дойдёт ли пламя до вестибюля?',en:'Would flames reach the lobby if the spare sets were stored elsewhere?'}],
 ['staircase-sconce',{station:'water',ru:'Как подача воды на сцену повлияет на копоть у верхнего бра?',en:'Would pumping water on stage change the soot above the upstairs lamp?'}]
]);
const alternatives:ReadonlyMap<string,Link>=new Map<string,Link>([
 ['lamp',{station:'joint',ru:'Повлияет ли ширина зазора на судьбу люстры?',en:'Would a different curtain gap change the fate of the chandelier?'}],
 ['rack',{station:'service',ru:'Связана ли обработка преграды с силой огня на сцене?',en:'Does treating the fire curtain change the intensity of the stage fire?'}],
 ['post',{station:'service',ru:'Как обработка занавеса изменит ход пожара у сцены?',en:'How would treating the curtain change the fire on stage?'}],
 ['bench',{station:'service',ru:'Зависит ли устойчивость верстака от обработки занавеса?',en:'Does treating the curtain help the workbench stand?'}],
 ['soot',{station:'joint',ru:'Как связан зазор под занавесом со следом копоти в коридоре?',en:'Does the curtain gap affect soot along the passage?'}],
 ['foyer-slab',{station:'service',ru:'Влияет ли обработка занавеса на то, дойдёт ли огонь до фойе?',en:'Does treating the curtain affect whether flames reach the foyer?'}],
 ['dance-mirror',{station:'service',ru:'Зависит ли судьба зеркала от обработки занавеса?',en:'Does treating the curtain affect the mirror?'}],
 ['vestibule-lintel',{station:'joint',ru:'Повлияет ли зазор под занавесом на пожар в вестибюле?',en:'Does the curtain gap affect the fire in the lobby?'}],
 ['staircase-sconce',{station:'service',ru:'Связана ли обработка занавеса с копотью над бра?',en:'Does treating the curtain affect the soot above the lamps?'}]
]);
// A full purse is not required for a valid measurement. When a new
// installation exceeds the remaining budget, suggest an existing control.
export function questionFor(id:string,g?:Game){
 const first=questions.get(id),s=first?.station;
 if(g&&s&&(s==='store'||s==='water'||s==='attic')&&!g.pair.input[s]&&
  g.pair.estimate.cost+measureCost[s]>COINS)return alternatives.get(id)??first;
 return first
}

// A single pencil mark, carried only through the current session. Freeze
// the two observations, not the old Run or any of its mutable cursors.
export type TraceMark=Readonly<{
 find:Find;entry:string;x:number;z:number;door:boolean;
 link:Link;cost:number;ru:string;en:string;baseline:boolean
}>;
export function markTrace(g:Game):TraceMark|null{
 const w=g.walk,t=w?.tour,f=t?.reading;
 if(g.overlay!=='walk'||!w||!t||!f||t.replay||t.plumb||t.before||!t.found.has(f.id)||!t.close(w,f))return null;
 const ok=t.origin==='question'?g.mode==='story'&&g.story.hold==='knock3':
  g.unlocked&&(t.origin==='memory'?g.mode==='memory':
   g.mode==='pair'&&g.pair.finished&&!!g.pair.result&&g.pair.choice===t.own);
 const link=questionFor(f.id,g);
 if(!ok||!link)return null;
 const run=t.run;
 return {find:f,entry:w.room+'/'+entrances(w.room)[w.entry].id,x:w.x,z:w.z,
  door:w.room==='box'&&w.door.open,link,baseline:!t.comparison||t.layer==='base',
  cost:run.estimate.cost,ru:readFind(f,run,'ru'),en:readFind(f,run,'en')}
}

// Return to the observer's floor position, not to the moving mesh. A
// changed collapse can invalidate the saved footing or line of sight.
// In that case select the nearest safe position or the known entrance.
// Reaching a mark by the plan never counts as examining it.
export function revisitTrace(w:Walk,mark:TraceMark){
 const t=w.tour,f=mark.find;
 if(!t||!t.comparison||t.layer!=='after'||!w.visit(mark.entry))return false;
 if(w.room==='box')w.door.reset(mark.door?'rail':'threshold');
 const p=t.landing(w.room,mark.x,mark.z);
 if(p&&(w.room==='box'?w.door.allows(p.x,p.z):walkable(w.room,p.x,p.z))&&t.permits(w.room,p.x,p.z)&&t.visible(w,f,p.x,p.z)){
  w.relocate(p.x,p.z)
 }else w.visit(mark.entry);
 t.shifted=w.x!==mark.x||w.z!==mark.z;
 t.target=f;t.version++;
 if(t.visible(w,f))w.face(t.point(f),true);
 return true
}
