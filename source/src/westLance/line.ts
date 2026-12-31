import * as T from 'three';
import {jets} from '../street/street';
import {arcPoint} from '../director/streams';
import {type Shape,type Point,V,brass,bronze,gold,leather,steel} from './form';

export const terrace=6.4205;
export const WEST_START=jets[0].start;
const lip=V(...WEST_START);
export const direction=V(...arcPoint(jets[0],0,.00001)).sub(lip).normalize();
export const westOutlet=(u:number)=>lip.clone().addScaledVector(direction,-u).toArray();
const t=19/40;
// This is an actual joint of the existing G8 west street hose.
export const branch:Point=[-13-23*t,.069,12.64+2.63*t+Math.sin(9*t)*.43*t];
const branchAt=(dt:number):Point=>[-13-23*(t+dt),.069,12.64+2.63*(t+dt)+Math.sin(9*(t+dt))*.43*(t+dt)];
const rail=6.803,grip=7.453;
const linenHeight=7.354,linenAxis=6.849;
export const grips:Point[][]=[
 [[-21.072,grip,rail],[-21.339,grip,rail]],
 [[-22.035,linenHeight,linenAxis],[-22.385,linenHeight,linenAxis]]
];
export const hoseRadius=.042;
const line:Point[]=[
 branch,[-23.965,.047,13.254],[-23.811,.047,12.451],[-23.994,.047,11.28],
 [-24.081,.047,10.589],[-24.011,.048,9.745],[-23.989,.074,9.496],
 [-23.972,.213,9.244],[-23.952,.236,9.115],[-23.94,.226,8.787],
 [-23.933,.231,8.26],[-23.935,.295,7.952],[-23.938,.624,7.722],
 [-23.947,1.311,7.659],[-23.956,2.651,7.61],[-23.964,4.91,7.61],
 [-23.949,6.706,7.608],[-23.934,7.169,7.595],[-23.899,7.427,7.522],
 [-23.791,7.544,7.42],[-23.645,7.53,7.245],[-23.48,7.524,7.047],
 [-23.121,7.421,6.871],[-22.809,7.375,6.847],[-22.655,linenHeight,linenAxis]
];
export function delivery(){return new T.CatmullRomCurve3(line.map(p=>V(...p)))}

export function makeHose(m:Shape){
 const wet=leather(0x93816a),rope=leather(0x65513a),braid=leather(0xac9470);
 const route=delivery(),n=m.high?168:116;
 m.add(new T.TubeGeometry(route,n,hoseRadius,m.high?10:7,false),wet);
 m.rod(wet,line[line.length-1],[-21.879,linenHeight,linenAxis],hoseRadius,hoseRadius);
 m.tube(wet,[[-21.888,linenHeight,linenAxis],[-21.687,7.339,6.857],[-21.51,7.345,6.871],[-21.367,7.38,6.894]],hoseRadius,10);
 m.rod(bronze,branchAt(-.005),branchAt(.005),.0685,.0685,12);
 m.rod(bronze,branch,[-23.942,.057,branch[2]-.169],.061,.05);
 m.rod(gold,[-23.94,.059,branch[2]-.136],[-23.942,.058,branch[2]-.157],.055);
 // Short ferrules are centred on the visible polygonal line. They do
 // not wrap thin air around bends on the lower-detail street.
 const rings=route.getSpacedPoints(n);
 for(const q of [.403,.55,.675,.921]){
  const j=Math.floor(n*q);
  const mid=rings[j].clone().lerp(rings[j+1],.5),dir=rings[j+1].clone().sub(rings[j]).normalize();
  const point=(d:number)=>mid.clone().addScaledVector(dir,d).toArray();
  m.rod(bronze,point(-.029),point(.029),.049);
  for(const d of [-.022,.022])m.rod(gold,point(d-.004),point(d+.004),.051);
 }
 // A folded leather pad over the coping protects the linen. Two bights
 // of rope go through the openings around the fifth stone baluster.
 m.box(rope,-23.664,7.468,7.224,.575,.022,.424);
 for(const y of [7.092,7.115]){
  const i=rings.findIndex(p=>p.y>=y);
  const upright=V(-23.81,y,7.224);
  const riser=rings[i-1].clone().lerp(rings[i],(y-rings[i-1].y)/(rings[i].y-rings[i-1].y));
  const radius=.054+.039*(y-6.986)/.24+.006;
  const axis=riser.clone().sub(upright).normalize(),side=V(axis.z,0,-axis.x);
  const points:T.Vector3[]=[];
  for(const [centre,span] of [[upright,-radius],[riser,.049]] as const){
   const begin=points.length;
   for(let k=0;k<=10;k++){
    const a=Math.PI*k/10;
    points.push(centre.clone().addScaledVector(side,span*Math.cos(a)).addScaledVector(axis,span*Math.sin(a)));
   }
   const end=points[begin+10];
   points.push(end.clone().addScaledVector(axis,span<0?.134:-.134));
  }
  m.add(new T.TubeGeometry(new T.CatmullRomCurve3(points,true),34,.008,5,true),braid);
 }

 // Two-hand side rail tied to a bent brass nozzle. Its last straight
 // section and lip point along the initial tangent of the original jet.
 m.rod(bronze,[-21.44,7.365,6.887],[-21.311,7.39,6.898],.056,.054);
 m.rod(gold,[-21.415,7.371,6.89],[-21.39,7.376,6.893],.063);
 m.tube(brass(0xd4a358),[[-21.334,7.387,6.897],[-21.19,7.383,6.911],
  [-21.112,7.40,6.913],westOutlet(.312),westOutlet(.269)],.047,10,12);
 m.rod(bronze,westOutlet(.289),westOutlet(.051),.051,.037,14);
 for(const d of [.28,.237,.088])m.rod(gold,westOutlet(d+.008),westOutlet(d-.008),.039+.063*d);
 m.rod(gold,westOutlet(.059),westOutlet(0),.046,.043,14);
 m.rod(steel,[-21.414,grip,rail],[-20.977,grip,rail],.017);
 for(const x of [-21.402,-20.995]){
  m.rod(gold,[x,grip,rail],[x-.018,grip,rail],.024);
  m.rod(bronze,[x,grip,rail],x< -21.1?[-21.393,7.365,6.885]:westOutlet(.226),.014);
 }
}
