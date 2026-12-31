import {Mesh,PlaneGeometry,ShaderMaterial,Vector4} from 'three';
import {railTopY,scarfZBack,scarfZFront} from '../railRepair/profile';
import {SCARF_TOP_OFFSET} from '../railRepair/geometry';
import {ease} from '../director/math';

// Two soft contact shadows on the curved, uncut crown of the handrail.
// The open valley, pins and scarf must be visible through this layer.
export function contacts(){
 const viewer=new Vector4(),other=new Vector4();
 const surface=new PlaneGeometry(.108,.408,20,6).rotateX(-Math.PI/2);
 const p=surface.attributes.position;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),row=Math.floor(i/21),top=scarfZFront(x),tail=scarfZBack(x);
  const z=[-.204,tail,tail+.003,top-.003,top,.062,.204][row];
  const onScarf=(row===2||row===3)?1-ease(.034,.04,x):0;
  p.setXYZ(i,x,railTopY(x)+.000115+onScarf*SCARF_TOP_OFFSET,z)
 }
 const material=new ShaderMaterial({
  transparent:true,depthWrite:false,uniforms:{viewer:{value:viewer},other:{value:other}},
  vertexShader:`
   varying vec2 crown;
   void main(){
    crown=position.xz;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
  fragmentShader:`
   varying vec2 crown;
   uniform vec4 viewer,other;
   float castPad(vec4 hand){
    vec2 d=crown-hand.xy;
    float r=dot(d,d);
    vec2 along=vec2(cos(hand.w),-sin(hand.w));
    vec2 local=vec2(dot(d,along),dot(d,vec2(-along.y,along.x)));
    local.x-=clamp(local.x,0.,.042);
    float blur=.009+.62*hand.z;
    return .48*exp(-r/(blur*blur)-hand.z*152.)+
           .22*exp(-dot(local,local)/.00037-hand.z*63.)*exp(-r/.0018);
   }
   void main(){
    float x=crown.x;
    float u=clamp((x+.052)/.087,0.,1.);
    float z=-.357*x+.00049*sin(230.*x)+.00009*sin(1019.*x);
    float edge=.0112*pow(max(0.,sin(u*3.14159265)),.56)*(.8+.29*u);
    float bound=smoothstep(edge,edge+.0014,abs(crown.y-z));
    float fade=1.-smoothstep(.046,.054,abs(x));
    fade*=1.-smoothstep(.176,.204,abs(crown.y));
    gl_FragColor=vec4(.013,.004,.002,bound*fade*(castPad(viewer)+castPad(other)));
   }`
 });
 const mesh=new Mesh(surface,material);mesh.name='shared_rail.contact';
 return {mesh,viewer,other,dispose(){surface.dispose();material.dispose()}}
}
