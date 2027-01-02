import {BufferAttribute, InstancedMesh, Mesh, MeshStandardMaterial, Vector4, type Group, type BufferGeometry} from 'three';
import {SITE,type Quality,type View} from '../contracts';
import {clamp,ease} from './math';
import {stripLoss} from './afterlight';
import {layeredFinish,layered,chalkPrep} from '../surfaces/studio';
import {finishMaps} from './interiorFinishMaps';

const varying=`
 varying vec3 vBenchPoint;
 varying vec2 vBenchUV;
 varying vec2 vBenchFace;
`;
const vertex=(moving:boolean)=>`
 #include <begin_vertex>
 vBenchPoint=${moving?'benchRest.xyz':'position'};
 vBenchUV=uv;
 vBenchFace=vec2(${moving?'benchRest.w':'abs(normal.y)'},0.);
 #ifdef USE_INSTANCING
  vBenchFace.y=fract(.618034*mod(float(gl_InstanceID),benchPeriod)+.23);
 #endif
`;
const common=varying+`
 uniform sampler2D benchStock;
 uniform sampler2D benchStamp;
 uniform vec4 benchState;
 uniform float benchProfile;
 uniform vec2 dressLoss;

 // The sculpted normals follow the object's tangent frame, even on the
 // reversed flank and when the upper tier is no longer horizontal.
 vec3 raisedFace(vec3 n,vec2 coord,vec2 tilt){
  vec3 u=cross(-dFdy(vViewPosition),n),v=cross(n,-dFdx(vViewPosition));
  vec2 s=dFdx(coord),t=dFdy(coord);
  vec3 x=u*s.x+v*t.x,y=u*s.y+v*t.y;
  vec2 k=tilt*inversesqrt(max(vec2(dot(x,x),dot(y,y)),vec2(1.e-24)));
  return normalize(n+x*k.x+y*k.y);
 }
 // h is relief in metres. Bound the slope at discontinuities in the finish.
 vec3 scoredFace(vec3 n,float h){
  vec3 dx=-dFdx(vViewPosition),dy=-dFdy(vViewPosition);
  vec3 x=cross(dy,n),y=cross(n,dx);
  vec3 g=dFdx(h)*x+dFdy(h)*y;
  return normalize(n-g/max(abs(dot(dx,x)),3.4*length(g)+1.e-18));
 }
`;

const start=`
 {
  vec3 p=vBenchPoint;
  vec2 uv0=vBenchUV;
  float up=vBenchFace.x;
  float variant=vBenchFace.y;
  float age=benchState.x;
  float soot=benchState.y;
  float fall=benchState.z;
  vec2 wall=mix(vec2(p.x-.79*p.z,p.y),p.xz,step(.985,up))+variant;
  vec4 stain=texture2D(benchStock,wall*vec2(.52,.24));
  vec4 grit=texture2D(benchStock,wall*2.75);
  float clay=.63*stain.r+.37*grit.r;
  // In sheltered spots the last metal and varnish survive a little longer.
  float smoke=clamp(soot*(1.+1.34*(clay-.5)+.13*(.5-up)),0.,1.);
  float blister=smoothstep(.26,.95,smoke+.12*fall);
  float pit=smoothstep(.23,.61,grit.g-.46*grit.r);
  // Exposed backing follows the failing tiers. Loose finish comes off
  // from the lintel down and exposes the masonry. Grain and joints are
  // fixed in object space so the advancing edge can be scrubbed backwards.
  if(benchProfile>3.5 && (dressLoss.x>0. || dressLoss.y<1.)){
   bool ribs=benchProfile>5.5;
   float height=clamp(p.y/(ribs?9.4:16.5),0.,1.);
   float breakLine=clamp(.65*(1.-height)+.09*(p.x>0.?1.:0.)+.19*stain.g+.07*grit.r,.025,.97);
   if(ribs&&dressLoss.y<breakLine)discard;
   float threshold=benchProfile==5. ? .11+.9*breakLine : .94*breakLine;
   float edge=threshold-dressLoss.x;
   if(edge<=0.)discard;
   float flake=smoothstep(.0,.17,dressLoss.x)*(1.-smoothstep(.0,.11,edge));
   diffuseColor.rgb*=mix(vec3(1.),vec3(.24,.18,.13),flake);
  }
`;

