import * as T from 'three';
import {variation} from '../street/kit';
import {clamp} from './math';
import {cz,rx,rz} from './domeMotion';

type Put=(p:T.Vector3,tone:number,profile?:number,recess?:T.Vector3,normal?:T.Vector3)=>number;
type Side={f:T.Vector3;b:T.Vector3;normal:T.Vector3;rim:number};
type Slice={p:T.Vector3;recess:T.Vector3;height:number};
const between=(a:Side,b:Side,u:number):Side=>({
 f:a.f.clone().lerp(b.f,u),b:a.b.clone().lerp(b.b,u),
 normal:a.normal.clone().lerp(b.normal,u),rim:a.rim+(b.rim-a.rim)*u
});

/** Subdivide only the free borders, keeping the original diagonal. An
 * inward fan removes thin flakes without moving any support corner or
 * pushing geometry through the other side of the old painted ceiling. */
export function brokenCell(front:number[],back:number[],put:Put,high:boolean,key:number,
  p:T.Vector3[],q:T.Vector3[],paint:number,ash:number,tone:number,
  left:boolean,outer:boolean,right:boolean,tipLoss=0){
 // Use the same area-weighted corner normals as the whole fresco.
 // Otherwise adding a fan would light up the old diagonal in flight.
 const n1=p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0]));
 const n2=p[2].clone().sub(p[0]).cross(p[3].clone().sub(p[0]));
 const diagonal=n1.clone().add(n2).normalize();
 const normals=[diagonal,n1.normalize(),diagonal,n2.normalize()];
 const corners=p.map((f,i)=>({f,b:q[i],normal:normals[i],rim:outer&&(i===1||i===2)?0:1}));
 const tip=corners[left?1:2];
 const pair=(s:Side)=>[put(s.f,paint,s.rim,undefined,s.normal),put(s.b,ash)];
 const fan=(a:number[],b:number[],c:number[])=>{
  front.push(a[0],b[0],c[0]);back.push(a[1],c[1],b[1])
 };
 const cut=(a:Side,b:Side,hub:Side,id:number,spine:number[])=>{
  const length=a.f.distanceTo(b.f);
  // The opposite course falls behind the proscenium and smoke. Keep
  // one bite there and reserve smaller chips for the near galleries.
  const near=clamp((Math.max(a.f.z,b.f.z)-cz-5.02)/2.55);
  const n=2+Math.round(near*clamp(length/(high?.076:.129)-2,1,high?12:9));
  const width=b.f.clone().sub(a.f).cross(hub.f.clone().sub(a.f)).length()/length;
  const scar=.24+.52*variation(id+892);
  let prev:number[]=[],wall:number[]=[];
  for(let j=0;j<=n;j++){
   const seed=id+j*83.19,r=(k:number)=>variation(seed+k);
   const end=j===0||j===n,u=end?j/n:(j+.54*(r(1)-.5))/n;
   const s=between(a,b,u);
   // A wider bite, then small adjacent losses down to the scratch coat.
   const bite=Math.max(0,1-Math.abs(u-scar)*length/.169);
   const loss=.01+.016*r(7)+.075*r(6)**3+bite*(.037+.098*r(5));
   const t=end?0:Math.min(.46,loss/Math.max(width,.49*s.f.distanceTo(hub.f),.01));
   // Both cuts share a spine at the free point. Give their overlapping
   // endpoint exactly the same bevel on every layer, including the back.
   const along=a===tip?u*length:b===tip?(1-u)*length:Infinity;
   const biteDepth=Math.max(0,tipLoss-.485*along);
   const tipWeight=biteDepth/Math.max(.01,s.f.distanceTo(hub.f));
   const sample=(height:number,chip:number):Slice=>{
    const p=s.f.clone().lerp(s.b,height),inward=hub.f.clone().lerp(hub.b,height);
    const bevel=tipWeight*((end?.978:.78+.30*r(13))+.061*Math.sin(height*6.28));
    return {p,recess:inward.sub(p).multiplyScalar(Math.min(.69,Math.max(t*chip,bevel))),height}
   };
   const first=sample(0,.62+.53*r(10)),last=sample(1,.62+.46*r(3));
   const layers=near<.41?[first,last]:[
    first,sample(end?.18:.128+.109*r(2),1.11+.28*r(4)),
    sample(end?.71:.60+.20*r(12),.40+.51*r(8)),last
   ];
   const next=[put(first.p,paint,s.rim,first.recess,s.normal),put(last.p,ash,1,last.recess)];
   const edge=layers.map(({p,recess,height})=>put(p,tone*(.47+.55*r(43)),height,recess));
   if(j){
    fan(spine,prev,next);
    for(let k=1;k<edge.length;k++)back.push(wall[k],edge[k],edge[k-1],wall[k],edge[k-1],wall[k-1])
   }
   prev=next;wall=edge
  }
 };
 const [a,b,c,d]=corners;
 if(left&&outer){
  const centre=between(between(a,b,.5),c,1/3),axis=pair(centre);
  cut(a,b,centre,key+31,axis);cut(b,c,centre,key+47,axis);
  fan(axis,pair(c),pair(a))
 }else if(left)cut(a,b,c,key+31,pair(c));
 else if(outer)cut(b,c,a,key+47,pair(a));
 else fan(pair(a),pair(b),pair(c));
 if(right)cut(c,d,a,key+73,pair(a));else fan(pair(a),pair(c),pair(d))
}

