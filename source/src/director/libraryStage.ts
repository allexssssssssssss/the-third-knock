import {Scene} from 'three';
import type {Quality} from '../contracts';
import {type LibraryData,createLibraryRoom,libraryViews,DESK_CX,DESK_CZ,DESK_H} from '../libraryroom';
import type {Shot} from './camera';
import {clamp,ease} from './math';

const door=libraryViews.find(v=>v.id==='door')!.eye;
const desk=libraryViews.find(v=>v.id==='desk')!.eye;
const cut=1.30,end=3.06;

/** A cut on the centre of the loose sheet. The lens shift holds it at
 * the same screen position while the scale and viewing angle change.
 * The vertical field is already widened by Lens on portrait screens. */
export function libraryShot(seconds:number,stable=false,aspect=16/9):Shot{
 const t=Number.isFinite(seconds)?clamp(seconds,0,end):0;
 const a=Number.isFinite(aspect)&&aspect>0?aspect:16/9;
 const narrow=1-ease(.4,1.3,a);
 // Ease back on tablets for the whole lamp. In the tight portrait
 // close-up let the shade leave frame and make room for the nib.
 const tablet=ease(1,1.28,a)*(1-ease(1.28,1.78,a));
 const portrait=1-ease(.70,1.12,a);
 const close=t>=cut-1e-9;
 const u=stable?.5:close?ease(cut,end,t):ease(0,cut,t);
 const x=.543-.064*narrow+.03*tablet-.018*portrait,y=.612;
 return {
  pos:close?
   [desk[0]+.07+.115*u-.068*tablet+.024*portrait,desk[1]-.17-.057*u,desk[2]-.018-.118*u+.095*tablet-.087*portrait]:
   [door[0]-.075*u+.93*narrow,door[1],door[2]+.09-.13*u+.17*narrow],
  look:[DESK_CX-.14,DESK_H+.006,DESK_CZ+.08],
  viewCentre:stable?[x,.592]:close?[x-(.012+.027*narrow)*u,y-.061*u]:[x,y+.023*(1-u)],
  fov:close?41.5-.7*u+3*narrow+6.3*tablet-3*ease(1.85,2.55,a):60.6,
  mask:0,roll:0
 }
}

/** An independent room on the rue Drouot side. The layout and the
 * unfinished work are conjectural. A15 owns all light and animation. */
export class LibraryStage{
 readonly scene=new Scene();
 private room:ReturnType<typeof createLibraryRoom>|null;
 private lastDay=NaN;
 private lastTime=NaN;
 constructor(q:Quality,prepared?:LibraryData){
  this.room=createLibraryRoom(q,prepared);
  this.scene.name='library_rue_drouot';
  this.scene.userData={evidence:'invented',basis:this.room.root.userData.basis};
  this.scene.add(this.room.root);
  this.apply(1,0)
 }
 apply(dawn:number,seconds:number){
  if(!this.room)return;
  const d=Number.isFinite(dawn)?clamp(dawn):1;
  const t=Number.isFinite(seconds)?seconds:0;
  if(d===this.lastDay&&t===this.lastTime)return;
  this.room.apply(d,t);
  this.lastDay=d;this.lastTime=t
 }
 dispose(){
  if(!this.room)return;
  this.room.dispose();this.room=null
 }
}
