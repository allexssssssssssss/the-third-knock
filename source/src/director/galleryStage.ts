import * as T from 'three';
import {createUsherSigns,type UsherSignsHandle} from '../usherSigns';
import {createFoyerRubble,type FoyerRubbleHandle} from '../foyerRubble';
import {createSlabSurface} from '../slabSurface';
import {createMirrorEdges} from '../mirrorEdges';
import {createFoyerOutlook,type FoyerOutlook} from '../foyerOutlook';
import {createFoyerCombustion} from '../foyerCombustion';
import {createPlasterEdge} from '../plasterEdge';
import {createChipShade,type ChipShade} from '../chipShade';
import {createFoyerChips} from '../foyerChips';
import {createAnnex,type Annex,type AnnexState,type Place} from '../annex';
import {LAST_TICK,FPS,type Quality,type Run,type Frame,type View} from '../contracts';
import {galleryAt} from '../sim/galleries';
import {nightReading,morningLight} from './nightClock';
import {chronicleSource,type Transport} from './transport';
import {Fire,type FlameBand} from './fire';
import {clamp,ease} from './math';
import type {Shot} from './camera';

type GalleryState=AnnexState & {fallAge?:number};
type Source={view:View;run?:Run;frame?:Frame;plate?:boolean};
/** Daylight, door positions and camera cues are theatrical choices.
 * Only the three signal channels and irreversible damage come from the run. */
export function annexState(place:Place,{view:v,run,frame}:Source):GalleryState{
 const time=v.time;
 if(!run&&time<108)return {time,day:place==='dance'?.38:.08,door:.94,lampPower:1,heat:0,glow:0,smoke:0,soot:0,collapse:0};
 const tick=run?frame?.tick??0:nightReading(time).tick;
 const sample=galleryAt(run??chronicleSource(),place,tick);
 const day=run?.89*ease(.91,1,tick/LAST_TICK):morningLight(time);
 // The camera follows the falling chandelier first. On returning to the
 // gallery we see the reported loss of the ceiling in the same sequence.
 const collapse=!run&&place==='foyer'?ease(126.74,129.33,time):sample.collapse;
 const door=clamp((place==='dance'?.33:.82)-.26*collapse+.13*ease(150,354,tick));
 // Local dust follows impacts only. A second clock keeps it separate
 // from the soot ledger and lets it settle after the last slab lands.
 const fallAge=place!=='foyer'?-1:run?sample.lost===null?-1:(tick-sample.lost)/FPS-.95:time-128.18;
 const lampPower=run?1-ease(72,315,tick):1-ease(108.35,110.42,time);
 const {heat,glow,smoke,soot}=sample;
 return {time,day,door,heat,glow,smoke,soot,collapse,lampPower,fallAge}
}

/** A single loaded annex at a time. It uses the main lens, tone mapping,
 * padded split targets and depth information, never a second WebGL context. */
