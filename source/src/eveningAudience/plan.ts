import {Matrix4} from 'three';
import {seats,type Cell} from '../finish/survey';
import {seeded} from '../director/math';

export type Phase='off'|'glimpse'|'house';
export type Cue=Readonly<{seat:number;glimpse:number;house:number}>;
// End of the fade, in the spectator's own clock. Each cue belongs to a
// numbered Cell, not an XY location guessed from a painting of the pit.
export const cues:readonly Cue[]=[
 {seat:13,glimpse:.78,house:3.11},
 {seat:29,glimpse:1.04,house:12.94},
 {seat:55,glimpse:.64,house:3.42},
 {seat:78,glimpse:1.24,house:12.65},
 {seat:94,glimpse:.93,house:3.29},
 {seat:116,glimpse:.56,house:13.05},
 {seat:154,glimpse:1.17,house:3.56},
 {seat:166,glimpse:.86,house:3.02},
 {seat:204,glimpse:1.08,house:12.80},
 {seat:41,glimpse:1.31,house:18.75}
];

const wool=[0x202530,0x353544,0x282e36,0x292831,0x1e2d38,0x463b3a,0x253438,0x282738,0x494447];
const jewel=[0x37536c,0x95513a,0x5d334b,0x336060,0x72494e,0x334674,0x3e5549,0x816451,0x772d37,0x585276];
const scarf=[0xb97949,0x696b72,0xaf9788,0x9b4450,0x224957,0x5d707b,0xd3c5ad,0x695465];
const complexion=[0xe5ac85,0xba795a,0x995d40,0xd89a71,0xe6b48c,0xc38963,0x74452e,0xd3a078];
const locks=[0x251d1b,0x37241c,0x201c20,0x493122,0x7d5236,0x271e18,0x644330,0x372f30,0x957660];

export type Patron=ReturnType<typeof guest>;
function guest(cell:Cell,band:number,cue?:Cue){
 const rnd=seeded(53591+1531*cell.id);
 const pick=(palette:number[])=>palette[Math.floor(rnd()*palette.length)];
 const style=Math.floor(rnd()*8),cut=Math.floor(rnd()*5);
 const front=.04+.068*rnd(),shift=.048*(rnd()-.5);
 const head=1.139+.105*rnd(),shoulder=head-.201;
 const width=Math.min(cell.w*.5-.056,.149+.026*rnd()),side=rnd()<.5?1:-1;
 const grey=rnd()<.18,cloth=pick(rnd()<.44?jewel:wool);
 const id=cell.id,frame=new Matrix4().makeRotationY(Math.PI+cell.yaw).setPosition(cell.x,cell.y,cell.z);
 // Local +Z points towards the stage. Right-handed seat coordinates
 // keep the hips square on the pad even for listeners turning sideways.
 return {cell,band,cue,frame,style,cut,front,shift,head,shoulder,width,side,
  cloth:id===41?0x316568:cloth,skin:pick(complexion),hair:grey?pick([0x786960,0xb3a99b,0x89847e]):pick(locks),
  lining:pick(scarf),trousers:pick(wool),phase:6.28*rnd(),twist:rnd()-.5,
  aim:Math.atan2(cell.x,cell.z+3.4)-cell.yaw,aside:rnd()<.23?side*(.35+.24*rnd()):(rnd()-.5)*.24,
  delay:.07+.59*rnd(),bob:rnd()}
}

function assign(c:Cell){
 const {id,x,z}=c,cue=cues.find(p=>p.seat===id);
 // Keep the entire footprint of the repair shores, ladder and upholstery
 // roll clear in BOTH views, including when a lighting layer hides them.
 if(z>12.95&&z<16.55&&Math.abs(x)>3.48)return;
 // The curved first bench pinches against the stalls at both ends.
 // Below 29 cm from seat centre to the preceding rail leave these
 // places empty rather than scaling a person to fit a drawn plan.
 if(c.row.id===4&&Math.abs(x)>5.65||c.row.id===6&&Math.abs(x)>3.72)return;
 const band=cue?3:z<10.35&&x<4.2&&x>-1.7?2:
   z<9.3||z<11.2&&x<.5||x>-2.25&&x<3.8&&z<13?1:0;
 const draw=seeded(41793+101771*id);
 draw();draw();
 if(cue||draw()<(band===2?.82:band===1?.71:.46))return guest(c,band,cue)
}
export function seating(){
 const list:Patron[]=[];
 for(const cell of seats){const p=assign(cell);if(p)list.push(p)}
 return list
}
