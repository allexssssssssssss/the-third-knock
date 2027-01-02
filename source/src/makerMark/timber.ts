import * as T from 'three';
import {bindScan,reliefGLSL} from '../surfaces/scans';
import {SITE,type Quality} from '../contracts';
import {chisel} from '../finish/chisel';
import {crownTopLocal,RAIL_HALF_CROWN,RAIL_Z_MAX,RAIL_Z_MIN} from '../strike/rail';
import {ease,lerp} from '../director/math';
import type {Kit} from '../joiners/kit';

const [X,Y,Z]=SITE.notch;

// Identical grain coordinates on both the crown and the temporarily flat
// faces of the cut. Depth is measured from the convex crown, not global Y.
const common=`
 ${reliefGLSL}
 uniform sampler2D oakFibre;
 varying vec3 mwP;
 uniform vec3 mwTip,mwGrip,mwCurl;
 float mwHash(vec2 p){
  vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);
 }
 float mwNoise(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(mwHash(i),mwHash(i+vec2(1,0)),f.x),
    mix(mwHash(i+vec2(0,1)),mwHash(i+1.),f.x),f.y);
 }
 float mwShade(vec3 p,vec3 a,vec3 b,float radius){
  vec2 slope=vec2(.49,.39);
  vec2 origin=a.xz+max(a.y-p.y,0.)*slope;
  vec2 end=b.xz+max(b.y-p.y,0.)*slope;
  vec2 d=end-origin;
  float t=clamp(dot(p.xz-origin,d)/(.0000001+dot(d,d)),0.,1.);
  float h=max(mix(a.y,b.y,t)-p.y,0.);
  float r=length(p.xz-origin-t*d);
  float size=radius*(.32+.9*t)+.39*h;
  return (1.-smoothstep(size*.21,size,r))*(1.-smoothstep(.012,.146,h));
 }
`;
const colour=`
 vec3 p=mwP;
 vec2 b=vec2(p.x+.54*p.y,p.z);
 float w=mwNoise(b*vec2(34.,8.));
 float arc=b.x+(.0021+.0043*w)*sin(15.*b.y+1.7*w)+.014*w;
 float layers=mwNoise(vec2(arc*210.,b.y*4.2))*.64+mwNoise(vec2(arc*630.,b.y*6.8))*.36;
 float pore=mwNoise(vec2(arc*1510.,b.y*65.));
 float detail=1.-smoothstep(.29,1.16,fwidth(arc)*1510.);
 float fibre=mix(.5,pore,detail);
 float ribbon=mwNoise(vec2(arc*91.,b.y*3.9));
 float fibreEnd=mwNoise(vec2(arc*984.,b.y*117.));
 float ridges=.4+.52*layers+.34*fibre+.16*ribbon+.095*(fibreEnd-.5)*detail;
 float lines=1.-.24*detail*(1.-smoothstep(.13,.38,pore+.18*layers));
 float hollow=max(0.,.002-.004*p.x*p.x/(.058*.058)-p.y);
 float open=(1.-smoothstep(.058,.059,abs(p.x)))*smoothstep(.00003,.00051,hollow);
 float u=clamp((p.x+.052)/.087,0.,1.);
 float fraction=clamp(hollow/max(.0007,.009*sqrt(4.*u*(1.-u))*(.8+.29*u)),0.,1.);
 float side=smoothstep(-.001,.001,p.z+.357*p.x);
 float pit=smoothstep(.18,.85,fraction);
 float shadow=mwShade(p,mwTip,mwGrip,.011);
 float palm=mwShade(p,mwGrip,mwGrip+vec3(.048,.012,-.02),.051);
 float curl=mwShade(p,mwCurl,mwCurl+vec3(.008,0.,.002),.012);
 // Same radial cut as the piece that carries all three impressions.
 vec2 mwU=vec2(p.z+.0036*sin(16.*p.x+4.*p.z),p.x+.57*p.y)/.59+vec2(.283,.697);
 vec3 stock=texture2D(oakFibre,mwU).rgb;
 float mwYield=fibreY(stock)+.08*ridges;
 diffuseColor.rgb=diffuseColor.rgb*(.86+.23*layers)*(.24+stock*vec3(1.37,2.02,2.56))*lines;
 diffuseColor.rgb*=mix(vec3(1.),vec3(1.38,1.62,1.81),open);
`;
function timber(tip:T.Vector3,grip:T.Vector3,curl:T.Vector3){
 const m=new T.MeshStandardMaterial({color:0xa47553,roughness:.58,side:T.DoubleSide});
 const oak=bindScan(m,'oak');
 m.name='maker_mark.timber';
 m.customProgramCacheKey=()=>m.name;
 m.onBeforeCompile=s=>{
  s.uniforms.oakFibre=oak;
  s.uniforms.mwTip={value:tip};s.uniforms.mwGrip={value:grip};s.uniforms.mwCurl={value:curl};
  s.vertexShader='varying vec3 mwP;\n'+s.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\nmwP=position-vec3('+[X,Y,Z].map(x=>x.toFixed(4)).join(',')+');');
  s.fragmentShader=common+s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+colour)
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
     normal=reliefNormal(normal,-vViewPosition,mwYield,.00054);
    `)
   .replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    roughnessFactor=mix(.56+.22*(fibre-.5)+.14*(layers-.5),.89,open);
   `).replace('#include <opaque_fragment>',`
    float under=mix(1.05,.40,side)*(1.-.935*pit)*(.76+.34*fibreEnd);
    float lip=(1.-smoothstep(.00032,.00185,hollow))*(.46+.33*layers);
    outgoingLight*=mix(1.,under+lip,open);
    outgoingLight*=1.-max(.77*shadow,max(.55*palm,.62*curl));
    #include <opaque_fragment>
   `)
 };
 return m
}

