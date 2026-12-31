import * as T from 'three';
import {FPS,type Quality} from '../contracts';
import {seeded} from './math';

// Units are metres and seconds throughout. The same release clock drives
// the moving crests, the small sheets torn off them and their falling drops.
const trajectory=`
 uniform vec4 mouth[ROUTES],motion[ROUTES],impact[ROUTES];
 uniform float phase,live,reach;
 #ifdef FEED_SAMPLES
  uniform float supply[FEED_SAMPLES];
  // Retarded time, relative to the selected tick. All parcels are born
  // at the lip. The final splash still lands after the handle has stopped.
  float released(float age){
   float sampleAt=clamp(age*${FPS.toFixed(1)},0.,float(FEED_SAMPLES-1));
   int k=int(floor(sampleAt));
   return mix(supply[k],supply[min(k+1,FEED_SAMPLES-1)],fract(sampleAt));
  }
 #endif
 const vec3 g=vec3(0.,-9.81,0.);
 vec3 path(int i,float t){return mouth[i].xyz+(motion[i].xyz+.5*g*t)*t;}
 vec3 velocity(int i,float t){return motion[i].xyz+g*t;}
 vec3 sideOf(vec3 v){return normalize(vec3(v.z,0.,-v.x));}
 float wave(float x){
  return .52*sin(67.*x+.53*sin(83.*x))+.33*sin(103.*x)+.15*sin(171.*x+.4);
 }
`;

const column=trajectory+`
 attribute float sheet;
 varying vec3 surface,eyeRay;
 varying vec4 flow;
 varying float feather;
 void main(){
  int i=int(position.z);
  float u=position.x,age=u*motion[i].w;
  float release=phase-age+float(i)*.47;
  vec3 v=velocity(i,age),tangent=normalize(v),right=sideOf(v),up=cross(tangent,right);
  float angle=position.y;
  float spread=smoothstep(.0,.098,u),shred=smoothstep(.06,.83,u);
  float scar=wave(release),pulse=wave(release+.05);
  float r=mouth[i].w*(.78+.22*live);
  #ifdef FEED_SAMPLES
   float emitted=sqrt(released(age));
   r*=emitted;
  #endif
  // The lip and launch tangent stay fixed. Momentum carries the pattern
  // outwards. Perturbation of the axis starts quadratically after release.
  vec3 p=path(i,age);
  p+=r*spread*(.38+shred*1.78)*(right*scar+up*pulse);
  float gain=1.,side=0.;
  if(sheet>0.){
   // Thin, intermittently connected lamellae at the edge, aligned with
   // the view only across their width so they stay legible edge-on.
   side=angle;
   angle=2.4*sheet+.78*scar+2.8*shred+.17*pulse;
   vec3 radial=cos(angle)*right+sin(angle)*up;
   float fold=wave(release+.035*sheet);
   p+=radial*r*(.89+(.45+.44*fold)*spread+shred*(2.3+1.7*fold));
   vec3 view=normalize(cameraPosition-p);
   vec3 across=normalize(cross(tangent,view)+right*.0001);
   p+=across*side*r*(.21+.16*pulse+.054*sheet);
   surface=normalize(view+radial*.62);
   gain=smoothstep(.002,.036,u)*smoothstep(-.46,.44,fold+.39*pulse);
  }else{
   float a=angle+.29*spread*scar;
   vec3 radial=cos(a)*right+sin(a)*up;
   float rib=wave(release+.018*cos(3.*angle));
   float radius=r*(1.+(.38*scar+.42*rib+.21*pulse)*smoothstep(0.,.036,u)+.66*shred);
   p+=radial*radius;
   surface=normalize(radial+tangent*((.18+.55*spread)*rib+.27*scar));
  }
  eyeRay=cameraPosition-p;
  vec4 hit=impact[i];
  float distanceLeft=hit.w<1.5?dot(p-path(i,hit.w*motion[i].w),hit.xyz):1.;
  #ifdef FEED_SAMPLES
   gain*=emitted;
  #endif
  flow=vec4(release,u,side,gain*smoothstep(.0,.066,reach-age));
  feather=distanceLeft;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`;

