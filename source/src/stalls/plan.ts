export type Seating='velvet'|'cane'|'oak';
export type Aisles='centre'|'side'|'cross';
export type Place={row:number;column:number;x:number;z:number;yaw:number;id:number};
export const floor=-1;
export const sideX=4.65, crossZ=10.49;
export const paths:Aisles[]=['centre','side','cross'];

// Lower tier: rx=7.22−0.10, rz=8.60−0.10. Reserve space for the
// ornaments and the whole rotated footprint, not just the seat centre.
function arrange(plan:Aisles){
  const seats:Place[]=[];
  for(let row=0;row<13;row++){
    if(plan==='cross'&&(row===5||row===6))continue;
    for(let column=0;column<8;column++){
      if(plan!=='centre'&&(column===4||column===5))continue;
      const a=1.77+.64*column;
      const z=5.78+.94*row-.022*a*a;
      if(Math.hypot(a+.42,Math.max(0,z+.42-10.3)*7.12/8.5)>6.92)continue;
      // Bell-shaped clearance around the lowered chandelier, arms included.
      if(Math.hypot(a,z-10.3)<2.90)continue;
      for(const sign of [-1,1]){
        const x=sign*a;
        seats.push({row,column,x,z,yaw:Math.atan(.044*x),id:row*16+2*column+(sign>0?1:0)});
      }
    }
  }
  return seats;
}
export const layouts={centre:arrange('centre'),side:arrange('side'),cross:arrange('cross')};
export function seatCount(aisles:Aisles){return layouts[aisles].length}

// Fixed per address: removing a row never changes the tones or the
// distribution of fragments elsewhere.
export function noise(id:number){
  const n=Math.sin(id*131.71+18.73)*41737.374;
  return n-Math.floor(n);
}
