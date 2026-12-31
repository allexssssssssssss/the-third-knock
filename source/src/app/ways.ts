import type {Walk,WalkRoom} from './walk';

export const HALL_LENGTH=7.2;
export type HallKind='pit'|'landing'|'service'|'artists';
type Place={x:number;z:number};
export type Link=Place&{
 to:string;within:number;hall?:HallKind;
 // Bearing pointing out of this room, in Walk yaw. Only an actual
 // doorway has a bearing. Other links require explicit confirmation.
 bearing?:number;
 // Door used on arrival. Public survey presets remain valid stand-alone views.
 arrival?:Place&{yaw:number;pitch?:number}
};
const pi=Math.PI;
// Openings from annex/common and annex/vestibule are spaced on a 5.2 m grid.
// The side stalls and the cul-de-sac behind the last row share the central
// vestibule arch. Do not silently pick a branch when pressing into its jamb.
const ticket=(side:number)=>({x:side*.76,z:-1.77,yaw:pi,pitch:.038});
const salon=(side:number)=>({x:side*.47,z:2.83,yaw:-side*.21,pitch:.02});
const stairFoot={x:-5.2,z:-1.79,yaw:2.02,pitch:.046};
const westFoyer={x:-10.83,z:-2.03,yaw:2.33,pitch:.04};
/** Donnet pl.20, two different floors, and Debret 19/21. These are
 * navigation links, not permeability edges of the fire simulation.
 * "hall" denotes a playable reconstruction between two measured plans.
 * Library and the rehearsal salon are in the separate eastern wing. */
export const routes:Record<WalkRoom,readonly Link[]>={
 house:[
  {x:-3.8,z:4.65,to:'backstage/curtain',within:2.1,hall:'service'},
  {x:3.85,z:4.65,to:'backstage/curtain',within:1.36,hall:'service'},
  {x:0,z:19.62,to:'vestibule/vestibule',within:2.4,hall:'pit',bearing:pi,arrival:ticket(0)},
  ...[-1,1].flatMap<Link>(d=>[
   {x:d*9.95,z:5.63,to:'vestibule/vestibule',within:1.38,hall:'pit',bearing:d*pi/2,arrival:ticket(d)},
   {x:d*5.53,z:17,to:'staircase/lower',within:1.82,hall:'pit',bearing:d*2.30}])
 ],
 backstage:[
  {x:-8,z:-22.68,to:'dance/dance',within:1.58,hall:'artists',bearing:0,arrival:salon(-1)},
  {x:0,z:-2.3,to:'house/front',within:3.3,hall:'service'}
 ],
 dance:[
  // A single real door, two directions once in the staff wing.
  {x:.47,z:2.86,to:'library/door',within:1.05,hall:'service'},
  {x:-.47,z:2.86,to:'backstage/stage',within:1.05,hall:'artists',arrival:{x:-8,z:-22.51,yaw:pi,pitch:.03}}
 ],
 library:[{x:-.75,z:2.12,to:'dance/dance',within:1.05,hall:'service',arrival:salon(1)}],
 forecourt:[{x:0,z:-.35,to:'vestibule/vestibule',within:1.28,bearing:0}],
 vestibule:[
  {x:0,z:-1.98,to:'house/vestibule',within:1.09,hall:'pit'},
  {x:-5.2,z:-1.98,to:'staircase/lower',within:1.28,bearing:0},
  {x:5.2,z:-1.98,to:'staircase/lower',within:1.28,bearing:0},
  {x:.76,z:-1.98,to:'house/east-pit',within:.98,hall:'pit'},
  {x:-.76,z:-1.98,to:'house/west-pit',within:.98,hall:'pit'},
  {x:0,z:2.25,to:'forecourt/porch',within:.82,bearing:pi}
 ],
 staircase:[
  {x:-1.68,z:4.62,to:'vestibule/vestibule',within:1.38,arrival:stairFoot},
  {x:1.65,z:4.72,to:'foyer/foyer',within:1.34,bearing:pi,arrival:westFoyer},
  {x:2.38,z:3.33,to:'box/passage',within:.9,hall:'landing',arrival:{x:10.8,z:2.64,yaw:pi}},
  {x:-2.29,z:3.45,to:'house/west-stair',within:.73,hall:'pit'},
  {x:-1.08,z:3.45,to:'house/east-stair',within:.73,hall:'pit'}
 ],
 foyer:[
  // Only the two end portals can still be reached after a full collapse.
  {x:-10.90,z:-2.16,to:'staircase/upper',within:1.04},
  {x:-9.90,z:-2.16,to:'box/passage',within:1.04,hall:'landing'},
  {x:10.4,z:-2.16,to:'box/passage',within:1.18,hall:'landing',bearing:0}
 ],
 box:[
  {x:10.72,z:13.85,to:'foyer/east',within:2.05,hall:'landing',bearing:pi,arrival:{x:10.4,z:-2.02,yaw:-2.32,pitch:.035}},
  {x:10.8,z:2.64,to:'staircase/upper',within:1.86,hall:'landing',bearing:0}
 ]
};
export const destination=(gate:Link)=>gate.to.split('/')[0] as WalkRoom;
// A door is usable only on the player's side of the rubble. Range on
// its own is insufficient when a fallen rib ends near a gate.
export function nearDoor(w:Walk):Link|undefined{
 if(w.crossing||w.watch||w.tour?.replay||w.tour?.plumb)return;
 let closest:Link|undefined,range=Infinity;
 for(const p of routes[w.room]){
  const dx=p.x-w.x,dz=p.z-w.z,d=Math.hypot(dx,dz);
  if(d>=range)continue;
  if(d>p.within){
   // The rear and diagonal doors have seven treads *beyond* the
   // threshold. Keep the exit available all the way up its own flight,
   // without enlarging the catchment sideways into the seats.
   if(w.room!=='house'||p.bearing===undefined||d>2.96)continue;
   const a=Math.sin(p.bearing),b=Math.cos(p.bearing);
   if(-dx*a+dz*b<=0||Math.abs(dx*b+dz*a)>.95)continue
  }
  const t=w.tour;
  if(t&&!t.before){
   const n=Math.ceil(d/.04);
   let blocked=!t.permits(w.room,p.x,p.z);
   for(let i=1;!blocked&&i<n;i++)blocked=!t.permits(w.room,w.x+dx*i/n,w.z+dz*i/n);
   if(blocked)continue
  }
  closest=p;range=d
 }
 return closest
}