// Coordinates belong to the painted sheet, not to the camera or the
// rotating body. The back uses the same coordinates with a depth skew.
const veins=`
varying vec4 vDome;
float limeGrain(vec2 p){
 vec3 h=fract(vec3(p.xyx)*vec3(.1031,.1073,.0927));
 h+=dot(h,h.yzx+33.33);
 return fract((h.x+h.y)*h.z);
}
float lime(vec2 p,float scale,float pixel){
 p*=scale;
 vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
 float a=mix(limeGrain(i),limeGrain(i+vec2(1,0)),u.x);
 float b=mix(limeGrain(i+vec2(0,1)),limeGrain(i+1.),u.x);
 return mix(mix(a,b,u.y),.5,smoothstep(.55,1.7,pixel*scale));
}
`;
const paintLoss=`
 vec2 p=vDome.xy;
 float pixel=length(fwidth(p));
 // Keep the large-scale original pattern when the flakes fall below a pixel.
 float detail=vDome.z*(1.-smoothstep(3.7,7.8,length(vViewPosition)));
 float height=0.;
 if(detail>0.){
 float flue=lime(p+2.23,1.86,pixel);
 float scab=lime(p+flue*.12,5.36,pixel);
 float chip=lime(p,18.7,pixel);
 float grit=lime(p,57.6,pixel);
 float scale=.42*scab+.33*chip+.25*grit;
 float soot=smoothstep(.44,.81,flue+.51*(scale-.5));
 float torn=scale+.28*max(0.,1.-vDome.w*4.5);
 float ground=smoothstep(.65,.728,torn)*(1.-.65*soot);
 float wash=smoothstep(.43,.70,scale+.10*flue);
 float seam=abs(scab-.49+.125*(chip-.5)+.056*(grit-.5));
 float split=(1.-smoothstep(.009,.039+pixel,seam))*smoothstep(.42,.68,chip);
 split*=1.-smoothstep(.012,.048,pixel);
 vec3 pigment=sqrt(max(diffuseColor.rgb,vec3(0.)))*vec3(.96,.88,.79);
 vec3 colour=pigment*(.56+.43*wash)+vec3(.122,.104,.086)*wash;
 float gilt=smoothstep(.023,.10,diffuseColor.r);
 colour=mix(colour,diffuseColor.rgb*(1.20+.57*wash),gilt);
 #if defined(USE_MAP) && defined(USE_COLOR)
 // The underlying ochre and lapis are already in the original map.
 // A few patches of the pale painted rings survive under broken soot.
 vec3 ink=clamp(diffuseColor.rgb/max(diffuse*vColor.rgb,vec3(.0001)),0.,1.);
 float line=smoothstep(.26,.61,ink.r)*smoothstep(.12,.38,ink.g);
 colour+=line*vec3(.231,.169,.074)*(.52+.69*scab)*(1.-.62*gilt);
 colour+=ink.b*vec3(.033,.081,.127)*(1.-line);
 #endif
 colour=mix(colour,vec3(.28,.206,.157)*(.70+.63*grit),ground*(1.-.48*gilt));
 colour*=mix(1.,.26,soot)*(1.-.83*split);
 diffuseColor.rgb=mix(diffuseColor.rgb,colour,detail);
 height=detail*(.0052*chip+.0023*grit-.003*ground-.0034*split);
 }
`;
const coreLoss=`
 float h=vDome.w;
 vec2 p=vDome.xy+vec2(.056,.119)*h;
 float pixel=length(fwidth(p));
 float height=0.;
 if(vDome.z>0.){
 float clinker=lime(p,5.4,pixel);
 float chip=lime(p,19.8,pixel);
 float grit=lime(p,63.,pixel);
 float depth=h+.21*(chip-.5)+.14*(grit-.5);
 float chalk=1.-smoothstep(.12,.24,depth);
 float key=smoothstep(.53,.82,depth);
 float pocket=smoothstep(.39,.58,.55*clinker+.24*chip+.21*grit);
 vec3 colour=mix(vec3(.77,.71,.62),vec3(1.26,1.16,.97),chalk);
 colour=mix(colour,vec3(.28,.187,.123),key);
 colour*=mix(.35,1.,pocket)*(.42+.95*grit);
 diffuseColor.rgb*=mix(vec3(1.),colour,vDome.z);
 height=vDome.z*(.0068*chip+.0044*grit-.005*key-.003*chalk);
 }
`;
const relief=`
 vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
 vec3 r1=cross(dy,normal),r2=cross(normal,dx);
 float det=dot(dx,r1);
 vec3 grad=dFdx(height)*r1+dFdy(height)*r2;
 normal=normalize(normal-sign(det)*grad/max(.0000001,abs(det)));
`;

/** Feed the material into the normal lighting pass. No emission, new
 * textures, extra light or changes to the original fresco material. */
export function plasterFinish(material:T.MeshStandardMaterial,paint:boolean,time:T.IUniform<number>){
 material.customProgramCacheKey=()=>paint?'plafond-pigment':'plafond-key';
 material.onBeforeCompile=shader=>{
  shader.uniforms.domeTime=time;
  shader.vertexShader=`attribute vec2 domeKey;
   uniform float domeTime;
   varying vec4 vDome;
  `+shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
   vDome=vec4((uv-.5)*vec2(${rx/.48},${rz/.48}),
      smoothstep(.017,.294,domeTime-8.*domeKey.x),domeKey.y);`);
  shader.fragmentShader=veins+shader.fragmentShader
   .replace('#include <color_fragment>','#include <color_fragment>\n'+(paint?paintLoss:coreLoss))
   .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+relief);
  if(!paint)shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
   'outgoingLight=(totalDiffuse+totalSpecular*(1.-.76*vDome.z))*(1.-.21*vDome.z);\n#include <opaque_fragment>')
 }
}
