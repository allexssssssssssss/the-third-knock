import { SITE } from '../contracts';

export interface Piece {
  readonly x:number; readonly y:number; readonly z:number;
  readonly w:number; readonly h:number; readonly length:number;
  readonly yaw:number;
}

// The original 17 cuts in instance order (240…256), in metres. Keep the
// stock independent of the number of streets or draws in the city generator.
const lengths=[
  3.2420625822618603, 3.5211225679144262, 2.8839689517393707, 2.7605510173365473,
  3.8805998476222157, 3.838691801391542, 3.622202614881098, 3.258402128331363,
  3.2369396375492214, 2.863969870470464, 3.2041695887222885, 2.766894814185798,
  2.5927286805585026, 3.896669909916818, 3.9242119142785667, 4.176562522165478,
  3.661254330165684
] as const;

function layOutStalls(){
  const beams:Piece[]=new Array(lengths.length);
  const pads:Piece[]=[];
  function crib(x:number,z:number,yaw:number,lower:number[],upper:number[]){
    const c=Math.cos(yaw),s=Math.sin(yaw), pitch=.244;
    const h=.206, width=.19, bottom=.098, spacer=.054;
    const cut=(u:number,y:number,v:number,w:number,h:number,length:number):Piece=>({
      x:x+c*u+s*v,y:SITE.floor+y,z:z-s*u+c*v,w,h,length,yaw
    });
    const bearerWidth=(lower.length-1)*pitch+width+.124;
    for(const seat of [-.978,.978]){
      pads.push(cut(0,bottom/2,seat,bearerWidth,bottom,.169));
      pads.push(cut(0,bottom+h+spacer/2,seat,bearerWidth-.028,spacer,.136));
    }
    const row=(pieces:number[],y:number)=>pieces.forEach((id,index)=>{
      const u=(index-(pieces.length-1)/2)*pitch;
      // Stagger the ends, keeping every board astride both bearers.
      beams[id]=cut(u,y,((id*7)%11-5)*.021,width,h,lengths[id]);
    });
    row(lower,bottom+h/2);
    row(upper,bottom+h+spacer+h/2);
  }
  crib(-2.76,7.56, .059,[4,10],[2,12]);
  crib( 2.75,7.77,-.069,[5,13],[11,3]);
  crib(-2.58,13.43,-.035,[14,6,16],[0,8]);
  crib( 2.69,13.79, .046,[15,1],[9,7]);
  return {beams,pads};
}

/** One placement shared by the old instance batch and its new dunnage. */
export const stallsStock=layOutStalls();

// Stage coordinates below are measured along the inclined deck. Original
// scaffold members retain their own materials, UVs and cross sections.
export const stageRake=Math.atan(1/24);
export const stageMembers=[
  {x:3.2,y:.17,z:-6.2,w:.18,h:.18,length:3.8},
  {x:3.6,y:.17,z:-6.2,w:.18,h:.18,length:3.8},
  {x:3.4,y:.04,z:-5.0,w:1.1,h:.08,length:.45},
  {x:3.4,y:.04,z:-7.4,w:1.1,h:.08,length:.45}
] as const;
