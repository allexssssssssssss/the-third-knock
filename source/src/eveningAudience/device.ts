import {Euler,Matrix4,Quaternion,Vector3,type BufferGeometry,type BufferAttribute} from 'three';
import {type Sculpt,type Joint,type Point} from '../theatre/vignetteSculpt';
import {ease,lerp,pulse} from '../director/math';
import type {Patron,Phase} from './plan';

const top=new Vector3(0,1,0);
const humerus=.286,radius=.251;
function surround(s:Sculpt,width:number,height:number,z:number,colour:number){
 const a=width/2,b=height/2,r=.005;
 const rim:Point[]=[[-a+r,b,z],[a-r,b,z],[a,b-r,z],[a,-b+r,z],
  [a-r,-b,z],[-a+r,-b,z],[-a,-b+r,z],[-a,b-r,z]];
 s.panel(rim,colour);
 return rim
}

function held(s:Sculpt,p:Patron,high:boolean){
 const {skin}=p;
 const front=surround(s,.076,.154,-.004,0x12161a);
 const back=surround(s,.076,.154,.005,p.cut===3?0x343338:0x172b33);
 for(let i=0;i<8;i++){
  const j=(i+1)%8;
  s.panel([front[i],front[j],back[j],back[i]],i===7?0x675a4b:0x433f3a)
 }
 // The heel of the hand sits behind the case. Four folded fingers grip
 // its far edge and the thumb comes round onto the glass at the bottom.
 s.sweep([[.05,-.067,.006,.029,.022],[.043,-.043,.018,.036,.023],
   [.034,-.012,.02,.031,.018],[.027,.007,.014,.017,.013]],skin,high?7:5);
 for(let i=0;i<4;i++){
  const y=.009-i*.016;
  s.sweep([[.036,y,.024,.009],[.012,y+.004,.019,.008],[-.016+i*.004,y+.006,.011,.007]],skin,high?5:3)
 }
}
function light(s:Sculpt,p:Patron){
 const warm=p.cell.id%3===0;
 surround(s,.067,.143,-.0052,warm?0xffdbb6:0xb6dfff);
 s.panel([[-.028,.051,-.0055],[.028,.051,-.0055],[.028,.016,-.0055],[-.028,.016,-.0055]],warm?0xe29264:0x6da2c1);
 for(const y of [-.018,-.028])s.panel([[-.024,y,-.0055],[.012,y,-.0055],
   [.012,y-.004,-.0055],[-.024,y-.004,-.0055]],0x557180);
 s.panel([[-.009,.071,-.0056],[.009,.071,-.0056],[.009,.066,-.0056],[-.009,.066,-.0056]],0x172128)
}

