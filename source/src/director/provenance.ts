import {Object3D} from 'three';
import {SITE} from '../contracts';
export type Authority='documented'|'estimate'|'invented';
type Credit={evidence:Authority;basis:string};
const as=(evidence:Authority,basis:string):Credit=>({evidence,basis});
const family=as('invented','family-and-staff'),experiment=as('invented','alternative-barrier');
const destruction=as('invented','staged-damage'),sketch=as('estimate','Debret-Donnet-1821');
const scenery=as('invented','original-stage-design'),rail=as('invented','family-mark');
const dimensions=as('documented','Lasalle-p238');
const altered=as('invented','alternative-ending');
const study=as('invented','illustrative-particles');
/** A measured span is evidence for its dimension only. No reconstructed mesh claims survey accuracy. */
function label(name:string,parent:Credit){
 if(/^(device|protection_device|chalk_mark)/.test(name))return experiment;
 if(/^(hero_notch|hero_box_remnant)/.test(name))return rail;
 if(/^(performer|vignette|finger_|prop_|climb)/.test(name))return family;
 if(/numbered|dismant|repair|salvage/.test(name))return altered;
 if(/ruin|broken|scorched|torn_|breach|shards|debris|stalled|remnant/.test(name))return destruction;
 if(/backdrop|wings|fresco|stage_borders|tools/.test(name))return scenery;
 return parent
}
function stamp(o:Object3D,parent:Credit){
 const credit=label(o.name,parent);Object.assign(o.userData,credit);
 for(const child of o.children)stamp(child,credit)
}
export function catalogue(room:Object3D,players?:Object3D,air?:Object3D){
 stamp(room,sketch);if(players)stamp(players,family);if(air)stamp(air,study);
 room.userData.dimensions={...dimensions,unit:'m',hall:[SITE.hallWidth,SITE.hallDepth,SITE.hallHeight],frame:SITE.portalWidth};
 room.userData.stageRake={...as('documented','Moynet-p195'),ratio:1/24};
 room.userData.staging={...destruction,fall:'lamp',historicalTiming:false}
}
export function auditCredits(o:Object3D){
 const tot:Record<Authority,number>={documented:0,estimate:0,invented:0};
 o.traverse(node=>{
  const {evidence,basis}=node.userData as Partial<Credit>;
  if(!evidence||!basis||!Object.hasOwn(tot,evidence))throw Error('Missing object provenance '+node.name);
  tot[evidence]++
 });
 return tot
}
