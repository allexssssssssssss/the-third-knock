import {DataTexture,LinearFilter,Mesh,MeshStandardMaterial,RGBAFormat,UnsignedByteType,Vector4,type Group} from 'three';
import {transfer,wallWidth,bandHeight} from './bounce.generated';
import {CEIL_Y,DOOR_WALL_INNER_X as west,EAST_WALL_INNER_X as east,FLOOR_Y,NORTH_WALL_INNER_Z as north,SOUTH_WALL_INNER_Z as south} from './collision';

const uniformsGL=`
uniform sampler2D returnSheet;
uniform vec4 passing[4];
// Atlas of irradiance, before multiplying by the colour of the receiver.
// Pick the nearest room plane. Clamped texel centres never sample a seam.
vec4 deferredPaint(vec3 p){
 vec3 lo=vec3(${west},${FLOOR_Y},${north}),hi=vec3(${east},${CEIL_Y},${south});
 vec3 edge=min(abs(p-lo),abs(p-hi)),q=clamp((p-lo)/(hi-lo),0.,1.);
 vec2 wide=vec2(${wallWidth}.,${bandHeight}.);
 vec2 uv;float band;
 if(edge.y<edge.x && edge.y<edge.z){
  uv=q.zx;band=2.+step(.5,q.y);
 }else if(edge.x<edge.z){
  uv=q.zy;band=step(.5,q.x);
 }else{
  uv=q.xy;band=4.;
 }
 vec2 size=band<4.?wide:wide.yy;
 vec2 offset=vec2(band<4.?0.:step(.5,q.z)*wide.y,band*wide.y);
 vec4 t=texture2D(returnSheet,(offset+clamp(uv*size,vec2(.5),size-.5))/(wide*vec2(1.,5.)));
 return vec4(t.rgb*t.rgb*1.5,t.a);
}
// A soft silhouette of each moving body on the receiving wall or floor.
// Coordinates and dimensions are in metres. The endpoints stay in world
// space if the visitor pauses and turns the camera without walking.
float passingShade(vec3 p,vec3 source){
 vec3 d=source-p;float l2=dot(d.xz,d.xz);
 float value=0.;
 for(int i=0;i<4;i++){
  vec4 a=passing[i];
  if(a.w<=0.)continue;
  vec2 toward=a.xy-p.xz;
  float t=clamp(dot(d.xz,toward)/max(l2,.002),0.,1.);
  float y=p.y+d.y*t-3.10;
  float width=mix(a.z,.117,smoothstep(1.32,1.59,y));
  float feather=.048+.21*t;
  float dist=length(d.xz*t-toward);
  float silhouette=(1.-smoothstep(width*.47,width+feather,dist))*(1.-smoothstep(a.w-.11,a.w+feather,y));
  value=max(value,silhouette*(.87-.31*t));
 }
 return value;
}
`;

