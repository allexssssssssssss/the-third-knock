import {Vector3} from 'three';
import {SITE} from '../contracts';
import {debrisSupportHeight,GRAVITY_MPS2 as g,LAMP_FREEFALL_SEC} from '../kinetics';
import {CrownPose,CROWN_HEIGHT,CROWN_SETTLED} from './lampWreck';
import {clamp,ease} from './math';

// Same order and radii as the five cylinders in theatre/geometry.ts.
// Coordinates are local to the stopped lamp, independent of the render LOD.
export const STRANDS=5,LINKS=22;
export const LENGTH=SITE.rosette[1]-(SITE.lampBottom+CROWN_HEIGHT);
export const LINK=LENGTH/LINKS,STRIDE=(LINKS+1)*3,COUNT=STRANDS*STRIDE;
export const SETTLED=2.4;
const hz=90,dt=1/hz,steps=Math.round((SETTLED+CROWN_SETTLED)*hz/2);
const sockets=Array.from({length:STRANDS},(_,i)=>{
 const angle=i===4?-.16:i*Math.PI/2+Math.PI/4;
 const r=i===4?0:.22;
 return {x:r*Math.cos(angle),z:r*Math.sin(angle),angle}
});
export const thickness=(i:number)=>i===4?.032:.026;

// Staged release from the rosette: sideways impulse, recoil of the
// last few links and a lag. The fifth strand is the heavier central cable.
const recoil=[
 [.077,.153,-.199,.056,.070],[-.172,.072,-.244,.043,.015],
 [-.100,-.084,.315,-.150,.125],[.190,-.045,.128,-.120,.030],
 [.018,-.056,-.130,.018,.110]
];
// In the falling lamp's local frame, gravity is common to the sockets
// and to the free ends. A release wave runs from the cut down each lead.
// Integrating unit tangents from the sockets preserves every link length.
function airborne(p:Float64Array,seconds:number){
 const u=clamp(1+seconds/LAMP_FREEFALL_SEC);
 for(let s=0;s<STRANDS;s++){
  const {x,z,angle}=sockets[s],base=s*STRIDE;
  p[base]=x;p[base+1]=CROWN_HEIGHT;p[base+2]=z;
  const [dx,dz,kx,kz,lag]=recoil[s];
  const slack=.28+.032*Math.sin(angle+2.17);
  for(let j=0;j<LINKS;j++){
   const k=base+3*j,h=(j+.5)/LINKS,tail=ease(.78,1,h);
   const phase=u-lag-.41*(1-h),gain=u*ease(0,.25,phase);
   const wave=phase*8.7+s*1.91;
   // A small return bend arrives last at the pinned end. It can fold
   // immediately when the brass stops, without braking the whole lead.
   const bow=slack*Math.cos(j*2.63)*(1-ease(.03,.215,h));
   const a=gain*(dx*h+kx*tail+bow*Math.cos(angle)+.035*Math.sin(wave+angle));
   const b=gain*(dz*h+kz*tail+bow*Math.sin(angle)+.032*Math.cos(wave-angle));
   const length=LINK/Math.sqrt(1+a*a+b*b);
   p[k+3]=p[k]+a*length;p[k+4]=p[k+1]+length;p[k+5]=p[k+2]+b*length
  }
 }
 return p
}
const pit=debrisSupportHeight(0,SITE.lamp[2],'roof');
const rake=debrisSupportHeight(0,SITE.lamp[2]+1,'roof')-pit;
function seats(z:number){
 return Math.max(SITE.floor,pit+rake*z)-SITE.lampStopBottom+.18
}

