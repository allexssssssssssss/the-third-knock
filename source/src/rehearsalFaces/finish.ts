import type {MeshStandardMaterial} from 'three';
import type {Quality} from '../contracts';

// The same two opaque batches and house lights. Only the two eye patches
// have numbered UVs measured in mm. Keep a single shader for both roles.
export function finish(source:MeshStandardMaterial,q:Quality){
 const m=source.clone();
 const {gaze,pupils}=source.userData;
 const fixation=pupils.clone(),respond={value:0};
 m.userData={...source.userData,fixation,respond};
 m.roughness=.76;
 m.customProgramCacheKey=()=>'rehearsal.portrait.46.'+q;
 m.onBeforeCompile=s=>{
  s.uniforms.fixation={value:fixation};s.uniforms.gaze={value:gaze};
  s.uniforms.respond=respond;
  const vertex='varying vec3 portrait; varying vec2 mark; varying float part;\n';
  s.vertexShader=vertex+'attribute float portraitPart;uniform float respond;\n'+
   s.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    part=portraitPart;mark=uv;portrait=position*1000.;
    if(part==4.)transformed.y+=.0017*respond*(1.-.81*uv.x);
   `);
  s.fragmentShader=vertex+`
    uniform vec3 gaze;
    uniform vec4 fixation;
  `+s.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    float cornea=0.;
    float glint=0.;
    if(mark.x>10.){
      vec2 p=mark-vec2(40.,0.);
      vec2 iris=part<0.?fixation.xy:fixation.zw;
      float f=max(0.,1.-pow(abs(p.x)/15.4,1.77));
      float lower=f*(-3.48+.17*iris.y);
      float upper=lower+f*max(2.4,8.52+.46*iris.y)*(1.-gaze.x);
      float aa=clamp(.46*fwidth(p.y),.4,1.34);
      float dist=length(p-iris);
      float aaX=clamp(.42*fwidth(dist),.56,1.54);
      vec3 colour=mix(vec3(.006,.003,.004),vec3(.118,.058,.022),smoothstep(2.05,3.35,dist));
      colour*=1.-.68*smoothstep(3.82,5.08,dist);
      vec3 eye=mix(colour,vec3(.455,.395,.338),smoothstep(5.59-aaX,5.59+aaX,dist));
      float crease=exp(-abs(p.y-upper-3.1)*.86);
      float rim=1.-smoothstep(.41,1.48+aa,abs(p.y-upper));
      float blink=smoothstep(0.,.21,f*(1.-gaze.x));
      cornea=blink*smoothstep(-aa,aa,min(upper-p.y,p.y-lower));
      glint=cornea*(1.-smoothstep(.42,1.84,length(p-iris-vec2(.91*sign(part),1.16))));
      diffuseColor.rgb*=1.-f*(.36*crease+.2*exp(-abs(p.y-lower)*.83));
      diffuseColor.rgb=mix(diffuseColor.rgb,eye*(.53+.47*smoothstep(.35,3.73,upper-p.y)),cornea);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.027,.011,.01),rim*smoothstep(0.,.52,f)*.92);
    }else if(part>.5&&part<1.5){
      float strand=mark.x*64.+sin(8.*mark.y)+.018*portrait.y;
      float comb=.09*sin(strand)+.09*sin(2.03*strand+.086*portrait.z);
      diffuseColor.rgb*=1.13+comb;
    }else if(part>2.5&&part<3.5){
      diffuseColor.rgb*=.72+.41*smoothstep(.0,.47,mark.y);
    }else if(part>4.5&&part<5.5){
      diffuseColor.rgb*=1.42;
    }
    ${q==='high'?`
     // Keep the pores soft even when the actor crosses a pixel.
     if(part<.5&&mark.x<1.1){
       float cell=portrait.x+.63*portrait.z;
       float noise=sin(cell*1.73+.82*portrait.y)*sin(portrait.y*2.08);
       diffuseColor.rgb*=1.+.042*noise*(1.-smoothstep(.83,2.27,fwidth(cell)));
     }`:''}
  `).replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    vec3 houseDir=normalize(mat3(viewMatrix)*vec3(-.14,.63,1.));
    float edge=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),2.2);
    float light=max(0.,dot(normal,houseDir));
    totalEmissiveRadiance+=diffuseColor.rgb*vec3(.138,.116,.109)
      +vec3(1.,.51,.22)*(.013+.214*edge)*(1.-.85*cornea)*light
      +vec3(1.,.9,.76)*(.42*glint);
    if(part>7.5)totalEmissiveRadiance+=diffuseColor.rgb*vec3(.16,.109,.115);
  `);
 };
 return m
}
