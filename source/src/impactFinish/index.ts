import type {BufferGeometry,Group,Mesh,MeshStandardMaterial} from 'three';
import {FPS,LAST_TICK,type View} from '../contracts';
import {WearMap} from './wear';
import {coat} from './coating';

type Surface=Mesh<BufferGeometry,MeshStandardMaterial>;
type Coats={wear:WearMap;brass:MeshStandardMaterial;glass:MeshStandardMaterial};

/** An invented material response for the cold inspection only. Construct
 * on the intact theatre after LampWreck and CrystalOptics. Call after those
 * two passes on every side, with control enabled=false for an exact A/B. */
export class ImpactFinish{
 private readonly frame:Surface;
 private readonly drops:Surface;
 private readonly shards:Surface;
 private readonly intact:BufferGeometry;
 private readonly brass:MeshStandardMaterial;
 private readonly crystal:MeshStandardMaterial;
 private materials?:Coats;
 private active=false;
 private disposed=false;
 constructor(theatre:Group){
  this.frame=theatre.getObjectByName('lamp_brass_frame') as Surface;
  this.drops=theatre.getObjectByName('lamp_crystal_prisms') as Surface;
  this.shards=theatre.getObjectByName('lamp_scattered_crystals') as Surface;
  this.intact=this.frame.geometry;
  this.brass=this.frame.material;
  this.crystal=this.drops.material;
 }
 private restore(){
  if(!this.active)return;
  this.frame.material=this.brass;
  this.drops.material=this.shards.material=this.crystal;
  this.active=false
 }
 apply(view:Readonly<View>,plate:boolean,enabled=true){
  if(this.disposed)return;
  if(!enabled||!plate||!view.device||view.time!==LAST_TICK/FPS||
    view.fall.lamp!==1||view.fall.roof<=0||this.frame.geometry===this.intact||!this.shards.visible){
   this.restore();
   return
  }
  if(!this.materials){
   const wear=new WearMap(this.intact,this.drops.geometry);
   this.materials={wear,brass:coat(this.brass,wear.texture,false),glass:coat(this.crystal,wear.texture,true)};
  }
  const {wear,brass,glass}=this.materials;
  wear.update(this.frame.geometry);
  // The theatre updates its own shared material bank even while these
  // three batches are using their local variants.
  glass.color.copy(this.crystal.color);
  glass.emissive.copy(this.crystal.emissive);
  glass.emissiveIntensity=this.crystal.emissiveIntensity;
  glass.roughness=this.crystal.roughness;
  glass.metalness=this.crystal.metalness;
  brass.roughness=this.brass.roughness;
  if(this.active)return;
  this.frame.material=brass;
  this.drops.material=this.shards.material=glass;
  this.active=true
 }
 dispose(){
  if(this.disposed)return;
  this.restore();
  this.disposed=true;
  const bundle=this.materials;
  if(!bundle)return;
  bundle.brass.dispose();bundle.glass.dispose();bundle.wear.dispose();
  this.materials=undefined
 }
}
