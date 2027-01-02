import type * as T from 'three';
import {tearLine} from './field';

type StageShader=Parameters<T.Material['onBeforeCompile']>[0];

// Retain the original volume intersections, number of samples, turbulence,
// integrator and colour ramp. Restrict energy to a tapered, swept surface
// over the combustible edge inside each volume, instead of a radial core.
const curtain=`
    bool west=w.x<axis;
    vec4 hem=west?foyerLeft:foyerRight;
    if(hem.w<.002)continue;
    // A pair at -5.2, two opposed skirts at the +2.6 pilaster.
    float dx=axis<0.?abs(w.x-axis):2.6-abs(w.x-axis);
    float v0=hem.y;
    float sag=hem.z;
    float loose=smoothstep(.14,.41,v0);
    float u=(dx+sag*loose*.27-hem.x)/max(.17,1.91-hem.x);
    float fold=cos(6.283185*(4.*u+.16*sin(7.*v0+u*3.)));
    float foldD=v0-.36;
    float tie=exp(-foldD*foldD/.017);
    float rip=.5+.5*sin(14.3*w.x+1.7*(.22+4.9*v0));
    float x0=axis<0.?axis+sign(w.x-axis)*(.66+1.25*u)
                     :axis+sign(w.x-axis)*(1.94-1.25*u);
    float y0=.22+4.9*v0+.042*fold-sag*(.17+.36*loose+.085*rip);
    y0+=smoothstep(.0,.073,v0)*(tearLine(x0)-.10);
    float z0=2.54+.137*fold*(1.-.76*tie)-.065*sin(4.*v0+u)-sag*(.12+.08*rip);
    float h0=w.y-y0;
    float maxH=.46+2.97*drive;
    if(h0<-.025||h0>maxH)continue;
    float h=max(h0/maxH,0.);
    float around=(1.-smoothstep(.48+.093*h,.58+.17*h,abs(u-.5)))*hem.w;
    if(around<.001)continue;
    float across=w.x*1.41+z0;
    float lateral=w.z-z0+.045+h*.29;
    float thickness=.235+.235*drive;
    float wick=.50+.50*fold;
    float draw=.29+.28*drive;
`;

const doorway=`
    float dx=abs(w.x-axis);
    // The leaf hinge at Z=-2.975 follows the existing outward rotation.
    // A short run of parquet is visible in front of that timber sill.
    vec2 foot=vec2(dx,w.z)-foyerLeaf;
    float h0=w.y-.012;
    float strength=.73+.27*sin(axis*3.47+1.81*sign(w.x-axis)+4.12);
    float maxH=.42+(1.81+2.39*strength)*drive;
    if(h0<0.||h0>=maxH)continue;
    float h=h0/maxH;
    // Flames start in the jamb, mushroom into the door head and split
    // around the open leaf as they meet the hot layer.
    float tongue=foot.x+.25*h+.123*sin(1.6*sec+axis+h*8.);
    float acrossLeaf=abs(tongue);
    float spill=smoothstep(.42,.95,drive)*smoothstep(.02,.5,h+.29);
    float around=1.-smoothstep(.16+.20*spill,.47+.31*drive+.42*spill,acrossLeaf);
    if(around<.001)continue;
    float across=(w.z+3.)*1.47+w.x;
    float lateral=foot.y-.21-.57*h-.10*sin(4.4*h+2.*sec+axis);
    float thickness=.34+.23*drive;
    float wick=strength;
    float draw=.45+.34*drive;
`;

// Narrow fluctuations across the grain, slower vertical advection. The
// heavy base breaks up quickly into independent rising fingers.
const body=`
    float window=1.-smoothstep(.82,.995,max(abs(q.x*2.-1.),abs(q.z*2.-1.)));
    float tip=1.-smoothstep(.73,1.,h);
    if(window*tip<.001)continue;
    vec3 stream=vec3(across*4.82+axis,w.y*1.85-2.89*sec,w.z*4.21+w.x*.93);
    float wave=n3(stream*.57+vec3(.08*sec,1.57,7.2));
    stream+=1.86*vec3(sin(wave*6.+.85*sec+1.8*w.y),.48*wave,cos(.8*w.y+2.1*sec+w.x));
    float arc=h*(.17+.54*wave);
    float wake=lateral+(wave-.52)*(.23+.66*h);
    float fillet=thickness*(1.-.59*h);
    float veil=1.-smoothstep(.11*fillet,fillet,abs(wake));
    if(veil<.001)continue;
    stream.x+=arc*3.2+.59*(wave-.5);
    float wriggle=boil(stream+vec3(.29*sec,.37*sec,-.04*sec));
    float fine=n3(stream*vec3(2.01,1.83,1.49)+vec3(3.,.44*sec,7.9));
    float fibre=.61*wriggle+.25*fine+.14*wave;
    float lip=(1.-smoothstep(.009,.14,h))*(.18+.51*wave)*(.32+.85*wick);
    float draft=.46+.68*wave+2.46*(fibre-.48)+.95*(fine-.5)+.27*wick-h*1.09;
    float streak=smoothstep(.26,.53+.19*h,fibre+.086*lip+.06*(wick-.5));
    float energy=(draft+.54*lip)*streak*veil*around*window*tip*smoothstep(-.004,.043,h0);
    float intensity=draw*drive*(2.7+1.03*(1.-drive));
`;

export function tongueShader(s:StageShader,cloth:boolean){
 const a=s.fragmentShader.indexOf('float height=q.y;');
 const b=s.fragmentShader.indexOf('float a=(1.-exp(-max(0.,energy-',a);
 if(a<0||b<=a)throw Error('Missing foyer volume integration hook');
 const intro=cloth?tearLine+'uniform vec4 foyerLeft,foyerRight;':'uniform vec2 foyerLeaf;';
 s.fragmentShader=intro+'\n'+s.fragmentShader.slice(0,a).replace('offset=rnd(', 'offset=.25+.50*rnd(')+`
    float drive=sqrt(clamp(level,0.,1.));
    float axis=lo.x+.5*span.x;
 `+(cloth?curtain:doorway)+body+s.fragmentShader.slice(b)
}