export class Reader{
 readonly shoulder:Vector3;
 readonly elbow=new Vector3();
 readonly wrist=new Vector3();
 readonly centre=new Vector3();
 readonly face=new Vector3();
 strength=0;
 fold=0;
 private grip=new Matrix4();
 private angles=new Euler();
 private rotation=new Quaternion();
 private axis=new Vector3();
 private mat=new Matrix4();
 private upper:Joint;
 private fore:Joint;
 private palm:Joint;
 private thumb:Joint;
 private glass:Joint;
 private pixels!:BufferAttribute;
 private from:number;
 private to:number;
 private src!:Float32Array;
 constructor(private p:Patron,s:Sculpt,lightbox:Sculpt,high:boolean){
  this.shoulder=new Vector3(p.width-.009+p.shift*.36,p.shoulder-.020,p.front);
  const c=p.cloth,n=high?7:5;
  this.upper=s.joint(()=>s.lathe([[-.052,.019,.022,0,0,.81],[-.016,.063,.065],
   [.065,.066,.062],[humerus-.022,.049,.051],[humerus+.034,.028,.028]],c,n));
  this.fore=s.joint(()=>{
   s.lathe([[-.035,.029,.027],[.015,.049,.047],[radius*.5,.047,.044],
    [radius-.012,.037,.036]],c,n);
   s.lathe([[radius-.036,.039,.037],[radius-.015,.039,.037],[radius+.011,.031,.032]],
    p.cut%2===0?p.lining:0x514b46,n)
  });
  this.palm=s.joint(()=>held(s,p,high));
  this.thumb=s.joint(()=>s.sweep([[0,0,0,.015],[-.009,.016,-.023,.013],
   [-.02,.025,-.029,.010],[-.037,.029,-.026,.008]],p.skin,high?6:4));
  this.from=lightbox.count;
  this.glass=lightbox.joint(()=>light(lightbox,p));
  this.to=lightbox.count
 }
 bind(g:BufferGeometry){
  const c=this.pixels=g.attributes.color as BufferAttribute;
  this.src=new Float32Array(c.array.slice(3*this.from,3*this.to))
 }
 private bone(part:Joint,a:Vector3,b:Vector3){
  this.rotation.setFromUnitVectors(top,this.axis.copy(b).sub(a).normalize());
  part.move(this.mat.makeRotationFromQuaternion(this.rotation).setPosition(a))
 }
 apply(phase:Phase,t:number){
  const p=this.p,c=p.cue!,last=c.seat===41,short=phase==='glimpse';
  const fade=short?c.glimpse:c.house;
  const begin=fade-(short?.29:last?.55:.39);
  const dark=ease(!short&&fade>12?Math.max(begin,12.35):begin,fade,t);
  this.strength=(1-dark)*(last?1.38:.93+p.bob*.26);
  // A glance to the stage precedes the hand. It stays cupped around
  // the phone as the display turns upwards and settles over a thigh.
  this.fold=ease(fade-(short?.12:.15),fade+(short?.59:last?.62:.89),t);
  const f=this.fold,breath=.003*Math.sin(t*1.63+p.phase);
  // In the denser ranks bring the wrist inward before rolling the
  // screen flat, clear of the previous row's backrest.
  const tuck=p.cell.row.id<6?0:p.cell.id===94?.060:.033;
  this.centre.set(lerp(.033+p.twist*.03,.082,f),lerp(p.head-.214,.614,f)+breath,
    lerp(.338+.029*p.twist,.244-tuck*.58,f)+(.024-tuck)*Math.sin(f*Math.PI));
  this.grip.makeRotationFromEuler(this.angles.set(lerp(.68+.10*p.twist,1.39,f),.285+.15*p.twist,
    .08*p.side-.12*f,'YXZ')).setPosition(this.centre);
  this.wrist.set(.05,-.067,.006).applyMatrix4(this.grip);
  this.face.set(0,0,-1).transformDirection(this.grip);
  const w=this.wrist,a=this.shoulder;
  // Constrain the elbow laterally to this seat. The circles in the
  // remaining YZ plane solve the two constant bone lengths exactly.
  const x=.178+.004*p.twist;
  const u=humerus*humerus-(x-a.x)**2,v=radius*radius-(x-w.x)**2;
  const y=w.y-a.y,z=w.z-a.z,d=Math.hypot(y,z);
  const l=(u-v+d*d)/(2*d),h=Math.sqrt(Math.max(0,u-l*l));
  this.elbow.set(x,a.y+(l*y-h*z)/d,a.z+(l*z+h*y)/d);
  this.bone(this.upper,a,this.elbow);this.bone(this.fore,this.elbow,w);
  this.palm.move(this.grip);this.glass.move(this.grip);
  const tap=pulse(fade-.34,fade-.25,fade-.22,fade-.09,t);
  this.mat.makeRotationX(-.125*(1-tap)).setPosition(.052,-.038,.017).premultiply(this.grip);
  this.thumb.move(this.mat);
  for(let i=3*this.from,j=0;i<3*this.to;i++,j++){
   this.pixels.array[i]=.007+this.strength*this.src[j]
  }
  this.pixels.needsUpdate=true
 }
}
