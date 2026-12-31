import type {Object3D,PerspectiveCamera} from 'three';
import type {Quality} from '../contracts';

/** Single-frame test for the suspended brass and faceted pendants.
 * The application owns the post material. This module returns a source
 * string and uniforms only, without modifying an asset, renderer or clock. */
const code=`
 uniform vec4 lampClip;
 uniform vec4 lampOrigin;
 float lampY(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
 float lampContrast(float y){return y/(.22+y);}
 float lampRidge(float a,float m,float b){
  float dl=m-lampContrast(a),dr=m-lampContrast(b);
  return dl*dr>0.?min(abs(dl),abs(dr)):0.;
 }
 float lampWeight(){
  if(lampOrigin.w<=0.||splitX>=0.||timeWipe>0.||roomBounds.x>0.||
     smokeA.x>0.||skyBreach.x>0.)return 0.;
  if(any(lessThan(uvq,lampClip.xy))||any(greaterThan(uvq,lampClip.zw)))return 0.;
  float depth=texture2D(distanceA,uvq).r;
  vec4 last=inverseEye*vec4(uvq*2.-1.,depth*2.-1.,1.);
  vec3 p=last.xyz/last.w-lampOrigin.xyz;
  if(dot(p.xz,p.xz)>5.29||p.y>3.22)return 0.;
  // The unlit lower hoop spans .62 +/- .056 m from the base. Retain
  // its broad reflected ribbon. Fade in below the first burners at 1.24.
  return smoothstep(.70,1.04,p.y);
 }
 vec3 lampFootprint(vec3 center){
  vec2 du=vec2(stepPx.x,0.),dv=vec2(0.,stepPx.y);
  vec3 l=texture2D(sourceMap,uvq-du).rgb,r=texture2D(sourceMap,uvq+du).rgb;
  vec3 d=texture2D(sourceMap,uvq-dv).rgb,u=texture2D(sourceMap,uvq+dv).rgb;
  float mid=lampContrast(lampY(center));
  float x=lampRidge(lampY(l),mid,lampY(r)),y=lampRidge(lampY(d),mid,lampY(u));
  // Two-by-two highlights can fill one adjacent sample in both axes.
  // Their diagonal still has two shoulders. No linear step has either.
  vec3 lo=x>y?l:d,hi=x>y?r:u;
  float ridge=max(x,y);
  vec3 sw=texture2D(sourceMap,uvq-du-dv).rgb,ne=texture2D(sourceMap,uvq+du+dv).rgb;
  vec3 nw=texture2D(sourceMap,uvq-du+dv).rgb,se=texture2D(sourceMap,uvq+du-dv).rgb;
  float diag=.78*lampRidge(lampY(sw),mid,lampY(ne));
  if(diag>ridge){lo=sw;hi=ne;ridge=diag;}
  diag=.78*lampRidge(lampY(nw),mid,lampY(se));
  if(diag>ridge){lo=nw;hi=se;ridge=diag;}
  float a=lampOrigin.w*smoothstep(.08,.38,ridge);
  if(a<=0.)return center;
  float wc=(1.-a)/(.26+lampY(center)),wl=.5*a/(.26+lampY(lo)),wh=.5*a/(.26+lampY(hi));
  return (wc*center+wl*lo+wh*hi)/(wc+wl+wh);
 }
 // The existing halo integrates eight radial directions. A single
 // saturated sample must not repaint a dark strut several pixels away.
 // Limit only the strongest directional contribution relative to the
 // support provided by the other seven. The visible light source is
 // unaffected by this shoulder.
 vec3 lampHalo(vec3 center,vec3 total,vec3 peak){
  vec3 rest=max(vec3(0.),total-peak);
  float background=lampY(rest);
  float shoulder=.62+3.*background;
  float excess=max(0.,lampY(peak)-shoulder);
  float dark=1.-smoothstep(.012,.15,lampY(center));
  float single=dark*(1.-smoothstep(.75,3.,background))*excess/(shoulder+excess);
  return total-peak*single;
 }
`;

export function createOpticalTrial(source:string,quality:Quality){
 const hook='vec3 c=shotColor(uvq);',main='void main(){';
 if(!source.includes(hook)||!source.includes(main)||source.includes('lampFootprint('))throw Error('Incompatible optical trial input');
 const samples='glow(uvq+dv*(1.5+.36*float(i)))+glow(uvq+dv*(5.+float(i)))*.62;';
 const spoke='b+='+samples;
 const halo='c+=b*bloom*.081;';
 if(!source.includes(spoke)||!source.includes(halo))throw Error('Missing halo in optical trial input');
 const fragmentShader=source.replace(main,code+main)
  .replace(hook,hook+' float lampActive=lampWeight();vec3 lampPeak=vec3(0.);if(lampActive>0.)c=mix(c,lampFootprint(c),lampActive);')
  .replace(spoke,'vec3 lampPair='+samples+' b+=lampPair; lampPeak=max(lampPeak,lampPair);')
  .replace(halo,'if(lampActive>0.)b=mix(b,lampHalo(c,b,lampPeak),lampActive); '+halo);
 const clip=new Float32Array(4),origin=new Float32Array(4);
 const uniforms={lampClip:{value:clip},lampOrigin:{value:origin}};
 // Compute the screen rectangle in GL's bottom-up UV coordinates. The
 // second gate uses the existing depth to exclude stage or walls in gaps.
 function prepare(body:Object3D,camera:PerspectiveCamera,enabled:boolean,level:Quality=quality){
  origin[3]=0;
  if(!enabled)return;
  for(let o:Object3D|null=body;o;o=o.parent)if(!o.visible)return;
  const m=body.matrixWorld.elements,ox=m[12],oy=m[13],oz=m[14];
  if(Math.abs(oy-9.45)>.03)return;
  const c=camera.matrixWorldInverse.elements,k=camera.projectionMatrix.elements;
  let left=1,right=0,bottom=1,top=0;
  for(let i=0;i<8;i++){
   const x=ox+(i&1?2.3:-2.3),y=oy+(i&2?3.22:-.06),z=oz+(i&4?2.3:-2.3);
   const d=-(c[2]*x+c[6]*y+c[10]*z+c[14]);if(d<=0)return;
   const u=.5+.5*(k[0]*(c[0]*x+c[4]*y+c[8]*z+c[12])/d-k[8]);
   const v=.5+.5*(k[5]*(c[1]*x+c[5]*y+c[9]*z+c[13])/d-k[9]);
   left=Math.min(left,u);right=Math.max(right,u);bottom=Math.min(bottom,v);top=Math.max(top,v)
  }
  if(left>=right||bottom>=top)return;
  clip[0]=left;clip[1]=bottom;clip[2]=right;clip[3]=top;
  origin[0]=ox;origin[1]=oy;origin[2]=oz;
  origin[3]=level==='low'?.54:.32;
 }
 return {fragmentShader,uniforms,prepare}
}