const plaster=`
 // buildTierSegment lays out .4 texture units per metre along the parapet
 // (.25 across the soffit). Four bays flank the house, two aft of the loge.
 float rise=step(5.8,p.y);
 float setback=mix(-.10,0.,step(2.,p.y))+.18*rise+.18*step(8.8,p.y)+.16*step(12.,p.y);
 float rear=step(10.299,p.z);
 float aft=step(6.,p.x)*step(2.,p.y)*(1.-rise);
 float bays=mix(mix(4./6.7,2./3.4,aft),benchState.w/(24.89+3.14*setback),rear);
 float dy=.781-.022*rise-.055*step(12.,p.y);
 vec2 course=vec2(uv0.x*bays/mix(.40,.25,up),clamp(uv0.y/mix(dy,1.,up),.002,.996));
 if(benchProfile==3.)course=uv0;
 vec4 relief=texture2D(benchStamp,course);
 float erosion=clamp(.62*blister+smoothstep(.55,.79,clay+.16*age)*(.28*age+.65*smoke),0.,1.);
 float leaf=relief.a*(1.-erosion)*(1.-.69*up);
 float cavity=mix(relief.b,1.,.6*erosion);
 float seam=1.-smoothstep(.01,.14,min(course.y,1.-course.y));
 diffuseColor.rgb=mix(diffuse*vec3(.79,.702,.555),diffuseColor.rgb,.075);
 // Lasalle p.241: ivory/gold below and blue/gold above at opening.
 // Fade this early scheme as the family changes generations. The later
 // colour and the pattern on the parapet remain an interpretation.
 float highRail=smoothstep(8.12,8.95,p.y)*step(.95,p.z);
 float early=highRail*(1.-smoothstep(.25,.96,age))*(1.-up);
 diffuseColor.rgb*=mix(vec3(1.),vec3(.078,.49,1.56),early*(1.-leaf));
 diffuseColor.rgb*=mix(vec3(1.),vec3(.97,.58,.197),leaf);
 diffuseColor.rgb*=cavity*(1.-.27*seam)*(.91+.27*(clay-.5)-.15*pit);
 metalnessFactor=leaf*.62;
 roughnessFactor=mix(.76+.15*pit,.36+.17*stain.r,leaf);
 normal=raisedFace(nonPerturbedNormal,course,(relief.rg*2.-1.)*(.98-.48*erosion));
`;

const lime=`
 float grain=grit.g-.5;
 float freckles=.14*pit+.31*smoothstep(.48,.74,clay)*age;
 float vein=stain.b*(.19+.33*age+.45*smoke);
 float brush=texture2D(benchStock,wall*vec2(2.1,.41)).r;
 float wash=texture2D(benchStock,wall*vec2(.163,.097)+.064*grit.rr).r;
 float flake=smoothstep(.54,.69,.44*clay+.41*wash+.15*brush);
 diffuseColor.rgb*=vec3(1.,.985,.96)*(.98-freckles-vein+.31*(stain.r-.5)+.27*grain);
 // Where the finish has split, expose the pale lime beneath the smoke.
 float loss=blister*clamp(flake+.39*grit.b,0.,1.);
 diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.51*smoke),vec3(.183,.157,.121)*(.48+.81*brush),loss*.79);
 roughnessFactor=mix(roughnessFactor,.95,smoke);
 normal=scoredFace(normal,.004*brush+.0015*grain-.003*vein-.006*loss);
`;

