import { Group,Mesh,MeshStandardMaterial } from 'three';
import type { Quality } from '../contracts';
import { release } from '../finish/assembly';
import { fittings } from './fit';

/**
 * Optional intermission in the restored theatre. Install after BoxSconce,
 * apply after theatre.apply on every pass, release before the host fittings.
 * No global lamps, callbacks, advancing clock or changes to the old materials.
 */
export function createHouseToday(theatre:Group,q:Quality){
 const {root,optics}=fittings(q,theatre);
 const shoring=theatre.getObjectByName('era_repair_shoring');
 const bulbs=['hall_sconce_globes','hero_box_globes','lamp_gas_globes','era_repaired_bulbs'].flatMap(name=>{
  const node=theatre.getObjectByName(name);
  if(!(node instanceof Mesh)||!(node.material instanceof MeshStandardMaterial))return [];
  const original=node.material,opal=original.clone();
  // Retain every engraving and the theatre's own colour updates. Bypass
  // only the old shimmer in the sconce's onBeforeRender by using a private
  // material for the electric globes, leaving the historical batch intact.
  opal.color=original.color;opal.emissive=original.emissive;
  opal.onBeforeCompile=original.onBeforeCompile.bind(original);
  opal.customProgramCacheKey=original.customProgramCacheKey.bind(original);
  return [{node,original,opal,foot:name==='era_repaired_bulbs'}]
 });
 let showing=false,mask=0,disposed=false;
 function apply(active:boolean,dimmer:number){
  if(disposed)return;
  if(showing!==active){
   showing=active;
   if(active){
    theatre.add(root);
    // theatre.apply owns visibility. Filtering by layer leaves a fresh
    // change of era in charge even if this study is ended during a cut.
    if(shoring){mask=shoring.layers.mask;shoring.layers.disableAll()}
    for(const light of bulbs)light.node.material=light.opal
   }else{
    root.removeFromParent();
    if(shoring)shoring.layers.mask=mask;
    for(const light of bulbs)if(light.node.material===light.opal)light.node.material=light.original
   }
  }
  if(!active)return;
  const t=Number.isFinite(dimmer)?Math.min(1,Math.max(0,dimmer)):0;
  const fade=t*t*(3-2*t);
  for(const light of bulbs)light.opal.emissiveIntensity=light.foot?.14+.48*fade:.038+1.67*(1-fade)**2;
  optics.color.setScalar(.102+2.56*fade)
 }
 function dispose(){
  if(disposed)return;
  apply(false,0);disposed=true;
  for(const {opal} of bulbs)opal.dispose();
  release(root)
 }
 return {apply,dispose}
}
