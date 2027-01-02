import * as T from 'three';
import {bindScan,reliefGLSL} from './scans';

// Each articulated vertex carries its own cloth address. The pattern rides
// with the sleeve and does not drift when the upper arm moves.
export function eveningDress(g:T.BufferGeometry){
 const p=g.getAttribute('position'),u=g.getAttribute('uv'),a=new Float32Array(p.count*2);
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),z=p.getZ(i),y=p.getY(i);
  a[i*2]=x*3.72+.44*z+.05*u.getX(i);
  a[i*2+1]=y*3.48+.259*z+.064*u.getY(i);
 }
 g.setAttribute('brocade',new T.BufferAttribute(a,2));
 const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,metalness:.028,roughness:.657});
 const pattern=bindScan(mat,'floss'),fibre=bindScan(mat,'linen');
 mat.customProgramCacheKey=()=> 'evening_dress';
 mat.onBeforeCompile=s=>{
  s.uniforms.pattern=pattern;s.uniforms.fibre=fibre;
  s.vertexShader='varying vec2 ink;attribute vec2 brocade;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nink=brocade;');
  s.fragmentShader='varying vec2 ink;uniform sampler2D pattern,fibre;\n'+reliefGLSL+s.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec3 base=diffuseColor.rgb;
   vec3 rose=texture2D(pattern,ink).rgb;
   float thread=texture2D(fibre,ink*2.07).r;
   float darkSilk=1.-smoothstep(.072,.32,base.g+.39*base.r);
   float badge=smoothstep(.29,.56,base.r)*smoothstep(.12,.25,base.g)*(1.-smoothstep(.085,.18,base.b));
   float wool=clamp((base.b-base.r)*.93+.47*darkSilk,0.,1.);
   float pearl=smoothstep(.38,.81,base.r)*smoothstep(.27,.59,base.g);
   float heightDress=dot(rose,vec3(.36,.57,.07));
   float ornament=smoothstep(.056,.226,rose.r+.31*rose.g)*darkSilk;
   vec3 gold=vec3(.431,.235,.089);
   diffuseColor.rgb*=mix(.71+.44*thread,.58+min(1.1,heightDress*6.4),darkSilk);
   diffuseColor.rgb+=gold*ornament*(.214-.167*wool);
   diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.82,.81,.82),pearl);
  `).replace('#include <normal_fragment_maps>',`
   #include <normal_fragment_maps>
   normal=reliefNormal(normal,-vViewPosition,heightDress*darkSilk*(1.-.76*wool)+thread*.176,.00048);
   float sheen=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.64);
   diffuseColor.rgb+=vec3(.08,.087,.123)*sheen*(.21+darkSilk*.85);
   roughnessFactor=clamp(.711-.44*ornament-.25*badge+.064*thread,.26,.94);
   metalnessFactor=.073+.474*ornament+.31*badge;
  `);
 };
 return mat
}