const water=`
 uniform float live;
 varying vec3 surface,eyeRay;
 varying vec4 flow;
 varying float feather;
 void main(){
  if(feather<0.||(!gl_FrontFacing&&abs(flow.z)<.0001))discard;
  float x=flow.x,u=flow.y;
  vec3 n=normalize(surface),view=normalize(eyeRay);
  // Sub-pixel capillary waves fade with distance. Elongated reflections
  // on their slopes break up the outline well before the column parts.
  float detail=1.-smoothstep(.0008,.0033,fwidth(x));
  float ripples=.46*sin(199.*x+6.*n.y)+.29*sin(323.*x+4.*n.x)+.25*sin(521.*x+7.*n.z);
  float fine=.46*sin(702.*x+16.*n.y+4.*n.x)+.32*sin(472.*x-22.*n.x+3.*ripples)
     +.22*sin(989.*x+27.*n.z+2.*n.x);
  float ridges=.46*sin(59.*x+.63*sin(77.*x))+.3*sin(91.*x+2.*n.x)+.24*ripples;
  ripples+=detail*.63*fine;
  n=normalize(n+vec3(ripples,.84*fine*detail,.68*ridges)*.28);
  float broken=smoothstep(.06,.86,u);
  float intact=1.-smoothstep(.43,1.,broken-.79*ridges+.12*ripples);
  float edge=1.-abs(dot(n,view));
  float fresnel=edge*edge;
  vec3 reflection=reflect(-view,n);
  float horizon=reflection.y+.84*ripples+.37*ridges;
  float sky=smoothstep(-.04,.52,horizon);
  vec3 color=mix(vec3(.016,.033,.048),vec3(.29,.39,.47),sky);
  float crest=smoothstep(.48,.98,ripples+.36*ridges+.24*fresnel);
  float glint=smoothstep(.78,1.,reflection.y*.67+ripples*.35+fresnel*.67);
  float warm=smoothstep(.55,1.,reflection.x*.83+.4*ripples+.27*fresnel);
  color+=vec3(.65,.8,.94)*(crest*1.35+glint+fresnel*.42);
  color+=vec3(.97,.49,.19)*warm*.91;
  float coverage=(.31+.25*fresnel+.42*crest+.155*ridges+.17*ripples)*intact;
  coverage*=1.-smoothstep(.16,1.,abs(flow.z));
  coverage*=1.-.83*broken;
  float alpha=coverage*sqrt(live)*flow.w*(1.-smoothstep(.91,1.,u));
  if(alpha<.004)discard;
  gl_FragColor=vec4(color,min(alpha,.93));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`;
