// Two opposing flights. Distances include half a going beyond each end riser.
export const N=20, rise=.16,going=.285, half=2.85, mid=3.2, height=6.4;
export const stairBounds:readonly [number,number,number,number]=[-3.05,-5.35,3.05,5.35];
export const stairEntries:readonly {id:'lower'|'upper',x:number,z:number,yaw:number}[]=[
  {id:'lower',x:-1.68,z:4.62,yaw:0},{id:'upper',x:1.68,z:4.62,yaw:0}
];

export function canClimb(x:number,z:number){
  if(!Number.isFinite(x)||!Number.isFinite(z)||Math.abs(x)>2.55||z< -4.79||z>4.89)return false;
  // Clear the umbrella stand and curved handles on the vestibule side.
  if(x< -2.0&&z>4.17)return false;
  if(z<=-half)return x*x+(z+half)**2>=.79**2;
  // Wider exclusion at the carved end posts.
  return Math.abs(x)>=(z>2.41?.83:.79);
}

// Integrate a trapezoidal velocity instead of rounding to the nearest nosing.
// Constant derivative in the middle, horizontal tangents on both landings.
export function stairEye(x:number,z:number){
  const length=2*half,blend=.13;
  const t=Number.isFinite(z)?Math.min(length,Math.max(0,z+half)):0;
  const dist=t<blend?t*t/(2*blend):t>length-blend?
    length-blend-(length-t)**2/(2*blend):t-blend/2;
  return 1.61+mid+(x<0?-1:1)*mid*dist/(length-blend);
}
