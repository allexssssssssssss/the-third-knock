import {SITE,type Quality} from '../contracts';

const cut=/* glsl */`
 varying vec3 jambPoint;
 uniform sampler2D jambGrain;
 // a,b are the two directions of the local chart (metres). Limit the
 // slope of tiny scores independently from the rolled profile.
 vec3 jambFacet(vec3 n,vec2 coord,vec2 tilt,float h){
  vec3 dx=-dFdx(vViewPosition),dy=-dFdy(vViewPosition);
  vec3 a=cross(dy,n),b=cross(n,dx);
  vec2 s=dFdx(coord),t=dFdy(coord);
  vec3 u=a*s.x+b*t.x,v=a*s.y+b*t.y;
  vec2 scale=tilt*inversesqrt(max(vec2(dot(u,u),dot(v,v)),vec2(1.e-24)));
  vec3 g=dFdx(h)*a+dFdy(h)*b;
  return normalize(n+u*scale.x+v*scale.y-g/max(abs(dot(dx,a)),6.1*length(g)+1.e-18));
 }
 float reliefBand(float r,float w,float aa){
  return 1.-smoothstep(w-aa,w+aa,r);
 }
`;

const stone=/* glsl */`
 // Unroll around the corner. No joints or drawn accents at the height
 // of the independent chalk mesh. Crevices follow the actual interfaces.
 float u=uv.x;
 float toBrass=min(abs(u-.13),abs(u-.31));
 float toTrack=abs(u+.25);
 float recess=max(1.-smoothstep(.0,.043,toBrass),1.-smoothstep(0.,.062,toTrack));
 float toe=1.-smoothstep(-.04,.28,p.y+.061*(cloud-.5));
 float grain=tool.r-.5;
 float voids=tool.b*(.59+.87*cloud);
 float bevel=1.-smoothstep(.0,.009+.011*voids,abs(u));
 float bedding=wash.g*(.31+.46*cloud)+.47*tool.g;
 float patina=clamp(.17+.37*recess+.32*toe+.18*bedding-.18*grain,0.,.81);
 vec3 lime=diffuse*mix(vec3(.94,.927,.95),vec3(.44,.338,.24),patina);
 lime*=.56+.21*grain+.23*(cloud-.5)-.095*tool.g-.27*voids;
 lime*=1.-.41*recess-.33*toe;
 pigment=mix(lime,old,.065);
 tilt.x=-sign(u)*.7*bevel;
 height=.00086*grain-.0013*voids-.00049*tool.g-.00062*wash.g;
 rough=.75+.095*voids;
`;

const gilt=/* glsl */`
 // The old leaf survives in grooves. A rolled margin catches the lamp
 // through the normal, without an emissive stripe. The rectangular foot
 // of the adjacent column gets the same metal but a broader bevel.
 bool foot=p.z>.585;
 float u=uv.x;
 float border=foot?.338:.09;
 float inset=border-abs(u);
 float rim=1.-smoothstep(.0,.009,abs(inset));
 float shoulder=inset-(foot?.023:.018);
 float groove=1.-smoothstep(.0012,.0057+aa,abs(shoulder));
 float raised=1.-smoothstep(.0008,.009,abs(shoulder-.009));
 float toe=1.-smoothstep(-.12,.28,p.y+.078*(cloud-.5));
 float stain=clamp((.59-cloud)*1.12+.48*tool.b+.19*wash.g+.47*groove+.42*toe,0.,1.);
 float burnish=clamp(.1+.65*rim+.44*raised+.4*tool.a-.25*stain,0.,1.);
 vec3 leaf=mix(vec3(.86,.95,1.54),vec3(.31,.255,.24),stain);
 pigment=diffuse*leaf*(.84+.42*burnish+.28*(tool.r-.5)-.16*tool.g-.43*groove);
 pigment*=1.-.48*toe;
 float roll=.58*rim+.34*raised-.12*groove;
 tilt.x=sign(u)*(roll*sign(inset)+.08*(u*u/(border*border)));
 height=-.00052*tool.g-.00024*tool.b+.00019*tool.a+.00018*tool.r;
 metal=clamp(.76+.08*burnish-.25*stain,.44,.87);
 rough=clamp(.49+.2*stain-.145*burnish+.082*(wash.r-.5),.32,.79);
`;

