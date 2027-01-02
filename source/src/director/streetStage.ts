import {Yard} from '../surfaces/yard';
import {FloorReturn} from '../surfaces/return';
import * as T from 'three';
import {Casts} from '../surfaces/casts';
import {axes} from '../street/kit';
import type {Quality,XYZ} from '../contracts';
import {createStreet} from '../street';
import {createLaneway,type Laneway} from '../laneway';
import {type StreetSource,streetAt} from './streetTime';
import {createOpeningGuests} from '../openingGuests';
import {createThresholdLight} from '../thresholdLight';
import {createMasonryDetail} from '../masonryDetail';
import {createScaffold} from '../scaffold';
import {CarvedStreet} from '../surfaces/carvedStreet';
import {ParisDistance} from '../surfaces/paris';
import {WeatherFront,streetFog} from './streetWeather';
import {Neighbours} from './neighbours';
import {createNeighbourFinish} from '../neighbours';
import {createStreetReturn} from '../streetReturn';
import {CrownFall} from './crownFall';
import {RoofDust} from './roofDust';
import {RoofLine} from './roofLine';
import {openingAt} from './roofMotion';
import {Streams} from './streams';
import {createCondensate,type CondensateLayer} from '../condensate';
import {NozzleStage} from './nozzleStage';
import {BrigadeStreet,brigadeShot} from './brigadeStreet';
import type {Shot} from './camera';
import type {Transport} from './transport';
import {Fire,type FlameBand} from './fire';
import {clamp,ease,lerp} from './math';

type Lens={pos:XYZ;look:XYZ;fov:number};
const raised:Lens[]=[
 {pos:[-44.1,41.23,20.6],look:[-.7,16.1,-22.54],fov:56},
 {pos:[-18.55,34.17,6.71],look:[-1.45,20.47,-19.2],fov:56},
 {pos:[-34.547,1.87,21.68],look:[-13.1,11.99,1.23],fov:61},
 {pos:[0,62.88,-16.66],look:[0,21.36,-30.67],fov:62},
 {pos:[7.68,41.5,-32.72],look:[0,22.86,-45.2],fov:56},
 {pos:[-8.15,39.25,-7.5],look:[0,21.35,-19.77],fov:56},
 {pos:[0,25.6,21.6],look:[0,16.92,-5.7],fov:47}
];
// 12 is the moving pump shot. The three branch lines share one
// fixed viewing position between both sides of a comparison.
const crews:Lens[]=[
 {pos:[11.37,10.34,4.76],look:[13.02,10.44,3.78],fov:46},
 {pos:[-24.07,8.32,7.35],look:[-20.86,7.75,6.58],fov:39},
 {pos:[-21.56,1.25,-9.02],look:[-23.64,1.06,-12.01],fov:37}
];
const earlyMist=new T.Color(0x92a8be),wells=new T.Color(0x7e7d82),daylight=new T.Color(0xe3eaff);
const golden=new T.Color(0xffac6c),warm=new T.Color(0xffefd2);
const blue=new T.Color(0x9fbce4),stone=new T.Color(0xd4c5b5);
const noon=new T.Color(0xe0ecf7),night=new T.Color(0x303852),dusk=new T.Color(0xb2694d);
const candle=new T.Color(0xffbb65),red=new T.Color(0xff521b),wicker=new T.Color(0xff9c53);
const points:[number,number,number,number][]=[
 [-24.94,3.58,8.48,11],[-17.62,3.6,8.03,12],[17.62,3.6,8.03,12],[24.94,3.58,8.48,11],
 [-10,3.68,1.99,14],[0,3.2,.84,12],[10,3.68,1.99,14],
 [-5.06,10.5,3.27,24],[6.11,12.42,.78,22],[.57,17.5,-18.36,37],[-1.28,19.64,-44,42]
];

/** Same camera, padded split buffers and post exposure as the house.
 * Atmosphere uses the actual world coordinates of the published vent array. */
