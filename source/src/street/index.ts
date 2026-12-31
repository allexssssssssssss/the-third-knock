import * as T from 'three';
import type {Quality,XYZ} from '../contracts';
import {Shop,type StreetPort,type StreetState,type Pose} from './kit';
import {facade} from './facade';
import {house} from './structure';
import {ornaments} from './ornaments';
import {street,jets} from './street';

export type {StreetPort,StreetState};
type View={pos:XYZ;look:XYZ;fov:number};
const views:readonly View[]=[
  {pos:[-35,2.69,19.72],look:[-12.7,6.94,3.31],fov:53},
  {pos:[0,56,38],look:[0,8,-17],fov:56},
  {pos:[-13.31,1.79,5.52],look:[-11.44,2.953,-.17],fov:65},
  {pos:[-25.1,29,-6.4],look:[-12.11,17.95,-34.41],fov:61},
  {pos:[-14.13,9.16,13.75],look:[-4.23,11.84,-.06],fov:46}
];
const ports:readonly StreetPort[]=[
  {pos:[-5.16,13.91,-2.3],radius:1.95,zone:'foyer'},
  {pos:[4.91,13.85,-3.8],radius:1.8,zone:'foyer'},
  {pos:[-8.2,24.03,-15.19],radius:2.33,zone:'hall'},
  {pos:[2.8,26.71,-23.9],radius:3.94,zone:'roof'},
  {pos:[-6.6,25.93,-40],radius:2.9,zone:'stage'},
  {pos:[5.1,26.77,-48.66],radius:3.36,zone:'stage'}
];
const zero={stage:0,hall:0,roof:0};
const intact:StreetState={time:0,build:1,age:0,day:1,lamps:0,attack:0,heat:zero,smoke:zero,fall:zero,soot:zero,foyer:{heat:0,fall:0,soot:0}};
export function createStreet(quality:Quality){
  const k=new Shop(quality),{root,state}=k;
  street(k);house(k);facade(k);ornaments(k);k.finish();
  const geo=new Set<T.BufferGeometry>(),instances=new Set<T.InstancedMesh>();
  root.traverse(o=>{
    if(o instanceof T.Mesh)geo.add(o.geometry);
    if(o instanceof T.InstancedMesh)instances.add(o);
  });
  let done=false;
  function apply(s:Pose){
    if(done)return;
    const {heat,smoke,soot,fall,foyer}=s;
    const shimmer=.96+.04*Math.sin(s.time*6.3);
    state.ember.value.set(heat.stage,heat.hall,heat.roof,foyer.heat).multiplyScalar(shimmer);
    state.dirt.value.set(soot.stage,soot.hall,soot.roof,foyer.soot);
    state.air.value.set(smoke.stage,smoke.hall,smoke.roof,s.sideSmoke??smoke.hall);
    state.loss.value.set(fall.stage,fall.hall,fall.roof,foyer.fall);
    state.climate.value.set(s.age,s.day,s.lamps,s.attack);
    for(const tick of k.steps)tick(s);
    root.updateMatrixWorld(true);
  }
  function dispose(){
    if(done)return;
    done=true;root.removeFromParent();root.clear();
    instances.forEach(m=>m.dispose());geo.forEach(g=>g.dispose());
    k.materials.forEach(m=>m.dispose());
    instances.clear();geo.clear();k.materials.clear();k.steps.length=0;
  }
  apply(intact);
  const box=new T.Box3().setFromObject(root);
  const bounds:{min:XYZ;max:XYZ}={min:box.min.toArray(),max:box.max.toArray()};
  return {root,views,ports,jets,bounds,apply,dispose};
}
