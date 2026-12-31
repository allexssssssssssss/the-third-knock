import {Mesh,type Group} from 'three';
import type {Quality} from '../contracts';
import {build} from './geometry';

export type MirrorEdges={apply(enabled:boolean):void;dispose():void};
const live=new WeakMap<Group,{quality:Quality,handle:MirrorEdges}>();
const names=['lost_silver_0','lost_silver_1','lost_silver_2','mirror_shards'];

/** Attach to the dance Annex root. Annex.apply remains the sole owner
 * of visibility, including the independent threshold for floor glass. */
export function createMirrorEdges(root:Group,quality:Quality):MirrorEdges{
 const current=live.get(root);
 if(current?.quality===quality)return current.handle;
 const nodes=names.map(name=>{
  const node=root.children.find(o=>o.name===name);
  if(!(node instanceof Mesh))throw Error('Missing dance mirror mesh '+name);
  return node
 });
 const replacement=build(quality);
 current?.handle.dispose();
 const original=nodes.map(o=>o.geometry);
 let dead=false,active=false;
 const handle:MirrorEdges={
  apply(enabled){
   if(dead||active===enabled)return;
   for(let i=0;i<nodes.length;i++){
    const node=nodes[i];
    if(node.geometry===(enabled?original:replacement)[i])node.geometry=(enabled?replacement:original)[i]
   }
   active=enabled
  },
  dispose(){
   if(dead)return;
   handle.apply(false);dead=true;
   live.delete(root);
   for(const g of replacement)g.dispose()
  }
 };
 live.set(root,{quality,handle});handle.apply(true);
 return handle
}
