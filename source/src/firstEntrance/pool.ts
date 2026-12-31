import {BufferGeometry,Float32BufferAttribute,Matrix4,Mesh,ShaderMaterial,Vector3} from 'three';
import {entrancePoint,floor,type Pose} from './pose';
import {ease} from '../director/math';

// A local footprint on the actual raked deck. The cold practical is
// the same one as Stage.flame in the voluntary evening. Project the
// limbs individually so a moving wrist takes its shadow with it.
const source=new Vector3(-2.2,5.6,-4.5).sub(new Vector3(...entrancePoint));
const lightHeight=source.y-floor(source.z);
const fragment=`
varying vec2 deck;
uniform float gain;
uniform vec3 joints[14];

float castEdge(vec2 p, vec3 a, vec3 b, float penumbra) {
 vec2 v=b.xy-a.xy;
 float t=clamp(dot(p-a.xy,v)/max(dot(v,v),.00001),0.,1.);
 float d=distance(p,a.xy+t*v)-mix(a.z,b.z,t);
 return 1.-smoothstep(-penumbra,penumbra,d);
}
void main() {
 vec2 p=deck;
 float shade=castEdge(p,joints[0],joints[1],.031);
 shade=max(shade,castEdge(p,joints[1],joints[2],.067));
 shade=max(shade,castEdge(p,joints[2],joints[3],.090));
 shade=max(shade,castEdge(p,joints[3],joints[4],.116));
 shade=max(shade,castEdge(p,joints[4],joints[5],.119));
 for(int i=6;i<=10;i+=4){
   shade=max(shade,castEdge(p,joints[i],joints[i+1],.079));
   shade=max(shade,castEdge(p,joints[i+1],joints[i+2],.077));
   shade=max(shade,castEdge(p,joints[i+2],joints[i+3],.084));
 }
 vec2 base=vec2(p.x-.05,p.y+.065);
 float seam=length(base*vec2(2.26,2.50));
 float contact=1.-smoothstep(.72,1.26,seam);
 vec2 bias=vec2(p.x-.212,p.y+.439);
 float train=1.-smoothstep(.64,1.32,length(vec2(bias.x+.34*bias.y,bias.y)*vec2(3.57,2.49)));
 float shadow=max(.84*max(contact,train),shade*.66);
 vec2 pool=vec2(.81*p.x+.58*p.y,.81*p.y-.58*p.x);
 float lamp=(1.-smoothstep(.62,1.07,length(pool*vec2(.571,.722))))*gain;
 float alpha=shadow*(.47+.53*gain);
 float poolAlpha=lamp*.176*(1.-alpha);
 float coverage=alpha+poolAlpha;
 vec3 colour=(vec3(.007,.003,.009)*alpha+vec3(.58,.418,.326)*poolAlpha)/max(.0001,coverage);
 gl_FragColor=vec4(colour,coverage);
 #include <colorspace_fragment>
}`;
export function lightPool(p:Pose){
 const v=new Vector3(),joints=Array.from({length:14},()=>new Vector3());
 const project=(id:number,r:number,x:number,y:number,z:number,base?:Matrix4)=>{
  v.set(x,y,z);
  if(base)v.applyMatrix4(base);
  const scale=lightHeight/(lightHeight-v.y+floor(v.z));
  const q=joints[id];
  q.set(source.x+(v.x-source.x)*scale,source.z+(v.z-source.z)*scale,r*scale)
 };
 const gain={value:0};
 const mat=new ShaderMaterial({transparent:true,depthWrite:false,uniforms:{joints:{value:joints},gain},
  vertexShader:`varying vec2 deck;
   void main(){
    deck=position.xz;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,fragmentShader:fragment});
 mat.name='entrance_raked_light';
 const geo=new BufferGeometry();
 const pts=[];
 for(const x of [-2,2])for(const z of [-2,2])pts.push(x,floor(z)+.0023,z);
 geo.setAttribute('position',new Float32BufferAttribute(pts,3));geo.setIndex([0,1,2,1,3,2]);
 const mesh=new Mesh(geo,mat),hand=new Matrix4();
 mesh.name='entrance_shadow_and_light';mesh.renderOrder=1;
 function move(t:number){
  gain.value=ease(19.52,20.86,t);
  project(0,.387,.025,.013,-.012);
  project(1,.304,.011,.384,.016);
  project(2,.177,.015,.864,.001);
  project(3,.148,.012,1.066,.013,p.chest);
  project(4,.160,-.012,1.32,.018,p.chest);
  hand.multiplyMatrices(p.chest,p.head);
  project(5,.105,0,.033,.012,hand);
  for(let i=0;i<2;i++){
   const k=i===0?p.lead:p.reply,a=i*4+6;
   project(a,.058,k.shoulder.x,k.shoulder.y,k.shoulder.z,p.chest);
   project(a+1,.041,k.elbow.x,k.elbow.y,k.elbow.z,p.chest);
   project(a+2,.026,k.wrist.x,k.wrist.y,k.wrist.z,p.chest);
   hand.multiplyMatrices(p.chest,k.palm);
   project(a+3,.035,0,0,.123,hand)
  }
 }
 return {mesh,move}
}
