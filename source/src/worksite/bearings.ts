import { SITE } from '../contracts';
import { stageMembers, stallsStock } from './stock';
import { inclinedDeck } from './rake';
import { Frame, Joinery } from './joinery';

const oak=0x875938, heart=0x72482f, cut=0xb17a4d, dark=0x50372b;
const floor=SITE.floor;
const boards=[0xa76d44,0x96623e,0x9c6c47,0x815438,0xaf794e];

/** The ground goes outside the open shell, never through the stage cellars.
 * The lower galleries rest on the top of a boarded continuous sill. */
export function undercroft(j:Joinery,high:boolean) {
  j.block(0,-1.28,13.3,48,.22,26.6,0x685342);
  for(const side of [-1,1]){
    j.block(side*11.35,-1.085,10.6,4.1,.17,21.2,0x5c4232);
    // The permanent pit lining stops at +.20. A replaceable, dull timber
    // cap protects that edge while stock is being carried across the apron.
    j.block(side*5.8,.217,2.555,.245,.034,2.82,0x6a4834);
    for(const z of [1.50,2.78,3.54])j.block(side*5.8,.236,z,.02,.004,.023,0x4b3529);
    // Stair landing beyond the solid orchestra skirt. The outer wall returns
    // to the masonry and ends against the unfinished first bay at z=3.60.
    for(const z of [1.50,3.43]){
      for(const x of [6.8,8.96])j.block(side*x,-.67,z,.18,.66,.18,oak);
      j.block(side*7.9,-.249,z,2.77,.182,.2,heart);
    }
    const n=high?12:8;
    for(let i=0;i<n;i++)j.block(side*(6.55+(i+.5)*2.65/n),-.105,2.45,
      2.65/n-.005,.106,2.296,boards[i%5]);
    for(const z of [1.53,3.39])j.block(side*6.66,.47,z,.12,1.05,.12,heart);
    j.block(side*6.66,1.053,2.46,.136,.116,2.14,cut);
    j.brace([side*6.56,.09,1.53],[side*6.56,.955,3.39],.085,.087,oak);

    // Outside the first return, behind the box posts. Leave the existing
    // openings at the front of the tier open to light and depth.
    for(const z of [3.71,5.25,6.83])j.block(side*9.462,2.65,z,.136,7.3,.15,heart);
    for(const y of [-.04,3.02,6.21])j.block(side*9.468,y,5.26,.162,.148,3.38,oak);
    j.brace([side*9.362,.12,3.71],[side*9.362,2.95,6.83],.089,.084,oak);
    j.brace([side*9.362,3.12,6.83],[side*9.362,6.07,3.71],.089,.084,oak);
    const courses=high?21:13;
    for(let i=0;i<courses;i++){
      const y=floor+(i+.5)*6.26/courses;
      const h=6.26/courses-.004;
      j.block(side*9.243,y,1.82,.08,h,3.58,boards[(i*3)%5]);
      j.block(side*10.15,y,.025,1.8,h,.077,boards[(i*3+1)%5]);
      j.block(side*9.572,floor+(i+.5)*7.3/courses,5.26,.084,7.3/courses-.002,3.38,
        i%3?0x76513a:0x684731);
    }
    for(const z of [.155,1.32,3.43]){
      // The vestibule skirt already rises to +.12 at z < 1.30.
      const foot=z<1.50?.12:-.052;
      j.block(side*9.11,(5.26+foot)*.5,z,.186,5.26-foot,.18,heart);
    }
    j.block(side*9.07,2.98,1.82,.24,.21,3.63,oak);
    j.brace([side*8.95,.28,3.43],[side*8.95,2.89,.155],.147,.13,cut);
    j.brace([side*8.95,3.11,.155],[side*8.95,5.11,3.43],.132,.13,oak);

    j.block(side*7.53,-.547,6.95,.32,.906,6.7,dark);
    for(const x of [7.28,9.0]){
      j.block(side*x,-.173,6.95,.188,.166,6.7,oak);
      for(let k=0;k<6;k++){
        const z=3.7+k*1.3;
        j.block(side*x,-.628,z,.17,.744,.171,heart);
        if(k<5 && x<8)j.brace([side*7.335,-.94,z],[side*7.335,-.295,z+1.3],.108,.11,oak);
      }
    }
  }
  j.block(0,.217,3.85,11.355,.034,.232,0x76503a);
  // Faceted stone course follows the rear of the horseshoe under the joists.
  const n=high?24:12;
  for(let i=0;i<n;i++){
    const a=Math.PI*i/n,b=Math.PI*(i+1)/n;
    const ax=Math.cos(a)*7.4, az=10.3+Math.sin(a)*8.74;
    const bx=Math.cos(b)*7.4, bz=10.3+Math.sin(b)*8.74;
    j.block(0,-.55,0,.49,.9,Math.hypot(ax-bx,az-bz)+.035,i%2?0x664938:0x735545,
        new Frame(.5*(ax+bx),.5*(az+bz),Math.atan2(bx-ax,bz-az)));
  }
}

