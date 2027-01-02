import {applyBoxSurveyLight} from '../surveyLight';
import {createRailNap} from '../railNap';
import {FirstTier} from './firstTier';
import {preparePassage} from '../vision/prepare';
import {Daybreak,daybreakShot} from './daybreak';
import {openingList,linking} from './entrance';
import {StairStage} from './stairStage';
import {LibraryStage,libraryShot} from './libraryStage';
import {StrikeStage} from './strikeStage';
import {validLibraryData,type LibraryData} from '../libraryroom/prepare';
import {BackgroundAsset,type CreateWorker} from './backgroundAsset';
import {JoineryStage,joineryShot} from './joineryStage';
import {contact} from '../surfaces/airLight';
import {depthOfField,stock,setLens} from '../surfaces/lens';
import * as T from 'three';
import {createTheatre} from '../theatre';
import {SITE,type View,type Quality,type Frame,type Theatre} from '../contracts';
import {WorkingStage,type WingsShot} from './workingStage';
import {StreetStage} from './streetStage';
import {GalleryStage} from './galleryStage';
import type {GalleryPlace} from '../contracts';
import {grandLift} from './score';
import {RoomSet} from '../finish/room';
import {createStageThreshold,type StageThreshold} from '../stageThreshold';
import {prepareBenches} from '../finish/benchLight';
import {Transport,depthMap,fogShader,flowAt} from './transport';
import type {Room,Run,Measures,Protection} from '../contracts';
import {Patina} from '../finish/patina';
import {createNotchLight,type NotchLightHandle} from '../notchLight';
import {createNotchFinish} from '../notchFinish';
import type {RailRepairHandle} from '../railRepair';
import {createWorksite} from '../worksite';
import {Aftermath} from '../surfaces/aftermath';
import {Falsework} from '../surfaces/falsework';
import {createYardLift} from '../yardLift';
import {createMakerMark,markShot} from '../makerMark';
import {setBoxWreck} from '../theatre/boxWreck';
import {createConnectorHall} from '../connectorHall';
import type {HallKind} from '../app/ways';
import {createChalkStrike} from '../chalkStrike';
import {Yard} from '../finish/yard';
import {Joinery} from './workbench';
import {catalogue} from './provenance';
import {Cast} from './actors';
import {createBatonLegacy} from '../batonLegacy';
import {createHeirloom} from '../heirloom';
import {createGripContact} from '../gripContact';
import {createLastTicket} from '../lastTicket';
import {InteriorFinish} from './interiorFinish';
import {createJambFinish} from '../jambFinish';
import {createBeamShoes} from '../beamShoes';
import {LampTrim} from '../surfaces/lampTrim';
import {LampWreck} from './lampWreck';
import {ImpactFinish} from '../impactFinish';
import {CrystalOptics} from './crystalOptics';
import {createOpticalTrial} from '../opticalTrial';
import {DomeFall} from './domeFall';
import type {BoxTake} from './encore';
import {ModernHouse} from './modernHouse';
import {createBoxSconce} from '../boxSconce';
import {TierFall} from './tierFall';
import {CompanyPortraits} from '../surfaces/players';
import {GildedRanks} from '../surfaces/ranks';
import {Ferrule} from '../surfaces/accessory';
import {Fracture,releaseTimes} from './fracture';
import {Cascade} from './cascade';
import {Evening} from '../finish/evening';
import {SectionHouse} from '../finish/sectionHouse';
import {Draught} from './draught';
import {Fire} from './fire';
import {FoldFire} from './foldFire';
import {createLogeBrands} from '../logeBrands';
import {reading,expose,incandescent} from './thermal';
import {Cinders} from './cinders';
import {Air,atmosphere} from './air';
import {historyView,LAMP_HOLD,fallTime} from './score';
import {liveNight,exposureLoss,modelMorning} from './afterlight';
import {morningLight} from './nightClock';
import {Lens,type Shot} from './camera';
import {clamp,ease,pulse} from './math';