const velvet=`
 vec2 cloth=wall;
 vec4 weave=texture2D(benchStamp,cloth*vec2(2.74,2.31));
 vec4 pile=texture2D(benchStock,cloth*vec2(8.5,2.8));
 float wear=1.-smoothstep(.08,.54,length((p-vec3(${SITE.notch.join(',')}))*vec3(2.,1.3,.86)));
 float nap=clamp(.49+.84*(stain.r-.5)+.63*(pile.r-.5)+.27*wear,.07,.97);
 float edge=1.-clamp(dot(nonPerturbedNormal,normalize(vViewPosition)),0.,1.);
 float bloom=edge*edge*(.45+.98*nap)*(1.-smoke);
 // Soft, directionally brushed nap on a red-on-red silk damask. The sheen
 // multiplies incident light, so the unlit boxes stay dark.
 diffuseColor.rgb=mix(diffuse*vec3(.122,.0068,.011),diffuseColor.rgb,.42);
 diffuseColor.rgb*=vec3(.79,.81,.88)+vec3(.53,.46,.42)*weave.a+vec3(.19,.114,.09)*(nap-.5);
 diffuseColor.rgb*=.83+.40*nap+.29*(pile.g-.5);
 diffuseColor.rgb+=diffuse*vec3(.106,.032,.023)*bloom;
 diffuseColor.rgb*=1.-.57*smoke;
 roughnessFactor=mix(.92-.22*nap+.056*weave.a,.98,smoke);
 normal=raisedFace(normal,cloth,(weave.rg*2.-1.)*.112);
 normal=scoredFace(normal,.00047*pile.r+.00018*pile.g-.0008*blister*stain.b);
`;

const gilding=`
 // Water-gilt high points, darker bole and a duller hammered ground.
 float burnish=clamp(.52+.94*(clay-.5)+.27*grit.a-.17*age,0.,1.);
 float bole=smoothstep(.46,.67,1.-clay+pit*.16)*(.27+.51*age);
 float mould=0.,recess=0.;
 if(benchProfile==1.){
   // Stop the flutes clear of the collars at top and foot of the shaft.
   float shaft=smoothstep(.24,.32,p.y)*(1.-smoothstep(2.58,2.68,p.y));
   float k=uv0.x*16.;
   float cord=pow(.5+.5*cos(6.283185*k),3.)*(1.-smoothstep(.16,.72,fwidth(k)));
   mould=shaft*cord;
   recess=1.-smoothstep(.018,.09,min(abs(p.y-.237),abs(p.y-2.663)));
 }else if(benchProfile==2.){
   vec2 q=p.xy/vec2(1.22,.84);
   float r=length(q),a=atan(q.y,q.x+.000001);
   float leaf=(.5+.5*cos(16.*a+8.*r))*smoothstep(.014,.068,r);
   mould=smoothstep(.024,.077,r)*(1.-smoothstep(.205,.24,r))*leaf;
   recess=1.-smoothstep(.009,.04,min(abs(r-.142),abs(r-.216)));
 }
 float patina=clamp(bole+.17*stain.b+.27*pit+.74*smoke+.38*recess,0.,1.);
 diffuseColor.rgb*=mix(vec3(.87,.91,1.47),vec3(.35,.239,.207),patina);
 diffuseColor.rgb*=.81+.21*burnish+.23*mould-.25*recess;
 metalnessFactor*=.94-.54*patina;
 roughnessFactor=clamp(.21+roughnessFactor*.41+.12*(1.-burnish)+.15*patina+.37*smoke,.24,.97);
 normal=scoredFace(normal,.0027*mould+.00078*grit.r+.00023*grit.g-.0009*patina);
`;