// Support under the heap follows the parterre rake. The crown above it is
// approximated by one sliding envelope through the radii of its upper hoops.
// No attempt is made to simulate snagging on individual crystal ornaments.
class Heap{
 readonly pose=new CrownPose();
 private center=new Vector3();
 private point=new Vector3();
 at(t:number){
  this.pose.at(t).socket(this.center,0,0)
 }
 pin(p:Float64Array,i:number){
  const {x,z}=sockets[i];
  this.pose.socket(this.point,x,z).toArray(p,i*STRIDE)
 }
 project(p:Float64Array,k:number,radius:number){
  const dx=p[k]-this.center.x,dy=p[k+1]-this.center.y,dz=p[k+2]-this.center.z;
  const e=this.pose.tilt.elements,ux=e[4],uy=e[5],uz=e[6];
  const h=ux*dx+uy*dy+uz*dz;
  const clearance=radius+.009; // Margin for the straight chords between points.
  if(h>clearance)return false;
  // Distance to the tilted stem.
  const rx=dx-h*ux,ry=dy-h*uy,rz=dz-h*uz;
  const r=Math.sqrt(rx*rx+ry*ry+rz*rz);
  // Drop from the crown and radial derivative. Two shallow ledges cover
  // the arms projecting from the r=1.46 and r=1.88 brass tiers. Between
  // them the cord can slide down onto the next tier or over the rim.
  let drop=0,slope=0;
  if(r>2.32){
   slope=2.6;drop=1.38+slope*(r-2.32)
  }else if(r>2.01){
   slope=.06/.31;drop=1.32+slope*(r-2.01)
  }else if(r>1.82){
   slope=2;drop=.94+slope*(r-1.82)
  }else if(r>1.33){
   slope=.094/.49;drop=.846+slope*(r-1.33)
  }else if(r>.66){
   const u=r-.66;
   drop=.22+u*(.88+.081*u);slope=.88+.162*u
  }else if(r>.28){
   const u=(r-.28)/.38;
   drop=.22*u*u;slope=.44*u/.38
  }
  const depth=clearance-h-drop;
  if(depth>0){
   const scale=slope/Math.max(.001,r);
   const d=depth/(1+slope*slope);
   p[k]+=d*(ux+rx*scale);p[k+1]+=d*(uy+ry*scale);p[k+2]+=d*(uz+rz*scale)
  }
  if(p[k+1]>.5)return depth>0;
  const bed=seats(p[k+2])+radius;
  if(p[k+1]>=bed)return depth>0;
  p[k+1]=bed;
  return true
 }
}

function distance(p:Float64Array,a:number,b:number,length:number,fixed:boolean,minOnly=false){
 const dx=p[b]-p[a],dy=p[b+1]-p[a+1],dz=p[b+2]-p[a+2];
 const d2=dx*dx+dy*dy+dz*dz;
 if(minOnly&&d2>=length*length)return;
 const scale=(length/Math.sqrt(Math.max(1e-14,d2))-1)*(fixed?1:.5);
 p[b]+=dx*scale;p[b+1]+=dy*scale;p[b+2]+=dz*scale;
 if(!fixed){p[a]-=dx*scale;p[a+1]-=dy*scale;p[a+2]-=dz*scale}
}

/** Short, fixed-step Verlet track. The socket stops with the crumpling
 * brass, while the free end still has the impact speed of the drop.
 * Two samples of the actual flight seed the lateral and vertical speeds. */
