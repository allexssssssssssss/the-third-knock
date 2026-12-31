import type {Group,Object3D} from 'three';
import {getRunTelemetry} from '../sim';
import {createProtection,type Protection} from '../protection';
import {createCourseLine} from '../courseLine';
import {createLoftCourses} from '../loftCourses';
import {createLoftFailure} from '../loftFailure';
import {createSceneryBurn} from '../scorchedFlats';
import {dressFlats} from './flatBurn';
import {createDispatchTag} from '../dispatchTag';
import type {Quality,Room,View,Measures,Frame,Run} from '../contracts';
import {createDrape} from '../drape';
import {pumpLoad} from './pumpJet';
import {StageAttack} from './stageAttack';
import {Passages} from './passages';
import {createDoorCraft} from '../doorcraft';
import {Parterre} from './parterre';
import {seats} from './survey';
import {createBenchFire} from '../benchfire';
import {benchReading} from './benchLight';
import type {Flow} from '../director/transport';

/** The auditorium, house curtain and its circulation are permanent.
 * Both halves of a comparison and the performance use the same ground plan. */
export class RoomSet{
 private parterre:Parterre;
 private passages:Passages;
 private doorCraft:ReturnType<typeof createDoorCraft>;
 private heat=new Float32Array(4*seats.length);
 private flames:ReturnType<typeof createBenchFire>;
 private equipment:Protection;
 private truss:ReturnType<typeof createLoftFailure>;
 private line?:ReturnType<typeof createCourseLine>;
 private courses?:ReturnType<typeof createLoftCourses>;
 get courseGrip(){return this.line?.grip}
 private linen:ReturnType<typeof createSceneryBurn>;
 private slip?:ReturnType<typeof createDispatchTag>;
 get orderGrip(){return this.slip?.root.visible?this.slip.grip:undefined}
 private attack:StageAttack;
 private drape:ReturnType<typeof createDrape>;
 get draperyVisible(){return this.drape.root.visible}
 private drop:Object3D;
 private rags:Object3D;
 constructor(scene:Object3D,root:Group,private readonly quality:Quality){
  this.passages=new Passages(root,quality);
  this.doorCraft=createDoorCraft(quality);
  this.parterre=new Parterre(root,quality);
  this.flames=createBenchFire(quality);
  this.equipment=createProtection(quality);
  this.truss=createLoftFailure(this.equipment.root.getObjectByName('attic_open_group') as Group,quality);
  this.linen=createSceneryBurn(this.equipment.root.getObjectByName('store_stock_group') as Group,quality);
  this.attack=new StageAttack(scene,this.equipment.root,quality);
  this.drape=createDrape(quality,'cached',root);
  this.drop=root.getObjectByName('stalled_curtain')!;
  this.rags=root.getObjectByName('scorched_drapery')!;
  scene.add(this.passages.root,this.doorCraft.root,this.parterre.root,this.equipment.root,this.drape.root,this.flames.root)
 }
 apply(v:View,input?:Partial<Room>&Measures,run?:Run,frame?:Frame,opening=1,rehearsal=false,live?:Flow,dispatch?:number,rise?:number){
  const field=benchReading(this.heat,v,live,run,frame);
  const lamps=this.passages.apply(v,rehearsal);
  this.doorCraft.apply(v,rehearsal);
  this.parterre.apply(v,field,live?lamps:0);
  if(live&&field&&this.parterre.root.visible){
   this.flames.apply(field,live.phase,v.fall.lamp,v.era==='ruin'?1:v.fall.hall)
  }else this.flames.root.visible=false;
  if(this.slip)this.slip.root.visible=false;
  if(this.line)this.line.root.visible=false;
  if(this.courses)this.courses.root.visible=false;
  // In independent exhibitions the equipment is supplied by their own fixture.
  dressFlats(this.linen,v,!!input&&input.store!=='depot',live,frame);
  if(!input){this.attack.hide();this.drape.resetFire();this.drape.root.visible=this.equipment.root.visible=false;return}
  this.drape.apply(v,'grand',opening,live,frame);
  this.drop.visible=false;
  // Below the fly bar the burnt strips supersede the fabric only at collapse.
  if(this.drape.root.visible)this.rags.visible=false;
  const levels=run?getRunTelemetry(run)?.service:undefined;
  const t=frame?.tick??0;
  const delivery=pumpLoad(levels?.delivery[t]??0);
  this.equipment.apply(v,input,{reserve:levels?.reserve[t]??(input.water?1:0),delivery});
  // A single scene alternates the two designs. Reconstruct the entire pose
  // from this side of the trial even on a reverse seek or a jump to ruins.
  if(this.equipment.root.visible)this.truss.apply(v.era==='ruin'?1:v.era==='repaired'?0:v.fall.roof,input.attic!=='partition');
  if(rise!==undefined){
   const loft=this.equipment.root.getObjectByName('protection_attic') as Group;
   const built=input.attic==='partition';
   if(!this.line){
    this.line=createCourseLine(this.quality);
    loft.add(this.line.root)
   }
   this.line.apply(built?0:rise);this.line.root.visible=!built;
   if(!built&&rise>0){
    if(!this.courses){
     this.courses=createLoftCourses(loft.getObjectByName('attic_wall_group') as Group,this.quality);
     loft.add(this.courses.root)
    }
    this.courses.apply(rise);
    if(this.courses.root.visible)loft.getObjectByName('attic_open_group')!.visible=false
   }
  }
  if(dispatch!==undefined){
   if(!this.slip){
    this.slip=createDispatchTag(this.quality);
    this.equipment.root.getObjectByName('store_rack_group')!.add(this.slip.root)
   }
   this.slip.root.visible=true;this.slip.apply(dispatch,input.store==='depot')
  }
  if(run&&frame&&input.water==='pump'&&levels)this.attack.apply(v,run,t,levels.delivery);
  else this.attack.hide()
 }
 dispose(){
  this.line?.dispose();this.courses?.dispose();this.truss.dispose();this.linen.dispose();
  this.slip?.dispose();this.slip=undefined;
  this.doorCraft.root.removeFromParent();this.doorCraft.dispose();
  this.flames.root.removeFromParent();this.flames.dispose();
  this.drape.root.removeFromParent();this.drape.dispose();this.attack.dispose();this.equipment.dispose();this.parterre.dispose();this.passages.dispose()
 }
}
