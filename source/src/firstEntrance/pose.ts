import {Euler,Matrix4,Quaternion,Vector3} from 'three';
import {ease,lerp,pulse} from '../director/math';

export const entrancePoint=[-.12,3.2/24,-3.20] as const;
export const floor=(z:number)=>-z/24;
const up=new Vector3(0,1,0);

export class Reach{
 readonly shoulder:Vector3;
 readonly elbow=new Vector3();
 readonly wrist=new Vector3();
 readonly upper=new Matrix4();
 readonly fore=new Matrix4();
 readonly palm=new Matrix4();
 private pole:Vector3;
 private d=new Vector3();
 private u=new Vector3();
 private v=new Vector3();
 private out=new Vector3();
 private axis=new Vector3();
 private q=new Quaternion();
 private twist=new Matrix4();
 constructor(sign:number){
  this.shoulder=new Vector3(sign*.174-.011,1.375,.017);
  this.pole=new Vector3(sign*.89,-1,-.60)
 }
 private bone(m:Matrix4,base:Vector3,end:Vector3){
  this.axis.copy(end).sub(base).normalize();
  this.q.setFromUnitVectors(up,this.axis);
  m.makeRotationFromQuaternion(this.q).setPosition(base)
 }
 solve(x:number,y:number,z:number,dx:number,dy:number,dz:number,twist:number){
  const wrist=this.wrist.set(x,y,z),start=this.shoulder;
  const radius=.249,humerus=.293;
  const length=this.d.copy(wrist).sub(start).length();
  this.d.normalize();
  const along=(length*length+humerus*humerus-radius*radius)/(2*length);
  this.u.copy(this.pole).addScaledVector(this.d,-this.pole.dot(this.d)).normalize();
  this.elbow.copy(start).addScaledVector(this.d,along).addScaledVector(this.u,Math.sqrt(humerus*humerus-along*along));
  this.bone(this.upper,start,this.elbow);
  this.bone(this.fore,this.elbow,wrist);
  // Follow the forearm with the heel of the hand. The fingers lag the
  // lift slightly, and the palm uncurls only at the end of the phrase.
  this.out.set(dx,dy,dz).normalize();
  const handAxis=this.d.copy(this.axis).lerp(this.out,.39).normalize();
  this.u.crossVectors(up,handAxis).normalize();
  this.v.crossVectors(handAxis,this.u);
  this.palm.makeBasis(this.u,this.v,handAxis).multiply(this.twist.makeRotationZ(twist)).setPosition(wrist)
 }
}

/** World seconds throughout. Neutral, taken breath, offered hand, release. */
export class Pose{
 readonly chest=new Matrix4();
 readonly head=new Matrix4();
 readonly lead=new Reach(-1);
 readonly reply=new Reach(1);
 readonly angles=new Euler();
 private pivot=new Vector3();
 breath=0;
 phrase=0;
 apply(t:number){
  const inhale=pulse(19.77,20.56,20.85,22.30,t);
  const attention=ease(19.85,20.68,t);
  const open=ease(20.20,21.35,t),fingers=ease(20.61,21.43,t);
  const late=ease(20.65,21.69,t),settle=ease(21.54,22.68,t);
  this.breath=inhale+.12*Math.sin((t-19.8)*3.04);
  this.phrase=open;
  const b=this.breath;
  this.chest.makeRotationFromEuler(this.angles.set(.052-.087*b-.024*open,
    .143-.205*open+.032*settle,.020+.035*b-.052*open,'YXZ'));
  const anchor=this.pivot.set(.013,1.035,-.003).applyMatrix4(this.chest);
  this.chest.setPosition(.013-anchor.x,1.035+.010*b-anchor.y,-.003-anchor.z);
  this.head.makeRotationFromEuler(this.angles.set(.161-.241*attention-.041*open+.044*settle,
    -.231+.425*attention-.107*open,.055-.102*attention+.062*settle,'YXZ'))
   .setPosition(-.014,1.618+.004*b,.054-.014*attention);
  this.lead.solve(lerp(-.157,-.412,open)-.035*inhale-.021*settle,
   1.07+.367*open+.067*inhale-.083*settle,.251+.153*open-.017*settle,
   -.56,.48*fingers-.12,.78,.9-.76*fingers-.17*settle);
  this.reply.solve(.085+.045*inhale+.142*late,
   1.132+.055*b-.105*late-.026*settle,.204+.024*inhale+.105*late,
   -.72,-.17-.29*late,.53,-1.47+.99*late)
 }
}
