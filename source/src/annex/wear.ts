import type {Place} from './kit';

// Surface wear is interpretation, fixed to the local joinery. No time input,
// new texture sample or separate decal pass, including the reflected room.
const plaster=`
  if (abs(wall)<.25) {
    vec2 base=vec2(a.x+a.z,a.y);
    float drip=grainA(base*vec2(35.,1.9)+stains*.87);
    float pits=smoothstep(.57,.96,stains*.25+n*.48+drip*.27);
    float wet=(1.-smoothstep(.21,1.51,a.y+.37*(stains-.5)));
    float seam=1.-smoothstep(.01,.29,abs(a.y-H+.54));
    float deposit=(.22+.86*wet+.37*seam)*(.15*stains+.18*drip+.67*n);
    float rub=.11*grainA(base*vec2(2.,46.))*(1.-smoothstep(.2,.81,abs(a.y-.95)));
    diffuseColor.rgb*=vec3(1.02,1.,.985)*(1.08+.23*(n-.5)-.31*pits-rub);
    diffuseColor.rgb*=1.-vec3(.32,.41,.54)*deposit;
    ao*=1.-.21*seam;
  }
  if(a.y>H-.06)ao*=.97+.16*(stains-.58)-.19*(1.-smoothstep(.09,.95,wall));`;

const foyer=`
  vec2 stepAt=vec2(abs(a.x)-7.8,a.z+1.99);
  vec2 seatAt=vec2((abs(a.x)-12.95)*.62,a.z+2.16);
  ao*=1.-.72*exp(-3.6*dot(stepAt,stepAt))-.65*exp(-2.9*dot(seatAt,seatAt));
  float path=1.-smoothstep(.36,1.86,abs(a.z+.18+.3*(stains-.5)));
  diffuseColor.rgb*=1.+(.04+.22*n)*path-.18*(1.-path)*stains;
  diffuseColor.rgb+=vec3(.074,.032,.012)*path*smoothstep(.33,.89,n);
`;
const vestibule=`
  vec2 col=vec2(lintel-2.6,abs(a.z)-2.33);
  ao*=1.-.79*exp(-3.8*dot(col,col));
  // The band of carriage dirt narrows away from the entrance.
  float track=1.-smoothstep(.21,1.77,abs(a.x-.21*a.z)+.62*(n-.53));
  float speck=grainA(a.xz*vec2(24.,12.));
  float grit=smoothstep(.24,.75,.38*speck+.62*n)*(.64+.36*stains);
  diffuseColor.rgb*=1.-vec3(.47,.54,.56)*grit*track;
  diffuseColor.rgb*=1.-.18*grit*(1.-smoothstep(.32,1.,wall));
`;
const dance=`
  // Muted blade-shaped sweeps from repeated pivots and a scatter of resin
  // near the stand, deliberately broken up by the grain of the boards.
  vec2 board=a.xz;
  float dust=grainA(board*vec2(39.,18.));
  float fine=hashA(floor(board*216.));
  vec2 p=board-vec2(-3.42,-.87);
  float chalk=1.-smoothstep(.04,.59,length(p*vec2(.89,1.49))+.13*(n-.5));
  float tray=length(max(abs(board-vec2(-3.77,-1.175))-vec2(.12,.082),0.));
  ao*=1.-.67*exp(-26.*tray);
  vec2 lane=vec2(abs(a.x)-3.91,a.z);
  float route=(1.-smoothstep(.17,1.2,abs(lane.x+.4*(n-.5))))*(.5+.5*stains);
  float wear=.19*route+.053*dust+.13*chalk;
  float centreWear=exp(-.116*dot(board,board));
  float scratch=grainA(board*vec2(1.53,77.));
  float arcs=0.;
  for(int i=0;i<3;i++){
    vec2 q=board-vec2(-2.71+float(i)*2.13,.67-cos(float(i)*3.)*1.08);
    float radius=length(q*vec2(1.,1.34));
    float edge=abs(radius-(.84+.13*float(i)));
    float cut=1.-smoothstep(.0,.079,edge);
    arcs+=cut*(.26+.74*smoothstep(.23,.62,n))*smoothstep(-.49,.28,q.x*q.y+stains);
  }
  float sweep=.24*arcs*(.52+.48*scratch);
  ao*=1.-.21*route-.31*sweep;
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.73,.49,.27),wear+.077*centreWear+sweep);
  diffuseColor.rgb+=vec3(.64,.49,.31)*(chalk*(.24*dust+.32*max(0.,fine-.38))+.05*route*dust);
  diffuseColor.rgb*=1.-.34*route*smoothstep(.54,.95,scratch);
`;
const furniture=`
  vec2 bench=a.xz-vec2(-13.251,-1.998);
  float fold=length(bench);
  float fan=(1.-smoothstep(.333,.398,fold))*smoothstep(-.055,.036,.846*bench.x-.53*bench.y)*
    (1.-smoothstep(-.025,.038,bench.y-.14*bench.x));
  ao*=1.-fan*.66-.29*exp(-255.*dot(bench,bench));
  diffuseColor.rgb*=.91+.17*n-.17*stains+.21*grainA(a.xz*vec2(8.,95.));
`;
const counter=`
  if(abs(a.y-1.0755)<.002&&abs(a.x-2.49)<1.09&&abs(a.z+.24)<.402){
    vec2 bell=a.xz-vec2(2.029,-.338);
    float catchment=length(max(abs(a.xz-vec2(2.49,.004))-vec2(.239,.121),0.));
    float book=length(max(abs(a.xz-vec2(2.573,-.422))-vec2(.32,.137),0.));
    ao*=1.-.74*exp(-91.*dot(bell,bell));
    ao*=.99-.66*exp(-19.*book)-.42*exp(-32.*catchment);
  }
  if(abs(a.x-2.49)<1.04&&abs(a.z+.24)<.435&&a.y<1.09){
    float grain=grainA((a.xy+a.zy*.46)*vec2(81.,2.3)+n*.67);
    diffuseColor.rgb*=.864+.19*grain+.075*stains;
  }
`;

export function wear(place:Place,mode:string){
  if(mode==='floor')return place==='dance'?dance:place==='vestibule'?vestibule:foyer;
  if(mode==='plaster')return plaster+(place==='vestibule'?counter:'');
  if(mode==='upholstery')return furniture;
  if(mode==='velvet')return `
    float nap=grainA(xy*vec2(86.,7.));
    diffuseColor.rgb*=.76+.27*nap+.22*n;`;
  if(mode==='gold')return `
    diffuseColor.rgb*=vec3(.83,.78,.73)+vec3(.26,.34,.33)*stains+.098*n;`;
  return '';
}

export const silver=`
  float edge=min(abs(abs(a.x)-3.81),abs(a.y+.083));
  float bloom=(1.-smoothstep(.03,.55,edge+.17*(n-.5)))*grainA(a.xy*vec2(54.,27.));
  float haze=.19*grainA(a.xy*vec2(39.,1.7))*(1.-smoothstep(.04,.96,a.y));
  vec2 wipe=(a.xy-vec2(-2.33,.33))*vec2(.68,1.);
  float sweep=(1.-smoothstep(.014,.35,abs(length(wipe)-.93)))*smoothstep(-.13,.51,wipe.x);
  float watermark=.061*sweep*grainA(vec2(length(wipe)*94.,wipe.x*3.));
  diffuseColor.a=clamp(diffuseColor.a+.26*bloom+.61*haze-watermark,0.,.87);
  diffuseColor.rgb*=1.-.54*bloom;`;
