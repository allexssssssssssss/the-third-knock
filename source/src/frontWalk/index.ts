/** The central arcade, the two long treads and the west pavement,
 * in street metres. One footprint for both visits, including the heavy
 * pieces in gallery_remains. This is a playable reconstruction. */
export const frontBounds:readonly [number,number,number,number]=[-11.7,-.66,.72,7.25];

type Entry={id:'pavement'|'porch';x:number;z:number;yaw:number;pitch?:number;fov?:number};
export const frontEntries:readonly Entry[]=[
 {id:'pavement',x:-9.55,z:7.18,yaw:.846,pitch:.135,fov:72},
 {id:'porch',x:0,z:-.35,yaw:Math.PI}
];

// Sections [x, minZ, maxZ]. The pavement stops before the bollards.
// Follow the available recesses in the masonry and the fallen stones
// rather than projecting the whole width of the rubble onto the stair.
export const frontStrip:readonly (readonly [number,number,number])[]=[
 [-11.7,.38,7.25],[-8.55,.38,7.25],[-8.25,.38,7.17],[-8.08,.38,6.94],
 [-8.07,.38,1.20],[-7.95,.38,.85],[-7.66,.38,.565],[-7.50,.38,.49],
 [-7.28,.38,.475],[-7.06,.38,.488],[-6.81,.38,.583],[-6.67,.38,.555],
 [-6.47,.247,.48],[-6.24,.138,.44],[-6,.133,.47],[-5.78,.113,.558],
 [-5.62,.113,.735],[-5.45,.113,1.156],[-5.22,.113,1.70],[-4.59,.113,1.868],
 [-4.18,.156,1.82],[-3.94,.286,1.71],[-3.72,.38,1.49],[-3.37,.38,1.24],
 [-3.12,.38,1.128],[-2.60,.38,.92],[-2.08,.38,.78],[-1.52,.38,.685],
 [-1.36,.327,.625],[-1.18,.104,.566],[-1.04,.03,.56],[-.89,-.135,.567],
 [-.72,-.66,.62],[-.51,-.66,.746],[-.338,-.66,.977],[-.202,-.66,1.266],
 [0,-.66,1.31],[.252,-.66,1.227],[.48,-.66,.65],[.72,-.66,.49]
];

function span(x:number){
 let lo=0,hi=frontStrip.length-1;
 while(hi>lo+1){
  const i=(hi+lo)>>1;
  if(frontStrip[i][0]<=x)lo=i;else hi=i
 }
 return lo
}

function limit(x:number,lo:number,edge:1|2){
 const a=frontStrip[lo],b=frontStrip[lo+1];
 if(x===b[0])return b[edge];
 return a[edge]+(b[edge]-a[edge])*((x-a[0])/(b[0]-a[0]))
}

/** A torn iron canopy starts appearing at foyer.collapse >= .41,
 * before loose masonry reaches the forecourt. Use the same narrow path
 * for both phases of this failure. A sound canopy leaves the walk open. */
export function canStroll(x:number,z:number,damaged=true):boolean{
 if(!(x>=frontBounds[0]&&x<=frontBounds[2]&&z>=frontBounds[1]&&z<=frontBounds[3]))return false;
 const i=span(x);
 return z>=limit(x,i,1)&&(!damaged||z<=limit(x,i,2))
}

function step(z:number,edge:number,half:number){
 const u=Math.max(0,Math.min(1,.5+.5*(z-edge)/half));
 return u*u*(3-2*u)
}

// The vestibule floor ends at z=.020 and the first stone begins at
// .025. Bridge the 5 mm joint as the sole does. The eye follows a stride
// centred on each nosing without accumulating state on a reverse walk.
export function frontEye(_x:number,z:number):number{
 return 1.62+.494-.0235*step(z,.0225,.108)-.14*step(z,.495,.166)-.1585*step(z,.835,.184)
}

// This horizontal line is inside every measured section, also after the loss.
export const frontTread=.422;

/** From the porch to the pavement. Round off the two turns, staying on
 * the same tread between the arches instead of bobbing up and down. */
export const frontKnots:readonly {x:number;z:number}[]=[
 {x:0,z:-.35},{x:0,z:-.034},{x:-.068,z:.172},{x:-.237,z:.345},
 {x:-.465,z:.419},{x:-.822,z:frontTread},{x:-7.86,z:frontTread},
 {x:-8.35,z:.516},{x:-8.82,z:.779},{x:-9.19,z:1.192},
 {x:-9.443,z:1.712},{x:-9.55,z:2.295},{x:-9.55,z:7.18}
];

// A gentler diagonal across the actual paving while the shelter is intact.
export const openKnots:readonly {x:number;z:number}[]=[
 {x:0,z:-.35},{x:0,z:.138},{x:-.086,z:.58},{x:-.298,z:.955},
 {x:-.594,z:1.247},{x:-1.002,z:1.57},{x:-9.55,z:7.18}
];

/** Reconcile an existing position when switching to the narrower visit.
 * Project onto the outline, not simply onto its Z section. This keeps an
 * observer near the west pavement on the pavement when that is nearer. */
export function nearestFront(x:number,z:number):{x:number;z:number}{
 if(!Number.isFinite(x)||!Number.isFinite(z))return {x:0,z:-.35};
 if(canStroll(x,z))return {x,z};
 let best=Infinity,bx=0,bz=-.35;
 function project(ax:number,az:number,cx:number,cz:number){
  const dx=cx-ax,dz=cz-az;
  const t=Math.min(1,Math.max(0,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));
  const u=t===1?cx:ax+t*dx,v=t===1?cz:az+t*dz;
  const d=(u-x)**2+(v-z)**2;
  if(d<best){best=d;bx=u;bz=v}
 }
 for(let i=1;i<frontStrip.length;i++){
  const a=frontStrip[i-1],b=frontStrip[i];
  project(a[0],a[1],b[0],b[1]);
  project(a[0],a[2],b[0],b[2])
 }
 for(const i of [0,frontStrip.length-1]){
  const p=frontStrip[i];
  project(p[0],p[1],p[0],p[2])
 }
 // On the nearly vertical return, rounding X alone can put a mathematically
 // exact projection a few picometres beyond the Z test.
 const i=span(bx);
 return {x:bx,z:Math.min(limit(bx,i,2),Math.max(limit(bx,i,1),bz))}
}
