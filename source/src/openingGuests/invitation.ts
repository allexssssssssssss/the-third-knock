import {Vector3} from 'three';
import {Arm,type Sculpt,sin,cos} from '../theatre/vignetteSculpt';
import {ease,pulse} from '../director/math';
import type {Guest} from './plan';
import {glove} from './costume';

function foldedSilk(s:Sculpt,high:boolean){
 // Hinge and handle share the hand's pivot. The fan alternates light
 // and dark triangles in depth, including its reverse, as she turns it.
 const n=high?28:20;
 const point=(i:number,r:number):[number,number,number]=>{
  const a=(i/n-.5)*2.12;
  return [r*sin(a),.045+r*cos(a),.004+(i%2?.009:-.004)*r/.264]
 };
 for(let i=0;i<n;i++){
  const p=(j:number,r:number)=>point(i+j,r);
  s.panel([p(0,.085),p(1,.085),p(1,.262),p(0,.262)],i%2?0xfff9e9:0xe9d6b3);
  s.panel([p(0,.248),p(1,.248),p(1,.254),p(0,.254)],0xd6ac6a);
  if(i%2===0)s.panel([[0,.032,0],p(0,.132),p(1,.132)],0xe5ca95)
 }
 for(const i of [0,n]){
  s.sweep([[0,.041,0,.005],[...point(i,.12),.006],[...point(i,.269),.004]],0xb48353,5)
 }
 s.oval([0,.045,.009],[.011,.010,.008],0xd39844,7,3)
}

export function invite(s:Sculpt,g:Guest){
 const lady=g.gown,sign=lady?1:-1,high=g.detail===5,n=high?11:7;
 const upper=s.joint(()=>{
  s.lathe([[-.055,.019,.019],[-.016,.063,.063],[.061,.066,.061],[.171,.053,.052],
   [.272,.044,.042],[.308,.034,.033],[.321,.008,.008]],g.cloth,n);
  if(lady)s.lathe([[-.033,.040,.035],[.007,.085,.081],[.066,.085,.085],[.110,.063,.059]],
    g.cloth,n,.075,6)
 });
 const fore=s.joint(()=>{
  s.lathe([[-.035,.010,.010],[-.017,.037,.036],[.036,.046,.043],[.119,.043,.039],
   [.233,.032,.031],[.263,.026,.023]],lady?glove:g.cloth,n);
  s.lathe([[.210,.036,.034],[.233,.034,.034]],lady?0xe0b278:glove,n)
 });
 const arm=new Arm(upper,fore,new Vector3(sign*.171,1.352,.027),new Vector3(sign*.92,-1,-.48),.287,.252);
 const palm=s.joint(()=>{
  if(lady){
   s.sweep([[0,0,-.008,.021],[.005,.046,-.013,.036,.024],[.004,.081,-.008,.031,.023]],glove,n);
   for(let j=0;j<4;j++){
    const y=.035+j*.013;
    s.sweep([[.023,y,-.021,.008],[.034,y,.007,.008],[.014,y,.019,.007],[-.006,y,.018,.006]],glove,high?6:4)
   }
   s.sweep([[-.011,.020,-.012,.013],[-.030,.051,.003,.012],[-.028,.077,.009,.009]],glove,6);
   foldedSilk(s,high)
  }else{
   s.sweep([[0,0,-.009,.020],[0,0,.019,.027,.019],[0,.002,.071,.036,.014]],glove,n);
   for(let i=0;i<4;i++){
    const x=(1.5-i)*.016;
    s.sweep([[x,0,.061,.009],[x*1.14,.005,.107,.009],[x*1.31,.014,.151-.011*Math.abs(i-1),.005]],glove,high?6:4)
   }
   s.sweep([[.018,0,.023,.013],[.048,.008,.057,.011],[.055,.016,.083,.008]],glove,5)
  }
 });
 const wrist=new Vector3();
 return (t:number)=>{
  if(lady){
   const raise=pulse(.31,1.47,2.29,3.54,t),aside=ease(1.16,2.88,t);
   const flick=raise*sin(8*t-.5);
   wrist.set(.066+.065*raise,1.021+.186*raise+.016*flick,.262+.094*raise+.029*aside);
   arm.reach(wrist);
   palm.turn(wrist.x,wrist.y,wrist.z,.698+.308*aside+.21*flick,-.02-.21*raise+.098*flick,.485-.146*raise+.079*flick)
  }else{
   const offer=pulse(.07,1.09,1.51,2.80,t),nod=pulse(1.68,2.3,2.48,3.27,t);
   wrist.set(-.187+.129*offer,1.016+.143*offer+.057*nod,.191+.217*offer+.105*nod);
   arm.reach(wrist);
   palm.turn(wrist.x,wrist.y,wrist.z,.402+.120*offer,.295-.619*offer-.267*nod,.16-.573*offer)
  }
 }
}
