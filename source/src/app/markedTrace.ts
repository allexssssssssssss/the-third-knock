import type {Game,Station} from './session';
import {measureCost} from '../contracts';
import {COINS} from './experiment';
import {entrances,walkable,type Walk} from './walk';
import {readFind,type Find} from './inspection';

type Topic=Extract<Station,'joint'|'service'|'store'|'water'|'attic'>;
type Link={station:Topic;en:string};
// Questions direct the player to a possible intervention, never a promise
// of success. Keep the separately documented library outside the trial.
const questions:ReadonlyMap<string,Link>=new Map<string,Link>([
 ['lamp',{station:'attic',en:'Would a fire wall in the attic keep the chandelier up?'}],
 ['post',{station:'water',en:'How long would a tank of water last with a backstage pump?'}],
 ['rack',{station:'store',en:'How soon would the fire weaken if the spare sets were moved away?'}],
 ['beam',{station:'joint',en:'How much would a straighter track change the gap under the beam?'}],
 ['notch',{station:'joint',en:'Would a different curtain gap change when smoke reaches the box?'}],
 ['rail',{station:'service',en:'Does treating the curtain affect the velvet on the rail?'}],
 ['bench',{station:'water',en:'Would pumping water on stage keep the bench level longer?'}],
 ['soot',{station:'water',en:'Would pumping water on stage change the soot pattern along the passage?'}],
 ['foyer-slab',{station:'attic',en:'Would a fire wall in the attic keep the foyer ceiling up?'}],
 ['dance-mirror',{station:'store',en:'Would storing the spare sets elsewhere help the mirror survive?'}],
 ['vestibule-lintel',{station:'store',en:'Would flames reach the lobby if the spare sets were stored elsewhere?'}],
 ['staircase-sconce',{station:'water',en:'Would pumping water on stage change the soot above the upstairs lamp?'}]
]);
const alternatives:ReadonlyMap<string,Link>=new Map<string,Link>([
 ['lamp',{station:'joint',en:'Would a different curtain gap change the fate of the chandelier?'}],
 ['rack',{station:'service',en:'Does treating the fire curtain change the intensity of the stage fire?'}],
 ['post',{station:'service',en:'How would treating the curtain change the fire on stage?'}],
 ['bench',{station:'service',en:'Does treating the curtain help the workbench stand?'}],
 ['soot',{station:'joint',en:'Does the curtain gap affect soot along the passage?'}],
 ['foyer-slab',{station:'service',en:'Does treating the curtain affect whether flames reach the foyer?'}],
 ['dance-mirror',{station:'service',en:'Does treating the curtain affect the mirror?'}],
 ['vestibule-lintel',{station:'joint',en:'Does the curtain gap affect the fire in the lobby?'}],
 ['staircase-sconce',{station:'service',en:'Does treating the curtain affect the soot above the lamps?'}]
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
 link:Link;cost:number;en:string;baseline:boolean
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
  cost:run.estimate.cost,en:readFind(f,run,'en')}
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
