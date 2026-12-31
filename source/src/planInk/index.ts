import {walkBounds,type WalkRoom} from '../app/walk';
import {frontBounds,frontStrip} from '../frontWalk';
import {floorGuides,floorRowLines} from '../director/walkFloor';
import {portals,seats} from '../finish/survey';
import {N,going,half} from '../staircase/route';
import {DOOR_BAYS_Z,DOOR_HINGE_X,DOOR_HINGE_Z,DOOR_LEAF_W,DOOR_MAX_ANGLE,
 EAST_PILASTERS_Z,WEST_PILASTERS_Z,SCONCE_POSITIONS_Z} from '../boxpassage/collision';
import * as lib from '../libraryroom/layout';

type Point=readonly [number,number];
const pi=Math.PI,sides=[-1,1];
const black='#48291e',umber='#79472e',oak='#b87b49',tan='#d7aa74',wall='#c59062',
 cream='#ffefcb',brass='#e5c180',wash='rgba(128,78,43,.23)';

/** Local plan coordinates are metres. Line weights and hatch pitch are CSS pixels.
 * Use isolated paths so a surrounding map's current path also survives save/restore. */
class Ink {
 readonly nib:number;
 constructor(readonly c:CanvasRenderingContext2D,readonly u:number){
  this.nib=Math.max(.92,Math.min(1.42,.78+u*.013))
 }
 paint(p:Path2D,pen=black,weight=1,fill?:string){
  const c=this.c;
  if(fill){c.fillStyle=fill;c.fill(p)}
  if(weight){c.lineWidth=weight*this.nib/this.u;c.strokeStyle=pen;c.stroke(p)}
 }
 line(x:number,z:number,X:number,Z:number,pen=black,weight=1){
  const p=new Path2D();p.moveTo(x,z);p.lineTo(X,Z);this.paint(p,pen,weight)
 }
 path(points:readonly Point[],pen=black,weight=1){
  const p=new Path2D();p.moveTo(...points[0]);for(let i=1;i<points.length;i++)p.lineTo(...points[i]);
  this.paint(p,pen,weight)
 }
 rect(x:number,z:number,w:number,d:number,fill?:string,pen=black,weight=1){
  const p=new Path2D();p.rect(x-w/2,z-d/2,w,d);this.paint(p,pen,weight,fill)
 }
 arc(x:number,z:number,r:number,a=0,b=pi*2,pen=black,weight=1,fill?:string){
  const p=new Path2D();p.arc(x,z,r,a,b);this.paint(p,pen,weight,fill)
 }
 at(x:number,z:number,a:number,fn:()=>void){
  this.c.save();
  try{this.c.translate(x,z);this.c.rotate(a);fn()}finally{this.c.restore()}
 }
 // Intersect 45° hatch with the four sides rather than clipping per stone.
 block(x:number,z:number,w:number,d:number,fill=wall){
  this.rect(x,z,w,d,fill);
  if(Math.min(w,d)*this.u<2.8)return;
  const p=new Path2D(),step=4.5*this.nib/this.u;
  for(let t=step*.6;t<w+d;t+=step){
   p.moveTo(x-w/2+Math.max(0,t-d),z-d/2+Math.min(t,d));
   p.lineTo(x-w/2+Math.min(t,w),z-d/2+Math.max(t-w,0))
  }
  this.paint(p,umber,.55)
 }
 column(x:number,z:number,r:number){
  this.rect(x,z,r*2.35,r*2.35,tan,umber,.85);
  this.arc(x,z,r,0,2*pi,black,.95,cream);
  if(r*this.u>=4)this.arc(x,z,r*.66,0,2*pi,umber,.68,brass)
 }
 chair(x:number,z:number,a:number,r=.28){
  this.at(x,z,a,()=>{
   this.arc(0,0,r,0,2*pi,black,1,tan);
   this.arc(0,0,r*.78,0,2*pi,umber,.6,brass);
   this.arc(0,0,r*1.12,-.12,pi+.12,black,2);
   this.arc(0,0,r*1.12,.08,pi-.08,cream,.55)
  })
 }
}

