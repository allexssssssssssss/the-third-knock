import {FPS,LAST_TICK,SITE,type Run} from '../contracts';
import {fractureAt} from '../kinetics';
import {canStand,floorEntries,type Floor} from '../director/walkFloor';
import {WING_DEPTHS,wingInnerX,WING_W} from '../backstage/flats';

// Independent gates are important: the stage can be lost with an intact
// house; the suspension, rosette and plaster need not reach the floor at
// the same instant. No rendered object or live simulation state is retained.
const pier=1,arcade=2,heap=4,lamp=8,hub=16,ceiling=32,shreds=64,flat=128,stock=256;
const cache=new WeakMap<Run,number>();
function finalMask(run:Run){
 const known=cache.get(run);
 if(known!==undefined)return known;
 const {fall, lampSeconds}=fractureAt(run,LAST_TICK);
 const ruined=fall.hall>.92&&fall.roof>.9;
 let roofAge=-1;
 for(let i=0;i<run.events.length;i++){
  const e=run.events[i];
  if(e.kind==='lost'&&e.zone==='roof'){roofAge=(LAST_TICK-e.tick)/FPS;break}
 }
 // Mirror the original era switches. The last sheet of the dome has
 // finished its independent slide by 5.1 seconds in both profiles.
 const collapsed=ruined||fall.stage===1;
 const mask=(ruined||fall.hall>.35?pier:0)|(ruined||fall.hall>.42?arcade:0)|
  (ruined||fall.hall>=.58?heap:0)|(lampSeconds!==null&&lampSeconds>=0?lamp:0)|
  (roofAge>=3.8?hub:0)|(roofAge>=5.1?ceiling:0)|
  (ruined||fall.stage>.45?shreds:0)|(collapsed?flat:0)|
  (collapsed&&run.input.store!=='depot'?stock:0);
 cache.set(run,mask);return mask
}

// Measured outlines, in metres, of the *settled* parts seen from above,
// clipped to walking height. Walls and benches still belong to walkFloor.
// A two-point outline is a timber centreline with rounded ends.
function shape(flag:number,r:number,...p:number[]){
 let a=Infinity,b=Infinity,c=-Infinity,d=-Infinity;
 for(let i=0;i<p.length;i+=2){
  a=Math.min(a,p[i]);c=Math.max(c,p[i]);b=Math.min(b,p[i+1]);d=Math.max(d,p[i+1])
 }
 return {flag,r2:r*r,p,a:a-r,b:b-r,c:c+r,d:d+r}
}
const house=[
 // Remnant of the rear pier, two masonry returns, staircase and cornice.
 shape(pier,.12,-.225,20.675,.225,20.675,.225,21.225,-.225,21.225),
 shape(arcade,.12,-2.31,20.75,-2.23,20.18,-.40,20.42,-.47,20.99),
 shape(arcade,.12,4.58,18.85,6.12,17.82,6.44,18.30,4.9,19.33),
 shape(arcade,.11,-5.80,14.29,-4.08,13.98,-4.10,14.73,-4.4,15.75,-6.12,16.06,-6.2,15.65),
 shape(arcade,.10,-3.50,6.16,-2.36,5.66,-2.09,6.24,-3.23,6.75),
 shape(arcade,.10,2.05,6.76,2.34,6.31,3.15,6.84,2.85,7.29),
 // Broken beams across the rake. Their tips are clipped at eye height.
 shape(heap,.29,-5.05,12.20,-1.05,10.36),
 shape(heap,.28,1.22,12.33,5.18,13.98),
 shape(heap,.27,-2.95,15.84,2.39,15.24),
 shape(heap,.26,-6.04,8.85,-2.53,5.92),
 shape(heap,.25,-4.53,13.09,.29,14.50),
 // The broken brass is wider on the detached sides than at the stem.
 shape(lamp,.13,-2.55,9.35,-2.44,9,-1.77,8.23,-.42,7.93,.63,8.29,1.52,9.09,
  2.69,10.97,2.50,11.29,2.10,11.98,1.73,12.41,.06,12.49,-.44,12.25,-1.52,11.54,-2.04,10.8),
 shape(hub,2.51,-4.53,SITE.rosette[2]+1.45,-4.53,SITE.rosette[2]+1.45),
 // Intact portions of the fallen dome (DomeSkin leaf indices, both LODs).
 // No disk over the auditorium, no barriers for the loose plaster flakes.
 shape(ceiling,.11,3.11,13.27,4.84,11.74,6.66,13.29,5.70,14.32,4.58,14.01), // 4
 shape(ceiling,.11,2.6,14.62,5.72,12.49,7.09,14.32,5.08,15.03,3.14,15.62), // 7
 shape(ceiling,.11,.10,18.89,.18,15.47,1.93,15.78,1.72,17.51,1.30,19.34), // 16
 shape(ceiling,.11,-1.25,18.69,-.17,15.93,1.83,15.76,.17,18.76), // 19
 shape(ceiling,.11,-5.13,16.23,-4.59,15.02,-1.47,15.37,-.88,16.41,-2.34,17.21), // 22
 shape(ceiling,.11,-5.44,14.57,-2.94,12.32,-1.82,14.17,-3.97,15.20,-5.26,15.27), // 28
 shape(ceiling,.11,-7.12,10.71,-4.60,9.22,-4.29,9.9,-6.10,11.72,-6.68,11.87), // 34
 shape(ceiling,.11,-7.14,8.85,-7.11,7.56,-4.30,5.85,-6.93,8.79), // 40
 shape(ceiling,.11,-5.58,5.09,-4.86,4.76,-2.28,5.33,-3.09,6.62), // 43
 shape(ceiling,.11,-4.21,6.1,-3.63,4.27,-2.31,4.17,-2.57,6.48), // 46
 shape(ceiling,.11,2.64,5.90,2.71,5.59,3.29,5.58,3.31,6.52), // 60
 shape(ceiling,.11,2.18,4.96,2.19,4.05,2.75,3.35,3.38,3.36,3.63,4.2), // 61
 // Two substantial broken corners at the orchestra rail. Smaller fragments
 // vary with tessellation and remain underfoot.
 shape(ceiling,.06,-2.50,4.20,-1.45,4.2,-1.35,4.3,-1.68,5.0),
 shape(ceiling,.06,.92,5.05,1.30,4.65,1.90,5.15,1.58,5.50),
 // Two long ribs left across the front aisle after their plaster separates.
 shape(ceiling,.17,-2.48,5.31,-.15,3.76),
 shape(ceiling,.17,-2.99,3.53,-.51,5.07)
];
const stage=[
 // The large mobile cloth seats at −30°, with two narrow prop legs.
 shape(flat,.13,-1.75,-10.35,1.85,-10.35,1.85,-9.26,-1.75,-9.26),
 shape(flat,.13,-1,-10.30,-1,-11.06),shape(flat,.13,1.10,-10.30,1.10,-11.06),
 // The rear cloth leans forward. The long surviving right strip hangs
 // lower than the other three. Its unoccupied left side remains open.
 shape(flat,.13,-7.34,-19.19,7.39,-19.19),
 shape(shreds,.17,4.10,-18.84,6.76,-18.93),
 // Spare canvas peeks beyond the tilted cradle only with the stock in situ.
 shape(stock,.11,-6.21,-2.62,-6.15,-2.71),
 // Grounded battens under the torn backdrop, excluding the buried ends.
 shape(shreds,.225,-2.10,-11.18,4.50,-14.02),
 shape(shreds,.19,-4.44,-15.08,-.78,-13.80),
 // This blackened beam belongs to the hall rubble switch in theatre/eras.
 shape(heap,.13,-.40,-5.96,.97,-6.74,3.37,-7.95,3.30,-7.60,-.04,-5.84)
];
function hits(piece:ReturnType<typeof shape>,x:number,z:number){
 if(x<piece.a||x>piece.c||z<piece.b||z>piece.d)return false;
 const p=piece.p;
 let inside=false;
 for(let j=p.length-2,i=0;i<p.length;j=i,i+=2){
  const a=p[j],b=p[j+1],dx=p[i]-a,dz=p[i+1]-b,u=x-a,v=z-b;
  if((b>z)!==(p[i+1]>z)&&u<dx*v/dz)inside=!inside;
  const t=Math.max(0,Math.min(1,(u*dx+v*dz)/(dx*dx+dz*dz||1)));
  if((u-t*dx)**2+(v-t*dz)**2<=piece.r2)return true
 }
 return inside
}

