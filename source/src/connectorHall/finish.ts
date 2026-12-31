import * as T from 'three';

// Four continuous scales of old lime, rubbed grain and pits. Only the
// last (finest) band is unfiltered. All four share the hardware mip chain.
function grain(high:boolean){
 const n=high?256:128,data=new Uint8Array(n*n*4);
 let seed=71369;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const grid=Float32Array.from({length:n*n},random);
 const f=(x:number,z:number,period:number)=>{
  const i=x*period/n,j=z*period/n,a=Math.floor(i),b=Math.floor(j),p=i-a,q=j-b;
  const u=p*p*(3-2*p),v=q*q*(3-2*q);
  const a0=a*n,a1=(a+1)%period*n,b1=(b+1)%period;
  return (1-v)*((1-u)*grid[a0+b]+u*grid[a1+b])+v*((1-u)*grid[a0+b1]+u*grid[a1+b1])
 };
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const k=4*(j*n+i),a=f(i,j,4),b=f(i,j,9),c=f(i,j,19),d=f(i,j,41),e=f(i,j,92),g=grid[j*n+i];
  data[k]=Math.round(255*(.42*a+.28*b+.15*c+.08*d+.05*e+.02*g));
  data[k+1]=Math.round(255*(.45*c+.31*d+.19*e+.05*g));
  data[k+2]=Math.round(255*(.39*d+.34*e+.27*g));
  data[k+3]=Math.round(255*g)
 }
 const tex=new T.DataTexture(data,n,n);
 tex.name='corridor_ground_lime';tex.wrapS=tex.wrapT=T.RepeatWrapping;
 tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;
 tex.generateMipmaps=true;tex.needsUpdate=true;
 return tex
}

const vertex=`
 attribute vec3 tint;
 attribute float stock;
 varying vec3 P,N,C;
 varying float B;
 void main(){
  P=position;N=normal;C=tint;B=stock;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`;

