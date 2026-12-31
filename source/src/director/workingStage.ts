import {Color,Vector3,type Object3D,type Scene,type PointLight} from 'three';
import {createBenchLevel} from '../benchLevel';
import {createLevelFinish} from '../levelFinish';
import {createBenchSupport} from '../benchSupport';
import {createBenchShade} from '../benchShade';
import {createBenchTools} from '../benchTools';
import {createBackstage} from '../backstage';
import {createRehearsal,rehearsalInsert} from '../rehearsal';
import {createRehearsalFaces} from '../rehearsalFaces';
import {createCostumeFinish} from '../costumeFinish';
import {rehearsalCue} from './score';
import type {Quality,View} from '../contracts';
import type {Shot} from './camera';
import {ease,clamp} from './math';

const firelight=new Color(0xffbc76),leftFill=new Color(0xc3d6fd);
export type WingsShot={index:0|1|2;lift:number;travel:number;mask:number;split?:boolean;steady?:boolean;rehearsal?:number};
export const wingView=(index:number,steady=false):WingsShot=>({index:index===1||index===2?index:0,lift:1,travel:0,mask:0,steady});

/** A stagehand's view of the same house. The flight of one painted flat
 * is a production cue, never an input to the curtain or the smoke model. */
export function wingsCut(time:number,quick:boolean,steady:boolean):WingsShot|null{
 const travel=(a:number,b:number)=>steady?0:ease(a,b,time);
 if(quick){
  if(time<71||time>=110)return null;
  return {index:0,travel:travel(71,110),mask:0,lift:ease(71,107,time)}
 }
 if(time>=47.35&&time<50)return {...wingView(2),travel:travel(47.35,50)};
 if(time>=rehearsalCue.begin&&time<rehearsalCue.end)return {index:0,travel:travel(rehearsalCue.begin,rehearsalCue.end),mask:1-ease(105.55,105.7,time),lift:ease(105.65,106.74,time)};
 if(time>=110&&time<110.75)return {...wingView(1),travel:travel(110,110.75)};
 return null
}

/** The old painted fronts were authored in world coordinates. A8 put the
 * backs on floor hinges. Use the rigid motion of each hinge for both halves.
 * This is important for oblique shots as the stage starts coming down. */
