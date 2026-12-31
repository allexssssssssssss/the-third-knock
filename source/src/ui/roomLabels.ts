import {roomOf,PLACES,type Room,type Measures,type Protection} from '../contracts';
export function roomNames(){
 return {
  drape:{grand:'Full length',short:'Short',stored:'Taken down'},
  seating:{velvet:'Velvet',cane:'Cane',oak:'Oak'},
  aisles:{centre:'Centre',side:'Side aisles',cross:'Cross aisle'}
 }
}
export function measureName(k:Protection,on:boolean){
 if(k==='attic')return on?'Loft fire wall':'Shared loft';
 if(k==='store')return on?'Separate store':'By the stage';
 return on?'Pump & tank':'Fire watch'
}
export function roomLines(i:Readonly<Partial<Room>&Measures>){
 if(i.period)return [
  ['Scenery',measureName('store',!!i.store)],
  ['Firefighting',measureName('water',!!i.water)],
  ['Loft',measureName('attic',!!i.attic)]
 ];
 const r=roomOf(i),n=roomNames();
 return [
  ['Stage drape',n.drape[r.drape]],
  ['Stalls',n.seating[r.seating]+' · '+PLACES[r.aisles]],
  ['Aisle',n.aisles[r.aisles]]
 ]
}
