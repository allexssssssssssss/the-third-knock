import {walkable,type Walk} from './walk';

// Optional review links use the ordinary visit and its active collision model.
// The rest of the walk, including the exit to the story, stays interactive.
export const studies=[
 {id:'seats',visit:'house/front',x:-3.63,z:4.54,target:{x:-5.45,y:-.39,z:5.63}},
 {id:'aisle',visit:'house/east-pit',x:6.51,z:4.33,target:{x:6.76,y:-.35,z:6.07}},
 {id:'landing',visit:'house/east-pit',x:7.94,z:5.63,target:{x:5.78,y:-.39,z:5.26}},
 {id:'mask',visit:'box/passage',x:11.13,z:12.11,target:{x:12.02,y:4.54,z:11.55}},
 {id:'bust',visit:'foyer/bust',x:-8.51,z:-.812,target:{x:-7.79,y:1.87,z:-1.86}},
 {id:'lamp',visit:'library/desk',x:-.812,z:-.287,target:{x:-.26,y:.957,z:-.82}}
] as const;
export function lookAtStudy(w:Walk,id:string){
 const v=studies.find(s=>s.id===id);
 if(!v||!w.visit(v.visit))return false;
 const {x,z}=v;
 if(!(w.room==='box'?w.door.allows(x,z):walkable(w.room,x,z)))return false;
 if(w.tour&&!w.tour.permits(w.room,x,z))return false;
 w.relocate(x,z);w.face(v.target,true);return true
}
