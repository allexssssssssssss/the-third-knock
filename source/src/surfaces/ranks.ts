import * as T from 'three';
import {Casts} from './casts';
import type {View} from '../contracts';

type Slot={node:T.Mesh;geometry:T.BufferGeometry;material:T.Material|T.Material[]};

// Plasterwork follows the very same matrices as each bay and its
// detached upper counterpart. A reverse seek restores the original ranks.
export class GildedRanks {
 private bindings:Slot[]=[];
 private masks:Casts;
 private figures:Casts;
 private support:T.Group;
 constructor(house:T.Group,fall:T.Group){
  const source=house.getObjectByName('hall_bay_ornaments') as T.InstancedMesh;
  const loose=fall.getObjectByName('tier_hall_bay_ornaments') as T.InstancedMesh;
  const mask=this.masks=new Casts('swag',[]);
  const relief=mask.node.geometry;
  // Local +Z faces the audience. Keep the backs bedded in the parapet.
  relief.rotateY(-Math.PI/2);
  relief.scale(1.06,.758,1.26);
  relief.translate(0,.017,.019);relief.computeBoundingSphere();
  for(const o of [source,loose]){
   if(!o)continue;
   this.bindings.push({node:o,geometry:o.geometry,material:o.material});
   o.geometry=relief;o.material=mask.node.material;
   o.boundingSphere=null;
  }
  // Proscenium supports are bolted to the structural side piers, outside
  // the traveller and smoke screen. Capitals clear the moving fabric.
  this.figures=new Casts('allegory',[-1,1].map(k=>[6.56*k,11.88,.755,1.612,-.048*k]));
  this.support=house;
  this.support.add(this.figures.node);
 }
 apply(v:View){
  const loss=v.era==='ruin'?1:Math.min(1.,v.soot.hall*.64+.63*v.fall.hall);
  const work=v.era==='timber';
  const play=v.era==='opera'||v.era==='repaired';
  this.masks.update((play?.24:work?.13:.085)*(1.-loss),loss,Math.min(.71,v.soot.hall)*(1.-loss));
  this.figures.node.visible=v.build>.77&&v.fall.stage<.68&&v.era!=='ruin';
  this.figures.update((play?.16:.044)*(1.-loss),Math.min(1,v.soot.stage),Math.min(.68,v.soot.stage)*.72)
 }
 dispose(){
  for(const {node,geometry,material} of this.bindings){node.geometry=geometry;node.material=material}
  this.bindings.length=0;this.masks.dispose();this.figures.dispose()
 }
}