function bake(){
 const heap=new Heap(),p=new Float64Array(COUNT),prev=new Float64Array(COUNT);
 const data=new Float32Array(COUNT*(steps+1));
 heap.at(0);
 airborne(p,0);airborne(prev,-dt);
 for(let k=1;k<COUNT;k+=3)prev[k]+=g*(LAMP_FREEFALL_SEC-.5*dt)*dt;
 data.set(p);
 for(let frame=1;frame<=steps;frame++){
  const t=frame*dt;
  heap.at(t);
  const drag=t<.43?.999:t<1.75?.976:.91;
  for(let s=0;s<STRANDS;s++){
   const base=s*STRIDE,end=base+STRIDE;
   heap.pin(p,s);
   for(let k=base+3;k<end;k++){
    const start=p[k];
    p[k]+=(start-prev[k])*drag;
    prev[k]=start
   }
   for(let k=base+4;k<end;k+=3)p[k]-=g*dt*dt;
   const passes=t<.5?7:4;
   for(let pass=0;pass<passes;pass++){
    // A minimum chord permits tight bends without folding one link back
    // through its neighbour. The top end remains completely unpinned.
    for(let k=base+6;k<end;k+=3)distance(p,k-6,k,LINK*1.21,k===base+6,true);
    for(let k=base+3;k<end;k+=3){
     distance(p,k-3,k,LINK,k===base+3);
     if(heap.project(p,k,thickness(s))&&pass===passes-1){
      const friction=t<.88?.069:.32;
      prev[k]+=(p[k]-prev[k])*friction;
      prev[k+1]+=(p[k+1]-prev[k+1])*friction;
      prev[k+2]+=(p[k+2]-prev[k+2])*friction
     }
    }
   }
  }
  data.set(p,frame*COUNT)
 }
 return data
}

let cache:Float32Array|undefined;
/** Shared samples are immutable. Each renderer owns only its scratch pose. */
export class SuspensionMotion{
 private track=cache??=bake();
 private heap=new Heap();
 readonly points=new Float64Array(COUNT);
 sample(seconds:number,hall=1){
  if(seconds<=0)return airborne(this.points,seconds);
  const t=Math.min(SETTLED,Math.max(seconds,0));
  // Brake the last few centimetres of sliding once the crown is still.
  // The ending velocity reaches zero continuously, even on a long seek.
  const frame=hz*(t-Math.max(0,t-CROWN_SETTLED)**2/(2*(SETTLED-CROWN_SETTLED)));
  // Beyond the lamp's impact crater, some seats are still upright in
  // the chronicle. Their backs settle as the rest of the hall gives way.
  const back=.59*(1-ease(.2,.88,hall));
  const index=Math.min(steps-1,Math.floor(frame)),f=frame-index;
  const p=this.points,track=this.track,offset=index*COUNT;
  this.heap.at(t);
  for(let s=0;s<STRANDS;s++){
   const base=s*STRIDE;
   this.heap.pin(p,s);
   let ax=p[base],ay=p[base+1],az=p[base+2];
   // Anchor to the exact current socket, then re-project interpolated
   // links from that end. Neither scrubbing nor subframes stretch the iron.
   for(let k=base+3;k<base+STRIDE;k+=3){
    const i=offset+k;
    const x=p[k-3],y=p[k-2],z=p[k-1];
    const bx=track[i]+f*(track[i+COUNT]-track[i]);
    let by=track[i+1]+f*(track[i+COUNT+1]-track[i+1]);
    const bz=track[i+2]+f*(track[i+COUNT+2]-track[i+2]);
    // Carry the lower folds with the backs. Preserve their local tangent
    // near the floor, avoiding a flip when the support rises by >1 link.
    if(by<1.52&&back>0)by+=back*ease(1.52,seats(bz)+thickness(s),by);
    const weight=ease(1.52,1.82,by),vertical=.5*(1+weight);
    const dx=bx-ax+(ax-x)*weight,dy=by-ay+(ay-y)*vertical,dz=bz-az+(az-z)*weight;
    ax=bx;ay=by;az=bz;
    let scale=LINK/Math.sqrt(dx*dx+dy*dy+dz*dz);
    let rise=dy*scale;
    if(y+rise<.93){
     for(let pass=0;pass<2;pass++){
      const bed=seats(z+dz*scale)+thickness(s)+back;
      if(y+rise>=bed)break;
      rise=Math.min(LINK,bed-y);
      scale=Math.sqrt((LINK*LINK-rise*rise)/Math.max(1e-16,dx*dx+dz*dz))
     }
    }
    p[k]=x+dx*scale;p[k+1]=y+rise;p[k+2]=z+dz*scale
   }
  }
  return p
 }
}
