import * as T from 'three';
import type {Quality} from '../contracts';
import {createLance,LANCE_ATTACK_THRESHOLD,type LanceCrews} from '../lance';
import {WestLance} from './westLance';
import {type StreetReading} from './streetTime';
import {ease,clamp} from './math';
import {lightCrew} from './brigadeLight';
import {tagOutside} from './hoseLine';

/** Three existing outlets. On the terrace, two people share the line.
 * At the ladder, the city engine owns the hose and the actual nozzle.
 * Neither crew writes to the thermal model or the indoor pump. */
export class NozzleStage{
 readonly root=new T.Group();
 private west:WestLance;
 private other?:LanceCrews;
 private closed=false;
 private cue={value:new T.Vector4()};
 private cast:T.Mesh[]=[];
 constructor(private q:Quality){
  this.west=new WestLance(q);
  tagOutside(this.root,'city_nozzles','Staged positions of the city water crews. The hour of deployment is unknown.');
  this.root.visible=false;
  this.root.add(this.west.root)
 }
 private arrive(){
  const group=this.other=createLance(this.q);
  const unique=new Set<T.MeshStandardMaterial>();
  group.root.traverse(o=>{
   if(!(o instanceof T.Mesh))return;
   if(o.castShadow){
    const g=o.geometry;
    if(!g.boundingSphere)g.computeBoundingSphere();
    if(g.boundingSphere!.radius>.19)this.cast.push(o);
    o.castShadow=false;
   }
   for(const m of [o.material].flat()){
    if(!(m instanceof T.MeshStandardMaterial)||unique.has(m))continue;
    unique.add(m);
    lightCrew(m,this.cue,false,true);
   }
  });
  this.root.add(group.root)
 }
 apply(s:StreetReading,camera:T.Camera){
  if(this.closed)return;
  const on=s.build>=.94&&s.attack>LANCE_ATTACK_THRESHOLD;
  this.root.visible=on;
  if(!on)return;
  if(!this.other)this.arrive();
  const t=Number.isFinite(s.time)?s.time:0;
  const pressure=ease(.024,.92,clamp(Math.min(s.attack,s.water)));
  const spill=(1-clamp(s.day))*(.85+.091*Math.sin(16.3*t)+.068*Math.cos(21.84*t));
  this.cue.value.set(ease(.32,.415,s.attack),pressure,spill,t);
  this.west.apply(s);
  this.other!.apply(t,s.attack,pressure);
  // The street and the court share a scene. Distant helmets cannot
  // cast a meaningful shadow in the wide view above the roof.
  const near=camera.position.y<22&&s.attack>.41;
  for(const mesh of this.cast)mesh.castShadow=near
 }
 dispose(){
  if(this.closed)return;
  this.closed=true;this.root.visible=false;
  this.other?.dispose();this.west.dispose();this.other=undefined;
  this.root.removeFromParent();this.root.clear();this.cast.length=0;
 }
}
