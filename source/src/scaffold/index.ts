import {Mesh,type Object3D,DynamicDrawUsage} from 'three';
import type {Quality} from '../contracts';
import {Shop} from '../street/kit';
import {buildFrames} from './build';

/**
 * Temporary access for the exterior construction cut. Progress is the
 * absolute StreetReading.build on this pass. Nothing enters the solver.
 */
export function createScaffold(parent:Object3D,quality:Quality){
 const shop=new Shop(quality),timber=shop.cut('site_access','site');
 const batches=buildFrames(timber);
 const geometry=timber.geometry(),material=shop.mat('site');
 shop.state.climate.value.set(0,1,0,0);
 shop.finish();
 const mesh=new Mesh(geometry,material);
 mesh.name='site_access';
 mesh.userData={evidence:'invented',basis:'Conjectural temporary carpentry using the game’s rear walk, foyer floor and five unglazed openings.'};
 mesh.castShadow=mesh.receiveShadow=true;
 mesh.visible=false;parent.add(mesh);

 // Retain one untouched set of indices. Only an actual change of assembly
 // alters the draw prefix. Reversing time uses precisely the same edge.
 const indices=geometry.index!,base=indices.array.slice();
 indices.setUsage(DynamicDrawUsage);
 indices.array.fill(0);
 const edges=[...new Set(batches.flatMap(p=>[p.start,p.stop]))].sort((a,b)=>a-b);
 geometry.setDrawRange(0,0);
 let last=-1,disposed=false;
 function update(enabled:boolean,progress:number){
  if(disposed)return;
  if(!enabled||!Number.isFinite(progress)||progress<edges[0]||progress>=edges[edges.length-1]){
   if(last!==-1){
    indices.array.fill(0);geometry.setDrawRange(0,0);last=-1;
    mesh.visible=false
   }
   return
  }
  let lo=0,hi=edges.length;
  while(lo+1<hi){
   const i=(lo+hi)>>1;
   if(edges[i]<=progress)lo=i;else hi=i
  }
  if(lo!==last){
   let count=0;
   for(const p of batches)if(p.start<=progress&&progress<p.stop){
    for(let i=p.first;i<p.end;i++)indices.array[count++]=base[i]
   }
   indices.array.fill(0,count);
   indices.needsUpdate=true;
   geometry.setDrawRange(0,count);
   last=lo
  }
  mesh.visible=geometry.drawRange.count>0
 }
 function dispose(){
  if(disposed)return;
  disposed=true;mesh.visible=false;
  mesh.removeFromParent();geometry.dispose();material.dispose()
 }
 return {update,dispose}
}
