import * as T from 'three';
import type {Quality} from '../contracts';
import {Craft,type Kind} from './craft';
import {build} from './architecture';
import {finish} from './finish';

export type ConnectorKind=Kind;
const style={pit:0,landing:1,artists:2,service:3};

function model(kind:Kind,high:boolean){
 const k=new Craft(kind,high);
 build(k);
 const shell=k.finish(k.fixed),debris=k.finish(k.fallen);
 return {
  shell,debris,lamps:k.lamps,width:k.width,height:k.height,spring:k.spring,
  tris:(shell.index!.count+debris.index!.count)/3,
  dispose(){shell.dispose();debris.dispose()}
 }
}

/** A short playable cut-through in passage coordinates. The position
 * and finishes are conjectural. No route, player or simulation state. */
export function createConnectorHall(quality:Quality){
 const high=quality==='high',budget=high?100000:48000;
 const scene=new T.Scene();
 scene.name='connecting_passage';scene.background=new T.Color(0x2d2823);
 scene.userData={evidence:'invented',basis:'Donnet, plate 20. Local connections, inferred finishes and wear.'};
 const surface=finish(high);
 const cache=new Map<Kind,ReturnType<typeof model>>();
 let active:Kind|undefined,closed=false,tris=0,fragments:T.Mesh|undefined;

 function apply(kind:Kind,damage=0){
  if(closed)return;
  if(kind!==active){
   let set=cache.get(kind);
   if(set)cache.delete(kind);
   else{
    set=model(kind,high);
    tris+=set.tris;
    // Keep even the inactive cache within the envelope of a single
    // detailed view. All variants share one program and one tiny map.
    for(const [key,value] of cache){
     if(tris<=budget)break;
     value.dispose();cache.delete(key);tris-=value.tris
    }
   }
   cache.set(kind,set);
   scene.clear();
   const body=new T.Mesh(set.shell,surface.material);
   body.name='passage_'+kind;
   fragments=new T.Mesh(set.debris,surface.material);
   fragments.name='passage_plaster';
   scene.add(body,fragments);
   surface.shape.set(set.width,set.height,set.spring,style[kind]);
   surface.lamps.forEach((v,i)=>set.lamps[i]?v.copy(set.lamps[i]):v.set(0,0,0,0));
   active=kind
  }
  const d=Number.isFinite(damage)?Math.max(0,Math.min(1,damage)):0;
  surface.damage.value=d;
  fragments!.visible=d>.31;
 }

 function dispose(){
  if(closed)return;
  closed=true;
  for(const model of cache.values())model.dispose();
  cache.clear();surface.dispose();scene.clear();fragments=undefined
 }

 return {scene,apply,dispose}
}