// Cut wall with separate sills, jambs and mullions. A closed leaf is a single
// heavy line. An aperture is shown only in the set that actually contains it.
type Bay=readonly [x:number,w:number,kind:'window'|'door'|'closed'|'mirror'];
function facade(k:Ink,halfWidth:number,z:number,bays:Bay[],thick=.24){
 let last=-halfWidth;
 const span=(end:number)=>{
  if(end<=last)return;
  k.block((last+end)/2,z,end-last,thick);
  if(z===2.9)k.line(last,z,end,z,umber,.92)
 };
 for(const [x,w,kind] of bays){
  const a=x-w/2;span(a);last=x+w/2;
  if(kind==='window'||kind==='mirror'){
   k.rect(x,z,w,thick*.65,cream,umber,.8);
   k.line(a,z,last,z,umber,.8);
   const n=kind==='mirror'?4:2;
   for(let i=1;i<n;i++)k.line(a+w*i/n,z-thick*.47,a+w*i/n,z+thick*.47,black,1.3);
   if(kind==='mirror')for(let i=0;i<n;i++)for(const d of [0,.08]){
    const u=a+(i+.27)*w/n+d;k.line(u-.06,z-.07,u+.06,z+.07,umber,.6)
   }
  }else if(kind==='closed')k.rect(x,z,w,.085,tan,black,1);
  else k.line(a,z,last,z,umber,.62);
  for(const s of sides)k.rect(x+s*(w/2+.065),z,.13,thick*1.36,brass,black,.9)
 }
 span(halfWidth)
}

function auditorium(k:Ink){
 // A horseshoe in plan. Interrupt its section at each of the five thresholds.
 for(const s of sides){
  const arc:Point[][]=[[[s*7.12,3.8],[s*7.12,4.89]],[[s*7.12,6.37]],[]];
  for(let i=0;i<=72;i++){
   const a=pi*.5*(1-i/72),x=7.12*Math.sin(a),z=10.3+8.50*Math.cos(a);
   if(Math.abs(a-.761)>.095&&x>.9)arc[a>.761?1:2].push([s*x,z])
  }
  for(const line of arc){
   const w=.27*k.u/k.nib;
   k.path(line,black,w+1.6);k.path(line,wall,w);
   k.path(line,cream,.57)
  }
 }
 for(const p of portals)k.at(p.x,p.z,-p.yaw,()=>{
  for(const s of sides){
   k.block(s*(p.w/2+.06),1.81,.16,3.62);
   k.rect(s*(p.w/2+.06),.04,.3,.35,tan);
   k.line(s*(p.w/2-.14),.12,s*(p.w/2-.14),.92,umber,1.4)
  }
  for(let i=0;i<=7;i++){
   const v=.98+i*.323;k.line(-p.w/2,v,p.w/2,v,umber,.8)
  }
 });
 k.block(0,3.89,11.6,.14);
 const rows=floorRowLines('house');
 rows.forEach((row,i)=>{
  const w=k.u*.33/k.nib;
  k.path(row,black,w+1.2);k.path(row,i<10?'#bd804f':i>=24?tan:'#dfb985',w);
  if(w>5)k.path(row,cream,.6)
 });
 const cuts=new Path2D();
 for(const seat of seats){
  if(seat.row.kind!=='wing'&&seat.row.kind!=='stalls')continue;
  const a=seat.yaw,u=Math.cos(a)*seat.w*.5,v=Math.sin(a)*seat.w*.5;
  cuts.moveTo(seat.x+u-.156*Math.sin(a),seat.z-v-.156*Math.cos(a));
  cuts.lineTo(seat.x+u+.156*Math.sin(a),seat.z-v+.156*Math.cos(a))
 }
 k.paint(cuts,black,.8);
 // Protect the two sub-pixel aisles; leave the cross aisle and stairs unpainted.
 for(const guide of floorGuides('house').slice(1,3))k.path(guide,'#fffae5',1.18)
}

