import {Mesh,MeshStandardMaterial,Vector4,type Group} from 'three';
import type {Thermal} from './thermal';
import {incandescent} from './thermal';
import {clamp} from './math';
import {BoxFronts,surfaceSampler} from './boxFronts';

const scorchNoise=`
 float charcoal(vec3 q){
  q=fract(q*vec3(.169,.173,.167));q+=dot(q,q.yzx+31.91);
  return fract((q.x+q.z)*q.y);
 }
 float scorch(vec3 p){
  vec3 i=floor(p),a=fract(p);
  a=a*a*(3.-2.*a);
  return mix(mix(mix(charcoal(i),charcoal(i+vec3(1,0,0)),a.x),
                 mix(charcoal(i+vec3(0,1,0)),charcoal(i+vec3(1,1,0)),a.x),a.y),
             mix(mix(charcoal(i+vec3(0,0,1)),charcoal(i+vec3(1,0,1)),a.x),
                 mix(charcoal(i+vec3(0,1,1)),charcoal(i+vec3(1,1,1)),a.x),a.y),a.z);
 }
`;
const common=`
 varying vec3 vCharSite;
 uniform vec4 loadGlow;
 uniform vec4 frontGlow;
 ${surfaceSampler}
 ${scorchNoise}
`;
// The short velvet valances between box posts have their own burn line.
// Sample the same retained damage as the rail, in the original bay. Holes
// survive on a cold plate but their edges only glow with a live local fire.
const napVertex=`
 varying vec4 vHem;
 #ifdef USE_INSTANCING
  attribute vec3 clothBay;
 #endif
`;
const napSite=`
 vHem=vec4(0.);
 #ifdef USE_INSTANCING
  vHem=vec4(clothBay.x+position.x*clothBay.y,clothBay.z,position.xy);
 #endif
`;
const napBurn=`
  if(abs(vHem.y)>1.&&frontGlow.w>0.){
   vec4 heat=localSource(vHem.x,bayTier(abs(vHem.y)),step(0.,vHem.y));
   float charDepth=heat.b*frontGlow.w;
   if(charDepth>.024){
    vec3 fibrePos=vec3(vHem.zw,vHem.x+vHem.y);
    float mark=scorch(fibrePos*vec3(6.1,2.9,1.8));
    float fringe=scorch(fibrePos*vec3(24.,16.,3.));
    float height=clamp(1.+vHem.w*.86,0.,1.);
    float edge=.115+.375*height+.24*(mark-.39)+.096*(fringe-.5)-charDepth;
    if(edge<0.)discard;
    float singed=smoothstep(.024,.15,charDepth)*(1.-smoothstep(.0,.19,edge));
    outgoingLight*=mix(vec3(1.),vec3(.105,.083,.052),singed);
    float ember=houseScale*(.82*heat.r+.38*heat.g);
    outgoingLight+=vec3(2.8,.47,.024)*ember*singed*(1.-smoothstep(.002,.045,edge))*(.24+1.24*fringe);
   }
  }
`;
const body=(textile:boolean)=>`
 if(loadGlow.w>0.||frontGlow.w>0.){
  vec3 p=vCharSite;
  ${textile?napBurn:''}
  float over=step(13.45,p.y);
  float stage=1.-step(.12,p.z);
  float source=length((p-vec3(-2.4,.5,-3.8))*vec3(.095,.049,.081));
  float propagation=mix(p.z/21.-.23*over,source,stage);
  float front=mix(frontGlow.y,frontGlow.x,stage);
  float rad=mix(mix(loadGlow.y,loadGlow.z,over),loadGlow.x,stage);
  // Char survives cooling. Its emission follows active flame and the
  // ember channel separately. Keep the untouched central aisles dark.
  float rail=(1.-stage)*(1.-over)*smoothstep(4.94,6.72,abs(p.x))*
    (1.-smoothstep(7.63,9.,abs(p.x)))*smoothstep(.55,1.84,p.z)*(1.-smoothstep(15.34,16.62,p.z));
  if(rail>.001){
   vec4 bay=baySurface(p);
   float knot=scorch(p*vec3(1.13,2.8,1.37));
   float ash=frontGlow.w*rail*smoothstep(.03,.87,bay.b*(.48+1.23*knot));
   outgoingLight*=mix(vec3(1.),vec3(.39,.32,.29),ash);
   if(houseScale>0.){
    float ember=bay.g*smoothstep(.012,.102,bay.g);
    float islands=scorch(p*vec3(.81,.73,.72)+3.94);
    float patches=smoothstep(.38,.72,islands+.43*(knot-.51));
    float live=rail*houseScale*(.47*bay.r+.66*ember)*patches;
    if(live>.001){
     float split=scorch(p*vec3(5.7,22.,6.5)+knot*2.);
     float fibre=1.-smoothstep(.009,.072,abs(split-.53));
     float pulse=.9+.10*sin(7.3*frontGlow.z+42.*knot);
     float flash=live*pulse*(.044+1.42*fibre*smoothstep(.38,.82,knot));
     outgoingLight+=vec3(1.,.051+.2*live,.007)*flash;
    }
   }
   rad*=1.-rail;
  }
  if(rad>.002 && propagation<front+.37){
   float porous=scorch(p*vec3(1.38,2.31,1.57));
   float b=front-propagation+.43*(porous-.49);
   float penumbra=smoothstep(-.135,.15,b);
   float crack=scorch(p*vec3(8.2,19.5,7.)+porous*1.7);
   float fissure=1.-smoothstep(.009,.069,abs(crack-.51));
   float heat=smoothstep(.62,.89,porous)*(.15+.85*fissure);
   float sides=1.-smoothstep(.25,2.74,abs(abs(p.x)-5.7));
   float edge=smoothstep(-.2,.06,b)*(1.-smoothstep(.06,.39,b));
   float hotZone=mix(mix(sides,.81,over),1.,stage)*(.28+.72*edge);
   float pulse=.88+.12*sin(frontGlow.z*8.+71.*porous+crack);
   float live=rad*penumbra*heat*pulse*hotZone;
   float hot=smoothstep(.21,.86,live);
   outgoingLight+=vec3(.89,.076+.19*hot,.004+.025*hot)*live;
  }
 }
`;
/** The engineering mesh already cuts out the exact breached area. Its UV.y
 * runs from the severed edge to the intact sheet. Colour only the remaining
 * fibres, so an orange outline cannot survive as a floating loop after cooling. */
