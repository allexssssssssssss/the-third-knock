import type {Quality} from '../contracts';

// Dimensions in metres, in the coordinates emitted by street/structure.
// A discontinuous index chooses a stone. Its bevel and joint are integrated
// over a pixel in the unwrapped wall plane, before any fract or row offset.
export const stoneGLSL=(q:Quality)=>`
uniform vec2 masonryWork;
varying vec3 wallFace;
float arris(float d,float radius,float pixel){
 return clamp((radius+.5*pixel-abs(d))/pixel,0.,min(1.,2.*radius/pixel));
}

// The shoes and eight side ties are the actual seats of scaffold/build.
// Only compression and a fresh, pale patch persist briefly after removal.
float bedPrint(vec2 d,vec2 size,float startAt,float endAt,float phase){
 if(phase<startAt||phase>=endAt+.088)return 1.;
 vec2 a=abs(d);
 float print=1.-smoothstep(.0,.11,max(a.x-size.x,a.y-size.y));
 float lip=1.-smoothstep(.02,.20,max(a.x-size.x,a.y-size.y));
 float released=smoothstep(endAt,endAt+.021,phase);
 float dry=1.-smoothstep(endAt+.025,endAt+.088,phase);
 return 1.+dry*(mix(-.36,.26,released)*print-.20*lip);
}

vec3 dressedFace(vec3 p,float dust){
 bool lateral=abs(wallFace.x)>.8;
 vec2 plane=vec2(lateral?-p.z:p.x,p.y);
 vec2 pix=max(fwidth(plane),vec2(.001));
 // Ignore horizontal faces, the pale projecting caps, the dark plinth,
 // and every slate capping the individual steps of the gable.
 if(dot(wallFace.xy,wallFace.xy)<.9||wallFace.z<.25||wallFace.z>.78)return vec3(1.);
 float u=plane.x,y=p.y,phase=masonryWork.x;
 bool back=p.z< -33.01;
 bool cheek=p.z> -7.31&&abs(p.x)<14.12&&y>16.90&&y<20.29;
 bool head=p.z> -7.31&&y>20.35;
 float storey=back?3.58:3.3016667;
 float lift=storey/6.;
 float datum=.48;
 if(head){datum=20.3815;lift=.493;}
 else if(cheek){
  datum=18.0285;lift=y<datum?.5585:.415375;
 }else if(y>21.96){datum=21.96;lift=.519;}
 // A light lime veil interrupts the bond. Broad patches run across several
 // stones; neither the colour nor the depth of a joint is uniform.
 float veil=fleck(plane*vec2(.293,.42)+vec2(back?13.:1.,5.6));
 float rub=${q==='high'?'fleck(plane*vec2(1.46,2.1)+.81)':'dust'};
 float grit=dust-.5;
 float beds=(y-datum+.014*(rub-.5)+.011*grit)/lift;
 float row=floor(beds);
 float horizontal=(fract(beds+.5)-.5)*lift;
 // A long block and a short one share a reach. Vary their division while
 // keeping a half-lap on alternate rows. Cut the last block at the return.
 float reach=head?2.838:cheek?2.60:2.86;
 float shift=.242*mod(row,2.)+.057*(rnd8(vec2(row,3.8))-.5);
 float chain=(u+.012*grit)/reach+shift;
 float span=floor(chain),part=fract(chain);
 float split=.39+.22*rnd8(vec2(span,row));
 float stone=rnd8(vec2(span*2.+step(split,part),row+2.7));
 float vertical=(part<.23?part:part>.77?part-1.:part-split)*reach;
 float strength=.16+.84*smoothstep(.18,.73,veil+.26*(rub-.5)+.22*grit);
 float joint=.017+.007*(stone-.5);
 float bed=arris(horizontal,joint,pix.y);
 float endJoint=arris(vertical,.014,pix.x);
 float edge=arris(horizontal+.034,.014,pix.y);
 float face=1.-.086+.21*(stone-.5)+.11*(veil-.5)+.07*(rub-.5);
 float recess=strength*(.46*bed+.265*endJoint-.16*edge);
 face*=1.-recess;
 float age=stone-.5;
 if(head){
  // The actual thickness and projection of the slate determine the dark
  // seat below each end of a course. End blocks alternate in length.
  float endX=14.431-.946*clamp(row,0.,14.)-abs(p.x);
  float snub=1.-smoothstep(.96+mod(row,2.)*.38,1.03+mod(row,2.)*.38,endX);
  face+=snub*(.094+.062*age);
  face*=1.-.38*(1.-smoothstep(.0,.23,.446-fract(beds)*lift))*(1.-smoothstep(.86,1.12,endX));
  face*=1.-.19*(1.-smoothstep(.02,.27,y-20.38));
 }else if(cheek){
  // The openings are 1.24 m wide. Accentuate their inward returns and
  // give each a flat, shouldered lintel. No surface crosses the aperture.
  float jamb=abs(mod(p.x+2.6,5.2)-2.6);
  float light=1.-smoothstep(12.1,12.5,abs(p.x));
  float reveal=1.-smoothstep(.60,.84,jamb);
  float within=smoothstep(17.91,18.05,y)*(1.-smoothstep(19.69,19.86,y));
  float band=smoothstep(19.66,19.73,y)*(1.-smoothstep(20.07,20.13,y));
  float join=jamb-.958-.20*(y-19.69);
  float lintel=1.-smoothstep(-.03,.024,join);
  float dress=1.-smoothstep(1.073+.25*mod(row,2.),1.13+.25*mod(row,2.),jamb);
  face+=light*(.084*dress*within+band*(.13*lintel-.46*arris(join,.024,pix.x)));
  face*=1.-light*within*reveal*(.175+.32*smoothstep(.01,.54,-6.564-p.z));
  face*=1.-.37*(1.-smoothstep(.0,.38,20.15-y));
  face*=1.-.30*light*(1.-smoothstep(.67,.89,jamb))*(1.-smoothstep(.0,.23,17.89-y))*step(y,17.90);
 }else if(lateral){
  // The outside pilasters and floor bands cast a short contact shade.
  float pitch=back?4.1:4.4;
  float along=(-p.z-(back?33.:6.6))/pitch-.48;
  float pier=abs(fract(along+.5)-.5)*pitch;
  float between=mod(y-.48,storey);
  if(abs(p.x)>14.55){
   face*=1.-.235*(1.-smoothstep(.292,.55,pier))*(1.-smoothstep(14.619,14.74,abs(p.x)));
   face*=1.-.17*(1.-smoothstep(.0,.19,storey-between));
   if(p.x< -14.55&&!back){
    float j=floor((y+.139)/3.11+.5);
    float right=step(-18.77,p.z);
    if(j==1.||j==3.||j==4.||j==6.){
     face*=bedPrint(vec2(p.z+23.63-9.72*right,y+.139-j*3.11),vec2(.103,.105),
           .20+.056*(j-1.)+.016*right,.905-.032*(j-1.)-.006*right,phase);
    }
   }
  }else{
   float nearEnd=min(abs(p.z+(back?33.:6.6)),abs(p.z+(back?56.92:32.32)));
   face*=1.-.34*(1.-smoothstep(0.,1.16,nearEnd));
  }
 }else{
  float corner=13.90-abs(p.x);
  float lap=.64+.426*mod(row,2.);
  float verticalCut=arris(corner-lap,.017,pix.x);
  face+=.082*(1.-smoothstep(lap-.03,lap+.03,corner))-.33*verticalCut;
  if(p.z< -30.){
   face*=1.-.39*(1.-smoothstep(.0,1.55,corner));
   face*=1.-.25*(1.-smoothstep(.5,1.44,y));
  }else if(p.z> -6.68){
   float i=clamp(floor(p.x/5.2+2.5),0.,3.);
   face*=bedPrint(vec2(p.x+10.4-5.2*i,p.y-15.683),vec2(.121,.230),
        .503+.009*i,.755-.006*i,phase);
  }
 }
 vec3 mineral=vec3(1.+.037*age,.996,.969-.061*age);
 return mix(vec3(1.),mineral*clamp(face,.36,1.28),masonryWork.y);
}
`;