function backstage(k:Ink){
 // Solid fly tower and aperture at the proscenium. No trial-dependent stock.
 // Twenty longitudinal planks in the repeated stage deck texture.
 for(let i=-9;i<=9;i++)k.line(i*1.1,-24,i*1.1,0,wash,.57);
 k.block(0,-24.25,22.9,.5);
 for(const s of sides){
  k.block(s*11.225,-12,.45,24);
  k.block(s*8.65,0,4.7,.32);
  for(let i=0;i<10;i++)k.rect(s*9.62,-.53-2.51*i,.28,.28,umber)
 }
 k.rect(0,-19.58,14.8,.16,tan);
 for(const s of sides)for(const [i,z] of [-3.2,-7.2,-11.4,-15.6].entries()){
  const x=s*(5.05-i*.36+1.6);
  k.block(x,z-.11,3.2,.22,oak);
  const feet=s<0&&i===3?[x+.88]:[x-.92,x+.92];
  feet.forEach((bx,j)=>{
   k.line(bx,z-.2,bx,z-1.42,black,1.4);
   k.rect(bx,z-1.51,.24,.36,tan);
   k.rect(bx,z-1.56,.26,.22,umber);
   if(!j)k.at(bx+s*.32,z-1.52,-.18,()=>k.rect(0,0,.32,.2,brass,umber,.75))
  })
 }
 k.at(-4.85,-17.35,.22,()=>{
  k.block(0,0,1.92,.72,tan);
  k.rect(-.5,0,.25,.78,oak);
  k.rect(1.38,-.18,.76,.085,umber);
  for(const s of sides)k.line(1.38+s*.3,-.37,1.38+s*.3,.01,black,1.3)
 });
 for(const z of [-10.17,-8.43])k.rect(8.47,z,.36,.28,tan);
 k.rect(8.42,-9.30,.20,2.1,oak);
 for(let i=0;i<7;i++)k.line(8.33,-10.13+i*1.66/6,8.51,-10.13+i*1.66/6,cream,.8)
}

function box(k:Ink){
 // Four blind doors, one cut through to the box. Show the swept sector and
 // parked limit of the leaf as an architectural convention, not a live state.
 k.rect(10.74,8.85,1.12,13.7,undefined,wash,.8);
 k.rect(10.74,8.85,.91,13.5,undefined,wash,.6);
 k.block(12.13,8.54,.1,13.84);
 k.block(9.38,3.23,.06,3.22);
 k.block(9.38,10.56,.06,9.8);
 for(const z of DOOR_BAYS_Z)if(z!==5.25){
  k.rect(9.435,z,.08,.82,oak);
  for(const s of sides)k.rect(9.43,z+s*.46,.14,.09,brass)
 }
 for(const z of WEST_PILASTERS_Z)k.block(9.45,z,.08,.22);
 for(const z of EAST_PILASTERS_Z)k.block(12.05,z,.06,.22);
 for(const z of SCONCE_POSITIONS_Z){
  k.line(12.08,z,11.91,z,black,1.2);
  k.line(11.91,z-.12,11.91,z+.12,umber);
  for(const s of sides)k.arc(11.91,z+s*.12,.063,0,2*pi,umber,.92,brass)
 }
 for(const s of sides){
  const x=s>0?12.08:9.41;
  k.path([[x,15.46],[x-s*.52,16.18]],black,2);
  const z=5.25+s*1.6;
  k.rect(7.68,z,.92,.1,tan);
  k.block(8.74,z,1.22,.13);
  k.block(9.19,5.25+s*1.47,.32,.32);
  k.rect(9.38,5.25+s*.435,.15,.06,oak)
 }
 for(const z of [1.62,16.18])k.at(10.745,z,0,()=>{
  facade(k,z<2?1.365:.845,0,[[0,z<2?1.52:1.48,'closed']],.12);
  k.line(0,-.074,0,.074)
 });
 k.rect(7.25,5.25,.16,3.3,oak);
 k.line(7.23,3.65,7.23,6.85,cream,.7);
 k.chair(8.52,4.35,-pi*.62);k.chair(8.58,6.32,-pi*.42);
 k.arc(DOOR_HINGE_X,DOOR_HINGE_Z,DOOR_LEAF_W,-pi/2,DOOR_MAX_ANGLE-pi/2,umber,.62);
 k.at(DOOR_HINGE_X,DOOR_HINGE_Z,DOOR_MAX_ANGLE,()=>k.rect(-.022,-.434,.04,.859,oak))
}

