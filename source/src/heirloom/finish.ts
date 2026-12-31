import {MeshStandardMaterial,type DataTexture} from 'three';

type Finish='walnut'|'brass'|'wrap'|'collar';
export interface Wear {
  years:{value:number};
  smoke:{value:number};
  shade:{value:number};
  pads:{value:DataTexture};
}

const fields=`
 varying vec3 hLocal;
 uniform float hYears, hSmoke, hShade;
 uniform sampler2D hPads;
 float hHash(vec2 p){
   vec3 v=fract(p.xyx*vec3(.1031,.1030,.0973));
   v+=dot(v,v.yzx+33.33);
   return fract((v.x+v.y)*v.z);
 }
 float hNoise(vec2 p){
   vec2 i=floor(p),u=fract(p);
   u=u*u*(3.-2.*u);
   return mix(mix(hHash(i),hHash(i+vec2(1.,0.)),u.x),
              mix(hHash(i+vec2(0.,1.)),hHash(i+1.),u.x),u.y);
 }
`;

// The stain is continuous across the back seam. The time uniforms only
// change its strength, never its placement on the wood or the brass.
const setup=`
 vec3 mm=hLocal*1000.;
 vec2 lay=vec2(mm.x+.47*mm.z,mm.y);
 float cloud=hNoise(lay*vec2(.115,.058));
 float stipple=hNoise(lay*vec2(.89,.93));
 float dirt=hSmoke*smoothstep(.16,.88,.69*cloud+.31*stipple+.14);
 float az=atan(mm.x,mm.z+.00001)/6.28318530718;
 float hRelief=0.;
`;
const walnut=`
 float curl=lay.x+.73*sin(mm.y*.071+mm.z*.084)+1.4*cloud;
 float fiber=hNoise(vec2(curl*.84,mm.y*.038));
 float pore=hNoise(vec2(curl*2.35,mm.y*.31));
 float cut=1.-smoothstep(.0,.13+min(.3,fwidth(curl)*.15),abs(fiber-.38));
 float fine=1.-smoothstep(.35,1.8,fwidth(curl));
 float grain=.69+.74*fiber+.37*cloud-.34*cut+fine*.38*(pore-.5);
 float oil=hYears*(.43+.56*cloud);
 diffuseColor.rgb=vec3(.285,.084,.022)*grain*mix(vec3(1.),vec3(.50,.45,.56),oil);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.014,.010,.008),dirt*.93);
 roughnessFactor=.39+.115*cloud-.16*oil+.36*dirt;
 hRelief=.000065*(fiber-cut*.5+fine*pore*.53);
`;
const wrap=`
 float wind=mm.y*.108-az;
 float fold=abs(fract(wind+.5)-.5);
 float join=1.-smoothstep(.012,.065+min(.19,.46*fwidth(wind)),fold);
 float wear=hYears*(.27+.68*cloud);
 float cord=sin(2.4*mm.y-1.28*mm.x)*sin(2.15*mm.y+1.55*mm.x);
 float nap=.84+.26*stipple+.18*cloud-.35*join+.103*cord*(1.-smoothstep(.33,1.5,fwidth(mm.y)));
 diffuseColor.rgb=mix(vec3(.246,.031,.023),vec3(.164,.045,.024),wear)*nap;
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.023,.011,.009),.93*dirt);
 roughnessFactor=.78-.27*wear+.09*join;
 hRelief=.000044*cord+.000088*stipple-.00019*join;
`;
function metal(collar:boolean){
  return `
  vec3 tool=${collar?'hTool':'vec3(0.,.48,0.)'};
  float cut=tool.x,lip=tool.y;
  float pits=hNoise(lay*vec2(.51,1.12));
  float rub=smoothstep(.47,.86,stipple*.38+.62*cloud);
  float exposed=clamp(.17+.71*lip+.32*rub-.65*cut,0.,1.);
  float oxide=hYears*clamp(.35+.48*cloud+.29*pits+.37*cut-.72*exposed,0.,1.);
  float tarnish=smoothstep(.22,.75,.67*cloud+.5*stipple+.16*(pits-.5));
  float black=hSmoke*clamp((.36+.65*tarnish)*(1.-.83*exposed)+.15*oxide,0.,1.);
  float brush=hNoise(vec2(lay.x*.27,mm.y*4.4));
  vec3 brass=mix(vec3(.86,.456,.114),vec3(1.,.72,.31),exposed);
  brass*=.86+.20*pits+.09*brush;
  brass=mix(brass,vec3(.136,.082,.036),oxide*.89);
  brass=mix(brass,vec3(.036,.054,.043),smoothstep(.69,.94,oxide)*.56);
  brass=mix(brass,vec3(.041,.022,.013),black*.87);
  float flute=smoothstep(.14,.93,cut);
  diffuseColor.rgb=mix(brass,vec3(.027,.011,.004),flute);
  roughnessFactor=clamp(.42-.21*exposed+.29*oxide+.33*black+.34*flute+.08*(pits-.5),.19,.94);
  metalnessFactor=clamp(.49+.17*exposed-.38*oxide-.41*black-.55*flute,.04,.79);
  hRelief=.000038*(pits*1.5+stipple)+.000016*brush;
  `;
}

const relief=`
 {
   vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
   vec3 a=cross(dy,normal),b=cross(normal,dx);
   float det=dot(dx,a);
   vec3 perturb=(a*dFdx(hRelief)+b*dFdy(hRelief))*sign(det)/max(1.e-10,abs(det));
   normal=normalize(normal-perturb/(1.+8.*length(perturb)));
 }
`;
const shadow=`
 if(mm.y>125.&&mm.y<509.){
   float occlusion=texture2D(hPads,vec2(az+.5,(mm.y-125.)/384.)).r;
   outgoingLight*=1.-hShade*.86*occlusion;
 }
`;

/** Own program and uniforms. No writes through performer callbacks or
 * shared swatches. The shader receives millimetres in baton space. */
export function finish(kind:Finish,u:Wear,source?:MeshStandardMaterial){
  const m=source?source.clone():new MeshStandardMaterial();
  m.name='heirloom_'+kind;
  m.userData.evidence='invented';
  const band=kind==='collar',metallic=band||kind==='brass';
  const finishCode=metallic?metal(band):kind==='wrap'?wrap:walnut;
  const varying='varying vec3 hLocal;\n';
  const tool=band?'varying vec3 hTool;\n':'';
  m.customProgramCacheKey=()=> 'ttk/heirloom/1/'+kind;
  m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{hYears:u.years,hSmoke:u.smoke,hShade:u.shade,hPads:u.pads});
    shader.vertexShader=varying+tool+(band?'attribute vec3 work;\n':'')+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nhLocal=position;'+(band?'hTool=work;':''));
    const reflected=metallic?`
      // Broad reflection of the illuminated house over the curved face.
      // Scaled by indirect diffuse irradiance, extinguished in the grooves.
      float facing=abs(dot(geometryViewDir,normal));
      float ribbon=exp(-pow(abs((facing-.85)*7.),2.));
      outgoingLight+=reflectedLight.indirectDiffuse*(.8+1.62*ribbon+lip)*(.95-.61*black);
      outgoingLight*=1.-.79*flute;
      outgoingLight*=1.-.61*oxide;
      outgoingLight*=mix(vec3(1.),vec3(.09,.076,.065),black);
    `:'';
    shader.fragmentShader=tool+fields+shader.fragmentShader
      .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\n'+setup+finishCode)
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+relief)
      .replace('#include <opaque_fragment>',reflected+shadow+'\n#include <opaque_fragment>');
  };
  return m;
}
