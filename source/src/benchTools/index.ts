import {Mesh,type Object3D} from 'three';
import type {Quality} from '../contracts';
import {makeTools} from './geometry';

export interface BenchTools{
 update(fall:number):void;
 apply(enabled:boolean):void;
 dispose():void;
}
const live=new WeakMap<Mesh,{quality:Quality,handle:BenchTools}>();
export function createBenchTools(root:Object3D,quality:Quality):BenchTools{
 const bench=root.getObjectByName('backstage_bench');
 const craft=bench?.children.find(o=>o.name==='bench_craft');
 if(!(craft instanceof Mesh))throw Error('Missing backstage_bench/bench_craft');
 const prior=live.get(craft);
 if(prior?.quality===quality)return prior.handle;
 prior?.handle.dispose();
 const original=craft.geometry,{geometry}=makeTools(quality);
 let enabled=false,dead=false,lift=craft.position.y;
 // Track the original slide's lift for exact A/B and disposal. Do not
 // touch the parent, local yaw or the two in-plane translations.
 const sync=()=>{
  craft.position.y=enabled?0:lift;
  craft.updateMatrix()
 };
 const handle:BenchTools={
  update(fall){
   if(dead)return;
   const f=Math.min(1,Math.max(0,fall));
   lift=f<=.0001?0:.005*f*f*(3-2*f);
   sync()
  },
  apply(on){
   if(dead)return;
   enabled=on;
   craft.geometry=on?geometry:original;
   sync()
  },
  dispose(){
   if(dead)return;
   if(craft.geometry===geometry)handle.apply(false);
   dead=true;live.delete(craft);
   original.removeEventListener('dispose',handle.dispose);
   geometry.dispose()
  }
 };
 live.set(craft,{quality,handle});original.addEventListener('dispose',handle.dispose);
 handle.apply(true);
 return handle
}