const fragment=`
 uniform sampler2D ground;
 uniform vec4 shape,lamps[4];
 uniform float damage;
 varying vec3 P,N,C;
 varying float B;
 float sat(float x){return clamp(x,0.,1.);}
 float sq(float x){return x*x;}
 float bead(float d,float h,float aa){return 1.-smoothstep(h-aa,h+aa,abs(d));}
 float seed(vec2 p){
  vec3 a=fract(vec3(p.xyx)*vec3(.1231,.1379,.1517));a+=dot(a,a.zxy+18.69);
  return fract((a.x+a.y)*a.z);
 }
 float nearSquare(vec2 p){
  vec2 f=abs(fract(p)-.5);
  return .5-max(f.x,f.y);
 }
 vec3 paving(vec2 p,float style,vec4 grit,inout float polish){
  float aa=max(.0004,max(fwidth(p.x),fwidth(p.y)));
  vec2 d=vec2(p.x+p.y,p.y-p.x)*.70710678;
  float x=abs(p.x),edge=shape.x-x;
  float scratch=texture2D(ground,p*vec2(2.85,.124)+.024*grit.gr).b;
  vec3 c;
  if(style>1.5&&style<2.5){
   vec2 q=(p+.004*grit.rg)/vec2(.648,.385);q.x+=.44*mod(floor(q.y),2.);
   c=mix(vec3(.084,.068,.051),vec3(.204,.166,.118),seed(floor(q)));
   float seam=nearSquare(q)*.41;
   c*=.53+.47*smoothstep(.003-aa,.008+aa,seam);
   float wet=smoothstep(.42,.73,grit.r+.14*(grit.g-.45));
   c*=1.-.49*wet;
   polish=.09+.69*wet;
  }else if(style>.5&&style<1.5){
   // Six narrow oak strips change direction on the diagonal seam.
   vec2 q=d/.142;
   float a=mod(floor(q.x)+floor(q.y),12.);
   vec2 u=a<6.?q:q.yx;
   float t=fract(u.y),v=mod(a,6.)+fract(u.x);
   float join=min(min(v,6.-v),min(t,1.-t))*.142;
   float variation=seed(vec2(floor(u.y),floor((u.x+floor(u.y)-step(6.,a)*6.)/12.)));
   float curl=texture2D(ground,vec2(.07*v,1.41*t+.094*grit.g)).g;
   c=mix(vec3(.171,.073,.032),vec3(.432,.224,.094),variation)*(.8+.48*curl);
   c*=1.-.39*bead(join,.0011,aa);
   c*=1.-.57*bead(edge-.485,.029,aa);
   c=mix(c,vec3(.46,.297,.108),bead(edge-.429,.007,aa));
   polish=.31+.2*scratch;
  }else{
   vec2 q=d/(style<.5?.485:.617);
   float n=seed(floor(q)),b=nearSquare(q);
   vec2 cut=abs(fract(q)-.5);float cab=1.-cut.x-cut.y;
   c=mix(vec3(.328,.264,.195),vec3(.521,.446,.304),n);
   if(style>2.5)c*=vec3(.84,.91,1.04);
   c=mix(c,vec3(.044,.051,.05),1.-smoothstep(.171-aa*2.,.171+aa*2.,cab));
   c*=1.-.38*bead(b,.005,aa*1.6)*smoothstep(.146,.162,cab);
   c*=1.-.42*bead(cab-.169,.008,aa*2.);
   c*=1.-.56*bead(edge-.338,.031,aa);
   polish=.24;
   if(style<.5){
    float path=x-.006*grit.r;
    vec4 wear=texture2D(ground,.723*p+.09*grit.gr);
    // Use the same paving below both the sound and scuffed pile.
    float burnt=damage*damage;
    float fray=burnt*(.61*wear.r+.31*wear.g+.33*grit.r+.42*path);
    float tear=smoothstep(.89-aa,.96+aa,fray);
    float rug=(1.-smoothstep(.676-aa,.676+aa,path))*(1.-tear);
    vec3 thread=mix(vec3(.183,.022,.031),vec3(.289,.042,.041),sat(grit.r+.32*grit.a-.14));
    float fret=abs(fract(p.y*6.2)-.5)*.16+abs(path-.579);
    float line=bead(path-.53,.008,aa)+bead(path-.631,.011,aa)+bead(path-.645,.003,aa)+bead(fret-.037,.005,aa);
    thread=mix(thread,vec3(.49,.276,.106),sat(line)*(.66+.29*grit.a));
    thread*=.837+.19*scratch+.142*wear.b;
    thread=mix(thread,vec3(.048,.032,.026),smoothstep(.52,.88,fray));
    c=mix(c,thread,rug)*(1.-.35*bead(path-.678,.003,.008+aa)*(1.-tear));
    polish=mix(polish,.019,rug);
   }
  }
  return c*(.778+.28*grit.g+.156*grit.b);
 }
 float litpane(vec3 p,float W,float style){
  float d=max(0.,p.x+W),y=p.y+d*(style>1.5&&style<2.5?1.03:.645),u=p.z+3.6-.36*d;
  vec2 s=vec2((u+.031)*.61+.5,(y-(style>1.5&&style<2.5?2.01:1.6))*(style>1.5&&style<2.5?1.58:.515)+.5);
  float pen=.018+.012*d;
  vec2 q=abs(s-.5);
  float pane=1.-smoothstep(.47-pen,.47+pen,max(q.x,q.y));
  return pane*(.48+.52*smoothstep(.018,.116+.036*d,nearSquare(s*vec2(4.,3.))));
 }
 void main(){
  vec3 n=normalize(N),eye=normalize(cameraPosition-P);
  if(dot(n,eye)<0.)n=-n;
  float W=shape.x,H=shape.y,h=shape.z,style=shape.w;
  bool artist=style>1.5&&style<2.5,service=style>2.5,publicRoom=style<1.5;
  float x=abs(P.x),z=abs(P.z+3.6),wall=W-x;
  float daylight=litpane(P,W,style);
  vec2 uv=abs(n.y)>.61?P.xz:vec2(abs(n.x)>.66?P.z:P.x,P.y);
  // Keeping the larger lime stains upright prevents mirrored diagonal
  // bands of smoke crossing every wall and continuing onto the floor.
  vec2 surface=abs(n.y)>.61?uv:vec2(uv.x+.25*(abs(n.x)>.66?P.x:P.z),P.y);
  vec4 groundA=texture2D(ground,.38*surface+.263);
  vec4 grain=texture2D(ground,uv*1.617+.1*groundA.rr);
  vec4 cloud=texture2D(ground,surface*vec2(.676,.512)+.178*groundA.gr);
  float age=groundA.r+.47*(cloud.g-.5)+.21*(grain.b-.5);
  float scuff=grain.g+grain.b*.48+grain.a*.207-.84;
  vec3 c=C;
  bool floorboard=B>5.5&&B<6.5;
  float metal=1.-step(.48,abs(B-2.));
  float polish=.018;
  float damp=1.-smoothstep(.03,.46+.79*groundA.r,P.y+.232*age);
  float wax=pow(1.-sat(dot(n,eye)),4.);
  if(floorboard){
   c=paving(P.xz,style,groundA,polish);
   c*=.92+.167*grain.a;
   if(artist)c*=vec3(1.,1.07,1.1);
  }else if(B<.5||abs(B-7.)<.48){
   c*=.857+.198*age+.152*scuff;
   float tide=(artist?.56:service?.287:.121)*damp;
   c*=1.-tide*vec3(1.,.92,.82);
   if(artist)c*=vec3(.637,.765,.852);
   float wallSeam=0.;
   if(B>6.5&&service&&abs(n.y)<.35){
    vec2 q=(uv+.004*grain.rg)/vec2(.751,.374);
    q.x+=.484*mod(floor(q.y),2.);
    wallSeam=bead(nearSquare(q),.009,.006+fwidth(uv.y)*1.92);
    c*=.868+.194*seed(floor(q))-.224*wallSeam;
   }
   // Lime loss in sheltered, damp patches. The central highlights are
   // unbroken plaster, with a few older beds visible through the skim.
   float wear=(artist?.89:service?.53:.184)+.39*damp;
   float coat=age-.24*grain.g+wear*.493;
   vec2 bond=uv/vec2(.257,.096)+.034*grain.rg;
   bond.x+=.5*mod(floor(bond.y),2.);
   float bed=smoothstep(.022,.076,nearSquare(bond));
   vec3 backing=mix(vec3(.205,.157,.111),vec3(.135,.067,.049)*(.79+.5*seed(floor(bond))),bed);
   c=mix(c,backing,smoothstep(1.031,1.082,coat+.264*damage)*.79);
  }else if(B<1.5){
   float run=texture2D(ground,vec2(uv.x*1.57+.106*groundA.g,uv.y*.102)).b;
   float fibre=texture2D(ground,vec2(uv.x*3.962+.281*groundA.g,uv.y*.186)).b;
   float rubbed=(1.-smoothstep(.85,1.09,abs(P.y-.931)))*sat(.71+scuff);
   c*=.58+.426*run+.29*fibre+.154*scuff+.112*rubbed;
   polish=.105+.13*grain.g;
  }else if(metal>.5||abs(B-8.)<.48){
   c*=.835+.266*grain.g+.13*scuff;
   polish=metal>.5?.86:.361;
  }else if(abs(B-3.)<.48){
   float fold=artist&&P.x>W-.1?1.11-.66*abs(n.z):1.;
   c*=(.90+.23*scuff+.119*groundA.g+.32*wax)*fold;
   polish=.076;
  }
  float top=smoothstep(.47,H+.08,P.y+.47*age);
  float edge=max(0.,W-x);
  float seat=exp(-6.2*edge);
  float lower=exp(-10.*max(0.,P.y));
  float atDoor=exp(-8.*abs(4.05-z));
  float pier=exp(-7.*abs(z-1.373));
  float pocket=exp(-9.*abs(h-P.y));
  float ao=.99-.39*seat*lower-.16*pier*seat-.23*seat*pocket-.25*atDoor*sat(x-.46);
  ao*=1.-.26*exp(-12.*abs(z-1.373))*exp(-4.*max(.0,wall));
  if(floorboard){
   ao*=1.-.19*seat-.33*exp(-6.*abs(4.1-z))*sat((x-.6)*2.3);
   ao*=1.-.52*exp(-6.*max(.0,edge-.19)-8.*max(.0,abs(z-1.373)-.124));
  }else{
   ao*=1.-.32*exp(-10.*max(0.,P.y-.066))-.131*pocket;
   float railHeight=publicRoom?1.042:service?.924:.967;
   float overhang=exp(-11.*abs(P.y-railHeight+.053))*.32+
    exp(-8.*abs(P.y-h+.153))*.37+.249*exp(-11.*abs(z-1.53));
   ao*=1.-overhang*seat*smoothstep(-.06,.041,wall)*smoothstep(.87,1.29,z);
   if(artist&&P.x>W-.05)ao*=1.-.42*exp(-12.*abs(P.y-1.664));
   if(service&&(P.x>W||P.z<-10.4)){
    float shelf=fract((2.33-P.y)/.368);
    ao*=.695+.287*smoothstep(.084,.36,shelf);
   }
  }
  float smoke=sat(.107+.956*top+.36*(groundA.r-.41)+.31*(cloud.g-.47)+.136*scuff);
  float ash=damage*smoothstep(.19,.77,.52*seat+.54*cloud.r+.16*grain.b);
  if(floorboard){
   c=mix(c,vec3(.159,.132,.117)*(.63+.49*age),.79*ash);
   c*=1.-damage*(.16+.44*seat+.24*cloud.g);
  }else{
   float stain=sat(damage*(.325+.897*smoke));
   c=mix(c,c*vec3(.161,.136,.126)+vec3(.009,.007,.005),stain);
   if(B<.5||abs(B-7.)<.48){
    float split=abs(sin(1.675*uv.x-.703*uv.y+groundA.r*.897+cloud.g*.16+.021*grain.g));
    c*=1.-.65*bead(split,.009,.003+fwidth(split))*
     smoothstep(.34,.886,damage*top+.23*age);
   }
  }
  float bright=1.-smoothstep(.24,.893,damage);
  float cold=smoothstep(.025,.97,damage);
  vec3 ambient=artist?vec3(.203,.184,.171):service?vec3(.299,.274,.253):vec3(.292,.257,.225);
  ambient*=.86+.26*n.y+.16*grain.r;
  vec3 ice=vec3(.62,.728,.867);
  vec3 light=mix(ambient,ice*(artist?.41:.52),cold);
  vec3 highlight=vec3(0.);
  float normalUp=max(0.,n.y);
  vec3 bounce=reflect(-eye,n);
  float cheek=pow(1.-abs(eye.y),3.);
  for(int i=0;i<4;i++){
   vec3 r=lamps[i].xyz-P;
   float d2=max(.001,dot(r,r));
   r*=inversesqrt(d2);
   float power=lamps[i].w*bright;
   vec3 hue=vec3(1.,.576,.272)*power;
   light+=hue*(.058+.78*max(dot(n,r),0.))/(.386+d2);
   float lobe=pow(sat(dot(bounce,r)),metal>.5?23.:floorboard?13.:37.);
   highlight+=hue*lobe/(.28+.75*d2);
   if(floorboard)highlight+=hue*.13*cheek*exp(-6.*sq(r.x-bounce.x))/(1.+d2*.85);
  }
  vec3 day=normalize(vec3(-1.,artist?1.03:.645,-.36));
  float aperture=exp(-.51*sq(P.z+3.6))*exp(-.51*max(0.,P.x+W));
  light+=ice*((artist?.218:.143)+.37*cold)*(aperture+daylight*max(0.,dot(n,day))*1.42);
  light+=ice*daylight*(artist?.543:.343)*(.197+.873*max(0.,dot(n,day)));
  float threshold=exp(-.452*sq(z-4.85))*(.8+.32*groundA.g);
  vec3 back=mix(vec3(1.,.632,.338),ice,step(0.,-3.6-P.z));
  light+=mix(back,ice,cold)*threshold*(.607+.375*normalUp)*(.617+.654*sat(1.5-x));
  light+=back*.338*sat(z-4.45);
  highlight+=ice*.59*daylight*pow(sat(dot(bounce,day)),6.);
  if(floorboard){
   // Low, broken reflection of the recessed window. The flagstones of
   // the backstage corridor stay wet only in patches.
   float d=(P.x+W+.38)/max(.025,-bounce.x);
   vec3 reflected=P+bounce*d;
   float fade=exp(-1.81*sq(reflected.z+3.6)-1.68*sq(reflected.y-(artist?2.:1.66)));
   highlight+=ice*fade*(.193+.167*grain.g)*smoothstep(.075,.461,-bounce.x);
   if(artist||service)light+=ice*(artist?.093:.045)*aperture;
  }
  highlight+=vec3(.572,.333,.139)*metal*(.057+.271*sq(sat(.5+.5*bounce.y))+.559*pow(abs(bounce.z),11.));
  vec3 result=(c*light+highlight*polish*(1.-.72*damage))*clamp(ao,.163,1.);
  if(abs(B-4.)<.48){
   float y=P.y-lamps[0].y,face=sat(dot(n,eye));
   float soft=.36+.647*face+.09*grain.g;
   float core=exp(-90.*y*y)*face*face;
   vec3 globe=vec3(1.35,.765,.294)*soft+vec3(1.62,1.002,.556)*core;
   result=mix(vec3(.093,.091,.088)*soft,globe,bright);
  }
  if(abs(B-5.)<.48){
   result=c*(.51+.514*groundA.r+.262*P.y+.077*grain.g);
   result=mix(result,result*ice*1.29,cold);
  }
  if(B>8.5)result*=.487+.32*grain.r;
  float far=1.-exp(-.0038*dot(cameraPosition-P,cameraPosition-P));
  result=mix(result,mix(vec3(.084,.061,.044),vec3(.127,.147,.175),cold),far);
  gl_FragColor=vec4(result,1.);
  #include <colorspace_fragment>
 }`;

export function finish(high:boolean){
 const map=grain(high),shape=new T.Vector4(),lamps=Array.from({length:4},()=>new T.Vector4());
 const damage=new T.Uniform(0);
 const material=new T.ShaderMaterial({
  name:'connector_lime_and_brass',side:T.DoubleSide,vertexShader:vertex,fragmentShader:fragment,
  uniforms:{ground:{value:map},shape:{value:shape},lamps:{value:lamps},damage}
 });
 return {material,damage,shape,lamps,dispose(){map.dispose();material.dispose()}}
}
