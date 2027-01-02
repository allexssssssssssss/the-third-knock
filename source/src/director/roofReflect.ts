import * as T from 'three';
import type {StreetReading} from './streetTime';
import {bindScan,reliefGLSL} from '../surfaces/scans';
import {clamp} from './math';

type Panel=T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>;
export const enum BreakFace{Web,Left,Right,Fibre,Slate}

// Local cross sections and the direction of the existing hall heat below
// the roof. No view-facing billboards, copied depth, new lamps or geometry.
const vary=`
 varying vec4 vBreakGate,vBreakLocal,vBreakSource;
 varying float vHotEdge;
`;
const sample=`
 #include <begin_vertex>
 vBreakGate=roofBreak;
 vBreakLocal=vec4(position,length(instanceMatrix[0].xyz));
 vec3 roofP=(instanceMatrix*vec4(position,1.)).xyz;
 vec3 toward=vec3(.57,17.5,-18.36)-roofP;
 toward*=inversesqrt(max(.001,dot(toward,toward)));
 vBreakSource=vec4(toward,roofP.y);
 // Only the edge facing into the opening gets a narrow band of light.
 vec2 facing=vec2(dot(normalize(instanceMatrix[1].xyz),toward),
                  dot(normalize(instanceMatrix[2].xyz),toward));
 vHotEdge=dot(position.yz,facing);
`;
const reflect=`
 if(vBreakGate.x+vBreakGate.y>.0){
  float kind=floor(vBreakGate.z*4.+.5);
  float seed=vBreakGate.w;
  vec3 n=inverseTransformDirection(normal,viewMatrix);
  vec3 local=vBreakLocal.xyz;
  float span=vBreakLocal.w;
  float side=smoothstep(-.38,.88,dot(n,vBreakSource.xyz));
  float rim=smoothstep(.24,.48,vHotEdge);
  float high=smoothstep(4.,21.,vBreakSource.w);
  float torn=0.;
  float wash=.019+.35*rim+.058*side;
  if(kind>3.5){
   // The roof bed hides the hot layer. Only a torn edge, the exposed
   // battens and the lower part of a slate can see the hall through it.
   float underside=1.-smoothstep(-.09,.003,local.y);
   float tip=1.-smoothstep(.02,.14,span*(.5-local.x));
   torn=tip*(.43+.41*underside);
   wash=(.026+.16*side+.135*rim)*underside;
  }else{
   if(kind>2.5)torn=.56+.42*smoothstep(-.36,.46,local.x);
   else if(kind>.5){
    float fromCut=(.5+(kind<1.5?local.x:-local.x))*span;
    torn=1.-smoothstep(.07,.31+.18*seed,fromCut);
   }
   // Keep the grain locked to the tumbling section. It modulates an
   // existing bevel rather than drawing a bright contour on the sky.
   float grain=sin(19.*local.y+12.*local.z+2.*local.x+6.*seed);
   torn*=.88+.12*grain;
  }
  float face=.27+.73*side;
  float sky=smoothstep(-.36,.83,dot(n,vec3(-.42,.84,.34)));
  float depth=.59+.41*high;
  float relief=clamp(.84+.31*sky+.66*torn+.18*rim,.67,1.72);
  // In daylight, exposed char is cooler than raw end grain. All of
  // this response scales with existing light, also in deep shadow.
  float value=dot(outgoingLight,vec3(.25,.66,.09));
  float ash=(.22+.22*rim+.2*sky)*high*(1.-.83*torn);
  vec3 cool=mix(outgoingLight,vec3(.79,.95,1.17)*value,ash);
  outgoingLight=mix(outgoingLight,cool*vec3(.91,1.02,1.14)*relief*depth,vBreakGate.y);
  float shade=1.-smoothstep(.095,.52,outgoingLight.r);
  float spill=(wash+.91*torn)*face*(.19+.81*high)*(.69+.43*seed);
  outgoingLight+=vec3(.89,.287,.074)*vBreakGate.x*spill*shade;
 }
 #include <opaque_fragment>
`;

/** Compact per-member mask, written in exactly the same order as the
 * packed instance matrices. One byte per channel. Both materials share
 * the program and keep their normal depth/shadow passes unchanged. */
export class RoofReflect{
 readonly members:T.InstancedBufferAttribute;
 readonly sheets:T.InstancedBufferAttribute;
 private hot=0;
 private day=0;

 constructor(timber:Panel,slate:Panel){
  const prepare=(mesh:Panel)=>{
   const gate=new T.InstancedBufferAttribute(new Uint8Array(mesh.instanceMatrix.count*4),4,true);
   gate.setUsage(T.DynamicDrawUsage);
   mesh.geometry.setAttribute('roofBreak',gate);
   const slateLayer=mesh===slate?bindScan(mesh.material,'slate'):null;
   mesh.material.customProgramCacheKey=()=> slateLayer?'slate-course':'hall-fracture-light';
   mesh.material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec4 roofBreak;\n'+vary+shader.vertexShader.replace('#include <begin_vertex>',sample);
    shader.fragmentShader=vary+shader.fragmentShader.replace('#include <opaque_fragment>',reflect);
    if(slateLayer){
     // Each address lives on a rafter in the rest pose, so the seams
     // stay attached as the roof rolls, slides and buckles.
     shader.uniforms.slateLayer=slateLayer;
     shader.vertexShader='varying vec2 slateUV;\n'+shader.vertexShader.replace('vBreakGate=roofBreak;',`
      vBreakGate=roofBreak;
      slateUV=vec2(position.z*length(instanceMatrix[2].xyz)*.47,
                   position.x*length(instanceMatrix[0].xyz)*.49);
     `);
     shader.fragmentShader=reliefGLSL+'varying vec2 slateUV;uniform sampler2D slateLayer;\n'+shader.fragmentShader
     .replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 flake=texture2D(slateLayer,slateUV).rgb;
      float faceSlate=smoothstep(-.009,.014,vBreakLocal.y);
      float reliefStone=fibreY(flake);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.281)+vec3(5.29,4.42,3.32)*flake,faceSlate);
     `)
     .replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      normal=reliefNormal(normal,-vViewPosition,reliefStone*faceSlate,.021);
      float grazeSlate=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.2);
      roughnessFactor=mix(roughnessFactor,.419+.46*reliefStone,faceSlate);
      totalEmissiveRadiance+=vec3(.048,.065,.088)*faceSlate*grazeSlate*(.25+3.27*reliefStone);
     `);
    }
   };
   return gate;
  };
  this.members=prepare(timber);this.sheets=prepare(slate);
 }
 begin(s:StreetReading){
  // Splinters disappear again on the unbroken side of a split. Clear
  // unused slots as well so replay restores all bytes of both masks.
  this.members.array.fill(0);this.sheets.array.fill(0);
  const heat=clamp(s.embers.hall+.37*s.heat.roof);
  this.hot=(1-Math.exp(-5.4*heat))*(1-.73*s.day);
  this.day=clamp(1.3*s.day);
 }
 set(buffer:T.InstancedBufferAttribute,i:number,opening:number,kind:BreakFace,seed:number){
  if(opening<=0)return;
  const p=i*4,values=buffer.array;
  values[p]=Math.round(255*this.hot*opening);
  values[p+1]=Math.round(255*this.day*opening);
  values[p+2]=Math.round(255*kind/4);
  values[p+3]=Math.round(255*seed);
 }
 end(){
  this.members.needsUpdate=true;this.sheets.needsUpdate=true;
 }
}