const joinery=`
 vec3 delta=p-vec3(${SITE.notch.join(',')});
 // The chisel sweep has a continuous transverse coordinate over the crown.
 float rail=step(abs(delta.x),.096)*step(abs(delta.y+.05),.072)*step(abs(delta.z),1.71);
 vec2 board=mix(wall,vec2(delta.x+.51*delta.y,delta.z),rail);
 float rub=rail*(1.-smoothstep(.022,.096,abs(delta.x)))*(1.-smoothstep(.14,.91,abs(delta.z)));
`;
const plank=`
 vec2 board=vec2(p.x,p.z);
 float rub=(1.-smoothstep(1.,5.,length(board)))*age;
`;
const joints=`
 #ifdef USE_MAP
  // Subdivide the original very broad runs of boards, preserving the trap
  // outline. The contact line must still be legible under the ash layer.
  float strip=vMapUv.x*40.;
  float side=abs(fract(strip+.5)-.5);
  float aa=max(.001,fwidth(strip));
  float line=(1.-smoothstep(.006,.015+aa,side))*min(1.,.03/aa);
  float shade=fract(floor(strip)*.721+.24);
  float scuff=texture2D(benchStock,board*vec2(.78,.099)+.05*stain.rr).r;
  float weight=1.-smoothstep(.27,.84,aa);
  diffuseColor.rgb*=1.+weight*((shade-.5)*(.16+.43*blister)-line*(.47+.26*blister));
  diffuseColor.rgb*=mix(.81+.36*scuff,.26+.84*scuff,blister);
 #endif
`;
const fibres=`
 vec4 figure=texture2D(benchStock,board*vec2(2.41,.73));
 vec4 wood=texture2D(benchStock,board*vec2(9.6,1.82));
 vec4 pores=texture2D(benchStock,board*vec2(19.7,2.19));
 float fibre=.38*figure.a+.39*wood.a+.23*pores.r;
 float tear=smoothstep(.56,.81,pores.r)*smoothstep(.41,.69,wood.a);
 float check=clamp(.88*figure.b+.34*wood.b,0.,1.);
 float shell=blister*smoothstep(.30,.71,.43*stain.r+.32*grit.r+.25*figure.r);
 diffuseColor.rgb*=.96+1.13*(fibre-.47)-.39*tear+.22*(figure.r-.5);
 diffuseColor.rgb*=mix(vec3(1.),vec3(1.46,1.19,.98),rub*(1.-smoke));
 diffuseColor.rgb*=1.-.52*smoke;
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.092,.078,.064)*(.43+.64*grit.g),shell*.67);
 diffuseColor.rgb*=1.-check*(.27*age+.64*blister);
 roughnessFactor=clamp(roughnessFactor+.21*(.52-fibre)+.1*tear-.036*rub,.27,.98);
 roughnessFactor=mix(roughnessFactor,.92,blister);
 // A light across the rail glances along the grain. Resolve the grain slope
 // in wood space instead of differentiating the tiny flecks in screen space.
 float adjacent=texture2D(benchStock,board*vec2(9.6,1.82)+vec2(.004,0.)).a;
 vec2 cut=vec2((wood.a-adjacent)*.146+.036*(figure.a-.5),.009*(pores.r-.5));
 normal=raisedFace(normal,board,cut*(1.-.53*rub));
 normal=scoredFace(normal,blister*(-.0029*check+.0012*shell));
`;

const wall=`
 float vertical=texture2D(benchStock,wall*vec2(4.2,.44)).r;
 float tar=smoothstep(.19,.84,smoke+.21*vertical);
 diffuseColor.rgb*=.94+.51*(stain.r-.5)+.34*(vertical-.5)-.22*pit;
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.085,.069,.05)*(.26+grit.r),tar*smoothstep(.48,.7,clay));
 normal=scoredFace(normal,.0038*grit.r-.003*stain.b);
`;

