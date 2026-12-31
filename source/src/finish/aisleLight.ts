import * as T from 'three';
import {portals,sconceInset,seats,coordinates,type Portal} from './survey';

// Mirror the two orchestra routes into one metric frame. U increases
// towards the orchestra, V runs up the steps. Y=0 on the house floor.
const pit=portals.find(p=>p.key==='pit'&&p.x>0)!;
const lensHeight=1.784;
export const pitPane=(p:Portal,side:number)=>new T.Vector2(
 side*(p.w*.5+.33),-.33+sconceInset(p,side));
export const spill={width:2.978,lip:.977,end:-2.17,lift:.0018};

/** Short line segments are the projected centre lines of the two exposed
 * standards at each row end. At the back the leg inclines towards the
 * seat crest. Both this and the front leg live in the terminal joinery
 * (finish/parterre.ts). Their silhouettes fade before those poses change. */
export function footShadows(door:Portal,side:number){
 const lamp=pitPane(door,side),out:T.Vector4[]=[];
 for(const c of seats){
  if(!c.edge||c.x*door.x<=0||c.y!==door.floor)continue;
  const x=Math.sign(door.x)*.5*c.w,co=Math.cos(c.yaw),sn=Math.sin(c.yaw);
  const post=(z:number)=>coordinates(door,c.x+co*x+sn*z,c.z-sn*x+co*z);
  if(Math.abs(post(0).u)>spill.width+.18)continue;
  for(const [foot,head,height] of [[-.126,-.125,.385],[.115,.184,.755]]){
   const a=post(foot),b=post(head),k=lensHeight/(lensHeight-height);
   out.push(new T.Vector4(a.u,a.v,lamp.x+(b.u-lamp.x)*k,lamp.y+(b.v-lamp.y)*k))
  }
 }
 return out
}

const paneA=pitPane(pit,1),paneB=pitPane(pit,-1);
const posts=[...footShadows(pit,1),...footShadows(pit,-1)];
const n=posts.length/2;
const point=`
 varying vec2 aisleMetres;
 uniform float aisleGain;
`;
const local=`
 varying vec2 aisleMetres;
 vec2 aisleXZ(vec3 p){return vec2(${pit.z}-p.z,abs(p.x)-${pit.x});}
`;
// The near corner of each pilaster grazes the field from its own glass.
// Keep the two penumbras independent. Contact at the foot belongs to both.
const lamps=point+`
 float jamb(vec2 p) {
  vec2 d=max(abs(vec2(abs(p.x)-.823,p.y+.013))-vec2(.137,.2445),vec2(0.));
  return mix(.11,1.,smoothstep(.0,.139,length(d)));
 }
 float sconce(vec2 p,float side,float lv){
  vec2 delta=vec2(1.07-side*p.x,p.y-lv);
  float dist=dot(delta,delta);
  float aperture=(-.2075-lv)*delta.x-.153*delta.y;
  float blur=.014+.048*abs(delta.x);
  float cut=smoothstep(-blur,blur,aperture);
  float shadow=mix(1.,.072+.928*cut,smoothstep(.087,.213,delta.x));
  float brass=.59+.41*smoothstep(.0,.22,dist);
  float attenuation=1./(1.+.65*dist);
  return shadow*brass*attenuation*sqrt(attenuation);
 }
 vec2 aisleSources(vec2 p){
  return vec2(sconce(p,1.,${paneA.y}),sconce(p,-1.,${paneB.y}));
 }
 float seam(float d,float aa){
  return (1.-smoothstep(.00093,.0029+aa,d))*min(1.,.007/max(.001,aa));
 }
`;

function reflected(map:boolean){
 return lamps+`
  uniform vec4 seatRays[${posts.length}];
  ${map?'uniform sampler2D pitBoards;':''}
  float postsAcross(vec2 p,int first){
   float shade=0.;
   for(int j=0;j<${n};j++){
    vec4 ray=seatRays[j+first];
    vec2 d=ray.zw-ray.xy;
    float a=clamp(dot(p-ray.xy,d)/dot(d,d),0.,1.);
    vec2 shift=p-ray.xy-a*d;
    float radius=.055+.065*a;
    float edge=1.-smoothstep(.00045,radius*radius,dot(shift,shift));
    shade=max(shade,edge*(1.-.32*a));
   }
   return 1.-.94*shade;
  }
  vec3 onBoards(vec2 p,float orientation){
   vec2 light=aisleSources(p);
   // Project both shadows only in the banks of seats, not over the
   // clear passage. Do not cast a shadow in front of a sole.
   if(p.y<-.70){
    light*=vec2(postsAcross(p,0),postsAcross(p,${n}));
   }
   // The rear source spills along the aisle. The orchestra return
   // cuts the opposite end short and the leaves shield the reveal.
   float reach=abs(p.x)+.24*max(0.,-p.y-.54);
   float through=1.-smoothstep(1.19,p.x>0.?2.39:2.971,reach);
   through*=smoothstep(-2.16,-1.43,p.y)*(1.-smoothstep(.69,.975,p.y));
   through*=1.-smoothstep(-.275,-.036,p.y)*smoothstep(.60,.80,abs(p.x));
   float energy=(light.x+light.y+.048)*through*jamb(p);
   vec2 foot=max(abs(vec2(p.x,p.y+.16))-vec2(.80,.45),vec2(0.));
   energy*=mix(.54,1.,smoothstep(.0,.045,length(foot)));
   // Chair pads shade the boards beyond the stile, and the short
   // upstream landing gets diffuse return from the plaster tunnel.
   energy*=1.-.64*smoothstep(1.067,1.43,-p.y);
   energy+=.22*through*smoothstep(.07,.57,p.y);
   vec2 tex=vec2(.5+orientation*(${pit.x}+p.y)/18.6,.5-(${pit.z}-p.x-10.6)/21.8);
   // Keep the floor's actual map and the same forty subdivisions as
   // interiorFinish. A projection must not fill the dark plank joints.
   float strip=tex.x*120.;
   float line=seam(abs(fract(strip+.5)-.5)*.155,fwidth(strip)*.155);
   float vein=${map?'texture2D(pitBoards,tex*vec2(3.,4.)).r':'0.15'};
   float timber=clamp(.27+4.52*vein,.22,1.33)*(1.-.57*line);
   timber*=.90+.20*fract(floor(strip)*.721+.24);
   return vec3(.33,.121,.035)*timber*energy*aisleGain;
  }
 `
}

