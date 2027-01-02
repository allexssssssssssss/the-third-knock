import * as T from 'three';
import {bindScan,reliefGLSL} from '../surfaces/scans';
import type {Quality} from '../contracts';
import {seeded} from './math';

// Inverse projection of the sun onto the temporary arched opening in the
// rear wall. The deck, dust and air all see the same opening and transoms.
const aperture=`
float windowLight(vec3 p,float blur) {
 vec2 q=p.xy+vec2(-.515,.44)*(p.z+10.2)-vec2(-4.85,5.55);
 float edge=max(length(vec2(q.x,max(q.y,0.)))-1.68,-q.y-3.48);
 float lit=1.-smoothstep(-blur,blur,edge);
 float bars=min(abs(q.x),min(abs(q.y),abs(q.y+1.73)));
 lit*=.19+.81*smoothstep(.025,.119+blur,bars);
 float brace=abs(q.x-.9*q.y-1.06);
 lit*=.22+.78*smoothstep(.065,.23+blur,brace);
 return lit;
}
`;

/** One linear-light shader for the fixed set. Air is integrated only as far
 * as the surface being drawn, so the timbers cut through the shafts without
 * depth copies, transparent planes or a shadow-map pass. */
export function setMaterial(q:Quality){
 const m=new T.ShaderMaterial({
  defines:{SAMPLES:q==='high'?12:8},
  vertexShader:`
  attribute vec3 pigment;
  attribute vec3 cut;
  varying vec3 P,N,albedo,board;
  void main(){
   P=position;N=normal;albedo=pigment;board=cut;
   gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
  }`,
  fragmentShader:`
  varying vec3 P,N,albedo,board;
  uniform sampler2D woodCut,paleStone;
  ${reliefGLSL}
  ${aperture}
  float hash2(vec2 p){
   vec3 r=fract(p.xyx*vec3(.1031,.0973,.1013));
   r+=dot(r,r.yzx+33.33);
   return fract((r.x+r.y)*r.z);
  }
  float grain(vec2 p){
   vec2 f=fract(p),i=floor(p);
   f=f*f*(3.-2.*f);
   return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+1.),f.x),f.y);
  }
  float footprint(vec2 p,vec2 r,float w){
   return 1.-smoothstep(-w,w,max(abs(p.x)-r.x,abs(p.y)-r.y));
  }
  float floorShade(vec2 p){
   // The top casts a long angular shadow. Close ambient occlusion keeps
   // the four feet grounded even where direct light misses the bench.
   vec2 st=p-vec2(.97,1.84);
   float top=footprint(st,vec2(1.62,.41),.15);
   float people=0.;
   for(int i=0;i<2;i++){
    float side=float(i)*2.-1.;
    float z=p.y+.58;
    vec2 h=vec2(p.x-.515*z-side*.82,z-1.86);
    people=max(people,1.-smoothstep(.84,1.23,length(h/vec2(.32,1.94))));
    for(int j=0;j<2;j++){
     vec2 leg=p-vec2(side*1.186,.012+.171*(float(j)*2.-1.));
     leg.x-=leg.y*.515;
     top=max(top,footprint(leg-vec2(0.,.83),vec2(.091,.83),.072));
    }
   }
   return 1.-.91*max(people,top);
  }
  void main(){
   vec3 n=normalize(N);
   float kind=board.z;
   vec2 uv=board.xy;
   float rough=grain(uv*vec2(3.,6.));
   float fleck=grain(uv*71.);
   vec3 ray=P-cameraPosition;
   float d=length(ray);
   float stroke=1.-smoothstep(.004,.034,length(fwidth(uv)));
   float sunlight=windowLight(P,.13);
   if(P.y<.055){
    sunlight*=floorShade(P.xz);
    float stool=footprint(P.xz-vec2(2.087,.311),vec2(.296,.42),.18);
    sunlight*=1.-.79*stool;
    vec2 pier=P.xz-vec2(P.x<0.?-3.35:2.65,-2.67);
    float shadow=footprint(vec2(pier.x-.515*pier.y,pier.y-1.81),vec2(.123,1.81),.144);
    sunlight*=1.-.88*shadow;
   }
   vec3 shaftWood=texture2D(woodCut,uv*vec2(.47,1.03)).rgb;
   vec3 grains=texture2D(paleStone,uv*vec2(.763,.719)).rgb;
   float grainLevel=mix(fibreY(shaftWood),fibreY(grains),step(.5,kind));
   vec3 textureN=reliefNormal(n,P,grainLevel,kind<.5?.004:.016);
   n=normalize(mix(n,textureN,1.-step(1.5,kind)));
   float lambert=max(0.,dot(n,normalize(vec3(-.515,.44,-1.))));
   float ao=(.57+.43*smoothstep(.0,.68,P.y))*(.47+.53*smoothstep(-9.8,-1.,P.z));
   float sky=.22+.37*max(n.y,0.)+.071*n.z;
   vec3 wash=vec3(.57,.72,.95)*sky*ao;
   vec3 bounce=vec3(.18,.104,.059)*(.78-.26*n.y)*ao;
   vec3 light=.53*wash+.71*bounce+sunlight*vec3(1.37,1.03,.68)*(.21+lambert);
   vec3 c=albedo*light;
   if(kind<.5){
    c*=vec3(.275,.304,.381)+min(vec3(1.11),shaftWood*vec3(1.37,1.94,2.54));
   }else if(kind<1.5){
    c*=.49+min(vec3(.76),grains*1.56);
   }
   if(kind<.5){
    float line=uv.y+.008*(rough-.5)+.005*sin(2.19*uv.x);
    float flux=grain(vec2(1.38*uv.x,line*43.));
    float lath=grain(vec2(4.5*uv.x,line*182.));
    c*=.63+.44*flux+.21*rough+.12*fleck+stroke*(lath-.5)*.5;
    c*=.77+.23*smoothstep(.003,.095,P.y);
    if(P.y<.001){
     c*=1.-.69*footprint(P.xz-vec2(1.94,-.121),vec2(.248,.23),.118);
    }
    if(P.y>.733&&P.y<.776)c*=1.-.84*footprint(P.xz-vec2(1.95,-.121),vec2(.213,.113),.068);
    if(P.y<.001){
     float under=footprint(P.xz+vec2(0.,.22),vec2(1.5,.61),.62);
     float lumber=footprint(abs(P.xz)-vec2(2.95,.87),vec2(.32,1.18),.42);
     c*=1.-.64*lumber;
     c*=1.-.46*under;
    }
   }else if(kind<1.5){
    c*=.64+.39*rough+.22*fleck+.13*grain(uv*18.);
   }else if(kind>2.5){
    vec2 panes=P.xy+vec2(4.84,-4.);
    float scatter=grain(panes*2.);
    float edge=1.-smoothstep(.0,.027,min(abs(fract(panes.x*2.43+.5)-.5),abs(fract(panes.y*1.724+.5)-.5)));
    c=mix(vec3(2.28,1.91,1.57),vec3(1.28,1.74,2.44),smoothstep(1.7,7.3,P.y));
    c*=.72+.46*scatter-.48*edge;
   }
   vec3 air=vec3(.105,.154,.204);
   c=mix(c,air,min(.21,.00048*d*d));
   float volume=0.;
   vec3 stepP=ray/float(SAMPLES);
   vec3 p=cameraPosition+.5*stepP;
   float blur=.13+.28*length(stepP.xy+stepP.z*vec2(-.515,.44));
   if(P.z<-.1){
    for(int i=0;i<SAMPLES;i++){
     volume+=windowLight(p,blur)*smoothstep(.1,2.,-p.z);
     p+=stepP;
    }
   }
   c+=vec3(.042,.035,.025)*volume*length(stepP);
   gl_FragColor=vec4(c,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`
 });
 m.uniforms.woodCut=bindScan(m,'oak');m.uniforms.paleStone=bindScan(m,'plaster');
 return m
}