// Stagger the plank ends in world metres. A shallow bevel and two iron
// heads catch the grazing work light. Fade them at subpixel footprint.
const carpentry=`
 #ifdef USE_MAP
  float boardN=floor(vMapUv.x*40.);
  float along=p.z;
  float cursor=along+3.18*fract((boardN+7.)*.381966);
  float endgrain=cursor-3.18*floor(.5+cursor/3.18);
  if(along>=0.)endgrain=along;
  float joint=min(abs(endgrain),abs(along));
  float resolution=clamp(max(fwidth(along),fwidth(p.x)),.00016,.24);
  float visibility=1.-smoothstep(.006,.044,resolution);
  float seam=(1.-smoothstep(.0012,.0032+resolution,joint))*min(1.,.0038/resolution);
  float edgeLight=exp(-abs(joint-.005)*440.)*.23;
  float nailX=side*.275-.033+.0028*(pores.b-.52);
  float nailZ=joint-.045+.006*(shade-.5);
  float dist=length(vec2(nailX,nailZ));
  float pin=(1.-smoothstep(.0041,.0064+resolution,dist))*min(1.,.0077/resolution);
  float occl=exp(-dist*57.);
  float proud=(1.-smoothstep(.001,.0018+resolution,length(vec2(nailX-.001,nailZ-.003))));
  float glazed=exp(-abs(p.z-.19)*5.)*(1.-smoke);
  diffuseColor.rgb*=1.-.67*seam+visibility*(edgeLight-.26*occl-.55*pin+.47*proud*pin);
  diffuseColor.rgb*=1.-.11*exp(-max(0.,6.3-abs(p.x))*5.)*(1.-smoothstep(.52,1.23,abs(p.z)));
  roughnessFactor=clamp(roughnessFactor-.14*glazed-.15*pin,.29,.98);
  normal=raisedFace(normal,board,vec2(nailX*pin*34.,.14*seam*sign(endgrain))*visibility);
 #endif
`;
const treatments={
 plaster:plaster+lime,
 mineral:lime,
 velvet,
 gilding,
 wall,
 walnut:joinery+`
  diffuseColor.rgb=mix(diffuse*vec3(.089,.023,.009),diffuseColor.rgb,.45);
  normal=normalize(mix(nonPerturbedNormal,normal,.12));
 `+fibres,
 timber:joinery+`
  normal=normalize(mix(nonPerturbedNormal,normal,.18));
 `+fibres,
 boards:plank+fibres+joints,
 deck:plank+fibres+joints+carpentry,
 charcoal:`
  float ash=smoothstep(.32,.78,clay)*(.34+.66*up);
  diffuseColor.rgb+=vec3(.087,.078,.068)*ash*(.33+grit.r);
  diffuseColor.rgb*=1.-.84*stain.b-.12*grit.b;
  normal=scoredFace(normal,.008*grit.r-.012*stain.b);
 `
};
type Treatment=keyof typeof treatments;
const finishes:Record<string,Treatment>={
 mat_gilt_brass:'gilding',mat_dark_wood:'walnut',mat_velvet_hall:'velvet',mat_ivory_relief:'plaster',
 mat_fresh_timber:'timber',mat_portal_stone:'mineral',mat_box_interior:'wall',mat_parterre_floor:'boards',
 mat_stage_planks:'deck',mat_charred_ruin:'charcoal',mat_ash_rubble:'mineral'
};
type Binding={
 original:MeshStandardMaterial;
 coated:MeshStandardMaterial;
 objects:Mesh[];
};

/** Local finish for the existing house. Gilt, charcoal and several timbers
 * are shared with the roof, lamp and yard. Keep those references untouched
 * and share a single variant among all matching meshes in the auditorium. */