export class GalleryStage{
 readonly scene=new T.Scene();
 readonly model:Annex;
 private sky=new T.HemisphereLight(0xd8e9ff,0xd59970,1);
 private moon=new T.DirectionalLight(0xbad6ff,1);
 private lamps=Array.from({length:5},()=>new T.PointLight(0xffbe70,45,10));
 private flame=new T.PointLight(0xff611b,0,13);
 private fire:Fire;
 private combustion?:ReturnType<typeof createFoyerCombustion>;
 private signs?:UsherSignsHandle;
 private breach?:FoyerRubbleHandle;
 private shade?:ChipShade;
 private outlook?:FoyerOutlook;
 private edge?:ReturnType<typeof createPlasterEdge>;
 private fracture?:{apply(enabled:boolean):void;dispose():void};
 private haze=new T.FogExp2(0x725753,.009);
 private backdrop=new T.Color();
 private clear=new T.Color(0xd5e6fa);
 private dimensions:T.Vector4;
 private openings:T.Vector2;
 constructor(readonly place:Place,quality:Quality){
  this.model=createAnnex(place,quality);
  const {scene,model,sky,moon,lamps,flame}=this;
  const foyer=place==='foyer',dance=place==='dance';
  if(foyer){
   this.breach=createFoyerRubble(model.root,quality);
   createSlabSurface(model.root);
   this.fracture=createFoyerChips(model.root,quality);
   this.shade=createChipShade(model.root,quality);
   this.edge=createPlasterEdge(model.root,quality);
   this.outlook=createFoyerOutlook(model.root,quality)
  }else if(dance)this.fracture=createMirrorEdges(model.root,quality)
  const port=model.ports.find(p=>dance||p.center[2]<0)!;
  const depth=port.center[2];
  const top=port.center[1]+port.height*.5;
  this.dimensions=new T.Vector4(dance?4.9:18.2,depth,foyer?5.95:dance?4.35:4.45,top);
  const sources=model.ports.filter(x=>x.center[2]===depth);
  const spacing=sources.length>1?Math.abs(sources[1].center[0]-sources[0].center[0]):1;
  this.openings=new T.Vector2(spacing,(sources.length-1)/2);
  const volumes:FlameBand[]=sources.map((p,index)=>[
   p.center[0],.07,p.center[2]+Math.sign(p.center[2])*.25,
   p.width*(index===0?1.31:1.57),p.height*1.22,1.92,false,true]);
  if(dance){
   // Virtual image of the open door is visible through the silvered frame.
   volumes.push([0,.07,-3*depth-.25,port.width*1.31,port.height*1.22,1.92,false,true]);
   volumes.push([-3.86,.32,2.05,1.96,3.47,1.45])
  }else if(foyer){
   // Each bounding volume encloses two real hems. The second volume
   // spans the stone pier, where there is no cloth or source of flame.
   volumes.push([-5.2,.14,2.32,4.44,5.78,1.38]);
   volumes.push([2.6,.14,2.32,5.06,5.78,1.38])
  }
  this.fire=new Fire(quality,volumes);
  if(foyer)this.combustion=createFoyerCombustion(model.root,this.fire.group);
  moon.position.set(-2,6,4);
  for(const [n,light] of lamps.entries()){
   light.position.set((n-2)*(foyer?5.2:dance?2.6:4),foyer?3.53:2.99,n%2?1.25:-.39);
   light.color.set(n%2?0xffcc90:0xffac60)
  }
  flame.position.set(foyer?-5.3:0,1.83,dance?2.94:-2.55);
  scene.add(sky,moon,...lamps,flame,model.root,this.fire.group);
  if(place==='vestibule'){
   this.signs=createUsherSigns(place,quality);scene.add(this.signs.root)
  }
  scene.name='inspection_'+place;scene.background=this.backdrop;scene.fog=this.haze
 }
 shot(index:number,track=0):Shot{
  const camera=this.model.views[index]??this.model.views[0];
  if(!track)return {...camera,mask:0,roll:0};
  const dx=camera.look[0]-camera.pos[0],dz=camera.look[2]-camera.pos[2];
  const q=track/Math.max(1,Math.hypot(dx,dz));
  return {...camera,pos:[camera.pos[0]+dx*q,camera.pos[1],camera.pos[2]+dz*q],mask:0,roll:0}
 }
 apply(source:Source,camera:T.Camera,gas:Transport,side:'A'|'B'){
  const state=annexState(this.place,source);
  // Inspection lighting only. Leave the measured deposit and the fall
  // intact. The player cannot put the original fire out by walking here.
  if(source.plate)Object.assign(state,{day:1,heat:0,smoke:0,glow:0,lampPower:0,fallAge:-1});
  const {time,heat,soot,day,glow,smoke,collapse}=state;
  this.model.apply(state);
  this.signs?.apply(day,soot);
  this.outlook?.update(day,smoke);
  this.breach?.update(!!source.plate,collapse,soot);
  this.shade?.update(collapse>=.92);
  this.edge?.update(collapse);
  const dance=this.place==='dance',foyer=this.place==='foyer';
  const pulse=.95+.063*Math.sin(time*18)+.035*Math.sin(time*31.4);
  this.backdrop.set(0x35465e).lerp(this.clear,day);
  this.haze.color.set(0x665352).lerp(this.clear,day*.54);
  this.haze.density=.009+smoke*.022;
  this.sky.intensity=.75+day*.85-.32*smoke;
  this.moon.intensity=.43+day*1.32;
  for(const [i,l] of this.lamps.entries()){
   const strength=(foyer?22:17)*(state.lampPower??1)*(1-day)*(1-soot)*(1-collapse);
   l.intensity=dance&&(i===0||i===4)?0:strength
  }
  this.flame.intensity=(glow*(foyer?118:78)+13*heat*heat*glow)*pulse;
  this.fire.applyLocal(camera.position,time,glow,collapse);
  this.combustion?.(source.run??(time>=108?chronicleSource():undefined),
   source.run?source.frame?.tick??0:nightReading(time).tick,state.door,glow,collapse);
  gas.uniforms.roomBounds.value.copy(this.dimensions);
  gas.uniforms.roomOpenings.value.copy(this.openings);
  gas.uniforms['fallAge'+side].value=state.fallAge??-1;
  gas.uniforms['spill'+side].value.set(smoke,glow,time,collapse)
 }
 dispose(){
  this.signs?.dispose();this.outlook?.dispose();this.edge?.dispose();this.shade?.dispose();this.fracture?.dispose();this.breach?.dispose();this.fire.dispose();this.model.dispose();this.scene.clear();
  for(const l of [...this.lamps,this.flame,this.moon,this.sky])l.dispose()
 }
}

/** Ordinary views tour the room. Report links frame the actual upstream
 * portal on the divider, using a common projection for both calculations.
 * The slight offset favours the side whose reading was requested. */
export function portalShot(place:Place,side:'a'|'b',aspect:number):Shot{
 const narrow=Math.max(0,Math.min(1,(1.02-aspect)/.57));
 const viewCentre:[number,number]=[.5+(side==='a'?-1:1)*(.032+.035*narrow),.473-.025*narrow];
 const lens={mask:0,roll:0,viewCentre};
 if(place==='foyer')return {...lens,pos:[-14.28,1.59,.78],look:[-10.4,1.31,-3],fov:58+narrow*12};
 if(place==='vestibule')return {...lens,pos:[-3.72,1.5,1.77],look:[-5.2,1.06,-2.9],fov:61+narrow*10};
 return {...lens,pos:[1.84,1.54,-2.30],look:[0,1.18,3.8],fov:53+narrow*10}
}

/** Small, authored inserts. Predicted routes always use the player's lens. */
export function galleryCut(t:number,steady:boolean){
 const cue=(place:Place,index:number,from:number,to:number,travel:number)=>
  ({place,index,track:steady?0:travel*ease(from,to,t)});
 if(t>=55&&t<58.57)return cue('foyer',0,55,58.57,.84);
 if(t>=75.1&&t<77.88)return cue('dance',0,75.1,77.88,.41);
 if(t>=108.1&&t<110.47)return cue('vestibule',0,108.1,110.47,.37);
 if(t>=121.34&&t<122.37)return cue('foyer',0,121.34,122.37,.23);
 if(t>=126.71&&t<130.06)return cue('foyer',0,126.71,130.06,.35);
 return null
}