export function workshopLight(quality:Quality){
 const root=new T.Group();
 root.name='light_from_the_open_bay';
 const key=new T.DirectionalLight(0xffe2b5,3.63);
 key.position.set(-.515,.44,-1);
 const fill=new T.DirectionalLight(0xffede2,.94);
 fill.position.set(4.4,3.9,3.3);
 // Light off the plane and the pale strip of freshly cut timber reaches
 // under the master's brow. A cooler edge separates his reaching hand
 // from the dark rail without whitening the light from the rear window.
 const bounce=new T.DirectionalLight(0xffe8d3,.72);
 bounce.position.set(-1.27,.48,1.64);
 const edge=new T.DirectionalLight(0xcce2fc,1.27);
 edge.position.set(1.52,.65,-2.66);
 root.add(key,fill,bounce,edge,new T.HemisphereLight(0xc9dfff,0xc08a60,.69));
 const noise=seeded(182111),n=quality==='high'?1240:670;
 const points=new T.BufferGeometry(),dust=new Float32Array(n*3);
 for(let i=0;i<n;i++){
  const z=1.12-8.21*noise();
  dust[3*i]=.515*z+3.87*(noise()-.45);
  dust[3*i+1]=-.44*z+3.25*noise()-.68;
  dust[3*i+2]=z
 }
 points.setAttribute('position',new T.BufferAttribute(dust,3));
 const motes=new T.ShaderMaterial({
  blending:T.AdditiveBlending,transparent:true,depthWrite:false,
  uniforms:{phase:{value:0},focus:{value:1}},
  vertexShader:`
   uniform float phase,focus;
   varying float brightness;
   ${aperture}
   void main(){
    float k=dot(position,vec3(17.3,7.6,36.));
    vec3 p=position+vec3(.11*sin(phase+k),.09*cos(phase+k*2.)+.023*sin(phase*3.+k),.06*cos(phase*2.+k));
    vec4 mv=viewMatrix*vec4(p,1.);
    float size=fract(sin(k)*73.915);
    brightness=windowLight(p,.18)*(.3+.7*size)*(.75+.25*sin(k+phase*3.))
     *smoothstep(.35,1.15,-mv.z)*smoothstep(.04,.45,p.y);
    gl_Position=projectionMatrix*mv;
    gl_PointSize=clamp(focus*(.72+size*2.)/max(.6,-mv.z),1.,3.1);
   }`,
  fragmentShader:`
   varying float brightness;
   void main(){
    vec2 d=gl_PointCoord-.5;
    gl_FragColor=vec4(1.,.79,.46,.56*brightness*(1.-smoothstep(.0,.23,dot(d,d))));
   }`
 });
 const cloud=new T.Points(points,motes);cloud.name='airborne_sawdust';cloud.frustumCulled=false;
 root.add(cloud);
 return {root,apply(t:number,c:T.Camera){
  motes.uniforms.phase.value=t*Math.PI/4;
  motes.uniforms.focus.value=.78*Math.abs(c.projectionMatrix.elements[5])
 },dispose(){points.dispose();motes.dispose()}}
}
