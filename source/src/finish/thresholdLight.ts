import * as T from 'three';
import type {Quality} from '../contracts';
import {HALL_LENGTH} from '../app/ways';
import type {Assembly} from './assembly';
import type {Portal} from './survey';
import {gasField,gasVertex,gasFragment} from './gasField';

const kind={outside:0,plaster:1,oak:2,brass:3,tread:4,pile:5,opening:6,paving:7,edge:8,leaf:9} as const;
export type Finish=keyof typeof kind;

// One small, periodic field. RGB give different scales of lime, ash and
// scratches. The mip chain keeps the carpet quiet from the other gallery.
function tooth(q:Quality){
 const n=q==='high'?128:64,bytes=new Uint8Array(n*n*4);
 let state=937;
 const field=Float32Array.from({length:n*n},()=>((state=Math.imul(1664525,state)+1013904223)>>>0)/4294967296);
 const tile=(x:number,y:number,k:number)=>{
  const a=x*k/n,b=y*k/n,i=a|0,j=b|0,u=a-i,v=b-j;
  const l=j*n,r=(j+1)%k*n,t=(i+1)%k;
  const f=u*u*(3-2*u),g=v*v*(3-2*v);
  return (1-g)*(field[l+i]*(1-f)+field[l+t]*f)+g*(field[r+i]*(1-f)+field[r+t]*f)
 };
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const i=y*n+x,a=tile(x,y,4),b=tile(x,y,9),c=tile(x,y,21),d=tile(x,y,39);
  bytes[i*4]=255*(.53*a+.29*b+.13*c+.05*d);
  bytes[i*4+1]=255*(.28*b+.41*c+.22*d+.09*field[i]);
  bytes[i*4+2]=255*(.48*d+.52*field[i]);
  bytes[i*4+3]=255*field[i]
 }
 const t=new T.DataTexture(bytes,n,n);
 t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;
 t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;
 t.name='stair_lime';t.needsUpdate=true;return t
}