const droplets=trajectory+`
 attribute vec4 parcel;
 uniform float viewport;
 varying vec4 shape;
 varying vec2 radiance;
 void main(){
  int i=int(position.x);
  float kind=position.y,seed=position.z;
  vec4 hit=impact[i];
  vec3 p,v;
  float size,alpha;
  float mist=step(1.5,kind);
  float dt=motion[i].w,age=fract(seed+phase/dt)*dt;
  float gleam=.5+.5*sin(41.*phase+seed*243.+parcel.z*37.);
  float scale=parcel.w*parcel.w;
  if(kind<.5){
   vec3 startV=motion[i].xyz,right=sideOf(startV),up=cross(normalize(startV),right);
   // A small fraction strips off the lip as short-lived spray. Redistribute
   // the same point budget in flight time to resolve the first metre.
   bool fine=parcel.x<.16;
   float span=.18+.19*parcel.z;
   if(fine)age=fract(seed+phase/span)*span;
   float u=age/dt;
   float fraction=max(0.,(parcel.x-.16)/.84);
   float departure=fine?.001+.031*parcel.x:.0015+fraction*fraction*fraction*.58;
   float drift=max(0.,age-departure*dt);
   float angle=parcel.y*6.2831853;
   vec3 radial=right*cos(angle)+up*sin(angle);
   float fast=parcel.z*parcel.z;
   vec3 toss=radial*(fine?.31+1.37*fast:.091+.94*fast);
   // The same gravity acts before and after detachment. Air resistance
   // separates the finer beads from the jet as their flight lengthens.
   vec3 drag=-startV*(.012+.092*fast);
   v=velocity(i,age)+toss+drag*drift;
   p=path(i,age)+radial*mouth[i].w*.85+(toss+.5*drag*drift)*drift;
   alpha=smoothstep(0.,.012,drift)*(1.-smoothstep(.91,1.,u));
   if(hit.w<1.5){
    vec3 surface=path(i,hit.w*dt);
    alpha*=step(0.,dot(p-surface,hit.xyz))*step(u,hit.w+.044);
   }
   alpha*=smoothstep(.0,.048,reach-age)*(.33+.42*scale+.21*gleam);
   #ifdef FEED_SAMPLES
    alpha*=sqrt(released(age));
   #endif
   size=.0024+(.008+.006*u)*scale;
   if(fine){
    alpha*=.69*(1.-smoothstep(.14,1.,age/span));
    size=.0013+.003*scale;
   }
  }else{
   // A small part of the normal momentum rebounds. The rest skims the
   // stone, then drops towards the street. No surface means no splash.
   if(hit.w>1.){
    gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;
   }
   vec3 n=hit.xyz;
   float when=hit.w*dt;
   vec3 incoming=velocity(i,when);
   float speed=max(.0,-dot(incoming,n));
   vec3 skim=incoming+speed*n;
   vec3 a=normalize(cross(n,abs(n.y)<.8?vec3(0.,1.,0.):vec3(1.,0.,0.)));
   vec3 b=cross(n,a);
   float spin=parcel.y*6.2831853;
   vec3 radial=a*cos(spin)+b*sin(spin);
   float life=.18+.43*parcel.x+.16*mist;
   float t=fract(seed+phase/life)*life;
   float release=phase-t-when;
   float pulse=.87+.23*wave(release);
   vec3 kick=skim*(.098+.22*parcel.x)+n*(.14+speed*(.045+.25*scale))
     +radial*(.85+2.48*parcel.z);
   kick*=pulse*(1.-.38*mist);
   vec3 gravity=g*(1.-.91*mist);
   v=kick+gravity*t;
   vec3 offset=n*.022+radial*.045+(kick+.5*t*gravity)*t;
   p=path(i,when)+offset;
   alpha=(1.-smoothstep(.16,1.,t/life))*step(.0,dot(offset,n));
   size=mix(.004+.019*scale,.066+(.29+.38*parcel.w)*(t/life),mist);
   #ifdef FEED_SAMPLES
    alpha*=sqrt(released(when+t));
   #endif
   alpha*=smoothstep(.0,.16,reach-when)*mix(.43+.38*gleam,.052+.03*scale,mist);
  }
  if(alpha<.001){
   gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;
  }
  vec4 eye=modelViewMatrix*vec4(p,1.);
  vec3 viewV=mat3(modelViewMatrix)*v;
  vec2 projected=viewV.xy-eye.xy*(viewV.z/min(-.01,eye.z));
  vec2 direction=normalize(vec2(projected.x,-projected.y)+vec2(.0001,0.));
  float pixels=.5*viewport*projectionMatrix[1][1]/max(.05,-eye.z);
  float minor=max(1.12,pixels*size);
  float major=minor+pixels*length(projected)*(.0012+.0014*scale)*(1.-mist);
  shape=vec4(direction,clamp(major/minor,1.,5.),mist);
  radiance=vec2(gleam,alpha*sqrt(live));
  gl_Position=projectionMatrix*eye;
  gl_PointSize=clamp(major,1.27,52.);
 }`;

const beads=`
 varying vec4 shape;
 varying vec2 radiance;
 void main(){
  vec2 uv=2.*gl_PointCoord-1.;
  vec2 q=vec2(dot(uv,shape.xy),dot(uv,vec2(-shape.y,shape.x))*shape.z);
  float d=dot(q,q);
  if(d>1.)discard;
  float shine=radiance.x*radiance.x;
  float under=smoothstep(-.03,.44,uv.y+.31*q.y);
  float spec=1.-smoothstep(.012,.64,dot(q-vec2(-.13,-.28),q-vec2(-.13,-.28)));
  vec3 color=mix(vec3(.44,.58,.69),vec3(.025,.06,.09),under);
  color+=vec3(.83,.92,1.)*(spec*(.24+1.41*shine)+.18*shine);
  float opacity=1.-smoothstep(.25,1.,d);
  if(shape.w>.5){
   color=vec3(.53,.58,.63);
   opacity=(1.-d)*(1.-d);
  }
  gl_FragColor=vec4(color,radiance.y*opacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`;

function skin(routes:number,high:boolean){
 const steps=high?168:94,around=high?8:6;
 const g=new T.BufferGeometry(),verts:number[]=[],layers:number[]=[],indices:number[]=[];
 for(let i=0;i<routes;i++){
  for(let layer=0;layer<=(high?3:2);layer++){
   const width=layer?2:around;
   for(let j=0;j<=steps;j++){
    const start=layers.length;
    for(let k=0;k<width;k++){
     verts.push(Math.pow(j/steps,1.28),layer?k*2-1:k*Math.PI*2/around,i);layers.push(layer);
     if(j===steps||layer&&k===1)continue;
     const a=start+k,b=start+(k+1)%width;
     indices.push(a,b,a+width,a+width,b,b+width);
    }
   }
  }
 }
 g.setAttribute('position',new T.Float32BufferAttribute(verts,3));
 g.setAttribute('sheet',new T.Float32BufferAttribute(layers,1));
 g.setIndex(indices);
 return g;
}

