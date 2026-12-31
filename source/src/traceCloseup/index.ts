import type {Shot} from '../director/camera';
import {clamp,ease} from '../director/math';
import {canWalkBox} from '../theatre/boxThreshold';

type Point=Readonly<{x:number;y:number;z:number}>;
const halfDegree=Math.PI/360;

// Same eye and direction on each visit. Walk.face has already turned
// towards a fixed point between the two worktop positions. Narrow the
// lens only when the player puts down the level. Never track the tilt.
export function benchLens(shot:Shot,amount:number,aspect:number,height:number):Shot{
 if(!(amount>0)||!(aspect>0)||!Number.isFinite(amount+aspect)||shot.section||shot.exterior)return shot;
 const t=ease(.01,.94,amount);
 const wide=clamp(shot.fov+(1-clamp(aspect/.98))*41,29,91);
 // In portrait, both feet of the frame have to fit in both poses. In
 // short landscape, leave a clear strip under the lash and over the note.
 const short=1-ease(320,512,height);
 const slope=Math.tan(wide*halfDegree);
 const goal=Math.max(Math.tan((36+8*short)*halfDegree),.216/aspect);
 const center=height<480?.385:height<645?.389:.402;
 return {...shot,fov:Math.atan(slope*Math.pow(goal/slope,t))/halfDegree,
  frameHeight:1,viewCentre:[.5,.5+(center-.5)*t]}
}

/** Optical inspection of the original chisel cut. Always pass the unmodified
 * Walk.shot. Keep the same eye and framing on both sides of the comparison. */
export function closeup(id:string,shot:Shot,point:Point,amount:number,aspect=16/9):Shot {
  if(id!=='notch'||!Number.isFinite(amount)||amount<=0||shot.section||shot.exterior)return shot;
  const [x,y,z]=shot.pos,dx=point.x-x,dy=point.y-y,dz=point.z-z;
  const t=Math.min(1,amount),distance=Math.hypot(dx,dy,dz);
  if(!canWalkBox(x,z)||dx>=0||dy>=0||!(aspect>0)||!Number.isFinite(distance+aspect))return shot;

  // A reader may still be facing the door. Finish the shortest turn at the
  // walking field of view before narrowing it. An aligned shot zooms at once.
  const lx=shot.look[0]-x,ly=shot.look[1]-y,lz=shot.look[2]-z;
  const yaw=Math.atan2(lx,-lz),pitch=Math.atan2(ly,Math.hypot(lx,lz));
  const delta=Math.atan2(dx,-dz)-yaw;
  const pan=Math.atan2(Math.sin(delta),Math.cos(delta));
  const tilt=Math.atan2(dy,Math.hypot(dx,dz))-pitch;
  const turn=.52*clamp(Math.hypot(pan,tilt));
  if(t<turn){
    const u=ease(0,turn,t),a=yaw+pan*u,b=pitch+tilt*u,r=Math.cos(b);
    return {...shot,look:[x+Math.sin(a)*r,y+Math.sin(b),z-Math.cos(a)*r]};
  }

  // The cut in finish/chisel runs 87 mm across the crown, sloping -0.357
  // along Z. Fit its projected length to 22% of the shorter frame dimension.
  const along=(dx-.357*dz)/distance;
  const span=.087*Math.sqrt(Math.max(0,1+.357**2-along**2));
  const goal=span/(2*distance*.22*Math.min(1,aspect));

  // Match Lens.set at the first optical step, including its portrait margin.
  // frameHeight=1 then gives us a calibrated field below the walk's 29° stop.
  const start=shot.frameHeight?Math.tan(shot.fov*halfDegree)/shot.frameHeight:
    Math.tan(clamp(shot.fov+(1-clamp(aspect/.98))*41,29,91)*halfDegree);
  const u=(t-turn)/(1-turn);
  const slope=start*Math.pow(Math.min(1,goal/start),u);
  return {...shot,look:[point.x,point.y,point.z],fov:Math.atan(slope)/halfDegree,frameHeight:1};
}
