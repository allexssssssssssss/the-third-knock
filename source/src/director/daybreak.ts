import * as T from 'three';
import type {Quality} from '../contracts';
import {identify,release} from '../finish/assembly';
import {Shop} from '../street/kit';
import type {Shot} from './camera';
import {clamp,ease} from './math';
import {bearing,BridgeHalf,daybreakDuration} from './daybreakMotion';
import {spanGeometry,hangerGeometry} from './daybreakBridge';
import {DaybreakAsh} from './daybreakAsh';
import {DaybreakCloth} from './daybreakCloth';

export {daybreakDuration};
export function daybreakShot(seconds:number,stable=false,aspect=16/9):Shot{
 const push=stable?0:ease(0,4.58,seconds),dip=stable?.43:ease(1.15,2.95,seconds);
 const narrow=1-ease(.84,1.55,aspect);
 return {pos:[-3.52+1.9*narrow+.28*push,13.13-.1*push,12.47-.31*push],
  look:[.16,9.07-5.22*dip,-1.48],fov:(stable?51.6:43.6)+3.1*narrow-.72*push,roll:0,mask:0}
}

/** Cinematic hypothesis for the following morning. The print records a
 * stage collapse but cannot identify this particular lost connection.
 * The two cloth references revert as soon as we leave the shot. */
export class Daybreak{
 readonly root=new T.Group();
 readonly spans:BridgeHalf[];
 private panels:T.Mesh[];
 private ash:DaybreakAsh;
 private cloth:DaybreakCloth;
 private disposed=false;
 constructor(theatre:T.Group,q:Quality,eddy:T.IUniform){
  this.spans=([-1,1] as const).map(side=>new BridgeHalf(bearing(theatre,side)));
  const stock=new Shop(q);
  const material=new T.MeshStandardMaterial({vertexColors:true,color:0xb7ada5,roughness:.94,metalness:.012,
   side:T.DoubleSide,flatShading:true});
  const stays=new T.Mesh(hangerGeometry(stock,this.spans),material);
  stays.name='daybreak_bearings';this.root.add(stays);
  this.panels=this.spans.map((p,i)=>{
   const mesh=new T.Mesh(spanGeometry(stock,p),material);
   mesh.name='daybreak_rail_'+(i?'right':'left');
   mesh.receiveShadow=true;mesh.matrixAutoUpdate=false;this.root.add(mesh);return mesh
  });
  stock.finish();
  this.ash=new DaybreakAsh(this.spans,q,eddy);
  this.cloth=new DaybreakCloth(theatre,q);
  this.root.add(this.ash.root);this.root.name='daybreak_stage_remnant';
  identify(this.root,'Hypothesis. A surviving stage bridge fails after the night fire. Position, timing and mechanism are invented.');
  this.root.visible=false
 }
 apply(seconds?:number){
  if(this.disposed)return;
  this.root.visible=seconds!==undefined&&Number.isFinite(seconds);
  this.cloth.apply(this.root.visible);
  if(!this.root.visible)return;
  const t=clamp(seconds!,0,daybreakDuration);
  for(let i=0;i<this.spans.length;i++){
   const mesh=this.panels[i];
   mesh.matrix.copy(this.spans[i].at(t));mesh.matrixWorldNeedsUpdate=true
  }
  this.ash.apply(t)
 }
 dispose(){
  if(this.disposed)return;
  this.disposed=true;this.root.visible=false;this.cloth.dispose();release(this.root);this.root.clear()
 }
}