const response=`
// Keep the deep walnut at ankle level and the white plaster above it
// distinct. The runner scatters light. Waxed boards catch the five pairs
// of lamps in long, broken streaks that follow the angle of the eye.
{
 vec3 spot=vPassPos;
 vec4 ret=deferredPaint(spot);
 float heat=uCue.z;
 vec3 sourcePos=uSconces[0];
 float near2=1.e4;
 vec3 eyeRay=normalize(cameraPosition-spot);
 vec3 normalR=normalize(vPassNrm);
 vec3 mirrorRay=reflect(-eyeRay,normalR);
 float shine=0.;
 for(int i=0;i<5;i++){
  vec3 lightPos=uSconces[i],v=lightPos-spot;
  float d2=dot(v,v);
  if(d2<near2){near2=d2;sourcePos=lightPos;}
  if(heat>.002&&abs(normalR.y)>.58&&uIsFloor>.5){
   vec3 hv=mirrorRay-normalize(v);
   float r2=dot(hv.xz,hv.xz)*24.+hv.y*hv.y*5.8;
   shine+=1./((1.+r2)*(1.+r2)*(1.+.095*d2));
  }
 }
 vec3 warmReturn=mix(vec3(1.,.635,.34),vec3(1.,.81,.55),uCue.x);
 vec3 bounce=ret.rgb*warmReturn*diffuseColor.rgb;
 float dim=1.-.83*a14Film;
 float shade=passingShade(spot,sourcePos);
 float foot=smoothstep(.013,.22,spot.y-3.10);
 float wc=min(abs(spot.x-9.41),abs(spot.x-12.08));
 float edging=1.-smoothstep(.015,.13,wc);
 float seam=(1.-foot)*edging;
 float inter=1.-smoothstep(.45,2.3,near2);
 float cornice=1.-smoothstep(.0,.23,abs(spot.y-5.93));
 float closeWood=1.-smoothstep(.005,.095,abs(spot.y-4.04));
 float contact=1.-min(.72,.52*seam+.28*edging*cornice+.25*edging*closeWood);
 float wallLambert=max(0.,dot(normalR,normalize(sourcePos-spot)));
 float directional=inter*(.54+.46*wallLambert);
 // Reduce the broad fill on the vertical faces. Bounce then restores
 // only places where neighbouring surfaces really return the light.
 float gain=mix(.89,.48+.52*directional+.115*uIsWood+.15*uIsFloor,heat);
 vec3 radiance=outgoingLight*gain*(1.-shade*mix(.32,.77,heat));
 radiance+=bounce*heat*dim*(.43+.20*uIsFloor)*(1.-.24*shade);
 radiance*=contact*mix(.49,1.,ret.a);
 #ifdef WAXED_FLOOR
  float fibre=clamp(.5+2.8*(diffuseColor.r-diffuseColor.g),0.,1.);
  float fresnel=pow(1.-clamp(dot(eyeRay,normalR),0.,1.),2.);
  radiance+=warmReturn*heat*heat*shine*(.13+.30*fresnel)*fibre*dim*(1.-shade);
 #endif
 outgoingLight=max(vec3(0.),radiance);
}
`;

export function lightPassage(root:Group){
 const src=atob(transfer),raw=new Uint8Array(src.length);
 for(let i=0;i<src.length;i++)raw[i]=src.charCodeAt(i);
 const map=new DataTexture(raw,wallWidth,bandHeight*5,RGBAFormat,UnsignedByteType);
 map.name='first_tier_three_bounce';map.minFilter=map.magFilter=LinearFilter;
 map.generateMipmaps=false;map.needsUpdate=true;
 const figures=[new Vector4(0,0,0,0),new Vector4(0,0,0,0),new Vector4(0,0,0,0),new Vector4(0,0,0,0)];
 const sheet={value:map},passing={value:figures};
 const affected=new Set<MeshStandardMaterial>();
 const release:Array<()=>void>=[];
 root.traverse(o=>{
  if(!(o instanceof Mesh))return;
  for(const mat of Array.isArray(o.material)?o.material:[o.material]){
   if(!(mat instanceof MeshStandardMaterial)||affected.has(mat)||!/^mat_passage_(plaster|wood|floor|runner)$/.test(mat.name))continue;
   affected.add(mat);
   const base=mat.onBeforeCompile,key=mat.customProgramCacheKey;
   const floor=mat.name==='mat_passage_floor';
   const compile:typeof base=function(shader,renderer){
    base.call(mat,shader,renderer);
    if(!shader.uniforms.uSconces||!shader.uniforms.uSootStrip)return;
    shader.uniforms.returnSheet=sheet;shader.uniforms.passing=passing;
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',
     '#include <common>\n'+(floor?'#define WAXED_FLOOR\n':'')+uniformsGL)
     .replace('#include <opaque_fragment>',response+'\n#include <opaque_fragment>')
   };
   // This layer follows the soot and the rag. It must restore their
   // existing hooks on a change of quality or when the passage closes.
   const newKey=()=>key.call(mat)+'-first-tier-three-'+Number(floor);
   mat.onBeforeCompile=compile;mat.customProgramCacheKey=newKey;mat.needsUpdate=true;
   release.push(()=>{
    if(mat.onBeforeCompile===compile)mat.onBeforeCompile=base;
    if(mat.customProgramCacheKey===newKey)mat.customProgramCacheKey=key;
    mat.needsUpdate=true
   })
  }
 });
 return {
  bytes:raw.length,
  count:affected.size,
  apply(actors?:readonly Vector4[]){
   for(let i=0;i<figures.length;i++){
    const v=actors?.[i];
    if(v)figures[i].copy(v);
    else figures[i].set(0,0,0,0)
   }
  },
  dispose(){for(const off of release.splice(0))off();affected.clear();map.dispose()}
 }
}
