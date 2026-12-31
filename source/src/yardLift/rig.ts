import {Joinery,type Point} from '../worksite/joinery';
import {SITE} from '../contracts';

// Relative z=0 is the line of the hoist, on the stage side of the tower.
// The working platform starts at z=12.05, the post at 12.11.
export const plane=11.903;
export const fallX=-1.375, pitch=.182, cord=.022;
export const headX=fallX-pitch,headY=9.25;
export const winchX=-3.045,winchY=3.925;
export const eyeY=1.024;
const postX=-3.5,foot=SITE.floor,beamBase=9.67;
const oak=0xa36636, walnut=0x70432b, cut=0xd49c57, iron=0x4d3c30;
const rub=0xb48954,hemp=0xddae67,shade=0x3c2b20;
const tau=2*Math.PI;
const departure=Math.atan2(headX-winchX,winchY-headY);

// Rings are perpendicular to Z. Cotters, shaft and the cheeks are all
// surfaces of revolution, with a compact bevel on the visible end.
function spindle(j:Joinery,n:number,x:number,y:number,profile:number[],tint:number[],angles?:number[]){
  let last:Point[]=[];
  for(let i=0;i<profile.length;i+=2){
    const ring:Point[]=[],z=profile[i],r=profile[i+1];
    for(let k=0;k<n;k++){
      const a=angles?.[k]??tau*k/n;
      ring.push([x+r*Math.cos(a),y+r*Math.sin(a),z]);
    }
    if(i)for(let k=0;k<n;k++){
      const l=(k+1)%n;
      j.face(last[k],last[l],ring[l],ring[k],tint[i/2-1]);
    }
    if(!i||i===profile.length-2)for(let k=0;k<n/2-1;k++){
      const l=n-1-k;
      if(i)j.face(ring[k],ring[k+1],ring[l-1],ring[l],tint.at(-1)!);
      else j.face(ring[l],ring[l-1],ring[k+1],ring[k],tint[0],.72);
    }
    last=ring;
  }
}

/** A planar sweep, using a fitted radial normal around each bend.
 * A prescribed normal keeps both ends precisely tangent to the sheave. */
function run(j:Joinery,path:Point[],radius:number,n:number,tint:number,
             normals?:number[],hoop=false,across=false){
  let prev:Point[]=[],length=0;
  const last=path.length-1;
  for(let i=0;i<path.length;i++){
    const [x,y,z]=path[i],a=path[i-1]??path[0],b=path[i+1]??path[last];
    const normal=normals?.[i]??Math.atan2(a[0]-b[0],b[1]-a[1]);
    const next:Point[]=[];
    for(let k=0;k<n;k++){
      const angle=tau*k/n,r=radius*Math.cos(angle)*(across?Math.SQRT2:1);
      const u=x+r*Math.cos(normal),v=y+r*Math.sin(normal),w=z+radius*Math.sin(angle);
      next.push(across?[w,v,u]:[u,v,w]);
    }
    if(i){
      const end=length+Math.hypot(x-a[0],y-a[1],z-a[2]);
      for(let k=0;k<n;k++){
        const l=(k+1)%n;
        if(hoop)j.face(prev[k],next[k],next[l],prev[l],tint);
        else j.cord(prev[k],next[k],next[l],prev[l],tint,.93,length,end,k,n);
      }
      length=end;
    }
    prev=next;
  }
}

export function standard(high:boolean){
  const j=new Joinery(high?1216:864),n=high?14:8;
  const shoe=foot+.16;
  // Continuous mast on its own sleeper. Two closers meet the tower's
  // existing right post and the first platform at different heights.
  j.block(postX,foot+.08,0,.43,.16,.29,walnut);
  j.block(postX,(shoe+beamBase)/2,0,.214,beamBase-shoe,.25,oak);
  j.block(postX,3.2,(.125+12.05-plane)/2,.182,.14,12.05-plane-.125,walnut);
  j.block(postX,2.96,(.125+12.11-plane)/2,.174,.21,12.11-plane-.125,cut);
  for(const y of [2.96,3.2,7.14,9.52]){
    for(const sign of [-1,1])j.block(postX+sign*.114,y,0,.014,.063,.25,iron);
    j.block(postX,y,-.132,.242,.063,.014,iron);
    if(y>3.2)j.block(postX,y,.132,.242,.063,.014,iron);
  }
  // Square bearing at the post and a housed knee under the outreach.
  j.block(-2.485,beamBase+.119,0,2.99,.238,.238,oak);
  j.block(-.983,beamBase+.119,0,.014,.23,.228,cut);
  const knee=(x:number,y:number,z:number):Point=>[x,y,z];
  for(const z of [-.072,.072]){
    j.face(knee(-3.393,7.24,z),knee(-3.393,7.53,z),knee(-2.12,beamBase,z),
      knee(-1.95,beamBase,z),cut,.93);
  }
  for(const [bottom,x] of [[7.24,-1.95],[7.53,-2.12]])
    j.face(knee(-3.393,bottom,-.072),knee(x,beamBase,-.072),knee(x,beamBase,.072),
      knee(-3.393,bottom,.072),walnut);
  // A backstay returns to the secured face of the outer upright.
  j.block(-5.2,3.01,(12.11-plane)/2,.204,.177,12.11-plane,iron);
  run(j,[[-5.2,3.01,0],[-3.855,9.655,0]],.019,high?8:4,0xa57541);
  for(const s of [-1,1])j.block(-3.843,9.789,s*.126,.082,.238,.014,iron);
  for(const y of [9.662,9.916])j.block(-3.843,y,0,.082,.016,.266,iron);
  // Bracket cheeks touch the two sides of the post, clear of the stage-side
  // upright and the rotating winding drum.
  for(const sign of [-1,1]){
    j.block(-3.241,winchY,sign*.154,.68,.193,.058,walnut);
    j.block(-3.50,winchY,sign*.188,.086,.133,.01,iron);
    j.block(-3.50,winchY,sign*.196,.038,.036,.006,rub);
  }
  // The two wooden cheeks are separated by a real rope channel. The strap
  // bears on the head timber, with a small iron pin at each end.
  const wheel=Array.from({length:2*n},(_,i)=>i<=n?departure*i/n:departure+(tau-departure)*(i-n)/n);
  spindle(j,2*n,headX,headY,[-.031,pitch-cord,.031,pitch-cord],[walnut],wheel);
  for(const sign of [-1,1]){
    const a=sign>0?.031:-.088;
    spindle(j,n,headX,headY,[a,.194,a+.01,.213,a+.047,.213,a+.057,.194],[oak,walnut,cut,oak]);
    j.block(headX,9.431,sign*.102,.092,.434,.028,iron);
    j.block(headX,9.778,sign*.13,.098,.26,.022,iron);
    j.block(headX,9.79,sign*.145,.044,.046,.008,rub);
  }
  j.block(headX,9.659,0,.102,.022,.282,iron);
  j.block(headX,9.921,0,.098,.026,.282,iron);
  spindle(j,high?10:6,headX,headY,[.116,.065,.132,.067,.145,.048],[iron,rub,shade]);
  // The delivery rope leaves vertically. The return is the outside tangent
  // to two circles with the same effective winding radius.
  const angles=wheel.slice(0,n+1);
  const points:Point[]=angles.map(a=>[headX+pitch*Math.cos(a),headY+pitch*Math.sin(a),0]);
  points.push([winchX+pitch*Math.cos(departure),winchY+pitch*Math.sin(departure),0]);
  angles.push(departure);
  run(j,points,cord,high?8:4,hemp,angles);
  return j.finish();
}