function parcels(routes:number,high:boolean){
 const g=new T.BufferGeometry(),seeds:number[]=[],params:number[]=[];
 for(let i=0;i<routes;i++){
  for(const [kind,count] of (high?[1750,636,228]:[800,287,108]).entries()){
   const rnd=seeded(92873+i*413+kind*125);
   for(let j=0;j<count;j++){
    seeds.push(i,kind,rnd());
    params.push(rnd(),rnd(),rnd(),rnd());
   }
  }
 }
 g.setAttribute('position',new T.Float32BufferAttribute(seeds,3));
 g.setAttribute('parcel',new T.Float32BufferAttribute(params,4));
 return g;
}

const receivingFace=trajectory+`
 uniform vec4 wet[ROUTES];
 varying vec2 offset;
 varying float release;
 void main(){
  int i=int(position.z);
  vec4 hit=impact[i];
  float age=hit.w*motion[i].w;
  offset=mix(wet[i].xy,wet[i].zw,position.xy)*smoothstep(0.,.24,reach-age);
  vec3 across=abs(hit.z)>.99?vec3(1.,0.,0.):vec3(0.,0.,1.);
  vec3 p=path(i,age)+hit.xyz*.003+across*offset.x;
  p.y+=offset.y;
  release=phase-age;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`;
const wetStone=`
 varying vec2 offset;
 varying float release;
 uniform float live;
 void main(){
  float y=offset.y;
  float x=offset.x+.005*sin(y*9.+3.*sin(14.*offset.x))+.004*cos(13.*y+12.*offset.x);
  float branch=.49*sin(x*67.+.74*sin(x*34.))+.27*sin(x*155.+y)+.24*cos(x*106.+sin(y*2.13));
  float basin=length(vec2(x*1.36,y+.06))+.048*branch+.03*cos(19.*y+14.*x);
  float stain=1.-smoothstep(.26,.61,basin);
  float tail=-1.03+.31*sin(x*28.-.4)+.2*cos(x*56.);
  float thread=smoothstep(.13,.65,branch)*smoothstep(tail-.2,tail+.33,y)
    *(1.-smoothstep(.09,.42,abs(x)))*(1.-smoothstep(-.28,.0,y));
  float sheen=smoothstep(.63,.96,branch+.24*sin(y*21.+15.*release+41.*x));
  float wetness=max(stain,.85*thread);
  if(wetness<.01)discard;
  gl_FragColor=vec4(vec3(.009,.014,.023)+sheen*vec3(.066,.085,.115),live*.63*wetness);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`;

function patches(n:number){
 const g=new T.BufferGeometry(),verts:number[]=[];
 for(let j=0;j<n;j++)verts.push(0,0,j,1,0,j,0,1,j,0,1,j,1,0,j,1,1,j);
 g.setAttribute('position',new T.Float32BufferAttribute(verts,3));
 return g;
}

export function makeWater(routes:{mouth:T.Vector4;motion:T.Vector4}[],hits:T.Vector4[],wet:T.Vector4[],quality:Quality,feed?:Float32Array){
 const high=quality==='high',n=routes.length;
 const uniforms={...(feed?{supply:{value:feed}}:{}),live:{value:0},phase:{value:0},reach:{value:0},viewport:{value:540},impact:{value:hits},wet:{value:wet},
  mouth:{value:routes.map(r=>r.mouth)},motion:{value:routes.map(r=>r.motion)}};
 const options={uniforms,defines:{ROUTES:Math.max(1,n),...(feed?{FEED_SAMPLES:feed.length}:{})},transparent:true,depthWrite:false};
 const liquid=new T.Mesh(skin(n,high),new T.ShaderMaterial({...options,
  side:T.DoubleSide,forceSinglePass:true,vertexShader:column,fragmentShader:water}));
 const drops=new T.Points(parcels(n,high),new T.ShaderMaterial({...options,
  vertexShader:droplets,fragmentShader:beads}));
 const runoff=new T.Mesh(patches(n),new T.ShaderMaterial({...options,
  side:T.DoubleSide,forceSinglePass:true,vertexShader:receivingFace,fragmentShader:wetStone}));
 const viewport=new T.Vector4();
 drops.onBeforeRender=r=>{uniforms.viewport.value=r.getCurrentViewport(viewport).w};
 liquid.frustumCulled=drops.frustumCulled=runoff.frustumCulled=false;
 runoff.renderOrder=7;liquid.renderOrder=8;drops.renderOrder=9;
 return {liquid,drops,runoff,uniforms};
}
