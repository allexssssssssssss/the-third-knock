import {DataTexture,MeshStandardMaterial,Object3D,Vector4,type Mesh} from 'three';
import type {Quality,View} from '../contracts';
import type {Thermal} from './thermal';
import type {Weather} from './air';
import {facetPlanes,glassLighting} from './glassLight';
import {createGlassSky,glassSkyGLSL} from './glassSky';

// Work in the rotated axes of a *physical* drop, never an arbitrarily
// stretched normal field. Pull rays back into the unscaled convex hull
// for the plane tests, transform surface normals by the inverse scale.
const vertexHead=`
 varying vec3 dropPoint;
 varying vec3 bevelPoint;
 flat varying vec3 dropOffset;
 flat varying mat3 dropAxes;
 flat varying vec3 dropInverseScales;
`;
const vertexBody=`
 dropPoint=position;
 // All pendants are non-indexed triangles. The dust-free narrow arris
 // catches light between the broad flat facets, even at grazing angles.
 int tipID=gl_VertexID%3;
 bevelPoint=vec3(tipID==0?1.:0.,tipID==1?1.:0.,tipID==2?1.:0.);
 dropOffset=vec3(0.);
 mat3 pieceBasis=mat3(modelMatrix);
 #ifdef USE_INSTANCING
  dropOffset=pieceBasis*(instanceMatrix[3].xyz-vec3(0.,1.4,0.));
  pieceBasis=pieceBasis*mat3(instanceMatrix);
 #endif
 vec3 dim=vec3(length(pieceBasis[0]),length(pieceBasis[1]),length(pieceBasis[2]));
 dropInverseScales=vec3(1.)/max(dim,vec3(.000001));
 dropAxes=mat3(pieceBasis[0]*dropInverseScales.x,pieceBasis[1]*dropInverseScales.y,
               pieceBasis[2]*dropInverseScales.z);
`;