function stair(k:Ink){
 // Show only the inset diamonds from staircase/surface.ts. A second grid
 // at 0.51 m would beat against the map's 0.50 m scale at high magnification.
 const tile=new Path2D();
 for(const s of sides)for(let i=-4;i<=6;i++)for(let j=6;j<10;j++){
  const x=i*.51-.34,z=s*j*.51-.014,r=.083;
  if((s>0&&Math.abs(x)<.51)||(s<0&&Math.hypot(x,z+half)<.55))continue;
  tile.moveTo(x-r,z);tile.lineTo(x,z+r);tile.lineTo(x+r,z);tile.lineTo(x,z-r);tile.closePath()
 }
 k.paint(tile,umber,0,wash);
 facade(k,3.05,-5.35,[[0,2.912,'window']]);
 facade(k,3.05,5.35,[[-1.65,1.78,'closed'],[1.65,1.78,'door']]);
 for(const s of sides){
  k.block(s*3.13,0,.16,10.94);
  for(const z of [-5.35,5.35])k.block(s*(z<0?2.349:2.822),z-Math.sign(z)*.094,.521,.281);
  // Opposed risers and the shadow under the nosing, on the low side.
  for(let i=0;i<N;i++){
   const z=s*(-half+(i+.5)*going-.021);
   k.line(s*.32,z,s*3.05,z,umber,.92);
   if(k.u>23)k.line(s*.43,z-s*.044,s*2.846,z-s*.044,wash,.8);
   k.line(s*.32,z,s*.53,z,black,1.4);
   k.line(s*2.74,z,s*3.05,z,black,1.4)
  }
  k.line(s*.32,-half,s*.32,half,umber);
  k.line(s*2.846,-5.14,s*2.846,4.29,black,1.7);
  k.line(s*.43,-half,s*.43,s<0?half:5.35,black,2);
  k.line(s*.43,-half,s*.43,s<0?half:5.35,brass,.75);
  k.column(s*.43,half,.15)
 }
 k.line(-2.85,-5.14,2.85,-5.14,black,1.6);
 k.arc(0,-half,.43,pi,2*pi,black,2);
 k.arc(0,-half,.43,pi,2*pi,brass,.75);
 k.arc(-2.582,4.831,.245,0,2*pi,black,1,tan);
 k.arc(-2.582,4.831,.167,0,2*pi,umber,.85,cream)
}

function gallery(k:Ink,foyer:boolean){
 const top:Bay[]=[],bottom:Bay[]=[];
 // Inlaid strip around the perimeter; the vestibule is tiled on the bias.
 k.rect(0,0,35.62,5.02,undefined,wash,.87);
 if(!foyer&&k.u>=11){
  const tile=new Path2D();
  for(const s of sides)for(let i=-30;i<=30;i++){
   const a=i*2.7/4,lo=Math.max(-2.51,-17.81-a),hi=Math.min(2.51,17.81-a);
   tile.moveTo(a+lo,s*lo);tile.lineTo(a+hi,s*hi)
  }
  k.paint(tile,wash,.5)
 }
 for(let i=-3;i<=3;i++){
  const x=i*5.2;
  if(Math.abs(i)<=(foyer?2:1))top.push([x,foyer?2.28:2.54,'door']);
  bottom.push([x,foyer?3.29:2.54,foyer||i?'window':'door']);
 }
 facade(k,18.2,-2.9,top,.32);facade(k,18.2,2.9,bottom,.32);
 for(const s of sides){
  k.block(s*18.2,0,.25,5.8);
  for(const x of [s*2.6,s*7.8,s*13]){
   if(foyer){
    k.column(x,2.46,.218);
    k.block(x,-2.79,.44,.225);
    k.line(x,-2.68,x,-2.34,umber,1.6);
    k.arc(x,-2.34,.118,0,pi*2,umber,.85,brass)
   }else for(const z of [-2.33,2.33])k.column(x,z,.251)
  }
  if(foyer){
   for(const z of [-2.07,2.07])k.column(s*17.75,z,.205);
   k.block(s*7.8,-1.99,.75,.72,tan);
   k.arc(s*7.8,-1.99,.22,0,pi*2,black,.98,cream);
   k.rect(s*12.95,-2.16,2.08,.73,oak);
   k.block(s*12.95,-2.16,1.82,.56,tan)
  }else{
   k.line(s*1.41,.331,s*4.77,.331,umber,1.2);
   for(let i=0;i<4;i++)k.arc(s*(1.41+i*1.12),.331,.145,0,pi*2,black,.8,brass)
  }
 }
 if(foyer){
  k.at(-13.251,-1.998,0,()=>{
   const p=new Path2D();p.moveTo(0,0);p.arc(0,0,.35,-2.13,.14);p.closePath();k.paint(p,black,.73,cream);
   if(k.u>14)for(let i=1;i<5;i++){
    const a=-2.13+i*2.27/5;k.line(0,0,.34*Math.cos(a),.34*Math.sin(a),umber,.56)
   }
  })
 }else{
  k.chair(2.49,-1.25,pi,.24);
  k.block(2.49,-.24,2.17,.81,tan);
  k.rect(2.49,.044,2.05,.08,oak,black,.86)
 }
}