const varyings=`
 varying vec3 stairP,stairN,stairRay;
 varying vec4 stairShape;
 varying vec3 stairUV;
`;
const vertex=`
 #include <project_vertex>
 vec4 base=stairOrigin;
 float c=cos(base.w),s=sin(base.w);
 mat3 intoDoor=mat3(c,0.,s, 0.,1.,0., -s,0.,c);
 vec3 world=(instanceMatrix*vec4(transformed,1.)).xyz;
 vec3 eye=transpose(mat3(modelMatrix))*(cameraPosition-modelMatrix[3].xyz);
 stairP=intoDoor*(world-base.xyz);
 stairRay=intoDoor*(world-eye);
 stairN=normalize(intoDoor*mat3(instanceMatrix)*normal);
 stairShape=stairData;
 ${gasVertex}
`;
const fragment=`
 uniform sampler2D stairGrain;
 uniform vec4 stairState;
 float fillet(float d,float w,float px){
  return 1.-smoothstep(max(0.,w-px),w+px,abs(d));
 }
 float edgeOfTile(vec2 p){
  vec2 f=abs(fract(p)-.5);
  return .5-max(f.x,f.y);
 }
 // The actual flight ends at v=3.59. The reveal and swung leaves extend
 // to a solid backing at 4.36. On its INNER face only, continue the ray
 // into the existing pit connector, in metres, for a small parallax view.
 // No second scene, reflection pass, depth rewrite or traversable extension.
 vec3 gallery(vec2 at,vec2 slope,float px,vec3 tone){
  const float W=1.62,H=3.65,L=${HALL_LENGTH.toFixed(2)};
  vec2 t=(vec2(slope.x<0.?W+at.x:W-at.x,slope.y<0.?at.y:H-at.y))/max(abs(slope),vec2(.0001));
  float v=min(min(t.x,t.y),L);
  vec2 p=at+v*slope;
  float x=abs(p.x),h=p.y;
  float aa=clamp(px*(1.+v/max(.15,stairRay.z)),.002,.09);
  vec2 uv=v==L?p:t.x<t.y?vec2(v,h):vec2(p.x,v);
  vec3 grit=texture2D(stairGrain,.41*uv+.139).rgb;
  float cold=stairState.y,ash=stairState.x;
  float light=stairState.z;
  vec3 pale=mix(vec3(.244,.152,.083),vec3(.186,.171,.144),cold);
  vec3 nut=vec3(.067,.022,.012);
  vec3 bronze=mix(vec3(.409,.199,.052),vec3(.27,.161,.071),cold);
  vec3 sky=mix(vec3(.19,.201,.206),vec3(.401,.526,.648),cold);
  vec3 result;
  // The connector shares a doorway with this stair. Reverse left and
  // right because its local camera looks along -Z instead of +Z.
  if(v==L){
   // The light beyond the open leaves belongs to the gallery beyond.
   // The woodwork above the lintel stays opaque, matching the real door.
   float rim=max(x/.891,(h-2.655)/.201);
   result=mix(pale,pale*.48,fillet(rim-1.19,.124,aa));
   result=mix(result,bronze,fillet(rim-1.065,.022,aa));
   if(rim<1.){
    if(h>2.375){
     float d=min(.826-x,.136-abs(h-2.612));
     float bead=max(fillet(h-2.424,.013,aa),fillet(d-.014,.006,aa));
     result=mix(nut*(.76+.3*grit.g-.46*fillet(d-.037,.01,aa)),bronze*.63,bead);
    }else{
     float jamb=p.x<0.?.347:.526;
     if(x>jamb){
      float liveEdge=x-jamb;
      float bead=min(min(abs(liveEdge-.046),abs(.806-x)),min(abs(h-.86),abs(h-.72)));
      result=mix(nut*(.77+.61*grit.g),bronze*.61,fillet(bead,.011,aa));
      result+=bronze*.86*fillet(length(vec2(liveEdge-.053,h-1.032)),.043,.006+aa);
     }else{
      vec2 panes=at+(L+3.1)*slope;
      vec2 g=vec2(panes.x/1.784+.5,(panes.y-.4465)/2.457);
      result=vec3(.198,.181,.157)*(.726+.49*grit.g);
      if(panes.y<.0)result*=.64-.28*fillet(h,.023,aa);
      if(max(abs(g.x-.5),abs(g.y-.5))<.5){
       float grille=edgeOfTile(g*vec2(4.,5.))*.45;
       result=mix(vec3(.031,.024,.024),sky*(.741+.43*g.y+.221*grit.r),smoothstep(.003,.024+aa,grille));
      }
     }
    }
   }
  }else if(t.x<t.y){
   float bay=abs(v-3.6);
   float rib=fillet(bay-1.373,.117,aa);
   result=h<1.04?nut:pale*(.74+.34*grit.r);
   float trim=max(abs(h-1.84)-.556,abs(fract((v+.52)/2.746)-.5)*2.746-1.082);
   result*=1.-.43*fillet(trim,.023,aa);
   result+=bronze*.29*fillet(trim+.033,.012,aa);
   float tile=max(abs(h-.544)-.318,abs(fract(v*1.24)-.5)*.806-.332);
   result+=bronze*.36*fillet(tile,.012,aa);
   result=mix(result,bronze,fillet(h-.965,.02,aa)+fillet(h-2.61,.024,aa));
   if(bay<.91&&h>.592&&h<2.48){
    float pane=edgeOfTile(vec2(v-2.69,h-.592)*vec2(2.2,2.12));
    result=p.x>0.?sky*(.48+smoothstep(.02,.105,pane)*.34):nut*.78;
   }
   result=mix(result,pale*1.27,rib);
   float radius=length(vec2((bay-1.373)*1.23,h-2.02));
   result=mix(result,bronze*.42,fillet(length(vec2(bay-1.373,h-1.83)),.073,aa));
   result=mix(result,mix(vec3(.061,.055,.055),vec3(.748,.493,.214),light),fillet(radius,.121,aa));
   result+=vec3(.328,.189,.083)*light/(1.+17.*dot(vec2(bay-1.373,h-2.02),vec2(bay-1.373,h-2.02)));
  }else if(slope.y<0.){
   vec2 grid=vec2(p.x+v,p.x-v)*1.46;
   float corner=abs(fract(grid.x)-.5)+abs(fract(grid.y)-.5);
   result=mix(pale*.92,pale*.14,smoothstep(.776,.878,corner));
   float rub=ash*smoothstep(.497,.844,.61*grit.r+.42*grit.g+.17*x);
   vec3 cloth=mix(vec3(.115,.013,.016),vec3(.027,.023,.018),rub)+bronze*.37*fillet(x-.591,.018,aa)*(1.-rub);
   result=mix(result,cloth,1.-smoothstep(.645,.679+aa,x));
   result*=.62+.31*smoothstep(0.,1.,v);
  }else{
   result=pale*mix(.56,.31,fillet(abs(v-3.6)-1.373,.11,aa));
  }
  float marks=smoothstep(.39,.8,grit.r+.155*grit.b);
  float veil=.018+.008*v;
  return mix(result*(.83+.23*grit.g)*(1.-ash*(.12+.36*marks)),tone,veil)*stairState.w;
 }
`;