export class WorkingStage{
 readonly set:ReturnType<typeof createBackstage>;
 private readonly hinges;
 private readonly support:ReturnType<typeof createBenchSupport>;
 private readonly tools:ReturnType<typeof createBenchTools>;
 private readonly shade:ReturnType<typeof createBenchShade>;
 private level?:ReturnType<typeof createBenchLevel>;
 private finish?:ReturnType<typeof createLevelFinish>;
 private offset=new Vector3();
 private performers?:ReturnType<typeof createRehearsal>;
 private faces?:ReturnType<typeof createRehearsalFaces>;
 private costume?:ReturnType<typeof createCostumeFinish>;
 constructor(private scene:Scene,private quality:Quality,theatre:Object3D){
  this.set=createBackstage(quality,theatre);this.set.root.visible=false;
  this.support=createBenchSupport(this.set.root,quality);
  this.tools=createBenchTools(this.set.root,quality);
  this.shade=createBenchShade(this.set.root,quality);
  scene.add(this.set.root);
  this.hinges=['wings_left','wings_right','backdrop'].map(k=>{
   const face=theatre.getObjectByName('stage_'+(k==='backdrop'?'backdrop_moonlit':k));
   const frame=this.set.root.getObjectByName('backstage_'+k);
   if(!face||!frame)throw new Error('Unpaired stage flat '+k);
   return {face,frame,origin:frame.position.clone()}
  })
 }
 pose(v:View,cut?:WingsShot,level=0){
  this.set.apply(v,cut?.lift??1);
  if(this.set.root.visible){
   const f=v.era==='repaired'?0:v.era==='ruin'?1:clamp(v.fall.stage);
   this.support.update(f);this.tools.update(f);
   // The carpenter's level is a removable tool. Nothing is built in the
   // story, the live comparison, or a visit that doesn't ask for it.
   if(level>0||this.level?.root.visible){
    this.level??=createBenchLevel(this.set.root,this.quality);
    this.finish??=createLevelFinish(this.level.root,this.quality);
    this.level.update(ease(.28,.92,level))
   }
   this.shade.update(this.level?.root)
  }
  // Their appearance is an explicit cue. A free camera, a paused trial
  // and the short introduction may use the same lift without a cast.
  if(cut?.rehearsal!==undefined&&!cut.split&&cut.index===0){
   if(!this.performers){
    this.performers=createRehearsal(this.quality);
    this.costume=createCostumeFinish(this.performers.root,this.quality);
    this.faces=createRehearsalFaces(this.performers.root,this.quality);
    this.scene.add(this.performers.root)
   }
   this.performers.apply(cut.rehearsal);
   this.costume!.apply();
   this.faces!.apply(cut.rehearsal);
   this.performers.root.visible=true
  }else this.hidePerformers()
  for(const {face,frame,origin} of this.hinges){
   if(!this.set.root.visible){face.position.set(0,0,0);face.quaternion.identity();continue}
   face.quaternion.copy(frame.quaternion);
   face.position.copy(frame.position).sub(this.offset.copy(origin).applyQuaternion(frame.quaternion))
  }
 }
 shot(c:WingsShot,fall=0,aspect=16/9):Shot{
  const dress=c.rehearsal!==undefined&&c.index===0&&!c.split;
  if(dress){
   const closer=rehearsalInsert(c.rehearsal!,!!c.steady,aspect);
   if(closer)return closer
  }
  // The travelling flat is a common landmark. Keep its reverse braces on
  // both sides while the burning stock remains readable to the left.
  if(c.split&&c.index===0)return {pos:[.86,2.63,-15.3],look:[-.04,3.06,-2.2],fov:64,mask:0,roll:0};
  // From the rear aisle a fixed wing masks the spare scenery on the left
  // of the divider. Look across the canvas rolls, at the slots they vacate.
  if(c.split&&c.index===1){
   // Move out of the path of the toppling stock. The two views share one
   // lens, even if one rack survives. Reduced motion keeps a fixed perch.
   const k=c.steady?.29:ease(.01,.95,fall);
   return {pos:[-5.55+.63*k,1.50+.85*k,-2.48+.31*k],look:[-7.38+.56*k,.963+.23*k,-2.0+.08*k],fov:67-3*k,mask:0,roll:0}
  }
  const pose=this.set.views[c.index],k=c.travel;
  const [x,y,z]=pose.pos;
  const dx=[.37,-.13,.28][c.index],dz=[.61,.15,.38][c.index];
  const camera:Shot={pos:[x+k*dx,y,z+k*dz],look:pose.look,fov:pose.fov,roll:0,mask:c.mask};
  // The hand, book and faces must stay above the captions while the
  // flat is still lifting. Preserve the framing of every other visit.
  if(dress)camera.viewCentre=[.5,.344];
  return camera
 }
 light(v:View,fire:number,rig:PointLight,store:PointLight,bench:PointLight,rack=false,compare=false,rehearsal=false,level=0,postFill=0,rackFill=0){
  const soot=clamp(v.soot.stage),collapse=clamp(v.fall.stage);
  const light=(1-.48*soot)*(1-.44*collapse);
  const night=v.era==='night'||v.era==='ruin';
  const warmth=night?ease(.01,.06,fire):0;
  // Reuse the house rig so the number of WebGL lights is invariant. A
  // cool fill remains on damaged timbers when there is no open flame.
  rig.position.set(2.2,6.8,-12.6);rig.color.set(night?0xb8cada:0xffda9e).lerp(firelight,warmth);
  rig.intensity=(night?62:86)*light+fire*42;
  store.position.set(-6.4,3.4,-5.4);store.color.copy(rig.color);
  store.intensity=(night?40:44)*light+fire*32;
  bench.position.set(-3.9,2.48,-16.8);bench.color.copy(rig.color);
  bench.intensity=(night?16:18)*light+fire*6;
  if(level>0){
   // Move the existing fill to the observer's side of the engraved
   // witness. Preserve the much cooler light on the blackened bench.
   const k=ease(0,.92,level);
   bench.position.set(-3.9-.04*k,2.48+.38*k,-16.8-1.64*k);
   bench.intensity+=((night?10:8.5)-bench.intensity)*k
  }
  if(postFill>0){
   // Bounce from the service aisle. Reuse the distant work light without
   // dragging it through the scenery or adding lights on the split view.
   bench.position.set(7.21,2.52,-3.56);
   bench.color.set(night?0xd4e3fa:0xffe0b2).lerp(firelight,warmth*.93);
   bench.intensity=postFill*(night?39-9*warmth:10)
  }else if(rackFill>0){
   // Raking light from the service aisle catches the oak posts on both
   // sides. As the roof gives way it turns cooler and travels further.
   bench.position.set(-5.4,2.4+.84*collapse,-3.45);
   bench.color.set(night?0xc2dcff:0xffe6bc).lerp(firelight,.89*warmth);
   bench.intensity=rackFill*(night?12+61*collapse-28*warmth*collapse:5)
  }
  if(rehearsal){
   rig.color.set(0xffcb94);rig.intensity*=1.13;
   store.color.set(0xa6c0ff);store.intensity*=1.05
  }
  if(compare){
   // The existing work light grazes the rail and canvas through the
   // damaged fly floor. A falling flat and a live fire are independent.
   const k=ease(.22,.96,collapse);
   // Keep the fill in the rear aisle, clear of the plaster's flight path.
   // Crossing a point source used to turn one falling flake pure white.
   bench.position.set(-3.9+2.92*k,2.48+2.07*k,-16.8+3.15*k);
   bench.color.lerp(leftFill,k*(1-warmth));
   bench.intensity+=(108-16.5*warmth-bench.intensity)*k
  }
  if(rack){
   // As the rig gives way, let the cooler light through the breached roof
   // rake across the empty slots. Preserve the same number of lights.
   const k=ease(0,.95,collapse);
   rig.position.set(-5.82-.73*k,2.71,-2.11-.14*k);
   rig.color.set(0xece8ff).lerp(firelight,warmth);
   rig.intensity=(1-k)*((8+16*warmth)*light+fire*8)+k*(30-12*warmth);
   store.position.set(-7.9+.25*k,2.1-.91*k,-3.2+.72*k);
   store.color.set(0x719dff).lerp(firelight,warmth);
   store.intensity=(1-k)*(9+fire*3)*light+k*(12-9*warmth);
   bench.position.set(-6.03+.83*k,.83+3.37*k,-2.31+.58*k);
   bench.intensity=(1-k)*1.54*light+k*(55-30*warmth)
  }
 }
 hidePerformers(){if(this.performers)this.performers.root.visible=false}
 dispose(){this.faces?.dispose();this.faces=undefined;this.costume?.dispose();this.costume=undefined;this.performers?.dispose();this.performers=undefined;this.shade.dispose();this.finish?.dispose();this.finish=undefined;this.level?.dispose();this.level=undefined;this.tools.dispose();this.support.dispose();this.set.dispose()}
}
