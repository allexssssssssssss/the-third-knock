import * as T from 'three';
import {clamp,ease,seeded} from './math';
/** A cold trace for the rehearsal. Illustrates the remaining geometric
 * opening alone. The real run uses the compartment transport model. */
export class Draught{
 private pos=new Float32Array(128*3);
 private seed=new Float32Array(128*4);
 private opacity=new Float32Array(128);
 readonly root:T.Points<T.BufferGeometry,T.ShaderMaterial>;
 constructor(){
  const next=seeded(884);
  for(let i=0;i<this.seed.length;i++)this.seed[i]=next();
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(this.pos,3).setUsage(T.DynamicDrawUsage));
  geometry.setAttribute('soft',new T.BufferAttribute(this.opacity,1).setUsage(T.DynamicDrawUsage));
  const mat=new T.ShaderMaterial({uniforms:{screen:{value:1},clock:{value:0}},transparent:true,depthWrite:false,
   vertexShader:`uniform float screen;attribute float soft;varying float shade;varying vec3 loc;void main(){
    loc=position;
    vec4 pos=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*pos;
    gl_PointSize=clamp((.57+soft*.81)*screen*projectionMatrix[1][1]/max(.1,-pos.z),2.,175.);shade=soft;
   }`,
   fragmentShader:`varying float shade;varying vec3 loc;uniform float clock;
    float randomValue(vec2 v){vec3 p=fract(v.xyx*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
    float ps(vec2 p){vec2 q=floor(p),t=fract(p);t=t*t*(3.-2.*t);
      return mix(mix(randomValue(q),randomValue(q+vec2(1.,0.)),t.x),mix(randomValue(q+vec2(0.,1.)),randomValue(q+vec2(1.)),t.x),t.y);}
    void main(){
    vec2 p=gl_PointCoord-.5;
    vec2 s=vec2(loc.x+2.2*p.x,loc.y-2.2*p.y)+vec2(loc.z*.15-clock*.19,-clock*.68);
    float w=ps(s*2.43);s+=vec2(w*.43,-w*.37);
    float n=ps(s*4.1)*.55+ps(s*8.2)*.26+ps(s*17.23)*.19;
    p.y*=1.17;float t=clamp(1.-dot(p,p)*4.,0.,1.);
    gl_FragColor=vec4(mix(vec3(.23,.32,.38),vec3(.73,.79,.74),n),shade*t*t*.31*smoothstep(.21,.81,n));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`});
  const points=this.root=new T.Points(geometry,mat);
  points.renderOrder=10;points.frustumCulled=false;points.visible=false;
  points.name='cold_draught_test';points.userData.evidence='invented'
 }
 apply(t:number,gap:number,height:number){
  const m=this.root;
  m.visible=gap>.001&&t>0;
  if(!m.visible)return;
  m.material.uniforms.screen.value=height*.74;m.material.uniforms.clock.value=t;
  const level=Math.min(.4*gap,1.22);
  for(let i=0,j=0;i<this.opacity.length;i++,j+=4){
   const a=this.seed[j],b=this.seed[j+1],c=this.seed[j+2],d=this.seed[j+3];
   const life=2.26+.76*b;
   const age=t-(.28+d*1.92);
   const p=age<0?0:(age%life)/life;
   const z=-1.1+p*(5.65+1.67*c),up=clamp((z-.4)/4);
   const side=(i%3-1)*2.84;
   this.pos[3*i]=side+(a-.5)*1.76+.33*Math.sin(6.45*p+c*5.23);
   this.pos[3*i+1]=level*(.58+.88*b)+up*up*(2.72+1.6*a)+.16*Math.cos(p*5.4+d*4.3);
   this.pos[3*i+2]=z;
   this.opacity[i]=ease(.01,.25,p)*(1-ease(.62,1,p))*(.56+.42*d)*clamp(gap/.85)
  }
  m.geometry.attributes.position.needsUpdate=true;
  m.geometry.attributes.soft.needsUpdate=true
 }
 dispose(){this.root.removeFromParent();this.root.geometry.dispose();this.root.material.dispose()}
}