export function barrel(high:boolean){
  const j=new Joinery(high?1104:576),n=high?14:8;
  spindle(j,n,0,0,[-.224,.056,-.114,.056,-.114,.203,-.089,.20,-.089,.16,
    .089,.16,.089,.20,.114,.203,.114,.056,.22,.056],[iron,oak,cut,walnut,oak,walnut,cut,oak,iron]);
  // The wound stock stays circular. A short crossed windlass turns with
  // the shaft, on the audience side of the bearings.
  for(let k=-1;k<=1;k++){
    const path:Point[]=[],angles:number[]=[];
    for(let i=0;i<=n;i++){
      const a=tau*i/n;
      path.push([pitch*Math.cos(a),pitch*Math.sin(a),k*.044]);angles.push(a);
    }
    run(j,path,cord,high?6:4,0xb9874b,angles);
  }
  j.block(0,0,.241,.603,.057,.042,cut);
  j.block(0,0,.284,.06,.584,.044,oak);
  spindle(j,n,0,0,[.306,.087,.321,.087,.334,.064,.341,.036],[iron,rub,iron]);
  for(const s of [-1,1]){
    spindle(j,high?8:6,s*.268,0,[.262,.023,.379,.023,.391,.028],[walnut,cut]);
    j.block(0,.26*s,.311,.06,.038,.01,rub);
  }
  return j.finish();
}

export function parcel(high:boolean){
  const j=new Joinery(high?704:384),n=high?8:4;
  // A short pack. Stagger the shoulders but keep all three boards in
  // face contact and align the two sling stations on the common width.
  const layers=[[0,.127,1.51,0xd19a57],[.127,.106,1.4,0x966138],[.233,.15,1.465,0xdba864]];
  for(const [y,h,w,tint] of layers){
    j.block(0,y+h/2,0,w,h,.316,tint);
    for(const s of [-1,1])j.block(s*(w/2+.003),y+h/2,0,.006,h-.008,.308,0xe2b771);
    j.block(0,y+.008,.159,w-.012,.012,.002,walnut);
  }
  for(const s of [-1,1]){
    const x=s*.489;
    // Mitre the cross-section on the edge bisectors. Its inside rests on
    // all four faces, without folding the tube through itself at a corner.
    const band:Point[]=[[-.18,.405,x],[-.18,-.022,x],[.18,-.022,x],[.18,.405,x],[-.18,.405,x]];
    run(j,band,.022,n,0x8e5c33,[3,5,7,1,3].map(k=>k*Math.PI/4),false,true);
    run(j,[[x,.415,0],[s*.043,.897,0]],.021,n,hemp);
    j.block(x,.416,0,.092,.064,.094,iron);
    j.block(x,.42,.052,.05,.032,.01,rub);
    if(high)j.block(x,.214,.18,.062,.067,.046,walnut);
  }
  const loop:Point[]=[],radians:number[]=[];
  for(let i=0;i<=n*2;i++){
    const t=tau*i/(n*2);
    loop.push([.068*Math.cos(t),.947+.068*Math.sin(t),0]);radians.push(t);
  }
  run(j,loop,.018,n,iron,radians,true);
  j.block(0,eyeY+.019,0,.07,.06,.068,walnut);
  return j.finish();
}

export function line(high:boolean){
  const j=new Joinery(32);
  // A continuous, low-contrast fall. The lay is smaller than a pixel here.
  run(j,[[0,0,0],[0,1,0]],cord,high?8:4,0xe8bb73,undefined,true);
  return j.finish();
}