function dance(k:Ink){
 // The room's floor shader lays sixteen staggered boards every 3.2 m.
 const seams=new Path2D(),step=k.u<29?2:1;
 for(let i=-16;i<=16;i+=step){
  const z=i*.2;
  seams.moveTo(-4.51,z);seams.lineTo(4.51,z);
  if(k.u>=42)for(let j=-3;j<=3;j++){
   const x=1.6*(j-.31*((i+48)%3));
   if(Math.abs(x)<4.51){seams.moveTo(x,z);seams.lineTo(x,z+.2)}
  }
 }
 k.paint(seams,wash,.57);
 k.rect(0,0,9.02,6.82,undefined,wash,.86);
 facade(k,4.9,-3.8,[[0,7.62,'mirror']]);
 facade(k,4.9,3.8,[[-3.15,2.11,'window'],[0,2.08,'door'],[3.15,2.11,'window']]);
 for(const s of sides){
  k.block(s*5,0,.2,7.84);
  const x=s*4.626;
  for(let i=-3;i<=3;i++)k.line(x,i*1.09,s*4.87,i*1.09,umber,1.1);
  for(const u of [1.48,3.2,4.46])k.line(s*u,3.42,s*u,3.8,umber,1);
  const rail:Point[]=[[s*3.91,-3.4],[x,-3.4],[x,3.42],[s*1.28,3.42]];
  k.path(rail,black,2.35);k.path(rail,brass,.75)
 }
 k.at(-3.46,-1.53,0,()=>{
  for(let i=0;i<3;i++){
   const a=i*pi*2/3;k.line(0,0,.32*Math.cos(a),.32*Math.sin(a),black,1.32)
  }
  k.rect(-.31,.355,.252,.179,brass);
  k.rect(0,0,.614,.192,cream);
  k.rect(0,.109,.686,.117,oak)
 });
 k.block(-4.21,1.84,.55,1.576,tan);
 k.rect(-4.175,1.646,.57,.671,umber);
 for(let i=0;i<=4;i++)k.line(-4.44,1.36+i*.14,-3.91,1.395+i*.14,brass,.78)
}

