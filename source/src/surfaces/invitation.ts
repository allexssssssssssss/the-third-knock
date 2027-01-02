import * as T from 'three';
import {bindScan,reliefGLSL} from './scans';

// The skin belongs to the young joiner. Graphite caught in the thumb
// folds follows the grip rather than sticking to a screen-space noise pass.
export function invitationFinish(group:T.Group){
 const aftermath={value:0};
 group.traverse(object=>{
  if(!(object instanceof T.Mesh)||object.name==='nails')return;
  const paper=object.name==='invitation',cloth=object.name==='sleeve';
  const mat:T.MeshStandardMaterial=Array.isArray(object.material)?object.material[0]:object.material;
  const fabric=bindScan(mat,paper||cloth?'linen':'pores');
  mat.customProgramCacheKey=()=>object.name+'-vellum-c80';
  mat.onBeforeCompile=s=>{
   s.uniforms.fibreSource=fabric;
   s.uniforms.charredTicket=aftermath;
   s.vertexShader='varying vec3 vFinger;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vFinger=position;');
   s.fragmentShader=`varying vec3 vFinger; uniform sampler2D fibreSource; uniform float charredTicket;
   ${reliefGLSL}
   `+s.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    vec2 registerC=vFinger.xy+vFinger.z*vec2(.36,-.71);
    vec3 palm=texture2D(fibreSource,registerC*${cloth?'9.88':paper?'6.95':'12.8'}).rgb;
    float heightC=fibreY(palm);
    float abrasion=smoothstep(.17,.46,heightC);
    ${paper?`
     // Pinch shadow under the thumb and the pressure on the fold.
     vec2 thumb=(vFinger.xy-vec2(.075,-.020))*vec2(34.,77.);
     float contactC=exp(-dot(thumb,thumb));
     float bendC=exp(-abs(vFinger.x-.010)*871.);
     float glintC=exp(-abs(vFinger.x-.0091)*1134.);
     diffuseColor.rgb*=vec3(.843,.898,.935)*(.79+.38*heightC)*(1.-.47*contactC-.20*bendC+.09*glintC);
    `:cloth?`
     diffuseColor.rgb*=.42+.85*heightC;
    `:`
     vec2 hairline=(vFinger.xy-vec2(.084,-.029))*1000.;
     float basin=exp(-dot(hairline,hairline)*.0076);
     float softened=smoothstep(.008,.026,abs(vFinger.z));
     float curving=hairline.x*.35+hairline.y+.013*hairline.y*hairline.y;
     float creaseC=abs(sin(curving*2.52+.41*sin(hairline.x*.87)+2.6*heightC));
     float dust=basin*(.51+.49*(1.-smoothstep(.04,.45,creaseC)))+.42*(1.-softened);
     float grit=clamp((.29-heightC)*3.,0.,1.);
     vec3 tint=vec3(.985,.916,.927)*(.622+1.69*heightC);
     diffuseColor.rgb*=tint*(1.-.306*dust)*(1.-.33*grit*dust);
     diffuseColor.rgb*=1.-charredTicket*(.1+.48*grit);
    `}
   `).replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    normal=reliefNormal(normal,-vViewPosition,heightC,${paper?'.000044':cloth?'.000177':'.000209'});
   `).replace('#include <opaque_fragment>',`
    float fill=clamp(dot(normal,normalize(vec3(.768,.42,.217))),0.,1.);
    float edgeC=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
    outgoingLight*=mix(.76+.39*fill,1.,${paper?'.68':'.097'});
    outgoingLight+=edgeC*vec3(1.,.442,.226)*(.015+.039*fill)*(1.-charredTicket);
    #include <opaque_fragment>
   `)
  }
 });
 return (loss:number)=>{aftermath.value=loss}
}