const materialLight=`
 vec3 stairSurface(vec3 base){
  vec3 p=stairP,n=stairN;
  float halfWidth=stairShape.x,rise=stairShape.y,side=stairShape.z;
  float roof=rise<0.?2.9215:2.6215,entry=rise<0.?.507:.477;
  float gap=rise<0.?2.43:roof-rise-.045;
  float cut=stairShape.w;
  float smoke=stairState.x,morning=stairState.y,flame=stairState.z,working=stairState.w;
  float x=abs(p.x),y=p.y,z=p.z,sill=y-rise;
  vec3 lamp=vec3(.71*halfWidth*side,1.77+rise,3.81)-p;
  float d2=dot(lamp,lamp);
  float t=clamp((z-1.)/2.24,0.,1.);
  float shoe=y-t*rise;
  float ceiling=roof-y;
  float lip=halfWidth-x;
  float px=clamp(length(fwidth(p))*.41,.00065,.032);
  vec3 ice=vec3(.664,.797,.996);
  // Carry the existing runner up to the vestibule sill. The covered
  // edge folds down the first riser. The timber sides stay dark.
  bool headTile=cut>6.5&&cut<7.5&&z<1.;
  if(headTile){
   if(n.y>.99)base=vec3(.4793,.3663,.2307);
   else if(n.z>.99&&z>.97&&y>=rise/7.-.014){
    cut=5.;base=vec3(.295,.146,.064);
   }else cut=0.;
  }
  bool back=cut>5.5&&cut<6.5;
  bool soffit=cut>.5&&cut<1.5&&y>=roof-.001;
  if(cut<.5||(back&&n.z>-.99)||(soffit&&n.y>-.99)){
   // The exterior face of the box and underside of the threshold.
   vec3 outside=mix(vec3(1.,.6867,.4233),vec3(.5711,.7529,.855),morning);
   vec3 centre=p-vec3(0.,1.84+rise,3.75);
   return base*outside*((1.-morning)*(.78-.57*smoke)+morning*.7)*working*(.188+1.28/(1.+dot(centre,centre)*1.85));
  }
  bool sideWall=abs(n.x)>.64,flatFace=abs(n.y)>.64;
  if(soffit)base=vec3(.442,.309,.191);
  bool gate=back&&n.z<-.99&&stairRay.z>.001&&x<entry+.006&&sill>=-.008;
  if(gate&&sill<gap){
   return gallery(vec2(p.x,sill),stairRay.xy/stairRay.z,px,vec3(.096,.093,.09));
  }
  if(gate&&rise<0.&&sill>gap+.046&&sill<gap+.447){
   // The far door has the same closed, rebated head as the entrance.
   float e=min(entry-x,.188-abs(sill-gap-.246));
   float line=fillet(e-.043,.006,px);
   float joint=fillet(e-.065,.007,px);
   vec3 board=vec3(.201,.064,.029)*(.88-.36*joint+.033*sin(132.*sill+5.*x));
   return mix(board,vec3(.542,.313,.103),.72*line)*(.35+.71*flame+.56*morning)*working;
  }
  vec2 along=flatFace?p.xz:vec2(sideWall?z:p.x,y);
  vec2 drift=vec2(.16*side+3.1*rise,1.674*rise+.366*p.x);
  vec4 fleck=texture2D(stairGrain,along*.413+drift);
  vec4 rough=texture2D(stairGrain,along*1.38+.079*fleck.rg+drift);
  float grit=1.+.24*(rough.g-.5)+.19*(rough.b-.5)+.22*(fleck.r-.5);
  float rib=1.-smoothstep(.004,.065,abs(y-1.117));
  float shade=.77+.23*smoothstep(.012,.199,ceiling);
  shade*=.64+.36*(headTile?smoothstep(.289,.386,z):smoothstep(.008,.176,shoe));
  shade*=.81+.19*smoothstep(.001,.265,lip+.33*abs(n.x));
  float elevated=smoothstep(1.,roof,sill+.63*rise);
  float marks=clamp(.12+.82*elevated+.63*(fleck.r-.5)+.41*(rough.r-.5)+.24*(rough.b-.5),0.,1.);
  float stain=smoke*marks*(1.-.14*t);
  float burn=smoothstep(.317,.816,marks+.233*(fleck.g-.49)+.18*(rough.b-.5));
  float deposit=smoke*(.1+.76*burn+.11*marks);
  float sheen=0.;
  if(cut<1.5||back){
   if(stairUV.z>.5)grit=mix(grit,1.,.36*flame);
   // Current run's hall soot, daylight and the shade of the existing
   // handrail. The grey deposit is thickest along the upper joint.
   float pit=dot(base,vec3(.28,.56,.16));
   base=mix(base,vec3(pit)*vec3(1.012,.989,.962),.74*smoke);
   grit+=smoke*(.26*(rough.g-.5)+.19*(rough.a-.5)+.22*(fleck.g-.5));
   stain=deposit;
   if(sideWall){
    float within=smoothstep(.91,1.06,z)*(1.-smoothstep(3.245,3.33,z));
    float shadow=fillet(shoe-.899,.019,.067)*within;
    float bracket=1.-smoothstep(.067,.237,length(vec2(z-3.81,y-1.77-rise)));
    shade*=1.-.56*shadow-.28*rib-.46*bracket*step(0.,side*p.x);
    float seam=abs(sin(2.16*z+.67*y+.61*fleck.r+.16*rough.g));
    grit*=1.-.49*fillet(seam,.007,.009+px*2.)*smoothstep(.47,.81,stain);
    float bed=min(min(z-1.046,3.55-z),min(y-1.201,roof-.283-y));
    grit*=1.-.33*fillet(bed+.036,.022,px+.013);
    float inset=fillet(bed,.006,px);
    base=mix(base,vec3(.64,.321,.094),inset);
    grit+=.27*fillet(bed-.014,.004,px);
    vec2 ends=vec2(min(abs(z-1.092),abs(z-3.504)),min(abs(y-1.247),abs(y-roof+.329)));
    base=mix(base,vec3(.293,.164,.049),fillet(length(ends),.023,px));
    base+=vec3(.374,.231,.118)*fillet(length(ends+vec2(.002,-.008)),.009,px);
   }
  }else if(cut<2.5||cut>8.5){
   vec2 board=along*vec2(5.7,.48)+.086*fleck.gg;
   grit*=.76+.47*texture2D(stairGrain,board).g;
   sheen=.12;
   grit*=1.-.19*smoke;
   stain=max(stain,.76*deposit);
   if(sideWall&&cut<2.5&&z<3.761){
    float square=min(.356-abs(fract((z-.188)/.822)-.5)*.822,.354-abs(y-.584));
    shade*=1.-.44*fillet(square,.018,px);
    base+=vec3(.249,.126,.043)*fillet(square+.014,.006,px);
   }
  }else if(cut<3.5){
   sheen=.72;
   grit*=.81+.29*rough.r;
   stain=max(stain,.27*smoke);
  }else{
   bool slab=cut>6.5&&cut<7.5;
   vec2 track=p.xz;
   if(slab){
    vec2 q=vec2(p.x+z,p.x-z)*1.46;
    float corner=abs(fract(q.x)-.5)+abs(fract(q.y)-.5);
    float joint=fillet(edgeOfTile(q),.013,.012+px);
    base*=1.-.51*joint;
    base=mix(base,vec3(.032,.026,.021),smoothstep(.794,.86,corner));
   }else if(cut>7.5) sheen=.55;
   if(x<.383&&y>-.85){
    float border=fillet(x-.312,.007,px)+fillet(x-.362,.009,px);
    float diamond=abs(x-.336)+abs(fract(z*10.1)-.5)*.091;
    float wear=smoke*smoothstep(.427,.895,.47*fleck.r+.56*rough.r+.17*rough.g+.23*x);
    vec3 yarn=vec3(.268,.023,.024)*(.71+.28*rough.g+.34*rough.b);
    yarn=mix(yarn,vec3(.705,.348,.086),.78*clamp(border+fillet(diamond-.018,.004,px),0.,1.));
    base=mix(yarn,vec3(.043,.031,.024),wear)*(.996-.18*smoke);
    shade*=.63+.38*abs(n.y);
    sheen=.015;
   }
   shade*=.75+.25*smoothstep(.011,.218,lip);
  }
  float head=max(0.,dot(n,lamp))*inversesqrt(max(d2,.002));
  float distanceLight=flame*(.173+.97*head)/(1.+2.21*d2);
  float outer=1.-smoothstep(.0,3.24,z);
  float inner=smoothstep(1.64,4.16,z);
  float opening=.32+.123*max(4.2-z,0.);
  float sun=1.-smoothstep(opening-.14,opening+.12,abs(p.x-.017*(z-4.2)));
  float day=morning*(.128+.63*outer+.69*inner);
  float west=.457+.31*n.y+.09*n.x*side-.13*n.z;
  vec3 light=mix(vec3(.267,.186,.128),vec3(.276,.239,.206),morning)*(.87+.23*n.y);
  light+=vec3(1.,.582,.252)*(distanceLight+flame*(.185*outer+.162*inner));
  light+=ice*(.43*day*max(.14,west)+.105*inner*(1.-shade*.38));
  light+=vec3(.912,.859,.834)*inner*sun*(.051+.17*morning)*(.52+.49*n.y);
  if(stairUV.z>.5&&flame>.001){
   vec3 warm=gasIrradiance(stairUV.xy);
   // Cut lime bloom locally, let the footlights run along the carpet.
   if(cut<1.5)warm*=1.-.24*smoothstep(.51,2.06,warm.r);
   else if(cut>8.5||cut<2.5)warm*=vec3(.93,.86,.93);
   else if(cut>=3.5)warm*=vec3(1.27,1.15,1.12);
   light=mix(light,warm,.89*flame*(1.-morning));
  }
  light*=1.-.64*smoke*(1.-morning);
  vec3 albedo=mix(base,vec3(.026,.022,.022),.852*stain);
  vec3 reflected=reflect(normalize(stairRay),n);
  float gloss=pow(abs(reflected.z),9.)+.61*pow(max(0.,reflected.y),5.);
  vec3 sparkle=vec3(.314,.165,.063)*sheen*(.139+.57*gloss+.41*rough.b)*(1.-.72*stain);
  return (albedo*light*grit+sparkle)*working*shade;
 }
`;