export class StreetStage{
 readonly scene=new T.Scene();
 readonly wax?:FloorReturn;
 private lanterns?:Casts;
 private yard?:Yard;
 readonly model:ReturnType<typeof createStreet>;
 private guests:ReturnType<typeof createOpeningGuests>;
 private threshold:ReturnType<typeof createThresholdLight>;
 readonly masonry:ReturnType<typeof createMasonryDetail>;
 private scaffold:ReturnType<typeof createScaffold>;
 readonly post:T.ShaderMaterial;
 private air:WeatherFront;
 private broken:RoofDust;
 private crown:CrownFall;
 private fire:Fire;
 readonly roof:RoofLine;
 private surroundings:Neighbours;
 private neighbourFinish:ReturnType<typeof createNeighbourFinish>;
 readonly reflected:ReturnType<typeof createStreetReturn>;
 private streams:Streams;
 private steam:CondensateLayer;
 private brigade:BrigadeStreet;
 private nozzles:NozzleStage;
 private lane:Laneway;
 private power:number[]=[];
 private relief?:CarvedStreet;
 private distance=new ParisDistance();
 private sun=new T.DirectionalLight(0xffdfc0,2.2);
 private sky=new T.HemisphereLight(0xd3e5ff,0xc9a582,1.4);
 private mist=new T.FogExp2(0xdfe6f0,.0069);
 private lights=points.map(([x,y,z,d],i)=>{
  const p=new T.PointLight(i<7?candle:i<9?red:wicker,0,d,1.84);p.position.set(x,y,z);return p
 });
 constructor(q:Quality,gas:Transport,filter:T.ShaderMaterial,shader:(fog:string)=>string,shapeFront=true){
  const model=this.model=createStreet(q);
  if(q==='high'){
   this.lanterns=new Casts('lantern',axes.map(x=>[x,3.374,.621,.726]));
   this.relief=new CarvedStreet();
   this.scene.add(this.lanterns.node,this.relief.root)
  }
  this.guests=createOpeningGuests(this.scene,q);
  this.threshold=createThresholdLight(model.root,q);
  this.masonry=createMasonryDetail(model.root,q);
  this.scaffold=createScaffold(this.scene,q);
  this.surroundings=new Neighbours(q);
  this.neighbourFinish=createNeighbourFinish(model.root,this.surroundings.root,q);
  this.reflected=createStreetReturn(this.surroundings.root,q);
  if(q==='high')this.wax=new FloorReturn(model.root,.172);
  this.roof=new RoofLine(q,model.root);
  this.broken=new RoofDust(q,gas.uniforms.eddy);
  this.crown=new CrownFall(model.root,q);
  this.air=new WeatherFront(q,model.ports,gas.uniforms.eddy);
  this.streams=new Streams(model.jets,q);
  this.steam=createCondensate(model.jets,q);
  this.brigade=new BrigadeStreet(q);
  this.nozzles=new NozzleStage(q);
  this.lane=createLaneway(q);
  this.scene.add(this.brigade.root,this.nozzles.root,this.lane.root);
  const bands:FlameBand[]=model.ports.map(({pos:[x,y,z],radius:w},i)=>i<2?
   [x,y-1.65,z,3.72*w,4.4*w,2.8*w]:
   [x*.77,y-5.87,z,4.45*w,5.64*w,3.95*w,true]);
  bands.push([-5.2,7.44,.03,3.38,6.07,2.1],[0,7.47,-.27,3.61,7.71,2.5],[5.2,7.44,.01,3.61,6.6,2.4]);
  // Confluence of the holes above the fly loft. This is a view of the same
  // existing heat, gated by failure of the central frame.
  bands.push([.3,18.14,-44.86,9.42,16.6,15.6,true]);
  this.fire=new Fire(q,bands,shapeFront);
  this.scene.name='rue_le_peletier';
  this.scene.fog=this.mist;
  const sun=this.sun,shadow=sun.shadow;
  sun.position.set(-29,52,21);sun.target.position.set(0,8,-16);sun.castShadow=true;
  Object.assign(shadow.camera,{left:-45,right:45,bottom:-43,top:43,near:.18,far:149});
  shadow.camera.updateProjectionMatrix();shadow.normalBias=.035;shadow.bias=-.00016;
  shadow.mapSize.setScalar(q==='high'?2048:1024);
  this.scene.add(this.distance.mesh,model.root,this.roof.root,this.crown.root,this.surroundings.root,this.air.sky,this.broken.root,this.streams.root,this.steam.root,this.fire.group,sun,sun.target,this.sky,...this.lights);
  this.post=new T.ShaderMaterial({vertexShader:filter.vertexShader,fragmentShader:shader(streetFog),
   uniforms:{...filter.uniforms,...this.air.uniforms},depthTest:false,depthWrite:false})
 }
 shot(index:number,track=0,mask=0):Shot{
  if(index===12)return brigadeShot(track,mask);
  const lens:Lens=index===3?{pos:[-25.71,8.77,-9.24],look:[-13.71,20.2,-32.8],fov:63}:
   this.model.views[index]??raised[index-5]??crews[index-13]??this.model.views[0];
  const dx=lens.look[0]-lens.pos[0],dz=lens.look[2]-lens.pos[2];
  const d=track/Math.max(1,Math.hypot(dx,dz));
  return {pos:[lens.pos[0]+dx*d,lens.pos[1],lens.pos[2]+dz*d],look:lens.look,fov:lens.fov,mask,roll:0,exterior:true}
 }
 apply(source:StreetSource,camera:T.Camera,_gas:Transport,side:'A'|'B'){
  const s=streetAt(source),{time,day,lamps,twilight,heat,foyer,fall}=s;
  this.model.apply(s);this.distance.apply(s);this.relief?.apply(s);
  if(this.lanterns){
   this.lanterns.node.visible=s.build>.813;
   this.lanterns.update(lamps,foyer.soot*.71,foyer.heat)
  }
  // These two inserts follow the story score, not the compressed exterior
  // lighting clock. A comparison can visit this same street in any order.
  const {time:score,era}=source.view;
  const building=!source.run&&score>=28.4&&score<37.5;
  if(!this.yard&&!source.run&&(score>=25.06&&score<26.13||score>=32.46&&score<36.93)){
   this.yard=new Yard(!!this.wax);this.scene.add(this.yard.root)
  }
  this.yard?.apply(source.run?-1:score,s.build);
  this.scaffold.update(building,s.build);
  this.masonry.update(building,s.build);
  const opening=!source.run&&era==='opera';
  this.guests.update(opening,score);
  this.threshold.update(opening,score);
  this.roof.apply(s);this.crown.apply(s);this.surroundings.apply(s,camera);this.air.apply(camera,s,side);this.broken.apply(s);this.streams.apply(s.water,time);
  this.steam.apply(s,this.streams.impacts,this.streams.reach,source);
  this.mist.color.copy(night).lerp(noon,day).lerp(dusk,.66*twilight);
  this.mist.density=lerp(.007,.0049,day)+.003*twilight;
  this.sun.color.copy(blue).lerp(warm,day).lerp(golden,twilight);
  this.sun.intensity=1.46+1.2*day+.65*twilight;
  this.sky.intensity=.86+.85*day+.22*twilight;
  this.sky.color.copy(blue).lerp(noon,day);
  this.sky.groundColor.copy(stone).lerp(golden,.46+.54*twilight);
  if(this.yard?.root.visible){
   this.mist.density*=.79;
   this.sun.color.setHex(0xffdcaa);this.sky.intensity*=.74;
   this.sky.groundColor.setHex(0xb9a18b);
  }
  const morning=day*ease(.43,.93,foyer.fall);
  this.mist.color.lerp(earlyMist,morning);
  this.mist.density+=.0098*morning;
  this.sun.color.lerp(daylight,morning);
  this.sun.intensity*=1-.17*morning;
  this.sky.groundColor.lerp(wells,morning);
  const pulse=.94+.082*Math.sin(16.3*time)+.06*Math.cos(21.84*time);
  const rear=heat.stage*ease(.13,.69,s.smoke.roof*.68+.87*fall.stage);
  const front=foyer.heat;
  const escaped=clamp(heat.hall*.59+heat.roof*.56);
  const p=this.power;
  p[0]=front*.96;p[1]=front*.77;
  for(let i=2;i<6;i++){
   const cover=i<4?'hall':'stage';
   const port=this.model.ports[i].pos;
   const open=openingAt(s.release[cover],cover,port[2],Math.sign(port[0]));
   const gust=.87+.091*Math.sin(time*2.77-3.8*i)+.052*Math.cos(time*4.8+i);
   p[i]=(i<4?escaped:rear)*open*gust
  }
  p[6]=front*.86;p[7]=front;p[8]=front*.72;
  p[9]=rear*(.72+.1*Math.sin(4.87*time))*openingAt(s.release.stage,'stage',-44.86,1);
  this.fire.applySources(camera.position,time,p);
  this.reflected.apply(s,p);
  for(let i=0;i<7;i++)this.lights[i].intensity=i<4?29*Math.max(lamps,s.age*(1-ease(.12,.51,day))*.44):40*lamps;
  this.lights[7].intensity=(front*525+escaped*93+31*s.attack*(1-day))*pulse;
  this.lights[8].intensity=(front*368+escaped*54+19*s.attack*(1-day))*pulse;
  // The glow from a broken bay begins at its own support failure.
  const exposed=(t:number)=>ease(.32,1.13,t);
  const embers=s.embers;
  this.lights[9].intensity=exposed(s.release.hall)*(527*embers.hall+664*escaped)*pulse;
  this.lights[10].intensity=exposed(s.release.stage)*(371*embers.stage+539*rear)*pulse;
  this.brigade.apply(s,camera);this.nozzles.apply(s,camera);this.lane.apply(s)
 }
 dispose(){
  this.yard?.dispose();this.lanterns?.dispose();this.wax?.dispose();this.threshold.dispose();this.guests.dispose();this.scaffold.dispose();this.masonry.dispose();
  this.relief?.dispose();this.distance.dispose();this.post.dispose();this.crown.dispose();this.roof.dispose();this.reflected.dispose();this.neighbourFinish.dispose();this.surroundings.dispose();this.air.dispose();this.broken.dispose();this.fire.dispose();this.brigade.dispose();this.nozzles.dispose();this.lane.dispose();this.steam.dispose();this.streams.dispose();this.model.dispose();
  this.sun.dispose();this.sky.dispose();for(const light of this.lights)light.dispose();
  this.scene.clear()
 }
}
