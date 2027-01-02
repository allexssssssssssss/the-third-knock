// The same window aperture shades wood, dust and cloth. All quantities
// are in the gallery's local metres. No rectangles placed on the lens.
export const galleryMask=`
 float throughSash(vec3 p,float feather){
  float z=3.03-p.z;
  vec2 uv=p.xy+z*vec2(.43,.565);
  if(z<0.||abs(uv.x)>17.26||uv.y<.43||uv.y>5.14)return 0.;
  float w=mod(uv.x+2.6,5.2)-2.6;
  float h=uv.y-.47;
  // Velvet is gathered around the lower tie, with a scalloped head.
  float tie=exp(-pow(abs(h-1.48)*1.44,2.));
  float width=.74+.44*tie-.068*h+.16*sin(1.64*h);
  float top=3.81+.31*abs(w);
  float iris=min(min(width-abs(w),h),top-h);
  float cellX=abs(mod(w+.41125,.8225)-.41125);
  float cellY=abs(mod(h+.3875,.775)-.3875);
  float bars=min(cellX-(abs(w)<.099?.037:.021),cellY-.026);
  return smoothstep(-feather,feather,iris)*smoothstep(-.48*feather,feather,bars);
 }
 float throughSkylight(vec3 p){
  float h=5.95-p.y;
  vec2 pt=p.xz+vec2(.35,.44)*h;
  float x=abs(pt.x+2.6),z=abs(pt.y);
  float w=1.18+.94*cos(min(1.57,x*.30))+.08*sin(pt.x*14.);
  float shaft=smoothstep(-.44,.27,min(5.17-x,w-z));
  return shaft*(.34+.66*smoothstep(.031,.28,abs(mod(pt.x+1.3,2.6)-1.3)));
 }
`;

// Integrate inside the foyer and stop at the nearest opaque fragment.
// The mullions are resolved on surfaces. In the air, four samples per
// panel along a typical ray suffice for soft lobes, even at grazing angles.
export const galleryDust=`
 ${galleryMask}
 uniform vec2 foyerPhase;
 vec3 throughGallery(vec3 c,vec3 ray,float phase){
  if(abs(phase)<.001)return c;
  float depth=length(ray);
  vec3 dir=ray/max(.001,depth);
  float travel=min(depth,25.);
  if(dir.z>.0001)travel=min(travel,(2.91-eyePoint.z)/dir.z);
  if(dir.y>.0001)travel=min(travel,(5.95-eyePoint.y)/dir.y);
  int count=gasSteps>8?48:20;
  float pace=max(0.,travel)/float(count);
  float jitter=speck(floor(gl_FragCoord.xy*.93));
  vec3 p=eyePoint+dir*(pace*(.19+.62*jitter));
  float sum=0.;
  bool cold=phase<0.;
  for(int j=0;j<48;j++){
   if(j>=count)break;
   float window=throughSash(p,.087);
   float mask=cold?(.46*window+1.02*throughSkylight(p)):window;
   float dust=textureLod(eddy,p*.086,0.).r;
   if(abs(p.z)<2.95&&abs(p.x)<18.18)
    sum+=pace*mask*(.28+.94*dust)*exp(-.151*float(j)*pace)*(.52+.64*smoothstep(-2.9,1.91,p.z));
   p+=pace*dir;
  }
  vec3 color=cold?vec3(.088,.104,.127):vec3(.187,.110,.058);
  return c+abs(phase)*color*sum;
 }
`;

export const contact=`
 uniform float reliefGain;
 vec3 locate8(vec2 p,bool rightSide){
  float depth=rightSide?textureLod(distanceB,p,0.).r:textureLod(distanceA,p,0.).r;
  vec4 l=inverseEye*vec4(p*2.-1.,depth*2.-1.,1.);
  return l.xyz/l.w;
 }
 float microContact(){
  if(reliefGain<=.0||timeWipe>.0)return 1.;
  bool rightSide=splitX>=.0&&uvq.x>=splitX;
  vec3 p=locate8(uvq,rightSide),sx=dFdx(p),sy=dFdy(p);
  vec3 crossN=cross(sx,sy);
  float dist=length(p-eyePoint);
  if(dot(crossN,crossN)<1.e-17||dist>39.)return 1.;
  vec3 n=normalize(crossN);
  float farPx=min(13.,.219/max(.00015,min(length(sx),length(sy))));
  float local=0.;
  for(int i=0;i<10;i++){
   float angle=2.39996*float(i);
   vec2 offset=vec2(cos(angle),sin(angle))*(1.22+farPx*float(i)*.097)*stepPx;
   vec2 uv2=clamp(uvq+offset,stepPx*.5,1.-stepPx*.5);
   vec3 v=locate8(uv2,rightSide)-p;
   float r2=max(.0000007,dot(v,v));
   local+=max(0.,dot(n,v)*inversesqrt(r2)-.105)*max(0.,1.-r2*6.25);
  }
  return max(.38,1.-reliefGain*.147*local);
 }
`;