const sill=lamps+`
 float fleck(vec2 v){
  vec3 k=fract(v.xyx*vec3(.179,.113,.163));
  k+=dot(k,k.yzx+32.71);
  return fract((k.x+k.y)*k.z);
 }
 float oak(vec2 v){
  vec2 c=floor(v),f=fract(v);f=f*f*(3.-2.*f);
  return mix(mix(fleck(c),fleck(c+vec2(1.,0.)),f.x),mix(fleck(c+vec2(0.,1.)),fleck(c+1.),f.x),f.y);
 }
 vec3 treadBoard(vec3 original,vec2 p,vec3 normal,vec3 eye){
  float run=p.x,depth=p.y+.61;
  float edge=min(.80-abs(run),min(depth,.90-depth));
  float px=max(.0005,fwidth(depth));
  float drift=.0055*sin(3.3*run+5.7*depth)+.0027*sin(run*13.+17.*depth);
  float wave=oak(vec2(run*3.76,depth*19.));
  float t=depth+drift+.014*(wave-.51);
  float grain=.091*sin(t*103.+sin(run*4.23))+.086*(wave-.5);
  grain+=.217*(oak(vec2(run*6.15,t*92.))-.45);
  grain+=.21*(oak(vec2(run*14.73,t*233.))-.5)*(1.-smoothstep(.0025,.009,px));
  float side=abs(fract(depth/.30+.5)-.5)*.30;
  float joint=seam(side,px),board=floor(depth/.30);
  float tone=clamp(.827+grain+.185*fract(.617*board+.52),.48,1.23);
  tone*=1.-.57*joint;
  tone*=.70+.30*smoothstep(0.,.022,edge);
  vec2 lights=aisleSources(p);
  float toe=1.-smoothstep(.002,.10,abs(p.y+.56));
  float worn=.90+.093*toe+.096*exp(-3.2*p.x*p.x);
  // Two soft-edged contact marks where the leaves meet the jamb.
  vec2 hinge=max(abs(vec2(abs(p.x)-.695,p.y-.194))-vec2(.051,.11),vec2(0.));
  worn*=.65+.35*smoothstep(.0,.113,length(hinge));
  float flux=aisleGain*gripLight.z*jamb(p)*(.18+.78*(lights.x+lights.y));
  float top=smoothstep(.1,.98,inverseTransformDirection(normal,viewMatrix).y);
  float polish=1.-clamp(dot(normal,normalize(eye)),0.,1.);
  vec3 wood=vec3(.22,.084,.029)*flux*worn*mix(.37,1.,top);
  vec3 grainLight=(wood+.26*original)*tone;
  grainLight+=vec3(.08,.042,.018)*flux*polish*polish*top*(1.-joint);
  return grainLight;
 }
`;

/** Both meshes belong to Passages. The optional borrowed plank texture
 * stays under the ownership of the theatre, including on disposal. */
export function dressAisle(wash:T.MeshBasicMaterial,trim:T.Mesh,house:T.Group){
 const gain={value:1};
 const floor=house.getObjectByName('auditorium_parterre_floor') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>|undefined;
 const map=floor?.material.map;
 const mat=trim.material as T.MeshStandardMaterial;
 // The Cycles source dump calls Passages with raw instanced geometry.
 // No reliance on that path having a gripStation or material hook.
 if(trim.geometry.hasAttribute('gripStation')){
  const old=mat.onBeforeCompile,key=mat.customProgramCacheKey();
  mat.customProgramCacheKey=()=>key+'/pit-sill/1';
  mat.onBeforeCompile=function(s,r){
   old.call(this,s,r);
   s.uniforms.aisleGain=gain;
   s.vertexShader=local+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\naisleMetres=aisleXZ(position);');
   s.fragmentShader=s.fragmentShader.replace('void main() {',sill+'\nvoid main() {').replace('#include <opaque_fragment>',`
    if(nearSocket< -1.12&&nearSocket> -1.4)outgoingLight=treadBoard(outgoingLight,aisleMetres,normal,vViewPosition);
    #include <opaque_fragment>
   `)
  }
 }
 wash.customProgramCacheKey=()=>'/ttk/aisle/1/'+Number(!!map);
 wash.onBeforeCompile=s=>{
  s.uniforms.aisleGain=gain;s.uniforms.seatRays={value:posts};
  if(map)s.uniforms.pitBoards={value:map};
  s.vertexShader='varying float wing;\n'+local+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   aisleMetres=aisleXZ(position);
   wing=sign(position.x);
  `);
  s.fragmentShader='varying float wing;\n'+reflected(!!map)+s.fragmentShader.replace('#include <opaque_fragment>',`
   if(abs(aisleMetres.x)<3.2)outgoingLight=onBoards(aisleMetres,wing);
   #include <opaque_fragment>
  `)
 };
 return gain
}
