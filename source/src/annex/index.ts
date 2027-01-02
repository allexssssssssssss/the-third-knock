import {dance,reflect} from './dance';
import {vestibule} from './vestibule';
import * as T from 'three';
import type {Quality,XYZ} from '../contracts';
import {type Place,type AnnexState,type View,type Port,Kit,clean,clamp} from './kit';
import {floor} from './common';
import {foyer} from './foyer';

export type {Place,AnnexState};
export type Annex={root:T.Group,views:readonly View[],bounds:{min:XYZ,max:XYZ},ports:readonly Port[],
  apply(s:Readonly<AnnexState>):void,sunlight(factor:number):void,dispose():void};

export function createAnnex(place:Place,quality:Quality):Annex{
  const k=new Kit(place,quality),{root,ports,uniforms}=k;
  floor(k);
  if(place==='foyer')foyer(k);
  if(place==='vestibule')vestibule(k);
  if(place==='dance')dance(k);
  k.build();
  const box=new T.Box3().setFromObject(root,true);
  if(place==='dance')reflect(k);
  const geometries=new Set<T.BufferGeometry>(),materials=new Set<T.Material>(),textures=new Set<T.Texture>();
  root.traverse(o=>{
    if(o instanceof T.Mesh){
      geometries.add(o.geometry);materials.add(o.material);
      if(o.material.map)textures.add(o.material.map);
    }
  });
  let done=false;
  const s={...clean};
  function apply(input:Readonly<AnnexState>){
    if(done)return;
    s.time=Number.isFinite(input.time)?input.time:0;
    s.smoke=clamp(input.smoke);s.soot=clamp(input.soot);s.heat=clamp(input.heat);
    s.collapse=clamp(input.collapse);s.door=clamp(input.door);s.day=clamp(input.day);s.glow=clamp(input.glow);
    const pulse=.91+.057*Math.sin(s.time*7)+.033*Math.sin(s.time*17);
    uniforms.pulse.value.set(s.smoke,s.heat,s.soot,s.door);
    uniforms.air.value.set(s.collapse,s.glow*pulse,s.day,5*clamp(input.lampPower??1)*(1-s.day)*(1-s.soot)*(1-s.collapse));
    for(const step of k.steps)step(s);
    root.updateMatrixWorld(true);
  }
  function sunlight(factor:number){uniforms.sunset.value=factor}
  function dispose(){
    if(done)return;
    done=true;root.removeFromParent();root.clear();
    geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());
    k.steps.length=0;k.objects.clear();k.materials.clear();
  }
  apply(clean);
  return {root,ports,views:k.views,bounds:{min:box.min.toArray(),max:box.max.toArray()},apply,sunlight,dispose};
}
