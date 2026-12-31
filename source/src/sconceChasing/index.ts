import {Group,Mesh} from 'three';
import type {Quality} from '../contracts';
import {chase} from './shape';

type Switch={apply(enabled:boolean):void;dispose():void};
const live=new WeakMap<Group,Switch>();
export function createSconceChasing(root:Group,quality:Quality):Switch{
 const installed=live.get(root);
 if(installed){installed.apply(true);return installed}
 const brass=root.getObjectByName('passage_brass_and_mark');
 const glass=root.getObjectByName('passage_sconce_globes');
 const inert={apply(){},dispose(){}};
 if(!(brass instanceof Mesh&&glass instanceof Mesh))return inert;
 const a=brass.geometry,b=glass.geometry;
 const metal=chase(a,quality,false);
 if(!metal)return inert;
 const rims=chase(b,quality,true);
 if(!rims){metal.dispose();return inert}
 let dead=false;
 function apply(enabled:boolean){
  if(dead)return;
  if(brass instanceof Mesh&&(brass.geometry===a||brass.geometry===metal))brass.geometry=enabled?metal:a;
  if(glass instanceof Mesh&&(glass.geometry===b||glass.geometry===rims))glass.geometry=enabled?rims:b
 }
 function dispose(){onDispose({target:null})}
 // Also detach when a host disposes an installed copy directly.
 const watched=[a,b,metal,rims];
 function onDispose(event:{target:unknown}){
  if(dead)return;
  apply(false);dead=true;live.delete(root);
  for(const g of watched)g.removeEventListener('dispose',onDispose);
  if(event.target!==metal)metal?.dispose();
  if(event.target!==rims)rims?.dispose()
 }
 for(const g of watched)g.addEventListener('dispose',onDispose);
 const handle={apply,dispose};
 live.set(root,handle);apply(true);
 return handle
}
