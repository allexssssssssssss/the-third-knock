import type {DataTexture,MeshStandardMaterial} from 'three';

const decal='varying vec4 impactSample;\n';
const readMap='uniform highp sampler2D impactMap;\n'+decal;
const hoop='varying vec3 impactLocal;\n';
const prism='flat varying vec2 impactInstance;\n';
const metalVertex=readMap+hoop;
const glassVertex=readMap+prism;

const brassData=/* glsl */`
 impactLocal=position;
 impactSample=texelFetch(impactMap,ivec2(gl_VertexID%256,1+gl_VertexID/256),0);
`;
const crystalData=/* glsl */`
 impactSample=texelFetch(impactMap,ivec2(gl_VertexID,0),0);
 #ifdef USE_INSTANCING
  vec3 impactCentre=(modelMatrix*instanceMatrix[3]).xyz;
  vec3 impactAxis=normalize(mat3(modelMatrix)*instanceMatrix[1].xyz);
  float resting=max(1.-smoothstep(-.40,-.01,impactCentre.y),
                    1.-smoothstep(.59,.90,impactAxis.y));
  // Stable selection across time and viewpoints. Keep the standing
  // pendants dull and favour separated pieces in the debris.
  impactInstance=vec2(fract(float(gl_InstanceID)*.618034+.2718),resting);
 #else
  impactInstance=vec2(0.);
 #endif
`;

const brassFunctions=/* glsl */`
 float impactGrain(vec3 q){
  vec3 i=floor(q),p=fract(q);
  p=p*p*(3.-2.*p);
  float n=dot(i,vec3(1.,57.,113.));
  vec4 a=vec4(n,n+1.,n+57.,n+58.);
  // Small stable lattice, sampled in the bent metal's local coordinates.
  vec4 x=fract(a*.1031);x*=x+33.33;x*=x+x;
  vec4 y=fract((a+113.)*.1031);y*=y+33.33;y*=y+y;
  vec4 t=mix(fract(x),fract(y),p.z);
  return mix(mix(t.x,t.y,p.x),mix(t.z,t.w,p.x),p.y);
 }
 float impactScore(float d,float halfWidth){
  float w=max(.0004,.60*fwidth(d));
  return (1.-smoothstep(max(0.,halfWidth-w),halfWidth+w,abs(d)))*min(1.,halfWidth/w);
 }
`;
const brassSurface=/* glsl */`
 {
  vec3 p=impactLocal;
  float strain=impactSample.r,join=impactSample.g,crest=impactSample.b;
  float h=3.2*impactSample.a;
  float broad=impactGrain(p*4.3);
  float scrape=impactGrain(p*vec3(14.,42.,16.)+2.7);
  float fine=impactGrain(p*53.)-.5;
  float low=1.-smoothstep(1.95,2.95,h);
  float rim=max(1.-smoothstep(.076,.097,abs(h-1.82)),
                1.-smoothstep(.115,.194,abs(h-1.26)));
  float strainBand=smoothstep(.16,.76,strain+.20*broad);
  float arc=smoothstep(.30,.87,length(p.xz));
  float rubbed=arc*crest*low*strainBand*smoothstep(.33,.75,broad+.16*fine);
  float split=smoothstep(.75,.982,join+.13*fine);
  // Two broken strokes across the outside of each compressed rim. The
  // height is from the intact metal, so the marks follow each buckle.
  float seam=h-(h>1.55?1.82:1.24);
  float drag=seam+.047*(broad-.5)+.011*fine;
  float line=impactScore(drag-.022,.0063)+.68*impactScore(drag+.011,.0032);
  float streak=arc*rim*crest*line*smoothstep(.44,.80,scrape+.31*strain+.14*broad);
  float edge=smoothstep(.912,.995,join+.085*fine);
  float wear=clamp(.58*rubbed+.48*split+.93*streak+edge*.69,0.,1.);
  // A powdery dark body and a dull brown shoulder. Broken edges uncover
  // the lighter alloy. Both are lit by the existing sources in this pass.
  float face=clamp(.21+.39*crest+.23*broad+.16*low+.17*fine,0.,1.)*(.66+.34*arc);
  vec3 tarnish=mix(vec3(.019,.016,.014),vec3(.144,.073,.028),face*face);
  vec3 cut=mix(vec3(.47,.237,.081),vec3(.85,.576,.25),max(edge,streak));
  diffuseColor.rgb=mix(tarnish,cut,wear);
  metalnessFactor=mix(.22,.50,wear);
  roughnessFactor=clamp(mix(.71,.34,wear)+.13*fine+.085*(roughnessFactor-.3),.31,.84);
 }
`;