function library(k:Ink){
 const {ROOM_HALF_W:w,ROOM_HALF_D:d,DESK_CX:x,DESK_CZ:z}=lib;
 facade(k,w,-d-.1,[[lib.WIN_CX,lib.WIN_W,'window']],.2);
 facade(k,w,d+.1,[[lib.ADMIN_DOOR_X,lib.ADMIN_DOOR_W,'closed']],.2);
 for(const s of sides)k.block(s*(w+.1),0,.2,2*d+.4);
 lib.STATIC_OBSTACLES.slice(0,7).forEach(([l,r,t,b],i)=>{
  const cx=(l+r)/2,cz=(t+b)/2;
  if(i<3){
   // The tops of the cases are cut away to reveal their shelf rhythm.
   const length=i===2?r-l:b-t,depth=i===2?b-t:r-l;
   k.at(cx,cz,i===2?0:i===0?-pi/2:pi/2,()=>{
    k.rect(0,0,length,depth,oak);
    const n=i===0?3:2,span=length/n;
    for(let j=0;j<n;j++){
     const a=-length/2+span*j+.044;
     k.rect(a+span/2-.044,0,span-.088,depth-.13,tan,umber,.86);
     for(let v=.065,f=0;v<span-.125;v+=.068+.015*(f++%4)){
      const h=depth/2-.072;
      k.line(a+v,-h,a+v+.017*(f%3),h,f%4?umber:black,f%3?.62:1.1)
     }
    }
   })
  }else if(i===3){
   k.block(cx,cz,r-l,b-t);
   k.rect(cx-.05,cz,r-l-.1,b-t-.46,umber);
   for(let j=-3;j<=3;j++)k.line(cx-.22,cz+j*.11,cx+.10,cz+j*.11,brass,.78)
  }else{
   k.block(cx,cz,r-l,b-t,tan);
   if(i===4)for(const s of sides)k.rect(cx+s*.32,cz,.06,b-t,oak)
  }
 });
 k.block(x,z,lib.DESK_W+.04,lib.DESK_D+.04);
 k.rect(x,z,1.22,.62,tan,umber,.9);
 k.arc(lib.LAMP_X,lib.LAMP_Z,.13,0,2*pi,black,1,brass);
 k.arc(lib.LAMP_X,lib.LAMP_Z,.045,0,2*pi,umber,.85,cream);
 k.at(-.22,-.34,-.18,()=>{k.rect(0,0,.39,.285,cream);k.line(0,-.14,0,.14,umber,.7)});
 k.at(.205,-.455,.22,()=>k.rect(0,0,.255,.335,brass,umber,.72));
 k.at(.255,-.498,.04,()=>k.rect(0,0,.252,.332,cream,umber,.72));
 k.rect(.5,-.74,.092,.092,umber);
 k.at(.47,-.39,.202,()=>k.rect(0,0,.068,.24,brass,umber,.66));
 k.at(lib.CHAIR_X,lib.CHAIR_Z,-lib.CHAIR_YAW,()=>{
  k.rect(0,0,.45,.43,tan);
  k.rect(0,0,.38,.35,brass,umber,.75);
  k.rect(0,.19,.42,.04,umber)
 })
}

