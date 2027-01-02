import * as T from 'three';
import {Casts} from '../surfaces/casts';
import {createJoiners} from '../joiners';
import type {Quality,XYZ} from '../contracts';
import type {Shot} from './camera';
import {ease,lerp} from './math';
import {buildJoinerySet} from './joinerySet';
import {workshopLight} from './joineryLight';

const duration=8;
function cycle(t:number){
 // Recover exact editorial cut times after wrapping decimal seconds.
 if(!Number.isFinite(t))return 0;
 const ticks=Math.round((t%duration+duration)*1e9);
 return (ticks%(duration*1e9))/1e9
}
function track(a:XYZ,b:XYZ,u:number):XYZ{
 return [lerp(a[0],b[0],u),lerp(a[1],b[1],u),lerp(a[2],b[2],u)]
}

function setup(t:number,stable:boolean):Shot{
 const common={roll:0,mask:0};
 if(t<1.95){
  const u=stable?.5:ease(-.86,2.51,t);
  return {...common,pos:track([-.55,.642,3.95],[-.265,.806,3.53],u),
   look:track([-.09,1.39,-.11],[-.06,1.165,-.19],u),fov:43}
 }
 if(t<3.68){
  const dolly=stable?.5:ease(1.46,4.3,t);
  const u=stable?.5:.16+.69*ease(1.95,3.0,t)-.48*ease(3.08,3.79,t);
  return {...common,pos:track([-.251,1.486,.909],[-.065,1.451,.867],dolly),
   look:track([-.779,.978,-.041],[-.451,.977,-.041],u),fov:stable?34:30}
 }
 const u=stable?.71:ease(3.5,7.06,t);
 return {...common,pos:track([.22,1.524,2.39],[-.38,1.311,1.893],u),
  look:track([-.013,1.181,-.21],[-.15,1.18,-.215],u),fov:32}
}

/** The cuts coincide with the rests between the three passes of the plane.
 * Stable mode keeps the same edit but fixes each camera on its tripod.
 * On narrow screens the Lens already widens the vertical field of view.
 * Move the tripod back only for the remaining horizontal shortfall. */
export function joineryShot(seconds:number,stable=false,aspect=16/9):Shot{
 const t=cycle(seconds),shot=setup(t,stable);
 const width=t<1.95?1.04:t<3.68?stable?1.68:1.38:1.78;
 if(!Number.isFinite(aspect)||aspect>=width||aspect<=0)return shot;
 const rad=Math.PI/360;
 const open=shot.fov+41*Math.max(0,1-aspect/.98);
 const scale=width*Math.tan(shot.fov*rad)/(Math.max(.36,aspect)*Math.tan(open*rad));
 if(scale>1){
  const p=track(shot.look,shot.pos,scale);
  shot.pos=[p[0],t>=1.95&&t<3.68?p[1]:shot.pos[1],p[2]]
 }
 return shot
}

/** A conjectural joiner's station on the temporary deck of the auditorium.
 * Local time, geometry and lighting are isolated from the house simulation. */
export class JoineryStage{
 readonly scene=new T.Scene();
 private readonly pair:ReturnType<typeof createJoiners>;
 private readonly set:ReturnType<typeof buildJoinerySet>;
 private readonly light:ReturnType<typeof workshopLight>;
 private disposed=false;
 private chest=new Casts('labour',[[1.94,.998,-.119,.51,-.17]]);
 constructor(q:Quality){
  const scene=this.scene;
  scene.name='joinery_1821';
  scene.background=new T.Color(0x3f474c);
  this.pair=createJoiners(q);
  this.set=buildJoinerySet(q);
  this.light=workshopLight(q);
  this.chest.update(.046,0,0);
  scene.add(this.set.root,this.light.root,this.pair.root,this.chest.node);
  scene.traverse(o=>{o.userData.evidence='invented'})
 }
 apply(seconds:number,camera:T.Camera){
  if(this.disposed)return;
  const t=cycle(seconds);
  this.pair.apply(t);
  this.light.apply(t,camera)
 }
 dispose(){
  if(this.disposed)return;
  this.disposed=true;
  this.chest.dispose();this.set.dispose();this.light.dispose();this.pair.dispose();
  this.scene.clear()
 }
}
