import type {Shot} from '../director/camera';
import {clamp} from '../director/math';
import {eyeY} from '../director/walkFloor';

// In the historic trial the inspection point is in the origin volume of
// the fire. Cut to the service aisle between the combustion and the guide.
// The visitor's position, gaze, doors and record of the visit stay intact.
export const beamStand={x:-.35,z:-1.22};
const eye=eyeY('backstage',beamStand.x,beamStand.z);
export const beamEye=[beamStand.x,eye,beamStand.z] as const;
const dx=-5.2-beamStand.x,dz=-.04-beamStand.z;
const distance=Math.hypot(dx,dz),azimuth=Math.atan2(dx,-dz);
const high=Math.atan2(10.85-eye,distance),low=Math.atan2(-eye,distance);
const centre=(high+low)*.5,half=Math.tan((high-low)*.5);

// The entire observed drop is measured in one fixed frame for either run.
// Neither the structural cue nor the moving beam drives the camera.
export function beamShot(rest:Shot,yaw:number,tilt:number,zoom:number,width:number,height:number):Shot{
 const h=Math.max(280,height),short=h<=490,phone=width<500;
 const bandTop=(phone?124:short?63:85)/h;
 const bandBottom=1-(short?115:phone?161:179)/h;
 const band=clamp(bandBottom-bandTop,.42,.69);
 const middle=clamp((bandBottom+bandTop)*.5,.404,.469);
 const fov=clamp(360/Math.PI*Math.atan(half/band)+zoom,35,126);
 const y=clamp(centre+tilt,-1.23,1.43),a=azimuth+yaw;
 const d=Math.cos(y);
 return {...rest,pos:beamEye,frameHeight:1,viewCentre:[.535,middle],fov,
  look:[beamEye[0]+Math.sin(a)*d,eye+Math.sin(y),beamEye[2]-Math.cos(a)*d]}
}