/** Additional obstruction test only. The caller retains its usual walkable test. */
export function debrisAllows(run:Run,room:string,x:number,z:number):boolean{
 if(room!=='house'&&room!=='backstage')return true;
 if(!Number.isFinite(x)||!Number.isFinite(z))return false;
 const mask=finalMask(run);
 if(!mask)return true;
 const list=room==='house'?house:stage;
 if(room==='backstage'&&(mask&flat)){
  // Inward lean of the painted flats, measured at head level, leaves an
  // open route around every outer post. Do not box in the whole wing.
  const a=Math.abs(x);
  for(let i=0;i<WING_DEPTHS.length;i++){
   const inner=wingInnerX(i),d=z-WING_DEPTHS[i];
   if(d>=-.36&&d<=.20&&a>=inner-.62&&a<=inner+WING_W+.1)return false;
   // At the two LODs the oblique feet protrude on different sides of
   // the stile. The rest of the passage between the braces remains open.
   if(d>=-.90&&d<=-.55&&Math.abs(a-inner-.27)<.1)return false;
   if(d>=-.88&&d<=-.66&&Math.abs(a-inner-1.84)<.065)return false
  }
 }
 for(let i=0;i<list.length;i++)if((mask&list[i].flag)&&hits(list[i],x,z))return false;
 return true
}

function clear(run:Run,k:Floor,x:number,z:number){
 return canStand(k,x,z)&&debrisAllows(run,k,x,z)
}
/** Only on entry or a change of side. Search locally in plan coordinates,
 * never teleport across the parterre when a whole route has been cut. */
export function nearestDebrisFree(run:Run,room:string,x:number,z:number):{x:number;z:number}|null{
 if(!Number.isFinite(x)||!Number.isFinite(z))return null;
 if(room!=='house'&&room!=='backstage'||clear(run,room,x,z))return {x,z};
 // The old front spawn is under two crossed ribs. Its Euclidean nearest
 // gap is a sealed pocket of 0.04 m² at the orchestra rail. Aim into the
 // same cross aisle, where the fallen crown is visible at both qualities.
 if(room==='house'){
  const front=floorEntries('house')[0];
  if(x===front.x&&z===front.z&&(finalMask(run)&ceiling)&&clear(run,room,-1,5.88))
   return {x:-1,z:5.88}
 }
 let best=Infinity,point=null;
 for(let j=-50;j<=50;j++)for(let i=-50;i<=50;i++){
  const d=i*i+j*j;
  if(d>=best||d>2500)continue;
  const u=x+i*.04,v=z+j*.04;
  if(!clear(run,room,u,v))continue;
  // Avoid a one-step trap at a restored entrance. A narrow peripheral
  // passage can be valid even when it only has room along one axis.
  if(!clear(run,room,u+.08,v)&&!clear(run,room,u-.08,v)&&
     !clear(run,room,u,v+.08)&&!clear(run,room,u,v-.08))continue;
  point={x:u,z:v};best=d
 }
 return point
}
