import * as T from 'three';
import {pumpCrew} from '../surfaces/pumpCrew';
import {createBrigade} from '../brigade';
import type {Quality} from '../contracts';
import type {StreetReading} from './streetTime';
import type {Shot} from './camera';
import {clamp,ease} from './math';
import {outfit,pumpSite,tagOutside} from './hoseLine';
import {lightCrew} from './brigadeLight';

const finite=(x:number)=>Number.isFinite(x)?x:0;

/** A slow lateral approach, from the carriageway looking back at the foyer. */
export function brigadeShot(track=0,mask=0):Shot{
 const d=clamp(finite(track),-.45,1.25);
 return {pos:[10.65-.73*d,1.46-.21*d,16.92-.43*d],
  look:[9.45-.125*d,1.03+.062*d,12.50-.23*d],fov:40+.85*d,
  roll:0,mask:clamp(finite(mask)),exterior:true};
}

/** City service only. All poses, wetness and light follow this pass's
 * StreetReading. Nothing is read from the player's private cistern. */
export class BrigadeStreet {
 readonly root=new T.Group();
 private unwind?:()=>void;
 private crew?:ReturnType<typeof createBrigade>;
 private gear?:ReturnType<typeof outfit>;
 private readonly cue={value:new T.Vector4()};
 private disposed=false;
 private casters:T.Mesh[]=[];
 constructor(private readonly q:Quality){
  tagOutside(this.root,'municipal_water','Invented placement of the exterior pump and delivery line');
  this.root.visible=false;
 }
 private arrive(){
  const crew=this.crew=createBrigade(this.q);
  const gear=this.gear=outfit(this.q,this.cue);
  crew.root.position.set(...pumpSite);
  if(this.q==='high')this.unwind=pumpCrew(crew.root);
  const materials=new Set<T.Material>();
  crew.root.traverse(o=>{
   if(!(o instanceof T.Mesh))return;
   if(o.castShadow){
    // Keep the large bodies and engine in the existing street shadow.
    // Small fasteners are already represented by their parent silhouettes.
    o.geometry.computeBoundingSphere();
    if(o.geometry.boundingSphere!.radius>(this.q==='high'?.148:.227))this.casters.push(o);
    o.castShadow=false;
   }
   for(const m of [o.material].flat()){
    if(!(m instanceof T.MeshStandardMaterial)||materials.has(m))continue;
    materials.add(m);
    if(m.transparent&&m.side===T.DoubleSide&&!m.depthWrite)m.forceSinglePass=true;
    lightCrew(m,this.cue);
   }
  });
  this.root.add(crew.root,gear.line,gear.wet,gear.drops);
 }
 apply(s:StreetReading,camera:T.Camera){
  if(this.disposed)return;
  const attack=clamp(finite(s.attack)),arrival=ease(.09,.50,attack);
  if(!(arrival>0&&s.build>=.94)){
   this.root.visible=false;
   return;
  }
  if(!this.crew)this.arrive();
  this.root.visible=true;
  const seconds=finite(s.time),water=Math.min(attack,clamp(finite(s.water)));
  const pressure=ease(.024,.92,water);
  const day=clamp(finite(s.day));
  const glow=(1-day)*(.84+.086*Math.sin(16.3*seconds)+.068*Math.cos(21.84*seconds));
  this.cue.value.set(arrival,pressure,glow,seconds);
  this.crew!.apply(seconds,pressure);
  const distance=camera.position.distanceTo(this.crew!.root.position);
  // No extra scene lights. At dawn the line remains on the cobbles and
  // the crew holds the level beam while the pressure falls to zero.
  for(const o of this.casters)o.castShadow=arrival>.97&&distance<32;
  this.gear!.drops.visible=pressure>0&&distance<16;
  this.gear!.wet.visible=distance<35;
 }
 dispose(){
  if(this.disposed)return;
  this.disposed=true;
  this.unwind?.();this.crew?.dispose();this.gear?.dispose();
  this.crew=undefined;this.gear=undefined;this.casters.length=0;
  this.root.visible=false;this.root.removeFromParent();this.root.clear();
 }
}