export type Take={view:View;visitors?:readonly T.Vector4[];strikeTime?:number;daybreak?:number;boxDoor?:number;boxSurvey?:boolean;rub?:import('../app/clothMotion').ClothMotion;notchFocus?:number;benchFocus?:number;postFill?:number;rackFill?:number;beamLight?:'front'|'side';wings?:WingsShot;run?:Run; frame?:Frame; story?:boolean; drawing?:boolean; present?:boolean; encore?:BoxTake; dust?:number;source?:number;plate?:boolean;atRail?:boolean;room?:Partial<Room>&Measures;inspect?:Protection;dispatch?:number;courses?:number;vision?:import('../vision/path').PassageMoment;jambLight?:boolean;workLight?:boolean;probe?:{time:number;gap:number}};
const warm=new T.Color(0xffddaa),ember=new T.Color(0xff722d),daylight=new T.Color(0xd7edff);
const lowBlue=new T.Color(0x172431),smog=new T.Color(0x4b312a),dawn=new T.Color(0xb8c2bf),gold=new T.Color(0x412124);
const skyBreak=new T.Color(0x96afc7);
const tempLight=new T.Vector3(),tempLightColour=new T.Color();
const copper=new T.Color(0xa7613c),coal=new T.Color(0x24232e),ceiling=new T.Color(0xc8d5ef);
const point=(color:number,p:[number,number,number],d:number)=>{const l=new T.PointLight(color,1,d,1.82);l.position.set(...p);return l};
const vertex=`
 varying vec2 uvq;
 void main(){uvq=uv;gl_Position=vec4(position.xy,0.,1.);}
`;
const fragment=(fog:string)=>`
 varying vec2 uvq;
 uniform sampler2D sourceMap;uniform sampler2D timberMap;
 uniform vec2 stepPx;uniform float timeWipe;uniform vec2 origin;
 uniform float splitX;uniform vec4 artLens;
 uniform float grainTime;uniform float mask;uniform float bloom;uniform float exposure;
 float speck(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
 ${fog}
 ${fog.includes('distanceB')?contact:'float microContact(){return 1.;}'}
 ${fog.includes('distanceB')&&fog.includes('eyePoint')?depthOfField:'vec3 photographicFocus(vec3 x){return x;}'}
 ${stock}
 vec3 shotColor(vec2 p){
  vec3 aged=vec3(0.);
  if(splitX>=0. && uvq.x>=splitX)aged=texture2D(timberMap,p).rgb;
  else aged=texture2D(sourceMap,p).rgb;
  if(timeWipe>0.&&!(splitX>=0.&&uvq.x>=splitX)){
  vec2 v=p-origin;v.x*=stepPx.y/stepPx.x;
  v=mat2(.95,-.31,.31,.95)*v;v.x*=.44;
  float grain=.005*sin(v.y*680.+sin(v.x*71.))+.009*sin(53.*v.y+17.*v.x);
  float edge=length(v)+grain+.022*speck(floor(p*vec2(210.,320.)));
  float d=(timeWipe*timeWipe*1.12+.16*timeWipe);
  float u=1.-smoothstep(d-.018,d+.012,edge);
   aged=mix(aged,texture2D(timberMap,p).rgb,u);
  }
  return aged;
 }
 vec3 glow(vec2 p){
  vec3 c=splitX>=0. && uvq.x>=splitX?texture2D(timberMap,p).rgb:texture2D(sourceMap,p).rgb;return max(c-.58,vec3(0.))*1.22;}
 void main(){
  vec2 q=uvq-.5;vec3 c=shotColor(uvq);
  // In a split, use the four closest neighbours only along high-contrast edges.
  if(splitX>=0.){
   vec3 l=shotColor(uvq-vec2(stepPx.x,0.)),r=shotColor(uvq+vec2(stepPx.x,0.));
   vec3 u=shotColor(uvq+vec2(0.,stepPx.y)),d=shotColor(uvq-vec2(0.,stepPx.y));
   vec3 light=vec3(.25,.65,.1);
   float lr=abs(dot(l-r,light)),ud=abs(dot(u-d,light));
   vec3 across=lr>ud?u+d:l+r;
   c=mix(c,.5*across,.23*smoothstep(.035,.37,max(lr,ud)));
  }
  vec3 b=vec3(0.);
  for(int i=0;i<8;i++){
   float a=float(i)*2.39996;vec2 dv=vec2(cos(a),sin(a))*stepPx;
   b+=glow(uvq+dv*(1.5+.36*float(i)))+glow(uvq+dv*(5.+float(i)))*.62;
  }
  c=photographicFocus(c);
  c*=microContact();
  c+=b*bloom*.081; c=alongRay(c); c*=exposure;
  c=plateResponse(c);
  float vig=smoothstep(.05,.58,dot(q,q)); c*=1.-.64*vig;
  c=pow(max(c,vec3(0.)),vec3(.45));
  c+=(speck(gl_FragCoord.xy+grainTime)-.5)*.015;
  c=mix(c,vec3(.014,.012,.014),mask);
  gl_FragColor=vec4(c,1.);
 }
`;
/** All view passes share ONE camera projection, light rig, geometry and renderer. */
export class Stage {
 r:T.WebGLRenderer;
 lens=new Lens();
 scene=new T.Scene();
 readonly strikes=new StrikeStage(this.scene);
 theatre:Theatre;
 cast:Cast;
 private legacy:ReturnType<typeof createBatonLegacy>;
 private plannedHands=false;
 private heirloom:ReturnType<typeof createHeirloom>;
 private gripContact:ReturnType<typeof createGripContact>;
 private lastTicket:ReturnType<typeof createLastTicket>;
 bench:Joinery;
 private patina:Patina;
 private worksite:ReturnType<typeof createWorksite>;
 private chalkStrike:ReturnType<typeof createChalkStrike>;
 private railRepair?:RailRepairHandle;
 private notchLight:NotchLightHandle;
 private notchFinish:ReturnType<typeof createNotchFinish>;
 private cinders:Cinders;
 private room:RoomSet;
 get orderGrip(){return this.room.orderGrip}
 get courseGrip(){return this.room.courseGrip}
 private thresholds:StageThreshold;
 private wings?:WorkingStage;
 private gallery?:GalleryStage;
 private stair?:StairStage;
 private shop?:JoineryStage;
 private cutter?:ReturnType<typeof createMakerMark>;
 private hall?:ReturnType<typeof createConnectorHall>;
 private lift:ReturnType<typeof createYardLift>;
 private staging?:Falsework;
 private aftermath?:Aftermath;
 private library?:LibraryStage;
 private readonly libraryData=new BackgroundAsset<LibraryData>();
 libraryWorker?:CreateWorker;
 private outside?:StreetStage;
 private warming?:object;
 private dropReady=false;
 private wholePair=false;
 private fillPair=false;
 private cascade:Cascade;
 private fracture:Fracture;
 private tiers:TierFall;
 private stick:Ferrule;
 private ranks:GildedRanks;
 private portraits:CompanyPortraits;
 private modern:ModernHouse;
 private boxSconce:ReturnType<typeof createBoxSconce>;
 private dome:DomeFall;
 private daybreak?:Daybreak;
 private loge?:FirstTier;
 private lampWreck:LampWreck;
 private lampTrim:LampTrim;
 private optics:CrystalOptics;
 private impact:ImpactFinish;
 private lampFilter:ReturnType<typeof createOpticalTrial>;
 private lampBody:T.Object3D;
 private fillColor=new T.Color();
 private fillTarget=new T.Vector3();
 private finish:InteriorFinish;
 private railNap:ReturnType<typeof createRailNap>;
 private jamb:ReturnType<typeof createJambFinish>;
 private shoes:ReturnType<typeof createBeamShoes>;
 private house:SectionHouse;
 private evening:Evening;
 private buildPlane=[new T.Plane(new T.Vector3(0,-1,0),5.95)];
 private yard?:Yard;
 fire:Fire;
 private folds:FoldFire;
 private brands:ReturnType<typeof createLogeBrands>;
 air=new Air();
 private probe=new Draught();
 private gas=new Transport();
 private hemi=new T.HemisphereLight(0xc8d5ef,0x8d5030,.73);
 private rim=new T.DirectionalLight(0xffdfac,1.1);
 private key=point(0xffd397,[0,10,10.3],29);
 private pit=point(0xffaf6b,[.8,3.9,-1],29);
 private sconce=point(0xffcd84,[5.81,5.47,5.33],8.7);
 private window=point(0xffb66a,[-5.85,7,11],19);
 private flame=point(0xff4a15,[1,5,6.6],27);
 private sky=new T.Color(0x172431);
 private fog=new T.FogExp2(0x321b19,.013);
 private quadScene=new T.Scene();
 private quadCam=new T.OrthographicCamera(-1,1,1,-1,0,1);
 private target:T.WebGLRenderTarget;
 private memory:T.WebGLRenderTarget|undefined;
 private twin:T.WebGLRenderTarget|undefined;
 private cut=[new T.Plane(new T.Vector3(1,0,0),0)];
 private post:T.ShaderMaterial;
 private quad:T.Mesh;
 private w=0;private h=0;
 private ratio=1;
 private hasFloat=false;
 quality:Quality;
 stats={calls:0,triangles:0,w:0,h:0,ratio:1};
 constructor(public canvas:HTMLCanvasElement,quality:Quality,
  private readonly repairBox?:(root:T.Group,quality:Quality)=>RailRepairHandle){
  this.quality=quality;
  this.r=new T.WebGLRenderer({canvas,powerPreference:'high-performance',antialias:false,alpha:false,stencil:false,preserveDrawingBuffer:false});
  const r=this.r;
  r.autoClear=false;r.outputColorSpace=T.SRGBColorSpace;r.info.autoReset=false;
  this.hasFloat=r.extensions.has('EXT_color_buffer_float');
  this.target=new T.WebGLRenderTarget(4,4,{type:this.hasFloat?T.HalfFloatType:T.UnsignedByteType,depthBuffer:true,depthTexture:depthMap(),samples:quality==='high'&&this.hasFloat?2:0});
  this.lampFilter=createOpticalTrial(fragment(fogShader),quality);
  this.post=new T.ShaderMaterial({uniforms:{...this.gas.uniforms,...this.lampFilter.uniforms,sourceMap:{value:this.target.texture},timberMap:{value:this.target.texture},timeWipe:{value:0},splitX:{value:-1},origin:{value:new T.Vector2()},stepPx:{value:new T.Vector2(1,1)},grainTime:{value:0},reliefGain:{value:0},artLens:{value:new T.Vector4()},mask:{value:0},bloom:{value:1},exposure:{value:1}},vertexShader:vertex,fragmentShader:this.lampFilter.fragmentShader,depthWrite:false,depthTest:false});
  this.quad=new T.Mesh(new T.PlaneGeometry(2,2),this.post);this.quad.frustumCulled=false;
  this.quadScene.add(this.quad);
  this.fire=new Fire(quality);this.folds=new FoldFire(quality,this.fire.turbulence);
  this.scene.add(this.fire.group,this.folds.mesh);
  this.brands=createLogeBrands(quality);this.scene.add(this.brands.root);
  this.cast=new Cast(quality);this.scene.add(this.cast.group);
  this.heirloom=createHeirloom(this.cast.group,quality);
  this.gripContact=createGripContact(this.cast.group,quality);
  this.legacy=createBatonLegacy(this.cast.group,quality);
  this.lastTicket=createLastTicket(this.cast.group,quality);
  this.theatre=createTheatre(quality);
  this.cast.bindGloveRail(this.theatre.root);catalogue(this.theatre.root,this.cast.group,this.air.group);
  this.room=new RoomSet(this.scene,this.theatre.root,this.quality);
  this.thresholds=createStageThreshold(this.theatre.root,this.quality);
  this.patina=new Patina(this.theatre.root,this.cast);this.cinders=new Cinders(this.theatre.root,this.fire.fronts);
  this.worksite=createWorksite(this.theatre.root,this.quality);
  this.lift=createYardLift(this.quality);this.scene.add(this.lift.root);
  this.chalkStrike=createChalkStrike(this.theatre.root,this.air.group,this.quality);
  this.railRepair=this.repairBox?.(this.theatre.root,this.quality);
  this.notchLight=createNotchLight(this.theatre.root,this.quality);
  this.finish=new InteriorFinish(this.theatre.root,this.quality);
  this.notchFinish=createNotchFinish(this.theatre.root);
  this.railNap=createRailNap(this.theatre.root);
  this.jamb=createJambFinish(this.theatre.root,this.quality);
  this.shoes=createBeamShoes(this.theatre.root.getObjectByName('device_bottom_beam') as T.Mesh,this.quality);
  this.lampWreck=new LampWreck(this.theatre.root);
  this.optics=new CrystalOptics(this.theatre.root,this.quality);
  this.impact=new ImpactFinish(this.theatre.root);
  this.lampBody=this.theatre.root.getObjectByName('lamp_body')!;
  this.lampTrim=new LampTrim(this.lampBody,this.quality==='high',this.lampWreck,this.optics.light);
  this.cascade=new Cascade(this.theatre.root,this.quality);this.scene.add(this.cascade.root);
  this.fracture=new Fracture(this.theatre.root,this.quality);this.scene.add(this.fracture.root);
  
  this.tiers = new TierFall(this.theatre.root,this.quality);this.scene.add(this.tiers.root);
  this.ranks=new GildedRanks(this.theatre.root,this.tiers.root);
  this.portraits=new CompanyPortraits(this.theatre.root);
  this.stick=new Ferrule(this.cast.group);
  this.boxSconce=createBoxSconce(this.theatre.root,this.quality,this.tiers.root);
  this.modern=new ModernHouse(this.theatre.root,this.scene,this.quality);
  this.dome=new DomeFall(this.theatre.root,this.quality,this.gas.uniforms.eddy);this.scene.add(this.dome.root);
  this.gas.uniforms.openingMap.value=this.dome.transmission;
  this.house=new SectionHouse(this.quality);this.scene.add(this.house.root);
  this.evening=new Evening(this.theatre.root,this.quality,true);this.scene.add(this.evening.root);
  this.bench=new Joinery(this.theatre.root);this.scene.add(this.bench.root);
  this.scene.add(this.probe.root,this.theatre.root,this.air.group,this.hemi,this.rim,this.key,this.pit,this.sconce,this.window,this.flame);
  this.scene.fog=this.fog;this.scene.background=this.sky;
  this.rim.position.set(-6,16,6)
 }
 /** The street can be compiled during an idle callback just before a
  * quality switch. Resolve outstanding links before deleting their GL
  * objects. Never wait for a link during normal playback or a seek. */
 private finishPendingLinks(){
  const gl=this.r.getContext();
  if(gl.isContextLost())return;
  const ext=gl.getExtension('KHR_parallel_shader_compile');
  if(!ext)return;
  for(const {program} of this.r.info.programs??[]){
   if(program&&!gl.getProgramParameter(program,ext.COMPLETION_STATUS_KHR)){
    gl.getProgramParameter(program,gl.LINK_STATUS)
   }
  }
 }
 useQuality(q:Quality){
  if(this.quality===q)return;
  this.finishPendingLinks();
  this.wholePair=false;this.warming=undefined;this.dropReady=false;
  this.gallery?.dispose();this.gallery=undefined;
  this.stair?.dispose();this.stair=undefined;
  this.shop?.dispose();this.shop=undefined;
  this.aftermath?.dispose();this.aftermath=undefined;this.staging?.dispose();this.staging=undefined;this.lift.dispose();this.cutter?.dispose();this.cutter=undefined;
  this.hall?.dispose();this.hall=undefined;
  this.strikes.reset();
  this.libraryData.reset();this.library?.dispose();this.library=undefined;
  this.outside?.dispose();this.outside=undefined;this.quad.material=this.post;
  this.wings?.dispose();this.wings=undefined;
  this.daybreak?.dispose();this.daybreak=undefined;
  this.loge?.dispose();this.loge=undefined;
  this.impact.dispose();this.lampTrim.dispose();this.optics.dispose();this.lampWreck.dispose();this.dome.dispose();this.notchFinish.dispose();this.notchLight.dispose();this.modern.dispose();this.boxSconce.dispose();this.portraits.dispose();this.ranks.dispose();this.stick.dispose();this.tiers.dispose();this.shoes.dispose();this.jamb.dispose();this.railNap.dispose();this.finish.dispose();this.thresholds.dispose();this.room.dispose();this.yard?.dispose();this.yard=undefined;this.releaseShadows();
  this.scene.remove(this.bench.root);this.bench.dispose();
  this.evening.dispose();this.house.dispose();this.cascade.dispose();this.fracture.dispose();this.railRepair?.dispose();this.chalkStrike.dispose();this.worksite.dispose();this.scene.remove(this.theatre.root);this.theatre.dispose();this.quality=q;
  this.scene.remove(this.fire.group);this.folds.dispose();this.fire.dispose();this.fire=new Fire(q);
  this.folds=new FoldFire(q,this.fire.turbulence);this.scene.add(this.fire.group,this.folds.mesh);
  this.brands.root.removeFromParent();this.brands.dispose();this.brands=createLogeBrands(q);this.scene.add(this.brands.root);
  this.lastTicket.dispose();this.legacy.dispose();this.gripContact.dispose();this.heirloom.dispose();this.scene.remove(this.cast.group);this.cast.dispose();
  this.cast=new Cast(q);this.scene.add(this.cast.group);this.heirloom=createHeirloom(this.cast.group,q);
  this.gripContact=createGripContact(this.cast.group,q);
  this.legacy=createBatonLegacy(this.cast.group,q);this.plannedHands=false;
  this.lastTicket=createLastTicket(this.cast.group,q);
  this.theatre=createTheatre(q);
  this.cast.bindGloveRail(this.theatre.root);catalogue(this.theatre.root,this.cast.group,this.air.group);this.scene.add(this.theatre.root);
  this.room=new RoomSet(this.scene,this.theatre.root,this.quality);
  this.thresholds=createStageThreshold(this.theatre.root,this.quality);
  this.patina=new Patina(this.theatre.root,this.cast);this.cinders=new Cinders(this.theatre.root,this.fire.fronts);
  this.worksite=createWorksite(this.theatre.root,this.quality);
  this.lift=createYardLift(this.quality);this.scene.add(this.lift.root);
  this.chalkStrike=createChalkStrike(this.theatre.root,this.air.group,this.quality);
  this.railRepair=this.repairBox?.(this.theatre.root,this.quality);
  this.notchLight=createNotchLight(this.theatre.root,this.quality);
  this.finish=new InteriorFinish(this.theatre.root,this.quality);
  this.notchFinish=createNotchFinish(this.theatre.root);
  this.railNap=createRailNap(this.theatre.root);
  this.jamb=createJambFinish(this.theatre.root,this.quality);
  this.shoes=createBeamShoes(this.theatre.root.getObjectByName('device_bottom_beam') as T.Mesh,this.quality);
  this.lampWreck=new LampWreck(this.theatre.root);
  this.optics=new CrystalOptics(this.theatre.root,this.quality);
  this.impact=new ImpactFinish(this.theatre.root);
  this.lampBody=this.theatre.root.getObjectByName('lamp_body')!;
  this.lampTrim=new LampTrim(this.lampBody,this.quality==='high',this.lampWreck,this.optics.light);
  this.cascade=new Cascade(this.theatre.root,this.quality);this.scene.add(this.cascade.root);
  this.fracture=new Fracture(this.theatre.root,this.quality);this.scene.add(this.fracture.root);
  this.tiers=new TierFall(this.theatre.root,this.quality);this.scene.add(this.tiers.root);
  this.ranks=new GildedRanks(this.theatre.root,this.tiers.root);
  this.portraits=new CompanyPortraits(this.theatre.root);
  this.stick=new Ferrule(this.cast.group);
  this.boxSconce=createBoxSconce(this.theatre.root,this.quality,this.tiers.root);
  this.modern=new ModernHouse(this.theatre.root,this.scene,this.quality);
  this.dome=new DomeFall(this.theatre.root,this.quality,this.gas.uniforms.eddy);this.scene.add(this.dome.root);
  this.gas.uniforms.openingMap.value=this.dome.transmission;
  this.house=new SectionHouse(this.quality);this.scene.add(this.house.root);
  this.evening=new Evening(this.theatre.root,this.quality,true);this.scene.add(this.evening.root);
  this.bench=new Joinery(this.theatre.root);this.scene.add(this.bench.root);
  this.target.samples=q==='high'&&this.hasFloat?2:0;
  this.target.dispose();this.memory?.dispose();this.memory=undefined;this.twin?.dispose();this.twin=undefined;this.w=0
 }
 resize(w:number,h:number,scale=1){
  const cap=this.quality==='high'?2200000:770000;
  const ratio=clamp(Math.min(devicePixelRatio||1,Math.sqrt(cap/Math.max(1,w*h)))*scale,.45,this.quality==='high'?2:1.35);
  if(this.w===w&&this.h===h&&Math.abs(this.ratio-ratio)<.01)return;
  this.w=w;this.h=h;this.ratio=ratio;this.wholePair=false;
  this.r.setPixelRatio(1);const x=Math.max(1,Math.round(w*ratio)),y=Math.max(1,Math.round(h*ratio));
  this.r.setSize(x,y,false);this.target.setSize(x,y);this.memory?.setSize(x,y);this.twin?.setSize(x,y);
  this.post.uniforms.stepPx.value.set(1/x,1/y);
  Object.assign(this.stats,{w:x,h:y,ratio})
 }
 private siteSun=false;
 private lightSite(){
  const shadow=this.rim.shadow,sm=this.r.shadowMap;
  if(!this.siteSun){
   if(this.rim.castShadow)this.releaseShadows();
   sm.enabled=true;sm.type=T.PCFShadowMap;sm.autoUpdate=false;
   this.rim.castShadow=true;this.siteSun=true;
   this.rim.target.position.set(-1.44,3.31,5.59);this.rim.target.updateMatrixWorld();
   shadow.mapSize.setScalar(this.quality==='high'?2048:1024);
   Object.assign(shadow.camera,{near:2,far:53,left:-14.8,right:14.8,top:14.4,bottom:-14.4});
   shadow.camera.updateProjectionMatrix();
   shadow.bias=-.00016;shadow.normalBias=.009;shadow.radius=1.62;
   for(const name of ['worksite_bearings','worksite_joiner','era_timber_scaffolding','proscenium_timber_frame','auditorium_orchestra_wood','stage_floor','hall_timber_ribs']){
    const o=this.theatre.root.getObjectByName(name);
    if(o)o.castShadow=o.receiveShadow=true
   }
   this.lift.root.traverse(o=>{if(o instanceof T.Mesh)o.castShadow=o.receiveShadow=true});
  }
  sm.needsUpdate=true;
  this.rim.position.set(11.7,25.7,-8.43);this.rim.color.set(0xffead1);this.rim.intensity=8.56;
  this.hemi.intensity=.58;this.hemi.color.set(0xc8d7ea);this.hemi.groundColor.set(0xa38465);
  this.key.position.set(4.12,12.48,.81);this.key.color.set(0xffeddc);this.key.intensity=128;
  this.window.position.set(-3.12,11.18,14.82);this.window.color.set(0xffdeb0);
  this.window.intensity=13;this.sconce.intensity=0;this.flame.intensity=0;this.pit.intensity=4;
  this.fog.density=.014;this.fog.color.set(0x889097);this.sky.set(0x919196)
 }
 private carpentrySun=false;
 private releaseShadows(){
  if(this.carpentrySun||this.siteSun){
   this.siteSun=false;
   this.carpentrySun=false;this.rim.target.position.set(0,0,0);this.rim.target.updateMatrixWorld();
   this.rim.shadow.radius=1
  }
  this.r.shadowMap.enabled=false;this.rim.castShadow=false;
  const map=this.rim.shadow.map;
  if(map){map.dispose();this.rim.shadow.map=null}
 }
 /** A low morning sun casts the actual bench legs, cleats and moving chalk
  * hand onto the floor. Only the framing shot needs a live, small shadow
  * frustum. The much larger static yard retains its separate one-shot map. */
 private lightBench(){
  const shadow=this.rim.shadow,sm=this.r.shadowMap;
  if(!this.carpentrySun){
   if(this.rim.castShadow)this.releaseShadows();
   sm.enabled=true;sm.type=T.PCFShadowMap;sm.autoUpdate=false;
   this.rim.castShadow=true;this.carpentrySun=true;
   this.rim.target.position.set(3.86,.55,-1.26);this.rim.target.updateMatrixWorld();
   shadow.mapSize.setScalar(this.quality==='high'?1536:768);
   Object.assign(shadow.camera,{near:.3,far:34,left:-7.7,right:7.7,top:6.5,bottom:-6.5});
   shadow.camera.updateProjectionMatrix();
   shadow.bias=-.00013;shadow.normalBias=.006;shadow.radius=1.45;
   for(const name of ['worksite_bearings','worksite_joiner','era_timber_scaffolding','proscenium_timber_frame','auditorium_orchestra_wood','stage_floor']){
    const o=this.theatre.root.getObjectByName(name);
    if(o)o.castShadow=o.receiveShadow=true
   }
   this.cast.group.traverse(o=>{if(o instanceof T.Mesh)o.castShadow=o.receiveShadow=true})
  }
  sm.needsUpdate=true;
  this.rim.position.set(-4.45,9.1,-6.09);this.rim.color.set(0xffd197);this.rim.intensity=4.1;
  this.hemi.intensity=1.03;this.hemi.color.set(0xabcff7);this.hemi.groundColor.set(0xa37557);
  this.sconce.intensity=0;this.window.intensity=7.6;this.pit.intensity=8.8;
  this.fog.density=.018;this.fog.color.set(0x9eaab4)
 }
 private visit(open:boolean){
  if(this.carpentrySun||this.siteSun)this.releaseShadows();
  if(!open){
   if(this.rim.castShadow)this.releaseShadows();
   return
  }
  if(!this.yard){this.yard=new Yard(this.theatre.root,this.quality);catalogue(this.theatre.root)}
  if(!this.rim.castShadow){
   const shadow=this.rim.shadow;
   this.r.shadowMap.enabled=true;this.r.shadowMap.autoUpdate=false;this.r.shadowMap.needsUpdate=true;
   this.r.shadowMap.type=T.PCFShadowMap;
   this.rim.castShadow=true;
   shadow.mapSize.setScalar(this.quality==='high'?2048:1024);
   Object.assign(shadow.camera,{near:.5,far:78,left:-24,right:24,top:22,bottom:-14});
   shadow.camera.updateProjectionMatrix();
   shadow.bias=-.00013;shadow.normalBias=.018;
  }
  this.rim.position.set(-19,23,14);this.rim.color.set(0xffdfa7);this.rim.intensity=3.36;
  this.hemi.color.set(0xbddeff);this.hemi.groundColor.set(0x74513a);this.hemi.intensity=1.27;
  this.sconce.intensity=this.window.intensity=this.pit.intensity=this.key.intensity=0;
  this.fog.color.set(0xf7e1c3);this.fog.density=.020;this.sky.set(0xb8d8e7)
 }
 private apply(take:Take,side:'A'|'B',linkOnly=false){
  // Freeze the opening just above the first solid surface, the benches.
  // The later catastrophe is allowed to break them.
  const original=take.view;
  const source=take.story&&original.time<4.8&&fallTime(original.time)>=LAMP_HOLD?historyView(LAMP_HOLD):original;
  const v=take.story&&source.time<4.8?{...source,fall:{...source.fall,lamp:source.fall.lamp*.912}}:source;
  const flow=flowAt(v,take.run,take.frame,take.plate),a=atmosphere(v,take.frame,take.source);
  const q=flow?reading(flow):undefined;
  if(flow&&q)expose(a,flow,q);
  // Print only the final geometry and charring, under inspection light.
  // Atmospherics on a plate are explicitly suppressed, never in the two live views.
  if(take.plate)Object.assign(a,{day:.96,fire:0,smoke:0,haze:0,glow:0,burn:0});
  this.fire.apply(a,this.lens.camera.position,q,flow,v.fall.hall);
  const fronts=this.fire.fronts;
  // Transfer the burning front before retainAsh samples the memorial plate.
  // This is a visual tracer only. No particles are carried into a new run.
  this.brands.apply(fronts.field,a.t,flow&&!take.plate?fronts.scale.value:0,fronts.upper.value);
  fronts.retainAsh(v,flow,take.run,take.frame,take.plate);
  if(flow)a.burn=Math.max(fronts.live[0],fronts.live[1]);
  const {day,fire,t,burn,evening,glow,smoke}=a;
  this.probe.apply(take.probe?.time??0,take.probe?.gap??0,this.target.height);
  this.theatre.apply(v);this.portraits.apply(v);this.thresholds.update(v);this.cinders.apply(t,q);this.finish.apply(v);this.railNap.apply(!!take.atRail);this.bench.apply(v);this.air.apply(a,v,this.target.height,!!take.story,take.dust,!!flow);
  this.cast.apply(this.lens.camera,v.time,take.vision?null:take.story?'past':take.present?'present':null,v.era==='night',!!take.drawing);
  this.gripContact.apply(v.time);
  this.heirloom.apply(v.time);this.stick.update(v.time);
  this.legacy.apply(take.story?v.time:-1);
  this.lastTicket.apply(v.time,!!take.present);
  if(take.story&&v.time>=3&&v.time<38.44)this.evening.plan();
  this.house.apply(v);this.evening.apply(v,!!take.story);this.patina.apply(v);
  this.lift.apply(take.story&&v.era==='timber'?v.time:-1);
  const building=!!take.story&&v.era==='timber'&&v.time>=29.82&&v.time<35;
  if(building&&!this.staging){
   this.staging=new Falsework(this.quality==='high');this.scene.add(this.staging.root);
  }
  if(this.staging)this.staging.root.visible=building;
  this.worksite.apply(v);this.chalkStrike.apply(v,!!take.story);this.railRepair?.apply(v);
  this.notchFinish.apply(take);
  this.notchLight.apply(take.story?'story':take.present||take.encore?.close?'present':'off',take.encore?.close?3.8:v.time);
  const times=releaseTimes(v,take.run,take.frame);
  this.modern.apply(this.lens.camera,!!take.present,v.time,take.encore);
  const grand=take.encore?.lift??grandLift(v.time,take.story?'story':take.present?'present':'experiment');
  const rehearsal=take.wings?.rehearsal!==undefined&&take.wings.index===0&&!take.wings.split;
  this.room.apply(v,take.room??(take.story||take.present||take.run?{}:undefined),take.run,take.frame,grand,rehearsal,linkOnly?undefined:flow,take.dispatch,take.courses);
  this.folds.apply(linkOnly?undefined:flow,a.fire,this.room.draperyVisible);
  this.cascade.apply(v,!!take.story,this.target.height,times.lamp);
  this.lampWreck.apply(v,times.lamp);
  const ashes=v.era==='ruin'&&v.fall.hall>.71;
  if(ashes&&!this.aftermath){
   this.aftermath=new Aftermath(this.quality==='high');this.scene.add(this.aftermath.root)
  }
  if(this.aftermath)this.aftermath.root.visible=ashes;
  this.optics.apply(v,a,q);this.lampTrim.apply();
  this.impact.apply(v,!!take.plate&&!!take.run&&(!!take.atRail||take.boxDoor!==undefined)&&!take.story);
  this.fracture.apply(times,this.target.height,take.run?.input.seed,take.plate);
  this.tiers.apply(v,times);this.ranks.apply(v);this.dome.apply(v,times,a,take.plate,!!take.story);
  if(take.daybreak!==undefined&&!this.daybreak){
   this.daybreak=new Daybreak(this.theatre.root,this.quality,this.gas.uniforms.eddy);
   this.scene.add(this.daybreak.root)
  }
  this.daybreak?.apply(take.daybreak);
  if(take.boxDoor!==undefined)this.loge?.show(v,take.boxDoor,take.run,take.frame?.tick,!!take.plate,take.plate?take.rub:undefined,this.lens.camera.position,take.vision,take.visitors);
  setBoxWreck(this.theatre.root,!!take.boxSurvey&&take.boxDoor!==undefined&&!take.story&&!take.present);
  const flicker=(.89+.058*Math.sin(t*31)+.034*Math.sin(t*19.85)+.06*Math.sin(t*7.98));
  const ruin=v.era==='ruin', night=v.era==='night';
  // A roof crossing 90% loss is a verdict, not a change of exposure.
  // Both observations share the sky. Each house loses its own practicals.
  const trial=!!take.frame&&!take.plate&&liveNight(v);
  const loss=trial?exposureLoss(v):Number(ruin);
  const morning=trial?modelMorning(v):Number(ruin);
  const dark=trial?1-morning:Number(night);
  this.hemi.color.copy(ceiling).lerp(lowBlue,.02+.47*dark);
  this.hemi.groundColor.copy(copper).lerp(coal,.28+day*.64);
  this.hemi.intensity=.39+day*.83+evening*.28;
  this.rim.color.copy(warm).lerp(ember,(fire+burn)*.35).lerp(daylight,day);
  const sun=ease(.065,.34,day);
  this.rim.position.set(-6,6+6*sun,8-15*sun);
  this.rim.intensity=(.83-.61*dark)+day*1.19+evening*.16;
  this.key.color.copy(warm).lerp(ember,glow*.48);
  this.key.position.y=SITE.lamp[1]-(SITE.lampBottom-SITE.lampStopBottom)*v.fall.lamp-1.35;
  this.key.intensity=(1-loss)*(83-61*dark+evening*33)*(1-v.fall.roof*.85)*(1-burn*.61);
  this.pit.color.copy(warm).lerp(ember,fire);
  this.pit.intensity=(27-21*loss)+evening*43+fire*flicker*164;
  this.sconce.position.set(5.81,5.47,5.33);this.window.position.set(-5.85,7,11);
  if(this.wings){
   this.wings.pose(v,take.wings,take.benchFocus)
  }
  this.sconce.color.copy(warm).lerp(ember,burn).lerp(daylight,day);
  this.sconce.intensity=(10.6-8.2*loss)+day*3+evening*4.6+burn*4;
  this.window.color.copy(warm).lerp(ember,burn);
  this.window.intensity=2+(1-loss)*(30+evening*33+burn*96*flicker);
  this.flame.intensity=(burn*165+glow*73)*flicker;
  this.flame.position.set(-2.4+Math.sin(t*.8),3+glow*2.4,7.2);
  if(q){
   // Through the proscenium the escaping light is a function of the
   // actual unoccluded area. Secondary glow has its own hall/roof driver.
   this.pit.position.set(-2.4+1.1*q.spread,1.44+2.5*q.fire,-1.32);
   this.pit.color.setRGB(...incandescent(.35+.55*q.fire));
   this.pit.intensity=(18-16*loss)+(q.direct*305+q.hall*18)*flicker;
   // The existing practicals lend each bank its own moving pool of light.
   // Reflected glow stays faint until a local bay can sustain a flame.
   // A nascent patch of embers should not light every tier like a strip.
   const left=fronts.live[0]*(.10+.90*ease(.08,.4,fronts.peaks[0]));
   const right=fronts.live[1]*(.10+.90*ease(.08,.4,fronts.peaks[1]));
   this.flame.color.setRGB(...incandescent(.06+.82*fronts.peaks[0]));
   this.flame.position.set(-4.63+.28*Math.sin(t*.8),.88+.77*fronts.height[0],fronts.focus[0]);
   this.flame.intensity=(left*136+q.hall*23+q.roof*24)*flicker;
   if(right>0){
    const k=ease(0,.16,right);
    this.sconce.position.lerp(tempLight.set(4.69,.88+.77*fronts.height[1],fronts.focus[1]),k);
    this.sconce.color.lerp(tempLightColour.setRGB(...incandescent(.06+.82*fronts.peaks[1])),k);
    this.sconce.intensity+=right*132*flicker
   }
   this.window.intensity=(24-22.8*loss)+evening*33+(left*44+q.hall*42)*flicker;
   this.rim.color.copy(warm).lerp(ember,clamp(.3*q.direct+.71*burn)).lerp(daylight,day);
  }else{
   // In the workshop the lowered curtain is close enough to clip the
   // central practical. Move it downstage and across to rake the weave.
   if(take.workLight){
    this.pit.position.set(-7.5,6.4,-9);
    this.pit.color.set(0xffdfbc);
    this.pit.intensity=143;
   }else this.pit.position.set(.8,3.9,-1);
   this.flame.color.set(0xff4a15);
  }
  if(take.story&&night&&v.time<8){
   this.key.color.set(0xffedbf);this.key.position.set(-.73,10.83-10.31*v.fall.lamp,12.03);
   this.key.intensity=14+4*v.fall.lamp;
   // The leaking attic light first catches the raw edges, then lights
   // the wake of the breach below the ceiling. Reuse the existing fill.
   const u=fallTime(v.time),spill=pulse(.27,.83,1.22,1.95,u);
   const flare=pulse(.47,.71,.78,1.26,u)+.71*pulse(.93,1.16,1.19,1.63,u);
   const wake=ease(.72,1.64,u);
   this.window.position.lerp(this.fillTarget.set(-2.51+.77*wake,18.82-4.71*wake,8.58+.41*wake),spill);
   this.window.color.lerp(this.fillColor.set(0xff9e48),spill);
   this.window.intensity=76+spill*(92+177*flare)*flicker;
   this.flame.position.set(-4.28,10.2,9.86);this.flame.intensity=224*flicker;
  }else if(!take.story||v.time>=8||!night){
   this.key.position.x=0;this.key.position.z=10.3
  }
  // The last timed shot gives way to a later morning view. Fade the
  // practical lights before the change, without dimming the trial theatre.
  const dawnMix=take.story?morningLight(v.time):0;
  if(dawnMix>0){
   this.key.intensity*=1-dawnMix;
   this.pit.intensity+=(6-this.pit.intensity)*dawnMix;
   this.sconce.intensity+=(2.4+day*3-this.sconce.intensity)*dawnMix;
   this.window.intensity+=(2-this.window.intensity)*dawnMix;
   if(!ruin)this.rim.intensity+=.61*dawnMix
  }
  this.fog.color.copy(evening>.4?gold:lowBlue).lerp(smog,smoke).lerp(dawn,day*.64);
  this.fog.density=flow?.011+.014*loss+smoke*.007+fire*.002:.014+.025*loss+smoke*.044+fire*.011;
  this.sky.copy(lowBlue).lerp(smog,smoke).lerp(daylight,day);
  if(dawnMix>0||morning>0){
   this.sky.multiplyScalar(1+1.06*Math.max(morning,dawnMix));
   this.fog.density+=(.0205+smoke*.014-this.fog.density)*dawnMix
  }
  // A missing ceiling receives sky fill in both branches at the same
  // hour. The key formerly on the lamp now bounces from the exposed rim.
  // Only a hot frame contributes warm light at the end of combustion.
  // A hole in a roof reveals the night sky until the cut to morning.
   // Preserve the stronger, deliberately legible study light in a trial.
   const skyNight=take.story&&v.era==='night'&&v.time>=108;
   const voidLight=take.plate||take.wings||take.inspect||v.time<8?0:ease(.86,2.49,times.roof);
  if(voidLight>0){
   const tone=ease(.015,.67,day);
   const residual=(q?.roof??0)*voidLight;
   const opening=voidLight*(.24+.76*day);
   const p=this.fillTarget,c=this.fillColor;
   this.key.position.lerp(p.set(-1.05,14.04,11.88),voidLight);
   this.key.color.lerp(c.copy(ceiling).lerp(ember,clamp(residual*2.4)),voidLight);
   this.key.intensity+=opening*281+81*residual;
   this.window.position.lerp(p.set(1.6,10.2,15.27),voidLight);
   this.window.color.lerp(c.set(0x91afcd).lerp(daylight,day),voidLight);
   this.window.intensity+=voidLight*(58+43*tone);
   this.rim.color.lerp(c.copy(ceiling).lerp(daylight,tone),voidLight);
   this.rim.position.lerp(p.set(-6.74,18.41,3.14),voidLight);
   this.rim.intensity+=voidLight*(.61+.99*day);
   this.hemi.intensity+=voidLight*(.21+.17*day);
   this.sky.lerp(c.copy(lowBlue).lerp(skyBreak,(skyNight?.034:.36)*(1-day)+day),voidLight);
   this.fog.color.lerp(dawn,opening*.43)
  }
  const shaft=voidLight*ease(2.93,4.67,times.roof)*((skyNight?.036:.16)*(1-day)+day);
  this.gas.uniforms.skyBreach.value.setComponent(side==='A'?0:1,shaft);
  if(take.present||take.encore){
   this.sconce.intensity=4.6;
   this.pit.intensity=17;
   this.key.intensity*=.76
  }
  if(take.encore){
   const {time,close,dimmer:d,lift,beat}=take.encore;
   // The sconces go down as the audience settles. The footlights catch
   // the repaired rail again after the last screen goes dark.
   const glow=ease(19.15,21.7,time);
   this.hemi.intensity*=1-.76*d;
   this.rim.intensity*=1-.79*d;
   this.key.intensity*=1-.93*d+.10*beat;
   this.window.intensity*=1-.87*d;
   this.pit.intensity=17-11*d+27*glow+3*beat;
   this.pit.color.set(0xffc888);
   if(close){
    this.sconce.intensity=4.8+.55*beat+3.1*glow;
    this.sconce.color.set(0xffdfb8);
    this.rim.intensity+=.46;
    this.hemi.intensity+=.11
   }else this.sconce.intensity=3.7*(1-d);
   this.flame.position.set(-2.2,5.6,-4.5);
   this.flame.color.set(0xe4eeff);
   this.flame.intensity=lift*89;
   if(time>=16.96&&time<19.24){
    // Below the horizon the footlights leave a warm rim. The handset
    // provides the only cool light on the nearest lap and cheek.
    this.flame.position.set(1.76,.05,6.42);
    this.flame.color.set(0xa6caff);
    this.flame.intensity=.092*(1-ease(18.61,18.75,time));
    this.rim.intensity+=.25
   }
  }
  if(take.plate&&!ruin){
   this.hemi.intensity=1.8;this.hemi.color.copy(ceiling);this.rim.intensity=2.3;
   this.window.intensity=110;this.sconce.intensity=47;this.pit.intensity=66;
   this.fog.density=.024
  }
  if(ruin){
   this.fog.density*=.51;
   this.hemi.intensity*=.46;
   this.rim.intensity*=.88;
   this.key.intensity*=.68;
   this.window.intensity*=.53;
   if(ashes){
    // Light returned by the patch of open sky on wet rubble.
    this.pit.position.set(-1.59,3.55,8.46);this.pit.color.set(0xffedd7);
    this.pit.intensity=49.4;
   }
   this.sconce.color.set(0xffebcb);
   this.sconce.position.set(6.72,4.59,5.66);
   this.sconce.intensity=(take.story?.51:.29);
  }
  applyBoxSurveyLight(this.sconce,take);
  if(v.era==='opera'&&take.story&&v.time>=38.44&&v.time<55){
   this.key.intensity=74;this.sconce.intensity=7.1;this.window.intensity=17.2;
   // Warm footlights below, cool lateral bounce across the silk. Keep
   // the bright part of the drape away from the centre of the picture.
   this.pit.position.set(1.56,1.61,-1.16);this.pit.color.set(0xffdfc3);this.pit.intensity=11.56;
   if(v.time<43.8){
    this.flame.position.set(-6.41,5.12,5.07);this.flame.color.set(0xffd09b);this.flame.intensity=4.56
   }else{
    this.flame.position.set(4.33,3.11,-5.24);this.flame.color.set(0xbed7ff);this.flame.intensity=22.84;
    this.window.position.set(1.45,2.43,-6.22);this.window.color.set(0xffc17c);this.window.intensity=15.6
   }
  }
  if(v.era==='timber'){
   // A cut course reveals open air above and the unbuilt house below.
   // Hold back the pale horizon while the joiner's hand is in the foreground.
   this.sky.set(0xc3d1d8);
   if(take.story)this.sky.multiplyScalar(.19+.81*ease(29.61,30.19,v.time));
   this.fog.color.set(0xe0c392);this.fog.density=.019;
   this.key.intensity=0;this.window.intensity=21;this.rim.intensity=2.89;
  }
  if(take.vision&&take.vision!=='alarm'){
   const cold=take.vision==='ashes',rush=take.vision==='warning';
   const eye=this.lens.camera.position,facing=ease(8.1,10.48,eye.x);
   this.sconce.position.set(11.01,5.54,Math.min(14.34,Math.max(5.17,eye.z-.12)));
   this.sconce.color.set(cold?0xb6d6ff:rush?0xffb66a:0xffd092);
   this.sconce.intensity=(rush?2.20:cold?4.85:2.95)*facing;
   if(!cold){
    this.hemi.color.lerp(this.fillColor.set(0xa5c4de),.62*facing);
    this.hemi.intensity*=1-.32*facing;
    this.rim.intensity*=1-.29*facing;
   }
   if(rush||cold){
    this.flame.position.set(10.16,4.22,4.63);
    this.flame.color.set(cold?0xb1c9e9:0xff6722);
    this.flame.intensity=cold?2.8:11.4*flicker
   }
  }
  if(take.jambLight&&!take.plate){
   // A raking task light on the stopped mechanism. Both exposures use the
   // same position and flux. Restore the ordinary sconce on the next pass.
   this.sconce.position.set(5.56,1.35,1.62);this.sconce.color.set(0xffe6be);
   this.sconce.intensity=15
  }
  if(take.inspect&&!take.plate){
   const focus=take.inspect;
   this.flame.color.set(focus==='attic'?0xffe0b0:0xffd295);
   if(focus==='attic')this.flame.position.set(-2.2,18.8,-5.2);
   else if(focus==='store')this.flame.position.set(-4.4,3,-1.3);
   else this.flame.position.set(5.4,2.7,-2.5);
   this.flame.intensity=(focus==='attic'?137:focus==='store'?53:49)*(1-.59*v.soot[focus==='attic'?'roof':'stage']);
   if(take.run&&focus==='water'){
    // Keep the work light off the man's neck. Shine across the handrail
    // from upstage and pick up the tank from the far side of the aisle.
    this.flame.position.set(4.95,3.58,-4.82);
    this.flame.intensity=15+12*v.soot.stage;
    this.sconce.position.set(7.42,3.08,-3.74);this.sconce.color.set(0xbad6ff);
    this.sconce.intensity=9+17*v.soot.stage
   }else if(take.run&&focus==='attic'){
    // A slash of cool light from the roof opening exposes the bed joint
    // and the far brace on both sides. Keep the fire's own colour.
    this.sconce.position.set(1.88,20.4,-3.07);
    this.sconce.color.set(0xc6dcff);
    this.sconce.intensity=17+63*v.soot.roof;
    this.flame.intensity+=81*v.soot.roof
   }
  }
  if(take.wings){
   const {split,index}=take.wings;
   this.wings?.light(v,fire,this.flame,this.window,this.sconce,split&&index===1,split&&index===0,rehearsal,take.benchFocus,take.postFill,take.rackFill);
   if(take.beamLight&&take.plate){
    // Use the existing stage bounce for the two readings. The same
    // position and flux make the carbonised cloth directly comparable.
    const side=take.beamLight==='side';
    if(side)this.sconce.position.set(-4.15,5,-1.68);
    else this.sconce.position.set(-2.8,3.8,-1.55);
    this.sconce.color.set(0xffe6c6);this.sconce.intensity=side?62:36
   }
   this.rim.position.set(-5,11,-14);
   this.rim.intensity+=.5+day*.55;
   this.hemi.intensity+=.16;
   if(rehearsal){
    this.key.intensity*=.48;
    this.rim.intensity*=.59;
    this.hemi.intensity*=.69
   }
  }
  if(building)this.lightSite();
  else if(take.story&&v.era==='timber'&&v.time>=10.45&&v.time<17.2)this.lightBench();
  else this.visit(v.era==='dismantled')
 }
 /** During the playbill, including while the two canvas textures are being
  * painted. compile() does not draw or upload the unfinished pixel arrays. */
 linkOpening(s:Shot,take:Take){
  const r=this.r,camera=this.lens.camera;
  const warm=prepareBenches(flowAt(take.view,take.run,take.frame,take.plate));
  if(!r.extensions.has('KHR_parallel_shader_compile'))return warm;
  this.lens.set(s,this.w,this.h);
  this.apply(take,'A',true);
  const old=r.getRenderTarget();
  try{
   r.setRenderTarget(this.target);
   r.compile(openingList(this.scene,camera),camera,this.scene);
   this.prepareDrop();
   r.setRenderTarget(null);
   r.compile(this.quadScene,this.quadCam)
  }finally{r.setRenderTarget(old)}
  return Promise.all([linking(r),warm]).then(()=>{})
 }
 /** These effects become visible a few frames into the opening. Submit
  * their program variants using the same target, camera and lights as
  * the first draw. No particle is advanced or forced into that picture. */
 private prepareDrop(){
  this.dropReady=true;
  const effects=['plaster_keys_and_laths','fall_wood','cascade_sparks','cascade_loose_prisms','hero_box_ruin_splinter','hero_notch','impact_dust','bench_local_fire'];
  // Low shares an extra program between the pump and the attic ironwork.
  if(this.quality==='low')effects.push('water_watch_metal');
  for(const name of effects){
   const mesh=this.scene.getObjectByName(name);
   if(mesh)this.r.compile(mesh,this.lens.camera,this.scene)
  }
 }
 /** Build the façade off the first frame, then submit its shaders without
  * reading uniforms or waiting for the driver. The first street shot may
  * still arrive early. In that case use the normal synchronous draw. */
 planStreet(){
  if(this.outside||this.warming||!this.r.extensions.has('KHR_parallel_shader_compile'))return;
  const token=this.warming={};
  const idle=(f:()=>void)=>{
   const work=()=>{if(token===this.warming)f()};
   if(typeof requestIdleCallback==='function')requestIdleCallback(work,{timeout:1200});
   else setTimeout(work,140)
  };
  idle(()=>{
   if(this.outside||this.r.getContext().isContextLost()){this.warming=undefined;return}
   const street=this.outside=new StreetStage(this.quality,this.gas,this.post,fragment);
   idle(()=>{
    this.warming=undefined;
    const r=this.r;
    if(this.outside!==street||r.getContext().isContextLost())return;
    const target=r.getRenderTarget(),sm=r.shadowMap,enabled=sm.enabled,type=sm.type,material=this.quad.material;
    try{
     sm.enabled=true;sm.type=T.PCFShadowMap;
     r.setRenderTarget(this.target);
     r.compile(street.scene,this.lens.camera);
     r.compile(street.masonry.preload(),this.lens.camera,street.scene);
     r.setRenderTarget(null);
     this.quad.material=street.post;
     r.compile(this.quadScene,this.quadCam)
    }finally{
     this.quad.material=material;r.setRenderTarget(target);sm.enabled=enabled;sm.type=type
    }
   })
  })
 }
 /** The first drag on a stationary split fills both existing targets to
  * their edges. Further divider motions only change the sampling boundary.
  * Playback continues to render the smaller padded regions. */
 reveal(fraction:number,redraw:()=>void){
  if(!this.wholePair){
   this.fillPair=true;
   try{redraw()}finally{this.fillPair=false}
   return
  }
  const r=this.r,w=this.target.width;
  this.post.uniforms.splitX.value=Math.round(clamp(fraction)*w)/w;
  r.info.reset();
  r.render(this.quadScene,this.quadCam);
  this.stats.calls=r.info.render.calls;this.stats.triangles=r.info.render.triangles
 }
 prepareWings(){
  return this.wings??=new WorkingStage(this.scene,this.quality,this.theatre.root)
 }
 renderWings(cut:WingsShot,a:Take,b?:Take,split=.5){
  const layer=this.prepareWings();
  const wings=b?{...cut,split:true}:cut;
  const fall=Math.max(a.view.fall.stage,b?.view.fall.stage??0);
  this.render(layer.shot(wings,fall,this.w/Math.max(1,this.h)),{...a,wings},b?{...b,wings}:undefined,split)
 }
 renderDaybreak(seconds:number,steady:boolean){
  this.render(daybreakShot(seconds,steady,this.w/Math.max(1,this.h)),{view:historyView(143.8),story:true,daybreak:seconds})
 }
 renderStreet(index:number,a:Take,b?:Take,split=.5,track=0,mask=0,walking?:Shot){
  this.warming=undefined;
  const outside=this.outside??=new StreetStage(this.quality,this.gas,this.post,fragment);
  this.render(walking??outside.shot(index,track,mask),a,b,split,outside)
 }
 planGlass(hall:0|1){this.lampWreck.plan(hall)}
 planHands(){
  if(this.plannedHands)return;
  this.plannedHands=true;
  const r=this.r,legacy=this.legacy;
  if(!r.extensions.has('KHR_parallel_shader_compile'))return;
  const prepare=()=>{
   if(!this.plannedHands||legacy!==this.legacy||r.getContext().isContextLost())return;
   const prev=r.getRenderTarget();
   try{
    r.setRenderTarget(this.target);
    r.compile(legacy.preload(),this.lens.camera,this.scene)
   }finally{r.setRenderTarget(prev)}
  };
  if(typeof requestIdleCallback==='function')requestIdleCallback(prepare,{timeout:850});
  else setTimeout(prepare,120)
 }
 planStrikes(){
  this.strikes.plan(this.quality,root=>{
   const r=this.r;
   if(r.getContext().isContextLost()||!r.extensions.has('KHR_parallel_shader_compile'))return;
   const prev=r.getRenderTarget();
   try{
    r.setRenderTarget(this.target);
    r.compile(root,this.lens.camera,this.scene)
   }finally{r.setRenderTarget(prev)}
  })
 }
 planLibrary(){
  if(!this.libraryWorker||this.library||this.libraryData.state!=='idle')return;
  this.libraryData.start(this.quality,this.libraryWorker,validLibraryData,()=>{
   const r=this.r;
   if(r.getContext().isContextLost())return;
   const room=this.getLibrary();
   if(!r.extensions.has('KHR_parallel_shader_compile'))return;
   const prev=r.getRenderTarget(),planes=r.clippingPlanes;
   try{
    r.clippingPlanes=[];
    r.setRenderTarget(this.target);
    r.compile(room.scene,this.lens.camera)
   }finally{r.clippingPlanes=planes;r.setRenderTarget(prev)}
  })
 }
 private getLibrary(){
  if(this.library)return this.library;
  const data=this.libraryData.take();
  const room=this.library=new LibraryStage(this.quality,data);
  performance.mark(data?'ttk-library-worker':'ttk-library-serial');
  return room
 }
 renderLibrary(seconds:number,dawn:number,stable:boolean,take:Take,manual?:Shot){
  const room=this.getLibrary();
  room.apply(dawn,seconds);
  this.render(manual??libraryShot(seconds,stable,this.w/Math.max(1,this.h)),take,undefined,.5,room)
 }
 renderMark(seconds:number,stable:boolean,take:Take){
  const mark=this.cutter??=createMakerMark(this.quality);
  mark.apply(seconds);
  this.render(markShot(seconds,stable,this.w/Math.max(1,this.h)),take,undefined,.5,{scene:mark.scene,ready:true})
 }
 renderHall(shot:Shot,kind:HallKind,damage:number,take:Take){
  const hall=this.hall??=createConnectorHall(this.quality);
  hall.apply(kind,damage);
  this.render(shot,take,undefined,.5,{scene:hall.scene,ready:true})
 }
 renderJoinery(seconds:number,stable:boolean,take:Take){
  this.shop??=new JoineryStage(this.quality);
  this.render(joineryShot(seconds,stable,this.w/Math.max(1,this.h)),take,undefined,.5,this.shop,seconds)
 }
 renderStair(shot:Shot,take:Take){
  this.stair??=new StairStage(this.quality,this.post,fragment);
  this.stair.apply(take.run,take.frame?.tick??0,!!take.plate);
  this.render(shot,take,undefined,.5,this.stair)
 }
 renderGallery(place:GalleryPlace,index:number,a:Take,b?:Take,split=.5,track=0,manual?:Shot){
  if(!this.gallery||this.gallery.place!==place){
   this.gallery?.dispose();this.gallery=new GalleryStage(place,this.quality)
  }
  const gallery=this.gallery;
  this.render(manual??gallery.shot(index,track),a,b,split,gallery)
 }
 private firstTier(){
  if(!this.loge){
   const tier=this.loge=new FirstTier(this.theatre.root,this.quality,this.post,fragment);
   tier.model.root.visible=false;
   this.scene.add(tier.model.root)
  }
  return this.loge
 }
 // Starting at a walk skips the initial corridor. On drivers that can
 // compile in parallel, submit its real programs before the first step.
 planPremiere(){
  const r=this.r;
  if(this.loge||!r.extensions.has('KHR_parallel_shader_compile')||r.getContext().isContextLost())return;
  preparePassage(r,this.firstTier().model.root,this.scene,this.lens.camera,this.target)
 }
 render(s:Shot,a:Take,b?:Take,split=.5,gallery?:GalleryStage|StreetStage|StairStage|JoineryStage|LibraryStage|{scene:T.Scene;ready:true},shopTime=0){
  const r=this.r;
  this.wholePair=false;
  this.strikes.apply(this.quality,a.story&&!b&&!gallery&&!a.wings?a.strikeTime:undefined);
  if(gallery)this.wings?.hidePerformers();
  if(gallery&&this.daybreak?.root.visible)this.daybreak.apply();
  if(a.boxDoor===undefined)this.loge?.hide();
  else this.firstTier();
  const street=gallery instanceof StreetStage?gallery:null;
  this.quad.material=a.boxDoor!==undefined&&a.run&&(!a.plate||a.vision==='ashes')?this.loge!.post:street?street.post:gallery instanceof StairStage&&a.run?gallery.air.post:this.post;
  r.info.reset();this.lens.set(s,this.w,this.h);
  r.clippingPlanes=s.section?this.cut:[];
  const w=this.target.width,h=this.target.height;
  // Keep full camera intrinsics for both frames, including 15 px of optical padding.
  // A billboard or a bright lamp on one side can no longer bloom across the cut.
  if((b||a.story&&a.view.time>5.65&&a.view.time<7.9)&&!this.memory){
   this.memory=this.target.clone();this.memory.samples=0
  }
  if(b&&this.target.samples&&!this.twin){this.twin=this.target.clone();this.twin.samples=0}
  const main=b&&this.twin?this.twin:this.target;
  const driven=gallery?undefined:flowAt(a.view,a.run,a.frame,a.plate);
  this.gas.set(this.lens.camera,driven,b&&!gallery?flowAt(b.view,b.run,b.frame,b.plate):undefined,main,b?this.memory!:main,this.quality==='high');
  r.setRenderTarget(main);
  r.setViewport(0,0,w,h);r.setScissorTest(false);r.clear();
  const boundary=Math.round(clamp(split)*w);
  const pass=(take:Take,from:number,to:number,side:'A'|'B'='A')=>{
   if(to<=from)return;
   if(gallery){
    if(gallery instanceof JoineryStage)gallery.apply(shopTime,this.lens.camera);
    else if(!('ready' in gallery||gallery instanceof StairStage||gallery instanceof LibraryStage))gallery.apply(take,this.lens.camera,this.gas,side);
    if(gallery instanceof StreetStage||gallery instanceof GalleryStage)gallery.wax?.reflect(r,gallery.scene,this.lens.camera);
    r.setScissor(from,0,to-from,h);r.setScissorTest(true);
    if(street){
     const sm=r.shadowMap,enabled=sm.enabled,update=sm.autoUpdate,again=sm.needsUpdate;
     sm.enabled=true;sm.autoUpdate=false;sm.needsUpdate=true;sm.type=T.PCFShadowMap;
     try{r.render(gallery.scene,this.lens.camera)}
     finally{sm.enabled=enabled;sm.autoUpdate=update;sm.needsUpdate=again}
    }else r.render(gallery.scene,this.lens.camera);
    return
   }
   this.apply(take,side);
   // The timber course line rises from the first working platform to the ridge.
   if(take.story&&take.view.era==='timber'){
    this.buildPlane[0].constant=5.18+21.1*ease(29.8,34.8,take.view.time);
    r.clippingPlanes=this.buildPlane
   }else r.clippingPlanes=s.section?this.cut:[];
   if(s.section){this.fog.density=.0023;this.hemi.intensity=1.38;this.rim.intensity=1.6}
   r.setScissor(from,0,to-from,h);r.setScissorTest(true);
   if(!this.dropReady&&take.story&&take.view.time<2.8)this.prepareDrop();
   r.render(this.scene,this.lens.camera);
   if(this.siteSun&&this.rim.shadow.map){
    this.gas.uniforms.workLight.value=1;
    this.gas.uniforms.workProjection.value.copy(this.rim.shadow.matrix);
    this.gas.uniforms.workShadow.value=this.rim.shadow.map.texture;
   }
  };
  const t=a.view.time, wipe=!b&&a.story&&t>5.65&&t<7.9;
  const uniforms=this.post.uniforms;
  uniforms.timeWipe.value=0;uniforms.splitX.value=b?boundary/w:-1;uniforms.sourceMap.value=main.texture;
  if(wipe){
   pass({...a,view:{...historyView(5.6),time:t}},0,w);
   r.setRenderTarget(this.memory!);r.setScissorTest(false);r.clear();
   pass({...a,view:{...historyView(8),time:t}},0,w);
   const tip=this.cast.hands[0].root.position;
   const m=this.lens.project([tip.x,tip.y,tip.z]);
   uniforms.origin.value.set(m.x,1-m.y);
   uniforms.timeWipe.value=ease(5.65,7.9,t);
   uniforms.timberMap.value=this.memory!.texture
  }else if(b){
   const pad=this.fillPair?w:15,from=Math.max(0,boundary-pad);
   pass(a,0,Math.min(boundary+pad,w));
   r.setRenderTarget(this.memory!);r.setScissorTest(false);r.clear();
   uniforms.timberMap.value=this.memory!.texture;
   pass(b,from,w,'B')
  }else{
   uniforms.timberMap.value=main.texture;
   pass(a,0,w);
  }
  r.clippingPlanes=[];
  r.setScissorTest(false);r.setRenderTarget(null);
  r.setViewport(0,0,w,h);
  this.post.uniforms.grainTime.value=Math.floor((driven?.phase??a.view.time)*18)%2107;
  this.post.uniforms.mask.value=s.mask;
  this.post.uniforms.reliefGain.value=this.quality==='high'?(street?1.46:gallery?1.26:1.1):0;
  setLens(uniforms.artLens.value,s,a,this.quality==='high',!!b,
   gallery instanceof GalleryStage?gallery.place:gallery instanceof JoineryStage?'workshop':gallery&&'ready' in gallery&&this.cutter?.scene===gallery.scene?'mark':gallery?'other':'');
  const stairs=gallery instanceof StairStage;
  const readingRoom=gallery instanceof LibraryStage;
  // Only the balcony move crosses the fine brass against the lit glass.
  // Everywhere else clear the weight, including on a reverse seek.
  this.lampFilter.prepare(this.lampBody,this.lens.camera,
   !!(a.story&&this.hasFloat&&!b&&!gallery&&!a.wings&&t>=75.1&&t<85.8),this.quality);
  this.post.uniforms.bloom.value=stairs?.21:readingRoom?.31:this.hasFloat?(gallery?.scene===this.gallery?.scene&&gallery?.scene?.name==='inspection_foyer'?.42:.53):.36;
  this.post.uniforms.exposure.value=stairs?.82:readingRoom?.96:1.05;
  r.render(this.quadScene,this.quadCam);
  this.wholePair=!!b&&this.fillPair;
  this.stats.calls=r.info.render.calls;this.stats.triangles=r.info.render.triangles;
 }
 dispose(){
  this.finishPendingLinks();
  this.plannedHands=false;this.warming=undefined;this.wholePair=false;
  this.gallery?.dispose();this.gallery=undefined;
  this.stair?.dispose();this.stair=undefined;
  this.shop?.dispose();this.shop=undefined;
  this.aftermath?.dispose();this.aftermath=undefined;this.staging?.dispose();this.staging=undefined;this.lift.dispose();this.cutter?.dispose();this.cutter=undefined;
  this.hall?.dispose();this.hall=undefined;
  this.strikes.reset();
  this.libraryData.reset();this.library?.dispose();this.library=undefined;
  this.outside?.dispose();this.outside=undefined;this.quad.material=this.post;
  this.loge?.dispose();this.daybreak?.dispose();this.wings?.dispose();this.impact.dispose();this.lampTrim.dispose();this.optics.dispose();this.lampWreck.dispose();this.dome.dispose();this.notchFinish.dispose();this.notchLight.dispose();this.modern.dispose();this.boxSconce.dispose();this.portraits.dispose();this.ranks.dispose();this.stick.dispose();this.tiers.dispose();this.shoes.dispose();this.jamb.dispose();this.railNap.dispose();this.finish.dispose();this.thresholds.dispose();this.room.dispose();this.yard?.dispose();this.releaseShadows();
  this.gas.dispose();this.quad.geometry.dispose();this.post.dispose();this.target.dispose();this.memory?.dispose();this.twin?.dispose();this.probe.dispose();this.chalkStrike.dispose();this.air.dispose();this.brands.dispose();this.folds.dispose();this.fire.dispose();this.lastTicket.dispose();this.legacy.dispose();this.gripContact.dispose();this.heirloom.dispose();this.cast.dispose();this.evening.dispose();this.house.dispose();this.cascade.dispose();this.fracture.dispose();this.railRepair?.dispose();this.worksite.dispose();this.theatre.dispose();this.bench.dispose();this.r.dispose()
 }
}