export function handrail(k:Kit,q:Quality){
 const {plank,groove}=chisel(RAIL_Z_MIN,RAIL_Z_MAX,q);
 const tip=new T.Vector3(),grip=new T.Vector3(),curl=new T.Vector3();
 const mat=timber(tip,grip,curl);
 k.mats.set('crown',mat);
 for(const [name,g] of [['mark.rail',plank],['mark.valley',groove]] as const){
  const mesh=new T.Mesh(g,mat);mesh.name=name;mesh.frustumCulled=false;k.root.add(mesh)
 }
 const p=groove.getAttribute('position') as T.BufferAttribute;
 const n=groove.getAttribute('normal') as T.BufferAttribute;
 p.setUsage(T.DynamicDrawUsage);n.setUsage(T.DynamicDrawUsage);
 const cut=p.array.slice(),end=n.array.slice();
 // Use the central edge from chisel itself. In particular its slightly
 // irregular lateral position and tessellation differ between qualities.
 const rows=new Map<number,number>();
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),j=rows.get(x);
  if(j===undefined||p.getY(i)<p.getY(j))rows.set(x,i)
 }
 const lane=[...rows.values()].sort((a,b)=>p.getX(b)-p.getX(a));
 const width=lane.length-1;
 const blank=lane.map(j=>Math.fround(Y+crownTopLocal(p.getX(j)-X)));
 const weight=new Float64Array(width+1),index=new Uint8Array(p.count);
 const id=new Map(lane.map((j,i)=>[p.getX(j),i]));
 for(let i=0;i<p.count;i++)index[i]=id.get(p.getX(i))!;
 let prior=-1;
 function carve(u:number,contact:T.Vector3){
  const t=width*u,at=Math.min(width-1,Math.floor(t)),a=lane[at],b=lane[at+1],f=t-at;
  if(u!==prior){
   prior=u;
   // The cutting front bears on the central edge. A short ramp of
   // unseparated fibres ahead of it supports the emerging curl.
   for(let i=0;i<=width;i++)weight[i]=ease(i-.037*width,i,t)*ease(0,.036,u);
   for(let i=0;i<p.count;i++){
    const j=index[i];
    p.setY(i,lerp(blank[j],cut[3*i+1],weight[j]))
   }
   if(u===1)n.array.set(end);
   else{
    groove.computeVertexNormals();
    for(let i=0;i<p.count;i+=3){
     if(weight[index[i]]+weight[index[i+1]]+weight[index[i+2]]>0)continue;
     for(let j=i;j<i+3;j++){
      const slope=.008*(p.getX(j)-X)/(RAIL_HALF_CROWN**2),r=1/Math.hypot(1,slope);
      n.setXYZ(j,r*slope,r,0)
     }
    }
   }
   p.needsUpdate=n.needsUpdate=true
  }
  contact.set(lerp(p.getX(a),p.getX(b),f),lerp(p.getY(a),p.getY(b),f),lerp(p.getZ(a),p.getZ(b),f))
 }
 return {carve,tip,grip,curl}
}
