import type {BufferGeometry,Group,Material,Mesh} from 'three';
import type {Quality} from '../contracts';
import {finish} from './finish';
import {rental,streetHouses} from './geometry';
import {frontage} from './frontage';

/** Inferred court finishes only. Install once after createStreet and
 * Neighbours, before the first compile. Remove before either owner. */
export function createNeighbourFinish(street:Group,blocks:Group,q:Quality){
 const rows:{node:Mesh;original:BufferGeometry;surface:Material;geometry:BufferGeometry;material:Material}[]=[];
 const materials=new Map<Material,Material>();
 let joinery:ReturnType<typeof frontage>|undefined;
 const mesh=(group:Group,name:string)=>{
  const o=group.getObjectByName(name) as Mesh;
  if(!o?.isMesh||Array.isArray(o.material)||o.geometry.hasAttribute('tenancy'))throw Error('Missing or already finished '+name);
  return o
 };
 function keep(node:Mesh,geometry:BufferGeometry,room=false){
  const source=node.material as Material;
  let material=materials.get(source);
  if(!material){material=finish(source,q,room,node.name==='adjoining_houses');materials.set(source,material)}
  rows.push({node,original:node.geometry,surface:source,geometry,material})
 }
 function dispose(){
  if(joinery){joinery.removeFromParent();joinery.geometry.dispose();joinery=undefined}
  for(const {node,original,surface,geometry,material} of rows){
   if(node.geometry===geometry)node.geometry=original;
   if(node.material===material)node.material=surface;
   geometry.dispose()
  }
  for(const m of materials.values())m.dispose();
  rows.length=0;materials.clear()
 }
 try{
  const court=mesh(street,'adjoining_houses');
  keep(court,streetHouses(court.geometry,q));
  for(let i=0;i<3;i++){
   const house=mesh(blocks,'rental_'+i),rooms=mesh(blocks,'rooms_'+i);
   const [body,glass]=rental(house.geometry,rooms.geometry);
   keep(house,body);keep(rooms,glass,true)
  }
  for(const {node,geometry,material} of rows){node.geometry=geometry;node.material=material}
  joinery=frontage(court.material as Material,q);
  court.add(joinery);
 }catch(e){dispose();throw e}
 return {dispose}
}