// Keep the original stone batch, its depth, shadow and cutaway passes.
// Static face addresses stay with the instance, without new light objects.
export function landingFinish(q:Quality,values:T.Vector4){
 const base:number[]=[],profile:number[]=[],bake=gasField(q);
 return {
  record(p:Portal,surface:Finish){
   bake.record(p);
   base.push(p.x,p.floor,p.z,p.yaw);
   profile.push(p.w/2,p.rise,p.x>0?1:-1,kind[surface])
  },
  build(b:Assembly){
   const material=new T.MeshBasicMaterial(),grain=tooth(q);
   material.name='plaster_and_landing';
   const mesh=b.build('staircase_landings',material);
   const atlas=bake.attach(mesh.geometry);
   material.customProgramCacheKey=()=>'/ttk/stair-lime/2';
   material.onBeforeCompile=shader=>{
    shader.uniforms.stairState={value:values};
    shader.uniforms.stairGrain={value:grain};
    shader.uniforms.stairAtlas={value:atlas};
    shader.vertexShader='attribute vec4 stairOrigin,stairData,gasFaceX,gasFaceY,gasFaceZ;\n'+varyings+shader.vertexShader.replace('#include <project_vertex>',vertex);
    shader.fragmentShader=varyings+fragment+gasFragment+materialLight+shader.fragmentShader.replace('#include <opaque_fragment>',
     'outgoingLight=stairSurface(outgoingLight);\n#include <opaque_fragment>');
   };
   const release=()=>{material.removeEventListener('dispose',release);grain.dispose();atlas.dispose()};
   material.addEventListener('dispose',release);
   mesh.geometry.setAttribute('stairOrigin',new T.InstancedBufferAttribute(new Float32Array(base),4));
   mesh.geometry.setAttribute('stairData',new T.InstancedBufferAttribute(new Float32Array(profile),4));
   return mesh
  }
 }
}
