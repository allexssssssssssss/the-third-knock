import {SITE} from '../contracts';
import {canWalkBox} from '../theatre/boxThreshold';
import {
  CAMERA_RADIUS, DOOR_CENTER_Z, DOOR_CLEAR_W, DOOR_HINGE_X, DOOR_HINGE_Z,
  DOOR_LEAF_W, DOOR_MAX_ANGLE, DOOR_WALL_OUTER_X,
  DOOR_WALL_INNER_X, EAST_WALL_INNER_X, SOUTH_WALL_INNER_Z,
  FOYER_CHAMFER_X, FOYER_CHAMFER_Z, canWalkPassage, clearDoorSwing,
  corridorBounds, corridorStarts
} from '../boxpassage/collision';

type Entry={id:string;x:number;z:number;yaw:number;pitch?:number};
const seam=DOOR_WALL_OUTER_X, centre=DOOR_CENTER_Z;
const start=(id:string)=>corridorStarts.find(e=>e.id===id)!;
export const boxBounds:readonly [number,number,number,number]=[
  SITE.notch[0],corridorBounds[1],corridorBounds[2],corridorBounds[3]
];
export const boxEntries:readonly Entry[]=[
  // Keep the gouge below the stage, leaving both of them visible.
  {id:'rail',x:7.93,z:5.33,yaw:-1.18,pitch:-.34},
  start('passage'),
  {...start('lamp'),x:11.32,z:8.91,yaw:.694,pitch:.276},
  {...start('threshold'),x:10.82,z:centre,yaw:-Math.PI/2,pitch:-.19}
];

// The corridor is on the swinging side. Keep the entire swept disc clear
// even while shut: a long approach frame must not put the eye between a
// stationary leaf and its next pose. Include both handles and the kickplate.
const reach=DOOR_LEAF_W+CAMERA_RADIUS+.015;
function clearSweep(x:number,z:number){
  return Math.hypot(x-DOOR_HINGE_X,z-DOOR_HINGE_Z)>=reach&&clearDoorSwing(x,z);
}

// During open travel reserve the full thickness across both projecting
// grips. An extra 2 mm covers the sagitta of a 42 mm camera substep.
const c=Math.cos(-DOOR_MAX_ANGLE),s=Math.sin(-DOOR_MAX_ANGLE);
function clearFold(x:number,z:number){
  const dx=x-DOOR_HINGE_X,dz=z-DOOR_HINGE_Z;
  const u=c*dx-s*dz,v=s*dx+c*dz;
  const a=Math.max(0,-.097-u,u-.063);
  const b=Math.max(0,-DOOR_LEAF_W-.012-v,v-.012);
  return a*a+b*b>=(CAMERA_RADIUS+.002)**2;
}

/** Every accepted position is also safe after switching to the fire view,
 * which cuts directly to a fully open door without moving the observer. */
export function inBoxWalk(x:number,z:number,door=1):boolean {
  if(!Number.isFinite(x)||!Number.isFinite(z)||!Number.isFinite(door)||door<0||door>1)return false;
  if(x<=seam)return door===1&&canWalkBox(x,z);
  if(door<1&&!clearSweep(x,z))return false;
  // Stay inside the jamb width past the striker and the hinge knuckles.
  if(x<9.65&&Math.abs(z-centre)>DOOR_CLEAR_W/2-CAMERA_RADIUS+1e-12)return false;
  if(!canWalkPassage(x,z,1)||!clearFold(x,z))return false;
  // Clearance at the handles of the end portals.
  if(z<1.95||z>15.84)return false;
  // Both chamfered returns carry a further 47 mm of timber relief.
  if(z>15.35){
    const side=Math.min(x-DOOR_WALL_INNER_X,EAST_WALL_INNER_X-x);
    const past=z-(SOUTH_WALL_INNER_Z-FOYER_CHAMFER_Z);
    if(side*FOYER_CHAMFER_Z-past*FOYER_CHAMFER_X<
      (CAMERA_RADIUS+.056)*Math.hypot(FOYER_CHAMFER_X,FOYER_CHAMFER_Z))return false;
  }
  return true;
}

/** Advance before the Walk substeps, even if the controls are at rest. */
export class BoxDoor{
  private phase=0;
  private rate=0;
  private opening=false;

  get value(){return this.phase*this.phase*(3-2*this.phase);}
  get moving(){return this.phase>0&&this.phase<1;}
  get open(){return this.phase===1;}
  reset(entryId:string):void{
    this.opening=entryId==='rail';
    this.phase=this.opening?1:0;
    this.rate=0;
  }
  allows(x:number,z:number):boolean{return inBoxWalk(x,z,this.value);}

  advance(dt:number,x:number,z:number):boolean{
    if(!(dt>0)||!Number.isFinite(dt)||!Number.isFinite(x)||!Number.isFinite(z))return false;
    // The second trigger catches an oblique approach from the hinge side.
    // A separate release boundary avoids chatter when hovering at the door.
    const offset=Math.abs(z-centre);
    if(x<=seam||x<=11.20&&offset<=.82||Math.hypot(x-DOOR_HINGE_X,z-DOOR_HINGE_Z)<reach+.16)
      this.opening=true;
    else if(x>11.57||offset>1.84)this.opening=false;
    if((this.opening?this.open:this.phase===0)||!clearSweep(x,z))return false;

    // Integrate the ramp to cruising speed exactly, including reversals.
    // Smoothstep on top of this phase brings the heavy leaf to rest at
    // each jamb. The position is independent of the animation frame rate.
    const old=this.value,goal=this.opening?1:-1;
    const ramp=Math.min(dt,Math.abs(goal-this.rate)*.095);
    const next=this.rate+Math.sign(goal-this.rate)*ramp/.095;
    this.phase+=(.5*(this.rate+next)*ramp+goal*(dt-ramp))/1.31;
    this.rate=next;
    if(this.phase<=1e-10){this.phase=0;this.rate=0;}
    if(this.phase>=1-1e-10){this.phase=1;this.rate=0;}
    return old!==this.value;
  }
}