const velvet=/* glsl */`
 // Keep the existing damask and its burn mask. The lower pile darkens
 // where pressed against the plinth and changes sheen with viewing angle.
 float pressure=(1.-smoothstep(.0,.14,max(0.,p.y-.58)))*
   (1.-smoothstep(.11,.20,abs(p.z-.97)));
 float nap=clamp(.16+.48*cloud+.31*tool.r+.13*wash.g,0.,1.);
 float sheen=1.-clamp(dot(nonPerturbedNormal,normalize(vViewPosition)),0.,1.);
 pigment=old*vec3(.94,.8,1.03)*(.55+.67*nap+.24*tool.a+.19*(tool.r-.5));
 pigment+=vec3(.042,.003,.0068)*sheen*sheen*nap;
 pigment*=1.-.27*pressure;
 tilt.x=.045*(cloud-.5);
 height=.00029*tool.r+.00012*tool.a-.00013*tool.g;
 rough=.91-.18*nap;
`;
const iron=/* glsl */`
 // Local position follows both the moving hem and the canted channel.
 // Crosshead bosses end well above the true bearing edge.
 float u=uv.x;
 float toEdge=beam?min(abs(p.y-.24),abs(p.y-.06)):abs(u);
 float rim=1.-smoothstep(.0,beam?.005:.009,toEdge);
 float slot=beam?1.-smoothstep(.001,.012,abs(p.y-.061)):
    1.-smoothstep(.004,.012,abs(u-.038));
 float contact=beam?smoothstep(5.98,6.27,p.x):1.-smoothstep(.018,.078,abs(u+.026));
 float rubbed=clamp(.05+.72*contact+.62*rim+.44*tool.a-.11*tool.g,0.,1.);
 vec2 centre=beam?vec2(6.142,.149):vec2(-.146,.254);
 vec2 close=uv-centre;
 if(beam)close.x-=clamp(floor(close.x/.166+.5),-2.,0.)*.166;
 else close.y-=.812*floor(close.y/.812+.5);
 float r=length(close);
 float cap=reliefBand(r,.0147,aa);
 float shadow=1.-smoothstep(.014,.023,r);
 float lip=1.-smoothstep(.001,.0035+aa,abs(r-.015));
 float oxide=clamp(.27+.83*(.52-cloud)+.48*wash.g+.43*tool.b-.27*rubbed,0.,1.);
 vec3 scale=mix(vec3(1.46,1.66,1.86),vec3(1.2,.72,.48),oxide);
 float oil=.77+.37*tool.r-.16*tool.g-.34*tool.b+.34*tool.a;
 pigment=diffuse*scale*oil*(1.+1.68*rubbed+.58*cap);
 pigment*=1.-.44*slot-.48*lip-.23*(shadow-cap);
 if(beam){
  float heel=1.-smoothstep(.052,.065,p.y);
  pigment*=1.-.42*heel;
  tilt.y=.27*rim*step(.18,p.y)-.23*rim*(1.-heel)*step(p.y,.1);
 }else{
  pigment*=.48+.52*smoothstep(-.012,.12,.07-u);
  tilt.x=-sign(u)*.86*rim+.29*slot*sign(u-.038)-.23*contact;
 }
 tilt+=close*cap*49.;
 height=-.00048*tool.g-.00062*tool.b+.00032*tool.a+.00027*(tool.r-.5);
 metal=clamp(.58+.23*rubbed-.24*oxide,.33,.84);
 rough=clamp(.56+.19*oxide-.21*rubbed-.14*cap,.26,.81);
`;

const recipes={
 stone:{uv:'vec2(p.x-edge+p.z-.45,p.y)',body:stone},
 gilt:{uv:'vec2(p.z>.585?p.z-.98+max(0.,p.x-edge-.322):p.x-edge-.22+p.z-.52,p.y)',body:gilt},
 velvet:{uv:'vec2(p.z+.23*p.x,p.y)',body:velvet},
 iron:{uv:'beam?vec2(p.x,p.y+.17-p.z):vec2(p.x+.11+p.z-.12,p.y)',body:iron}
};
export type Finish=keyof typeof recipes;
export function surface(kind:Finish,q:Quality,hasState:boolean){
 const {uv,body}=recipes[kind];
 // Camera gate is uniform over the draw. No texture reads in normal
 // auditorium views. The local gate excludes the upper framing.
 const fragment=/* glsl */`
 {
  const float edge=${SITE.portalWidth*.5};
  float cameraFall=1.-smoothstep(2.51,3.54,length(cameraPosition-vec3(edge,.82,.39)));
  // The chains, rear cables and opposite upright also use this iron.
  // Limit finishing to the actual volume around the right-hand track.
  if(cameraFall>0.${kind==='iron'?' && abs(jambSeat.z)<.175 && abs(jambSeat.x)<1.9 && jambSeat.y<2.8':''}){
   vec3 p=jambPoint;
   bool beam=p.x>1.;
   ${kind==='iron'?`
   // The front of the narrow hem is flush with the guide's front skin.
   // Where both cover this pixel they need the same surface coordinates,
   // even when the offset guide is canted. Do not bias fragment depth.
   if(beam && p.z>.1999 && abs(jambSeat.z-.12)<.0001 && abs(jambSeat.x)<.11){
    p=jambSeat;beam=false;
   }`:''}
   float blend=cameraFall*(1.-smoothstep(2.44,3.52,length(vViewPosition)));
   ${kind==='iron'?'':'blend*=smoothstep(edge-.1,edge-.005,p.x)*(1.-smoothstep(1.62,2.44,p.y));'}
   ${hasState?'blend*=1.-smoothstep(.41,.78,benchState.y);':''}
   vec2 uv=${uv};
   vec4 tool=texture2D(jambGrain,uv*vec2(2.47,2.29)+vec2(.107,.21));
   vec4 wash=texture2D(jambGrain,uv*vec2(1.31,.636)+vec2(.59,.2));
   float cloud=wash.r;
   ${q==='high'?`vec4 fine=texture2D(jambGrain,vec2(uv.x+.27*uv.y,uv.y-.18*uv.x)*4.45);
     tool.b=max(tool.b,fine.b*.57);
     tool.r=mix(tool.r,fine.r,.24);`:''}
   float aa=clamp(.57*max(fwidth(uv.x),fwidth(uv.y)),.00046,.005);
   vec3 old=diffuseColor.rgb,pigment=old;
   vec2 tilt=vec2(0.);
   float height=0.,rough=roughnessFactor,metal=metalnessFactor;
   ${body}
   diffuseColor.rgb=mix(old,max(pigment,vec3(0.)),blend);
   roughnessFactor=mix(roughnessFactor,rough,blend);
   metalnessFactor=mix(metalnessFactor,metal,blend);
   normal=normalize(mix(normal,jambFacet(nonPerturbedNormal,uv,tilt,height),blend));
  }
 }
 `;
 return {cut,fragment}
}