function burnLip(material:MeshStandardMaterial,front:{value:Vector4}){
 const previous=material.onBeforeCompile.bind(material),key=material.customProgramCacheKey();
 material.customProgramCacheKey=()=>key+'/ttk/char-edge-1';
 material.onBeforeCompile=(s,r)=>{
  previous(s,r);
  s.uniforms.frontGlow=front;
  s.vertexShader='varying vec3 vEdge;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vEdge=vec3(position.xy,uv.y);
  `);
  s.fragmentShader='varying vec3 vEdge;uniform vec4 frontGlow;\n'+scorchNoise+s.fragmentShader
   .replace('#include <color_fragment>',`
    #include <color_fragment>
    float large=scorch(vec3(vEdge.xy*2.91,17.));
    float flake=scorch(vec3(vEdge.xy*vec2(16.,25.),11.)+large*1.68);
    float worn=smoothstep(.24,.69,large*.64+flake*.36);
    float lip=1.-smoothstep(.015,.16+.72*worn,vEdge.z+.26*(.50-flake));
    float sear=smoothstep(.18,.64,large*.65+flake*.35)*lip;
    float coal=.015+.065*large+.073*flake;
    diffuseColor.rgb=vec3(.81,.63,.54)*coal*(.44+.47*lip+.4*worn);
   `)
   .replace('#include <emissivemap_fragment>',`
    #include <emissivemap_fragment>
    float pulse=.91+.09*sin(frontGlow.z*5.+49.*large);
    totalEmissiveRadiance*=sear*pulse*(.13+1.72*pow(worn,2.6))*vec3(1.,.48+.87*sear,.58+.89*sear);
   `);
 }
}

const tinder=new Set(['mat_dark_wood','mat_velvet_hall','mat_parterre_floor','mat_box_interior','mat_carpet_crimson',
 'mat_roof_timber','mat_stage_planks','mat_scenery_wing','mat_scenery_backdrop','mat_curtain_crimson','mat_charred_ruin','mat_fresh_timber']);
/** Track only combustible materials. Gold, plaster, glass and a cold
 * charcoal scar shouldn't emit. Shader coordinates follow the actual mesh. */
export class Cinders{
 private load={value:new Vector4(0,0,0,0)};
 private front={value:new Vector4(0,0,0,0)};
 private rim?:MeshStandardMaterial;
 constructor(root:Group,private readonly fronts=new BoxFronts()){
  const visited=new Set<MeshStandardMaterial>();
  root.traverse(o=>{
   if(!(o instanceof Mesh))return;
   for(const m of Array.isArray(o.material)?o.material:[o.material]){
    if(!(m instanceof MeshStandardMaterial)||visited.has(m))continue;
    if(m.name==='mat_device_breach_rim'){
     visited.add(m);this.rim=m;burnLip(m,this.front);continue
    }
    if(!tinder.has(m.name))continue;
    visited.add(m);
    const before=m.onBeforeCompile.bind(m),key=m.customProgramCacheKey();
    const textile=m.name==='mat_velvet_hall';
    m.customProgramCacheKey=()=>key+(textile?'/ttk/coal-velvet-v6':'/ttk/coal-v6');
    m.onBeforeCompile=(shader,r)=>{
     before(shader,r);
     Object.assign(shader.uniforms,{loadGlow:this.load,frontGlow:this.front,houseTiers:fronts.uniform,houseScale:fronts.scale});
     shader.vertexShader=(textile?napVertex:'')+'varying vec3 vCharSite;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vec4 cp=vec4(transformed,1.);
      #ifdef USE_INSTANCING
       cp=instanceMatrix*cp;
      #endif
      vCharSite=(modelMatrix*cp).xyz;
      ${textile?napSite:''}
     `);
     shader.fragmentShader=(textile?'varying vec4 vHem;\n':'')+common+
       shader.fragmentShader.replace('#include <opaque_fragment>',body(textile)+'\n#include <opaque_fragment>');
    }
   }
  })
 }
 apply(t:number,q?:Thermal){
  this.load.value.set(q?.stage??0,(q?.hall??0)*1.52,(q?.roof??0)*1.69,q?1:0);
  // Independent of the three emission channels, also in a cold still.
  this.front.value.set(q?q.spread*1.35:0,q?.runout??0,t,this.fronts.ashScale);
  if(this.rim){
   this.rim.emissiveIntensity=q?.edge?(.75+.21*Math.cos(8.2*t)+.096*Math.sin(21*t))*q.edge*1.85:0;
   this.rim.emissive.setRGB(...incandescent(clamp(.04+(q?.edge??0)*.34)))
  }
 }
}