function crystalSurface(sky:boolean){
 const reflection=sky?'sampleGlassSky(impactReflection,2.)':'vec3(0.)';
 return /* glsl */`
 {
  vec3 crease=impactSample.xyz;
  // Follow only creases facing the opening, not all three sides of
  // every triangle. Project the morning rim into this view.
  vec3 dx=dFdx(crease),dy=dFdy(crease);
  vec3 width=sqrt(max(dx*dx+dy*dy,vec3(1.e-8)));
  vec2 incoming=(mat3(viewMatrix)*normalize(vec3(-6.,12.,-7.))).xy;
  vec3 side=-(dx*incoming.x+dy*incoming.y)/width;
  vec3 glint=(1.-smoothstep(vec3(.02),vec3(.85),crease/width))*smoothstep(vec3(.33),vec3(.83),side);
  float edge=max(glint.x,max(glint.y,glint.z));
  float seed=impactInstance.x;
  vec3 axis=normalize(normal*mat3(viewMatrix));
  vec3 eye=normalize(vViewPosition*mat3(viewMatrix));
  vec3 impactReflection=reflect(-eye,axis);
  vec3 ray=${reflection};
  vec3 sky=ray/(1.+ray);
  // Keep the original internal reflection and dispersion. Expose a
  // sliver of clear glass where the cut catches the roof opening.
  float slope=smoothstep(-.23,.90,impactReflection.y);
  float grazing=1.-max(0.,dot(eye,axis));
  float facet=smoothstep(.57,1.10,slope*.56+.45*seed+.18*grazing);
  float polish=impactInstance.y*impactSample.a*(.035+.965*facet);
  vec3 rimLight=sky*1.36+totalDiffuse*vec3(2.1,2.7,3.25)+totalSpecular;
  outgoingLight+=rimLight*polish*(.13+.77*edge);
 }
 `
}

export function coat(source:MeshStandardMaterial,map:DataTexture,glass:boolean){
 const result=source.clone();
 const before=source.onBeforeCompile,key=source.customProgramCacheKey();
 const name=glass?'glass':'brass';
 result.name='impact_'+name;
 result.customProgramCacheKey=()=>key+'/ttk/impact-2/'+name;
 result.onBeforeCompile=(shader,renderer)=>{
  // CrystalOptics owns the ray trace, sky and its uniforms.
  before.call(source,shader,renderer);
  shader.uniforms.impactMap={value:map};
  const vertex='#include <project_vertex>';
  shader.vertexShader=(glass?glassVertex:metalVertex)+shader.vertexShader.replace(
   vertex,(glass?crystalData:brassData)+'\n'+vertex);
  if(glass){
   const fragment='#include <opaque_fragment>';
   shader.fragmentShader=decal+prism+shader.fragmentShader.replace(fragment,
    crystalSurface(shader.fragmentShader.includes('vec3 sampleGlassSky('))+'\n'+fragment);
  }else{
   const fragment='#include <normal_fragment_maps>';
   shader.fragmentShader=decal+hoop+brassFunctions+shader.fragmentShader.replace(fragment,
    fragment+'\n'+brassSurface);
  }
 };
 return result
}
