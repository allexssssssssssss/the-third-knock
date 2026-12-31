import {BufferGeometry,Float32BufferAttribute,Matrix4,Vector3,type Object3D} from 'three';
import {SITE,type XYZ} from '../contracts';
import {colorizeGeo,makeBox,makeCyl,makeLathe,RAKE_ANGLE} from './geom';

/** An imagined rest for the hand-line, not a pressure measurement. The
 * mounting and water share one bore axis. Solve in world space so gravity
 * is vertical even though the pump and its oak rest sit on the rake. */
const collar=new Vector3(-.36,.105,-.73),pitch=.1452,g=9.81,reach=.403;
const flat=-.044*Math.cos(Math.PI/10);
const routes=new WeakMap<Object3D,ReturnType<typeof aim>>();
export function mountedRoute(rig:Object3D){return routes.get(rig)}

function aim(rig:Object3D){
 rig.updateWorldMatrix(true,false);
 const base=collar.clone().applyMatrix4(rig.matrixWorld);
 const axis=new Vector3(...SITE.ignition).sub(base);
 axis.y=0;
 const run=axis.length()/Math.cos(pitch)-reach;
 axis.normalize().multiplyScalar(Math.cos(pitch)).y=Math.sin(pitch);
 const tip=base.clone().addScaledVector(axis,reach);
 const toFire=Math.sqrt(2*(tip.y+axis.y*run-SITE.ignition[1])/g);
 const velocity=axis.clone().multiplyScalar(run/toFire);
 const normal=new Vector3(0,Math.cos(RAKE_ANGLE),Math.sin(RAKE_ANGLE));
 const v=velocity.dot(normal),a=g*normal.y;
 const flight=(v+Math.sqrt(v*v+2*a*tip.dot(normal)))/a;
 const along=axis.clone().transformDirection(rig.matrixWorld.clone().invert());
 return {tip,velocity,normal,toFire,flight,along}
}

/** A rolled iron strap. Five flats match the top half of the polygonal
 * brass ferrule. The two feet sit on the same sloping face as the brass. */
function strap(iron:number){
 const points:number[]=[],idx:number[]=[];
 const section=(yi:number,zi:number,yo:number,zo:number)=>{
  const k=points.length/3;
  points.push(-.012,yo,zo,.012,yo,zo,.012,yi,zi,-.012,yi,zi);
  if(k)for(let j=0;j<4;j++){
   const a=k-4+j,b=k-4+(j+1)%4;
   idx.push(a,b,a+4,b,b+4,a+4)
  }
 };
 section(flat+.005,.044,flat+.005,.049);
 for(let i=0;i<=5;i++){
  const y=Math.sin(i*Math.PI/5),z=Math.cos(i*Math.PI/5);
  section(.044*y,.044*z,.049*y,.049*z)
 }
 section(flat+.005,-.044,flat+.005,-.049);
 const band=new BufferGeometry();
 band.setAttribute('position',new Float32BufferAttribute(points,3));
 band.setIndex(idx);
 return colorizeGeo(band,iron)
}

export function mountDelivery(rig:Object3D,wood:BufferGeometry[],iron:BufferGeometry[],brass:BufferGeometry[],
 oak:number,dark:number,aged:number,bright:number){
 const route=aim(rig);
 routes.set(rig,route);
 const {along}=route,side=along.clone().cross(new Vector3(0,1,0)).normalize();
 const up=side.clone().cross(along);
 const frame=new Matrix4().makeBasis(along,up,side).setPosition(collar);
 const seat=makeBox(.16,.055,.18,0,0,0,oak),pos=seat.getAttribute('position');
 const point=new Vector3();
 for(let i=0;i<pos.count;i++){
  point.set(pos.getX(i),flat,pos.getZ(i)).applyMatrix4(frame);
  pos.setXYZ(i,point.x,pos.getY(i)<0?0:point.y,point.z)
 }
 seat.computeVertexNormals();
 wood.push(seat);
 brass.push(makeCyl(.044,.044,.08,10,0,0,0,aged,0,0,Math.PI*.5).applyMatrix4(frame));
 brass.push(makeLathe([[.042,0],[.036,.06],[.025,.24],[.016,.34],[.020,.36],[.012,.365]],
  10,.038,0,0,bright,0,0,-Math.PI*.5).applyMatrix4(frame));
 iron.push(strap(dark).applyMatrix4(frame));
 for(const side of [-1,1]){
  iron.push(makeBox(.024,.005,.032,0,flat+.0025,side*.060,dark).applyMatrix4(frame));
  iron.push(makeCyl(.007,.007,.005,6,0,flat+.0075,side*.063,dark).applyMatrix4(frame))
 }
 const back=(d:number):XYZ=>collar.clone().addScaledVector(along,-d).toArray();
 const path:XYZ[]=[
 [-.476,.31,-.06],[-.54,.31,-.06],[-.62,.276,-.073],[-.695,.193,-.112],
 [-.726,.093,-.194],[-.699,.046,-.293],[-.617,.0365,-.379],
 [-.506,.0365,-.408],[-.362,.0365,-.412],[-.227,.0365,-.438],
 [-.155,.054,-.51],[-.159,.076,-.60],[-.213,.093,-.658],
 back(.085),back(.032)
 ];
 return path
}
