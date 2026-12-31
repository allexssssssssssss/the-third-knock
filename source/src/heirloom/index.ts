import {Group,Mesh,MeshStandardMaterial,type Object3D} from 'three';
import type {Quality} from '../contracts';
import {makeCollar} from './collar';
import {contactField} from './contact';
import {finish,type Wear} from './finish';

export interface Heirloom {
  /** Pass View.time on the story score immediately after Cast.apply.
   * Without a time this samples the new, 1821 finish. */
  apply(t?:number):void;
  dispose():void;
}
function ease(a:number,b:number,t:number){
  const u=Math.min(1,Math.max(0,(t-a)/(b-a)));
  return u*u*(3-2*u);
}
function shown(node:Object3D){
  for(let o:Object3D|null=node;o;o=o.parent)if(!o.visible)return false;
  return true;
}

/** One family object, three existing carriers (including the mirrored
 * performer). Only the active one is drawn. Dispose before Cast.dispose. */
export function createHeirloom(castGroup:Group,q:Quality):Heirloom{
  const carriers:Group[]=[];
  castGroup.traverse(o=>{
    if(o instanceof Group&&(o.name==='prop_baton'||o.name==='father_to_son'))carriers.push(o);
  });
  const targets=carriers.flatMap(parent=>
    (['walnut','brass','wrap'] as const).map(kind=>{
      const mesh=parent.getObjectByName('baton_'+kind);
      if(!(mesh instanceof Mesh)||!(mesh.material instanceof MeshStandardMaterial))
        throw new Error('Missing baton surface: '+kind);
      return {mesh,kind,source:mesh.material as MeshStandardMaterial};
    }));
  const pads=contactField(castGroup,q);
  const u:Wear={years:{value:0},smoke:{value:0},shade:{value:1},pads:{value:pads.texture}};
  const geometry=makeCollar(q),material=finish('collar',u);
  const bands=carriers.map(parent=>{
    const mesh=new Mesh(geometry,material);
    mesh.name='heirloom_three_cuts';
    mesh.userData={evidence:'invented',basis:'family-and-staff'};
    parent.add(mesh);
    return mesh;
  });
  const copies=new Map<MeshStandardMaterial,MeshStandardMaterial>();
  for(const {mesh,source,kind} of targets){
    let replacement=copies.get(source);
    if(!replacement){
      replacement=finish(kind,u,source);
      copies.set(source,replacement);
    }
    mesh.material=replacement;
  }
  let disposed=false;
  return {
    apply(t=0){
      if(disposed||!castGroup.visible)return;
      const active=carriers.find(shown);
      if(!active)return;
      u.years.value=.63*ease(23,59,t)+.37*ease(59,107,t);
      u.smoke.value=ease(109,141,t);
      pads.sample(active);
    },
    dispose(){
      if(disposed)return;
      disposed=true;
      for(const {mesh,source} of targets)if(mesh.material===copies.get(source))mesh.material=source;
      for(const band of bands)band.removeFromParent();
      for(const m of copies.values())m.dispose();
      geometry.dispose();material.dispose();pads.texture.dispose();
    }
  };
}
