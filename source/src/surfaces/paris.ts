import * as T from 'three';
import {seeded} from '../director/math';
import type {StreetReading} from '../director/streetTime';

// Keep the horizon outside the measured site. The back streets are a
// conjectural silhouette, with no bearing on the roof or smoke simulation.
// A single batch gives them real parallax and occlusion at aerial angles.
type Point=[number,number,number];
export class ParisDistance{
 readonly mesh:T.Mesh<T.BufferGeometry,T.ShaderMaterial>;
 private light={value:new T.Vector4()};
 constructor(){
  const random=seeded(28291873),positions:number[]=[],tag:number[]=[],index:number[]=[];
  let tone=.5;
  const face=(a:Point,b:Point,c:Point,d:Point,edge:number,u:number,v:number)=>{
   const start=positions.length/3;
   positions.push(...a,...b,...c,...d);
   tag.push(0,0,edge,tone,u,0,edge,tone,u,v,edge,tone,0,v,edge,tone);
   index.push(start,start+1,start+2,start,start+2,start+3);
  };
  const row=(x:number,z:number,w:number,d:number,h:number,reversed:boolean)=>{
   const p=(a:number,b:number,c:number):Point=>reversed?[x+c,b,z-a]:[x+a,b,z+c];
   const gutter=h-2.1,loft=h+.7+random()*1.9,a=w*.5,b=d*.5,bays=Math.max(3,Math.floor(w/2.4)),floors=Math.round(gutter/3.3);
   tone=random();
   for(const k of [-1,1]){
    face(p(-a,-.01,k*b),p(a,-.01,k*b),p(a,gutter,k*b),p(-a,gutter,k*b),k===1?1:2,bays,floors);
    face(p(k*a,-.01,-b),p(k*a,-.01,b),p(k*a,gutter,b),p(k*a,gutter,-b),k===1?2:1,4,floors);
    face(p(-a-.13,gutter,k*(b+.11)),p(a+.13,gutter,k*(b+.11)),p(a+.13,loft,0),p(-a-.13,loft,0),k===1?3:4,w,b);
    face(p(k*a,gutter-.02,-b),p(k*a,gutter-.02,b),p(k*a,loft,0),p(k*a,loft,0),5,1,1)
   }
   for(let j=0;j<(tone>.67?2:1);j++){
    const tx=(j===0?-.79:.63)*a,tz=(random()-.5)*b,top=loft+random()*2+.43;
    const a1=p(tx-.58,top,tz-.32),a2=p(tx+.58,top,tz-.32),a3=p(tx+.58,top,tz+.32),a4=p(tx-.58,top,tz+.32);
    face(p(tx-.58,gutter,tz-.32),p(tx+.58,gutter,tz-.32),a2,a1,5,1,1);
    face(p(tx+.58,gutter,tz+.32),p(tx-.58,gutter,tz+.32),a4,a3,5,1,1);
    face(p(tx-.58,gutter,tz-.32),p(tx-.58,gutter,tz+.32),a4,a1,5,1,1);
    face(p(tx+.58,gutter,tz-.32),p(tx+.58,gutter,tz+.32),a3,a2,5,1,1);
    face(a1,a2,a3,a4,4,1,1)
   }
  };
  for(let j=-11;j<=10;j++)for(let i=-14;i<=14;i++){
   const x=i*12+.35*j,z=j*15.5-30,ax=Math.abs(x);
   if(Math.hypot(x,z+30)>166||(ax<71&&z>=-113&&z<38)||(ax<108&&z>-21&&z<40))continue;
   row(x,z+random()*.83,11.92,10.4+random()*2.9,13+random()*9+Math.min(6,Math.abs(j)*.6),(j+i)%7===0);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.setAttribute('course',new T.Float32BufferAttribute(tag,4));
  geo.setIndex(index);
  const mat=new T.ShaderMaterial({
   side:T.DoubleSide,uniforms:{light:this.light},
   vertexShader:`attribute vec4 course;varying vec4 wall;varying vec3 P;
   void main(){wall=course;P=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
   fragmentShader:`
    varying vec4 wall;varying vec3 P;uniform vec4 light;
    float hash(vec2 xy){vec3 f=fract(xy.xyx*vec3(.1031,.103,.0973));f+=dot(f,f.yzx+33.33);return fract((f.x+f.y)*f.z);}
    void main(){
     float day=light.x,dusk=light.y,dist=distance(P,cameraPosition);
     vec3 haze=mix(vec3(.027,.032,.052),vec3(.851,.868,.918),day);
     haze=mix(haze,vec3(.394,.224,.218),dusk);
     vec3 c=mix(vec3(.017,.018,.025),vec3(.49,.411,.317),day);
     c+=vec3(.159,.061,.029)*dusk;
     c*=(.68+.53*wall.w)*(.81+.19*step(1.55,wall.z));
     float glow=0.;
     if(wall.z<2.5){
      vec2 r=abs(fract(wall.xy)-.5);
      vec2 fw=min(vec2(.2),.65*fwidth(wall.xy));
      vec2 pane=1.-smoothstep(vec2(.225,.31)-fw,vec2(.225,.31)+fw,r);
      float w=pane.x*pane.y;
      float k=hash(floor(wall.xy)+wall.w*97.);
      c*=1.-.84*w;
      c+=.055*day*smoothstep(.45,.5,r.y);
      glow=w*step(.837,k)*(.32+1.12*hash(floor(wall.xy)*.7-wall.w*87.));
     }else if(wall.z<4.5){
      c*=vec3(.24,.33,.52)*(.73+.21*step(3.4,wall.z));
      c*=.8+.19*step(.064,fract(wall.x*1.7));
     }else c*=.64;
     c*=.34+.66*smoothstep(.4,18.,P.y);
     c+=vec3(1.,.41,.128)*glow*(1.-day);
     float hazeAmount=smoothstep(41.,185.,dist);
     gl_FragColor=vec4(mix(c,haze,.16+.77*hazeAmount),1.);
    }`
  });
  this.mesh=new T.Mesh(geo,mat);this.mesh.name='paris_rooftops';
  this.mesh.userData={evidence:'invented',basis:'Unidentified distant rooftops, atmospheric setting only'}
 }
 apply(s:StreetReading){this.light.value.set(s.day,s.twilight,s.age,s.time)}
 dispose(){this.mesh.geometry.dispose();this.mesh.material.dispose()}
}