/** Cross-bearers and floor contact for the exact stock in SectionHouse.
 * Both lengths of stage timber already rest on their own pair of sleepers. */
function packing(j:Joinery,ao:Joinery) {
  for(const p of stallsStock.pads){
    const frame=new Frame(p.x,p.z,p.yaw);
    const bottom=p.y<floor+.15;
    j.block(0,p.y,0,p.w,p.h,p.length,bottom?heart:cut,frame);
    if(bottom)ao.contact(0,floor,0,p.w*.85,.29,.64,frame);
  }
  for(const b of stallsStock.beams)if(b.y<floor+.25)
    ao.contact(.02,floor,.03,.29,b.length*.65,.39,new Frame(b.x,b.z,b.yaw));
  for(const b of stageMembers)if(b.w<.2)
    ao.contact(b.x,0,b.z,.23,2.35,.52,inclinedDeck);
}

/** Complete the existing construction tower and the empty fly-house walls.
 * Uprights spring from the actual deck. No static roof is added above them. */
export function scaffold(j:Joinery,ao:Joinery,high:boolean){
  packing(j,ao);
  for(const [a,b] of [[-.975,3.11],[3.3,6.71],[6.9,10.11]]){
    j.brace([-5.2,a+.1,12.065],[-3.5,b-.1,12.065],.14,.095,oak);
    j.brace([-5.33,b-.1,12.2],[-5.33,a+.1,14.2],.109,.12,heart);
    if(high)j.brace([-3.5,a+.1,14.335],[-5.2,b-.1,14.335],.13,.09,oak);
  }
  for(const x of [-5.2,-3.5])for(const z of [12.2,14.2])ao.contact(x,floor,z,.53,.44,.55);
  const deck=new Frame(0,0,0,true);
  for(const s of [-1,1]){
    const bays=high?7:5, step=22/bays;
    for(let k=0;k<=bays;k++){
      const z=-1-step*k;
      for(const x of [9.58,10.79]){
        j.block(s*x,2.29,z,.17,4.58,.17,k%2?oak:heart,deck);
        ao.contact(s*x,0,z,.51,.51,.62,deck);
      }
      j.block(s*10.185,3.025,z,1.56,.157,.16,oak,deck);
      if(k<bays){
        const y=k%2?.15:2.86;
        j.brace(deck.at(s*9.439,y,z),deck.at(s*9.439,3.01-y,z-step),.123,.12,cut);
        j.block(s*9.58,3.865,z-step/2,.095,.102,step,oak,deck);
        if(k!==bays-2)for(let i=0;i<(high?4:2);i++)
          j.block(s*(9.672+(i+.5)*1.02/(high?4:2)),3.147,z-step/2,
            1.02/(high?4:2)-.009,.087,step-.012,boards[(k+i)%5],deck);
      }
    }
  }
  for(let i=0;i<7;i++){
    const x=(i-3)*3.1;
    j.block(x,2.03,-23.72,.21,4.06,.185,heart,deck);
    if(i<6)j.brace(deck.at(x,.28,-23.57),deck.at(x+3.1,3.3,-23.57),.138,.118,oak);
  }
  j.block(0,3.62,-23.72,19.1,.215,.224,cut,deck);
  // The outer edges of both stiles meet the working platform's front lip
  // (x=9.6765, y=3.19 above the rake). Carry the ends above the landing.
  const lean=(9.6765-8.27-.079/2)/3.19;
  for(const z of [-8.28,-7.75]){
    j.block(8.27,1.75,z,.079,3.5,.087,cut,deck,lean*3.5);
    ao.contact(8.27,0,z,.19,.16,.66,deck);
  }
  for(let i=0;i<10;i++){
    const y=.246+.305*i;
    j.block(8.27+y*lean,y,-8.015,.083,.061,.55,i%3?oak:cut,deck);
  }
}
