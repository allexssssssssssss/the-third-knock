import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, type MeshStandardMaterial } from 'three';
import { inflateSync } from 'fflate';
import { chasing } from './lampChasing';
import { LAMP_X, LAMP_BASE_Y, LAMP_Z, ROOM_HALF_D, WIN_DEPTH, WIN_CX, WIN_W, WIN_TOP_Y, WIN_SILL_Y } from './layout';

// The room has no environment map. Approximate a broad reflection of the real
// light receivers on the metal. Everything uses the room's existing dawn cue.
// Coordinates are in library metres. The brass mesh has an identity transform.
const point=`vec3(${LAMP_X},${LAMP_BASE_Y},${LAMP_Z})`;
// The mesh carries silhouette and the large ridges. Blend in the much finer
// chased lines using one filtered field for all eight leaves. Explicit gradients
// keep the back of the casting continuous across the angle wrap.
const chase=`
bool c72Base=c72Bronze.y>=-.00001 && c72Bronze.y<.29299 && dot(c72Bronze.xz,c72Bronze.xz)<(c72Bronze.y<.289 ? .00860 : .00090);
float c72Leaf=0.;
vec3 c72Etch=vec3(0.);
if(c72Base){
  c72Leaf=smoothstep(.1628,.1692,c72Bronze.y)*(1.-smoothstep(.245,.253,c72Bronze.y));
  if(c72Leaf>0.){
    float radius=length(c72Bronze.xz);
    vec2 meridian=c72Bronze.xz/max(.0001,radius);
    vec2 tangent=vec2(meridian.y,-meridian.x);
    vec2 uv=vec2(atan(meridian.x,meridian.y)*1.273239545+1.125,(c72Bronze.y-.1628)/.090576);
    vec3 dx=dFdx(c72Bronze),dy=dFdy(c72Bronze);
    vec2 grad=vec2(1.273239545/max(.0001,radius),1./.090576);
    vec4 relief=textureGrad(c72Chase,uv,grad*vec2(dot(dx.xz,tangent),dx.y),grad*vec2(dot(dy.xz,tangent),dy.y));
    vec3 n=relief.xyz*2.-1.;
    vec2 crossSection=n.x*meridian+n.z*tangent;
    c72Etch=mat3(viewMatrix)*vec3(crossSection.x,n.y,crossSection.y);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.73,.454,.166)*(.19+1.52*relief.a),c72Leaf);
  }
  roughnessFactor=mix(.41,.47,c72Leaf);
}
`;
const returnLight=`
if (c72Base) {
  vec3 p=c72Bronze;
  vec3 worldN=inverseTransformDirection(normal, viewMatrix);
  vec3 eye=normalize(cameraPosition-p-${point});
  vec3 ray=reflect(-eye,worldN);

  // The foot straddles the left edge of the green writing mat. In the
  // reservoir, the pale open ledger lies nearer the reader than the baize.
  vec2 desk=p.xz+ray.xz*(p.y/max(.04,-ray.y));
  vec2 edge=abs(desk-vec2(.61,.27))-vec2(.82,.43);
  float inside=(1.-smoothstep(-.06,.12,max(edge.x,edge.y)))*smoothstep(.02,.37,-ray.y);
  float mat=smoothstep(-.06,.08,desk.x)*smoothstep(-.1,.02,desk.y);
  vec2 book=abs(desk-vec2(.04,.48))-vec2(.183,.13);
  float paper=1.-smoothstep(-.16,.22,max(book.x,book.y));
  vec3 bounce=mix(vec3(.158,.094,.052),vec3(.087,.10,.067),mat);
  bounce=mix(bounce,vec3(.295,.234,.168),paper);
  bounce*=inside*(1.08-.27*c72Morning);
  // Broad cool casement at dawn, smoky amber outside during the night.
  vec3 world=p+${point};
  vec2 pane=world.xy+ray.xy*((world.z+${ROOM_HALF_D+WIN_DEPTH-.10})/max(.1,-ray.z));
  vec2 margin=abs(pane-vec2(${WIN_CX},${(WIN_TOP_Y+WIN_SILL_Y)/2}))-vec2(${WIN_W/2},${(WIN_TOP_Y-WIN_SILL_Y)/2});
  float windowFace=(1.-smoothstep(-.08,.57,max(margin.x,margin.y)))*smoothstep(.15,.64,-ray.z);
  bounce+=mix(vec3(.31,.15,.066),vec3(.46,.51,.59),c72Morning)*windowFace;
  float edgeLight=1.-clamp(dot(worldN,eye),0.,1.);
  bounce+=vec3(.072,.062,.053)*(.78+.42*c72Morning+edgeLight*edgeLight);
  outgoingLight=outgoingLight*(.77-.20*c72Leaf)+diffuseColor.rgb*bounce;
}
`;

// A single shared material. The burner starts 293 mm above the table.
// Limit the narrow neck separately. The bottom of the wick wheel is at 291 mm.
export function reflectLamp(brass:MeshStandardMaterial,dawn:{value:number}) {
  const data=inflateSync(Uint8Array.from(atob(chasing),c=>c.charCodeAt(0)));
  const field=new DataTexture(data,64,96);
  field.name='lamp_chasing';field.wrapS=RepeatWrapping;
  field.minFilter=LinearMipmapLinearFilter;field.magFilter=LinearFilter;
  field.generateMipmaps=true;field.needsUpdate=true;
  const before=brass.onBeforeCompile, cache=brass.customProgramCacheKey;
  const initial=cache.call(brass);
  const own=Object.prototype.hasOwnProperty.call(brass,'customProgramCacheKey');
  brass.onBeforeCompile=function(shader,renderer){
    before.call(this,shader,renderer);
    shader.uniforms.c72Morning=dawn;
    shader.uniforms.c72Chase={value:field};
    shader.vertexShader='varying vec3 c72Bronze;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>
c72Bronze=position-${point};`);
    shader.fragmentShader='varying vec3 c72Bronze;\nuniform float c72Morning;\nuniform sampler2D c72Chase;\n'+shader.fragmentShader
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+chase)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
if (c72Leaf>0.) normal=normalize(mix(normal,c72Etch,.94*c72Leaf));`)
      .replace('#include <opaque_fragment>',returnLight+'\n#include <opaque_fragment>');
  };
  brass.customProgramCacheKey=function(){return (own?cache.call(this):initial)+'/library/turned-bronze-2'};
  brass.needsUpdate=true;
  const release=()=>{
    brass.removeEventListener('dispose',release);
    field.dispose();
  };
  brass.addEventListener('dispose',release);
  return data.byteLength;
}