// Street metres. Keep the walkable strip open even where the route
// between two fallen stones is only a couple of pixels across. A pale
// wash models the margin of the survey, never a wall across the steps.
const apron=1.1;
function forecourt(k:Ink,damaged:boolean){
 const [a,,b,far]=frontBounds,L=a-apron,R=b+apron;
 const edge=damaged?frontStrip:[[a,0,far],[b,0,far]] as const;
 const quiet=new Path2D();
 quiet.rect(L,-.74,R-L,8.1025+.74);
 quiet.moveTo(edge[0][0],edge[0][2]);
 for(const [x,,back] of edge)quiet.lineTo(x,back);
 for(let i=frontStrip.length-1;i>=0;i--)quiet.lineTo(frontStrip[i][0],frontStrip[i][1]);
 quiet.closePath(); // opposite winding keeps the surveyed ground transparent
 k.paint(quiet,umber,0,'rgba(109,64,37,.105)');

 // Short, tapering hachures outside the lower cut. They describe the
 // unwalkable apron without inventing a barrier or obscuring the path.
 const hachure=new Path2D(),step=4.15*k.nib/k.u;
 let offset=.47*step,tick=0;
 for(let i=1;i<edge.length;i++){
  const [x,,z]=edge[i-1],p=edge[i];
  const dx=p[0]-x,dz=p[2]-z,len=Math.hypot(dx,dz);
  for(;offset<len;offset+=step){
   const X=x+dx*offset/len,Z=z+dz*offset/len;
   const h=(tick++%3?.173:.325)+1.72/k.u,u=-dz/len,v=dx/len;
   hachure.moveTo(X+.9*u/k.u,Z+.9*v/k.u);
   hachure.lineTo(X+h*u,Z+h*v)
  }
  offset-=len
 }
 k.paint(hachure,'rgba(109,64,37,.43)',.64);

 // The three nosings in street/facade. Leave the long cut open on
 // both ends. The thin middle line crosses the passable band.
 for(const z of [.02,.495,.835]){
  k.line(L,z,R,z,z===.835?umber:'rgba(104,60,35,.64)',z===.495?(k.u>26?.71:.45):1.04);
  if(k.u>=28)k.line(L,z-.048,R,z-.048,cream,.72)
 }
 // Two whole masonry piers and the two cropped returns. Each opening
 // is 3.16 m wide, on 5.2 m centres. Show the archivolt above the cut
 // in a broken hairline. Leave the central arcade free for the exit.
 for(const x of [-13,-7.8,-2.6,2.6]){
  k.block(x,-.37,2.04,.74);
  k.rect(x,.04,2.083,.124,tan,umber,.95);
  if(k.u>=28){
   k.line(x,-.74,x,0,umber,.9);
   k.line(x-1.02,-.13,x+1.02,-.13,umber,1.1)
  }
 }
 for(const x of [-10.4,-5.2,0]){
  for(const s of sides){
   k.rect(x+s*1.665,.046,.17,.105,brass,black,1.12);
   k.line(x+s*1.58,-.74,x+s*1.58,.0985,black,1.18);
   for(let j=0;j<(x===0?3:6);j++){
    const t=1.58-.266*j;
    k.line(x+s*t,-.283,x+s*(t-.167),-.283,umber,.71)
   }
  }
 }

 // The cut ends at the real kerb of street/street. Beyond it a sliver
 // of the first exposed course of setts (the stagger in street/surface).
 const joints=new Path2D();
 for(const j of [40,41]){
  const z=(j+1)/4.9;
  joints.moveTo(L,z);joints.lineTo(R,z);
  for(let i=Math.ceil(2.7*L);i<=2.7*R;i++){
   const x=(i+(j%2)/2)/2.7;
   joints.moveTo(x,Math.max(8.3255,j/4.9));joints.lineTo(x,z)
  }
 }
 k.paint(joints,umber,.68);
 for(let i=0;i<54;i++){
  const x=-18.04+i*.681;
  if(x+.333<L||x-.333>R)continue;
  k.rect(x,8.214,.666,.223,i%3?tan:brass,umber,.82);
  if(k.u>26)k.line(x-.296,8.15,x+.29,8.15,cream,.72)
 }
 for(const s of sides)for(let i=0;i<8;i++){
  const x=s*(1.42+i*2.24);
  if(x<L||x>R)continue;
  k.arc(x,7.89,.163,0,2*pi,black,1.09,umber);
  k.arc(x,7.89,.118,0,2*pi,black,.65,brass);
  if(k.u>=25)k.arc(x,7.89,.077,pi,1.54*pi,cream,.85)
 }
}

/** Independent surveyed sets. The caller owns the paper, walkable area, live
 * obstacles and labels. Reserve space for the curb around the forecourt. */
export function drawPlanInk(ctx:CanvasRenderingContext2D,room:WalkRoom,
 project:(x:number,z:number)=>[number,number],unit:number,damaged=true):void{
 if(!(unit>0&&Number.isFinite(unit)))return;
 const [x,z,r,b]=walkBounds(room);
 const margin=(room==='forecourt'?apron:room==='backstage'||room==='foyer'||room==='dance'||room==='vestibule'?.95:.45)+4/unit;
 const stroke=ctx.strokeStyle,fill=ctx.fillStyle;
 ctx.save();
 try{
  ctx.translate(...project(0,0));ctx.scale(unit,unit);
  const edge=new Path2D();edge.rect(x-margin,z-margin,r-x+margin*2,b-z+margin*2);ctx.clip(edge);
  ctx.lineCap='butt';ctx.lineJoin='round';ctx.setLineDash([]);
  const k=new Ink(ctx,unit);
  switch(room){
   case 'house':auditorium(k);break;
   case 'backstage':backstage(k);break;
   case 'box':box(k);break;
   case 'staircase':stair(k);break;
   case 'foyer':case 'vestibule':gallery(k,room==='foyer');break;
   case 'dance':dance(k);break;
   case 'library':library(k);break;
   case 'forecourt':forecourt(k,damaged);break
  }
 }finally{
  ctx.restore();
  // Some Canvas2D hosts keep a separate JS cache of the last CSS colours.
  if(ctx.strokeStyle!==stroke)ctx.strokeStyle=stroke;
  if(ctx.fillStyle!==fill)ctx.fillStyle=fill
 }
}
