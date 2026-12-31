import {Group,Mesh,MeshStandardMaterial,DoubleSide,Vector3 as V} from 'three';
import type {Quality} from '../contracts';
import {solveTwoBoneIK,tagEvidence} from '../brigade/geom';
import {Sculpt,sin,cos} from '../theatre/vignetteSculpt';
import {standing,hang,jacket} from './dress';
import {likeness,expression,type Features} from './likeness';
import {sleeve,hold,free,type Grip} from './arms';

const rise=(v:number)=>v*v*(3-2*v);
type Role='lady'|'usher';
const clamp=(v:number,max:number)=>Number.isFinite(v)?Math.min(max,Math.max(0,v)):0;
export function createBoxGuest(role:Role,quality:Quality){
 const root=new Group(),figure=new Group(),lady=role==='lady',high=quality==='high';
 root.name='box_'+role;root.add(figure);figure.rotation.y=Math.PI;
 const mat=new MeshStandardMaterial({vertexColors:true,side:DoubleSide,roughness:lady?.65:.79});
 const parts:Mesh[]=[];
 function make(name:string,build:(s:Sculpt)=>void){
  const s=new Sculpt(high);build(s);
  const m=new Mesh(s.finish(),mat);m.name=name;figure.add(m);parts.push(m);return m
 }
 make('feet',s=>standing(s,lady));
 const marks:Features={face:0,ears:[],eyes:[],brows:[],lips:[],lids:[]};
 const skirt=make('cloth',s=>hang(s,lady)),body=make('torso',s=>jacket(s,lady)),head=make('portrait',s=>likeness(s,lady,marks));
 head.userData.eyes=marks.eyes;
 head.userData.features=marks;
 const glance=expression(head.geometry,lady,marks);
 const geo=skirt.geometry,xyz=geo.attributes.position,norm=geo.attributes.normal;
 const base=xyz.array.slice(),normal=norm.array.slice();
 geo.boundingSphere!.radius+=.06;
 // The belt follows the ribcage. The lower pleats trail the turn.
 function fabric(t:number,yaw:number){
  for(let j=0;j<xyz.count;j++){
   const i=j*3,x=base[i],y=base[i+1],z=base[i+2];
   const f=clamp(lady?y/1.16:(y-.50)/.48,1);
   const h=1-f;
   const a=yaw*f*f+h*.063*sin(2.8*t+3.8*f+5*x),c=cos(a),b=sin(a);
   xyz.setXYZ(j,c*x+b*z+h*.009*sin(t*2+5*z),y,z*c-b*x-h*.011*cos(t*2.8+4*x+f));
   norm.setXYZ(j,normal[i]*c+normal[i+2]*b,normal[i+1],normal[i+2]*c-normal[i]*b)
  }
  xyz.needsUpdate=norm.needsUpdate=true
 }
 const down=new V(0,-1,0);
 function arm(prop:boolean){
  const k=(lady?-1:1)*(prop?1:-1),id=prop?'hold_':'free_';
  const upper=make(id+'upper',s=>sleeve(s,lady,true)),lower=make(id+'lower',s=>sleeve(s,lady,false));
  let spans:Grip|undefined;
  const hand=make(id+'hand',s=>{if(prop)spans=hold(s,lady);else free(s,lady)});
  if(spans)hand.userData.grip=spans;
  const shoulder=new V(),elbow=new V(),axis=new V(),pole=new V(k*.42,-1,-.49);
  const wrist=hand.position;
  return (t:number,a:number,beat:number)=>{
   shoulder.set(k*(lady?.171:.202),lady?1.353:1.43,0).applyQuaternion(body.quaternion).add(body.position);
   if(prop&&lady){
    const fan=(1-a)*(sin(7.65*t+.24*sin(t*2.1))*(1-.63*a)+.32*a*sin(12*t));
    wrist.set(-.106+.043*a,1.209+.013*fan-.103*a,.201+.008*fan+.008*a);
    hand.rotation.set(.034+.215*fan+.027*a,-.045-.26*a,.115-.38*a+.034*fan,'YXZ')
   }else if(prop){
    wrist.set(.115+.027*a,1.285+.012*beat-.193*a,.208+.007*beat-.009*a);
    hand.rotation.set(.43+.046*beat-.32*a,.083-.12*a,-.145+.128*a,'YXZ')
   }else if(lady){
    wrist.set(.184+.013*a,1.044+.008*beat+.025*a,.159+.019*a);
    hand.rotation.set(.19-.17*a,-1.36,-.5+.08*beat,'YXZ')
   }else{
    wrist.set(-.159-.008*beat,1.187+.012*beat+.115*a,.176+.006*a);
    hand.rotation.set(.22-.36*a,1.23-2.61*a,-.19+.64*a,'YXZ')
   }
   solveTwoBoneIK(shoulder,wrist,pole,.30,.243,elbow);
   upper.position.copy(shoulder);lower.position.copy(elbow);
   upper.quaternion.setFromUnitVectors(down,axis.subVectors(elbow,shoulder).normalize());
   lower.quaternion.setFromUnitVectors(down,axis.subVectors(wrist,elbow).normalize())
  }
 }
 const held=arm(true),loose=arm(false);
 tagEvidence(root,'Invented adult in the first tier passage on opening night, 1821.');
 let dead=false;
 function apply(seconds:number,attention:number){
  if(dead)return;
  const t=clamp(seconds,12),u=clamp(attention,1),a=u*u*(3-2*u);
  // Different phase envelopes keep the response reversible on a seek.

  const lead=rise(clamp(u*1.65,1)),turn=rise(clamp((u-.064)*1.24,1));
  const shoulders=rise(clamp((u-.19)/.81,1)),drag=rise(clamp((u-.30)/.70,1));
  const beat=lady?sin(2.52*t+.25*sin(1.7*t)):sin(1.98*t+1.37);
  const breath=.004*sin(lady?2.82*t:2.4*t+.8);
  glance(t,turn,lady?.007*(lead-turn)+.0017*turn:-.003*(lead-turn)+.0015*turn,
   lady?.0004*beat:-.0021+.002*lead+.003*(lead-turn));
  const yaw=lady?-.16+.71*shoulders+.023*beat:-.071-.12*shoulders+.028*beat;
  body.rotation.y=yaw;body.position.set(.006*beat,breath,0);
  head.position.set(0,lady?1.531:1.663,lady?.022:.065).applyQuaternion(body.quaternion).add(body.position);
  if(lady)head.rotation.set(.046+.022*beat-.084*turn,-.26+2.21*turn+.016*beat,-.04+.096*a,'YXZ');
  else head.rotation.set(.838-.78*turn+.024*beat,.194-.315*turn+.032*beat,-.057+.034*a,'YXZ');
  fabric(t,yaw+(drag-shoulders)*(lady?.4:-.1));held(t,a,beat);loose(t,shoulders,beat)
 }
 function dispose(){
  if(dead)return;
  dead=true;root.removeFromParent();root.clear();figure.clear();
  for(const m of parts)m.geometry.dispose();
  mat.dispose()
 }
 apply(0,0);return {root,apply,dispose}
}