const glassBody=(count:number,reflections:number)=>`
 ${vertexHead}
 ${glassSkyGLSL}
 uniform vec4 dropFaces[${count}];
 uniform vec4 dropLight;
 vec3 throughCut(inout vec3 p,vec3 v,out float travel){
  vec3 ray=v*dropInverseScales;
  travel=1.e4;
  vec3 face=vec3(0.,1.,0.);
  for(int j=0;j<${count};j++){
   vec4 plane=dropFaces[j];
   float den=dot(ray,plane.xyz);
   float dist=plane.w-dot(p,plane.xyz);
   if(den>1.e-6&&dist<travel*den){
    travel=max(0.,dist/den);
    face=plane.xyz;
   }
  }
  p+=ray*travel;
  return normalize(face*dropInverseScales);
 }
 vec3 theatreLight(vec3 dir){
  // Finite-distance reprojection. Adjacent cuts sample their own
  // direction to the house instead of looking up the same texel.
  vec3 start=dropOffset*(.092/max(1.,length(dropOffset)*.20));
  float b=dot(dir,start);
  dir=normalize(start+dir*(sqrt(max(.02,b*b+1.-dot(start,start)))-b));
  vec3 tint=vec3(0.);
  if(dropLight.x>0.)tint+=dropLight.x*sampleGlassSky(dir,0.);
  if(dropLight.y>0.)tint+=dropLight.y*sampleGlassSky(dir,1.);
  if(dropLight.z>0.)tint+=dropLight.z*sampleGlassSky(dir,2.);
  return tint;
 }
 vec3 cutLight(vec3 incoming,vec3 eyeNormal,vec3 broad,vec3 direct,vec3 tint){
  // The chosen index is an artistic assumption. No claim is made for
  // the glass composition of the original chandelier.
  const float indexOfGlass=1.53;
  vec3 i=incoming*dropAxes;
  vec3 front=eyeNormal*dropAxes;
  vec3 inside=refract(i,front,1./indexOfGlass);
  #ifdef CUT_DISPERSION
    // Nearby wavelengths share the green ray's sequence of faces.
    // Avoid three independent intersection loops over the whole hull.
    vec3 scarlet=refract(i,front,1./1.524);
    vec3 blue=refract(i,front,1./1.541);
  #endif
  vec3 p=dropPoint;
  float path=0.;
  float resolved=0.;
  vec3 remote=inside;
  for(int b=0;b<=${reflections};b++){
   float stepLength;
   vec3 exitFace=throughCut(p,inside,stepLength);
   path+=stepLength;
   vec3 outRay=refract(inside,-exitFace,indexOfGlass);
   if(dot(outRay,outRay)>.5){
    remote=outRay;resolved=1.;
    #ifdef CUT_DISPERSION
     scarlet=refract(scarlet,-exitFace,1.524);
     blue=refract(blue,-exitFace,1.541);
    #endif
    break;
   }
   #ifdef CUT_DISPERSION
    scarlet=reflect(scarlet,exitFace);
    blue=reflect(blue,exitFace);
   #endif
   inside=reflect(inside,exitFace);
   remote=inside;
  }
  vec3 reflection=theatreLight(reflect(incoming,eyeNormal));
  vec3 beyond=theatreLight(dropAxes*remote);
  #ifdef CUT_DISPERSION
   if(resolved>.5&&dot(scarlet,scarlet)>.5&&dot(blue,blue)>.5){
    vec2 ends=vec2(theatreLight(dropAxes*scarlet).r,theatreLight(dropAxes*blue).b);
    beyond.rb=mix(beyond.rb,ends,.81);
   }
  #endif
  float grazing=1.-clamp(-dot(incoming,eyeNormal),0.,1.);
  float fresnel=.044+.956*pow(grazing,5.);
  // At the reflection budget, use only a subdued estimate of trapped light.
  vec3 body=beyond*mix(.19,.89,resolved)*exp(-min(path,2.)*vec3(1.34,.94,.74));
  vec3 cut=mix(body,reflection,fresnel);
  // Dim the flooded facets first. Only the facets pointing directly at
  // an exposed burner should reach paper white.
  vec3 light=cut*tint*(.945+1.04*dropLight.y)+direct*.74+broad*vec3(.063,.083,.089);
  float peak=max(light.r,max(light.g,light.b));
  light*=mix(.81,.53,dropLight.y)/(1.+.055*peak);
  // A little internal scatter keeps the facets facing the dark pit
  // translucent. A narrow rim takes the reflected hot source.
  vec3 haze=vec3(.047,.026,.017)*dropLight.y+vec3(.036,.033,.03)*dropLight.x;
  light+=haze*(.47+.54*resolved)+vec3(.126,.115,.089)*pow(grazing,2.4);
  light+=min(reflection,vec3(1.5))*(.052+.078*grazing);
  #ifdef CUT_DISPERSION
   vec3 w=max(vec3(.0001),fwidth(bevelPoint));
   vec3 px=bevelPoint/w;
   float edge=1.-smoothstep(.0,.515,min(px.x,min(px.y,px.z)));
   float full=1.-smoothstep(.36,1.39,min(w.x,min(w.y,w.z)));
   float steep=pow(1.-grazing,.42);
   vec3 internal=min(vec3(3.6),reflection+.72*beyond+1.6*direct);
   vec3 spectral=min(vec3(1.81),sqrt(max(vec3(0.),internal)));
   float litBevel=smoothstep(.14,1.63,dot(internal,vec3(.31,.60,.09)));
   vec3 halfV=normalize(vec3(-.445,.63,-.669)-incoming);
   float spark=pow(max(0.,dot(eyeNormal,halfV)),32.);
   vec3 whiteCut=vec3(.088,.073,.063)+.62*spectral;
   // Only the part turned towards a bright source can light the bevel.
   float beam=pow(litBevel,2.)*(.12+.31*spark)+.31*spark;
   light+=whiteCut*(edge*full*(.39+.61*steep)*beam*(.25+.75*max(dropLight.y,dropLight.x)));
  #endif
  return mix(broad+direct,light,dropLight.w);
 }
`;
const shade=`
 vec3 dropRay=normalize((-vViewPosition)*mat3(viewMatrix));
 vec3 dropNormal=normalize(normal*mat3(viewMatrix));
 outgoingLight=cutLight(dropRay,dropNormal,totalDiffuse+totalEmissiveRadiance,totalSpecular,diffuseColor.rgb);
`;

export class CrystalOptics{
 readonly light=new Vector4(1,0,0,1);
 private sky:DataTexture;
 constructor(theatre:Object3D,quality:Quality){
  const piece=theatre.getObjectByName('lamp_crystal_prisms') as Mesh;
  const mat=piece.material as MeshStandardMaterial,planes=facetPlanes(piece.geometry);
  const sky=this.sky=createGlassSky(),light=this.light;
  const high=quality==='high';
  const shaderText=(high?'#define CUT_DISPERSION\n':'')+glassBody(planes.length,high?3:0);
  mat.customProgramCacheKey=()=>`cut-${quality}-${planes.length}`;
  mat.onBeforeCompile=shader=>{
   shader.uniforms.dropFaces={value:planes};
   shader.uniforms.dropLight={value:light};
   shader.uniforms.dropSky={value:sky};
   shader.vertexShader=vertexHead+shader.vertexShader.replace('#include <project_vertex>',vertexBody+'\n#include <project_vertex>');
   shader.fragmentShader=shaderText+shader.fragmentShader.replace('#include <opaque_fragment>',shade+'\n#include <opaque_fragment>')
  };
  mat.needsUpdate=true
 }
 apply(v:View,w:Weather,t?:Thermal){glassLighting(v,w,t,this.light)}
 dispose(){this.sky.dispose()}
}