export class InteriorFinish {
 private readonly hall={value:new Vector4()};
 private readonly stage={value:new Vector4()};
 private readonly loss={value:{x:0,y:1}};
 private readonly maps:ReturnType<typeof finishMaps>;
 private readonly bindings:Binding[]=[];
 private readonly anchors:BufferGeometry[]=[];
 private readonly rearBays:number;
 private disposed=false;
 constructor(theatre:Group,quality:Quality){
  this.rearBays=quality==='high'?10:7;
  this.maps=finishMaps(quality);
  const variants=new Map<string,Binding>();
  theatre.traverse(obj=>{
   if(!(obj instanceof Mesh)||!(obj.material instanceof MeshStandardMaterial))return;
   if(/^(?:roof_|dome_|lamp_|rosette_|dismantled_|hero_dismantled_|debris_)/.test(obj.name))return;
   const original=obj.material;
   let kind=finishes[original.name];
   if(!kind)return;
   if(kind==='plaster'&&obj.name==='ruin_perimeter_arcade')kind='mineral';
   const stage=/^(stage_|proscenium_|scorched_drapery)/.test(obj.name);
   const profile=obj.name==='hall_columns'?1:obj.name==='hall_bay_ornaments'?2:obj.name==='hero_box_ivory'?3:
     obj.name==='proscenium_velvet_panels'?4:obj.name==='proscenium_gilt'?5:obj.name==='hall_timber_ribs'?6:0;
   // TierFall changes the position and normal buffers of the upper decks
   // directly. Its geometry.clone() carries these original chart coordinates.
   const moving=/^hall_upper_(ivory|velvet|gilt)$/.test(obj.name);
   if(moving){
    const g=obj.geometry,p=g.getAttribute('position'),n=g.getAttribute('normal');
    const rest=new BufferAttribute(new Float32Array(4*p.count),4);
    for(let i=0;i<p.count;i++)rest.setXYZW(i,p.getX(i),p.getY(i),p.getZ(i),Math.abs(n.getY(i)));
    g.setAttribute('benchRest',rest);this.anchors.push(g)
   }
   // When the upper fittings are detached, instance 0 in the free batch
   // occupies the same place as the first upper item of the complete batch.
   let period=1;
   if(obj instanceof InstancedMesh){
    while(period<obj.count&&obj.instanceMatrix.array[period*16+13]<9.3)period++;
   }
   const id=[original.uuid,kind,stage,profile,moving,period].join('/');
   let binding=variants.get(id);
   if(!binding){
    const coated=this.finish(original,kind,stage,profile,moving,period);
    binding={original,coated,objects:[]};
    variants.set(id,binding);this.bindings.push(binding)
   }
   binding.objects.push(obj);obj.material=binding.coated
  })
 }
 private finish(source:MeshStandardMaterial,kind:Treatment,stage:boolean,profile:number,moving:boolean,period:number){
  const material=source.clone();
  material.color=source.color;
  material.emissive=source.emissive;
  const before=source.onBeforeCompile, key=source.customProgramCacheKey();
  const scans=layeredFinish(material,kind);
  const stamp=kind==='velvet'?this.maps.damask:this.maps.frieze;
  material.customProgramCacheKey=()=>key+'/ttk/interior-1/'+kind+(moving?'/rest':'');
  material.onBeforeCompile=(shader,r)=>{
   before.call(source,shader,r);
   Object.assign(shader.uniforms,{
    ...scans,benchState:stage?this.stage:this.hall,benchProfile:{value:profile},dressLoss:this.loss,benchPeriod:{value:period},
    benchStock:{value:this.maps.stock},benchStamp:{value:stamp}
   });
   const rest=moving?'attribute vec4 benchRest;\n':'';
   shader.vertexShader=varying+rest+'uniform float benchPeriod;\n'+shader.vertexShader.replace('#include <begin_vertex>',vertex(moving));
   shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\n'+common+chalkPrep).replace('#include <normal_fragment_maps>',
    '#include <normal_fragment_maps>\n'+start+treatments[kind]+layered(kind)+'\n }\n')
  };
  return material
 }
 apply(v:View):void{
  if(this.disposed)return;
  const age=clamp(v.age)*(v.era==='timber'?.12:v.era==='repaired'?.42:1);
  this.loss.value.x=stripLoss(v);
  this.loss.value.y=v.era==='night'?ease(.22,.46,v.fall.hall):1;
  this.hall.value.set(age,clamp(v.soot.hall),clamp(v.fall.hall),this.rearBays);
  this.stage.value.set(age,clamp(v.soot.stage),clamp(v.fall.stage),this.rearBays);
  for(const {original,coated} of this.bindings){
   coated.roughness=original.roughness;
   coated.metalness=original.metalness;
   coated.emissiveIntensity=original.emissiveIntensity
  }
 }
 dispose():void{
  if(this.disposed)return;
  this.disposed=true;
  for(const {original,coated,objects} of this.bindings){
   for(const mesh of objects)if(mesh.material===coated)mesh.material=original;
   coated.dispose()
  }
  this.bindings.length=0;
  for(const g of this.anchors)g.deleteAttribute('benchRest');
  this.anchors.length=0;
  for(const t of Object.values(this.maps))t.dispose()
 }
}
