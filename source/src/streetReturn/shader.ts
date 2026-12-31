const link=/* glsl */`
 uniform vec4 srBands[10];
 varying vec4 srLight;
 varying vec3 srIncident;
 varying vec2 srPatch;
 varying vec3 srWorld,srFace;
`;
export const vertex=link+/* glsl */`
 uniform float srEnabled;

 // Separate the front and rear streets. Each sees only its own openings.
 float srVisible(vec3 f,vec3 p,float row){
  if(row==1.)return 1.;
  if(row==2.){
   // Back gable and low court. No direct view of the house roof.
   vec3 g=mix(f,p,(-57.45-f.z)/(p.z-f.z));
   return smoothstep(0.,2.,g.y-28.95+.45*min(abs(g.x),14.4))
    *smoothstep(11.2,13.,mix(f.y,p.y,(-67.-f.z)/(p.z-f.z)));
  }
  // Front flames cannot shine around either projecting pavilion.
  float u=(7.12-f.z)/(p.z-f.z);
  return 1.-smoothstep(15.8,18.1,abs(mix(f.x,p.x,u)));
 }
 vec4 srPart(vec4 band,vec3 p,vec3 n,float row){
  if(band.w<=0.)return vec4(0.);
  vec3 delta=band.xyz-p;
  float d2=dot(delta,delta);
  vec3 l=delta*inversesqrt(max(.01,d2));
  float incidence=max(0.,dot(n,l));
  float reach=(1.-smoothstep(1150.,2450.,d2))/(1.+.0016*d2);
  float weight=srVisible(band.xyz,p,row)*incidence*reach*band.w;
  return vec4(l*weight,weight);
 }
`;
export const receive=/* glsl */`
 #include <project_vertex>
 srLight=vec4(0.);srPatch=vec2(position.z,0.);srIncident=vec3(0.);
 srWorld=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
 mat3 srBasis=mat3(instanceMatrix);
 srFace=normalize(mat3(modelMatrix)*srBasis*(normal/vec3(dot(srBasis[0],srBasis[0]),dot(srBasis[1],srBasis[1]),dot(srBasis[2],srBasis[2]))));
 if(srEnabled>0.){
  vec2 centre=instanceMatrix[3].xz;
  vec3 v=srWorld,N=srFace;
  if(abs(abs(centre.x)-31.28)<.01){
   // The ridge screens the opposite half of each cover.
   srPatch.y=sign(centre.x);
   vec4 a=srPart(centre.x<0.?srBands[2]:srBands[3],v,N,1.);
   vec4 b=srPart(centre.x<0.?srBands[4]:srBands[5],v,N,1.);
   vec4 c=srPart(srBands[9],v,N,1.);
   srLight=a+b+c;
   srIncident=vec3(a.w,b.w,c.w);
  }else if(abs(centre.y+71.53)<.01){
   srPatch.y=2.;
   srLight=srPart(srBands[4],v,N,2.)+srPart(srBands[5],v,N,2.)+srPart(srBands[9],v,N,2.);
  }else if(abs(centre.y-23.84)<.01){
   srPatch.y=3.;
   srLight=srPart(srBands[0],v,N,0.)+srPart(srBands[1],v,N,0.)+
    srPart(srBands[6],v,N,0.)+srPart(srBands[7],v,N,0.)+srPart(srBands[8],v,N,0.);
  }
 }
`;
export const fragment=link+/* glsl */`
// Unlike a window quad, a strip of plaster may span a whole house.
// Clip the interpolated flux against the eave at the receiver, so the
// large triangles cannot carry light down into the yard's shadow.
 float srSide(vec4 band,vec3 p){
  vec3 f=band.xyz;
  if(band.w<=0.)return 0.;
  float x=abs(p.x),sx=sign(p.x)*f.x;
  float slope=(p.y-f.y)/(x-sx);
  float lip=f.y+(14.72-sx)*slope;
  float rise=f.z< -33.?21.96:20.29;
  float ok=smoothstep(.37,2.45,lip-rise);
  if((p.z+33.)*(f.z+33.)<0.){
   vec3 g=mix(f,p,(-33.-f.z)/(p.z-f.z));
   float past=smoothstep(14.65,16.,abs(g.x));
   ok*=max(past,smoothstep(0.,1.5,g.y-28.95+.45*min(abs(g.x),14.4)));
  }
  // Street masonry at x = +/-28.78. A sightline through the gate
  // beyond its last course is not shadowed by that wall.
  float z=f.z+(p.z-f.z)*(29.52-sx)/(x-sx);
  float top=f.y+(29.52-sx)*slope;
  ok*=max(smoothstep(8.66,10.,top),smoothstep(52.8,55.,-z));
  return ok*smoothstep(-59.1,-56.,p.z);
 }
`;
export const shade=/* glsl */`
 if(srLight.w>.00001&&srPatch.x>-.38){
  float heat=srLight.w;
  float row=srPatch.y;
  vec3 incoming=srLight.xyz;
  if(abs(row)<1.5){
   vec4 hall=row<0.?srBands[2]:srBands[3];
   vec4 stageVent=row<0.?srBands[4]:srBands[5];
   vec3 ray=srIncident*vec3(srSide(hall,srWorld),srSide(stageVent,srWorld),srSide(srBands[9],srWorld));
   heat=dot(ray,vec3(1.));
   if(abs(relief.z-5.)<.5)incoming=(hall.xyz-srWorld)*ray.x+(stageVent.xyz-srWorld)*ray.y+(srBands[9].xyz-srWorld)*ray.z;
  }else{
   // The adjoining_houses batch stands in front of both end rows.
   // Use the very same stepped roof height as street/street.ts.
   float lot=clamp(floor(srWorld.x/17.2+.5),-4.,4.);
   float top=13.62+2.13*cos(lot*8.7)+.46*lot;
   float offset=srWorld.x-17.2*lot;
   float nextLot=lot+sign(offset);
   float nextTop=13.62+2.13*cos(nextLot*8.7)+.46*nextLot;
   top+=max(0.,nextTop-top)*smoothstep(6.5,8.6,abs(offset));
   heat*=smoothstep(top,top+.65,srWorld.y)*(row>2.5?.59:1.);
  }
  heat*=smoothstep(-.38,-.167,srPatch.x);
  vec3 N=normalize(srFace);
  float pane=step(4.5,relief.z)*step(relief.z,5.5);
  vec3 warmStone=diffuseColor.rgb*vec3(1.16,.335,.081);
  vec3 response=warmStone;
  if(pane>.5){
   vec2 uv=relief.xy;
   vec2 cell=vec2(step(.5,uv.x),step(.65,uv.y)+step(.322,uv.y));
   float seed=fract(17.27*relief.w+dot(cell,vec2(.31,.179)));
   vec3 viewRay=normalize(srWorld-cameraPosition);
   vec3 mirror=reflect(viewRay,N);
   vec3 L=incoming*inversesqrt(max(1.e-9,dot(incoming,incoming)));
   float angle=max(0.,dot(mirror,L));
   // Shallow waves in hand-blown glass. Keep the sash and the reveal dark.
   float wave=sin(uv.x*13.+uv.y*2.3+seed*23.);
   float streak=.5+.5*sin(uv.x*21.+wave*1.2-uv.y*3.+31.*seed);
   float glint=smoothstep(.84,1.,angle+.022*wave)*(.48+.52*streak);
   float rim=min(min(uv.x,1.-uv.x),min(abs(uv.y-.65),abs(uv.y-.322)));
   float clear=smoothstep(.024,.079,min(rim,abs(uv.x-.5)))*smoothstep(.015,.09,min(uv.y,1.-uv.y));
   response=vec3(1.,.39,.105)*(.032+.85*glint)*(.25+.75*seed)*(.07+.93*clear);
  }
  outgoingLight+=response*heat;
 }
 #include <opaque_fragment>
`;
