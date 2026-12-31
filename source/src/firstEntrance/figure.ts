import {Matrix4,Vector3} from 'three';
import {type Path,type Sculpt,cos,sin,tau} from '../theatre/vignetteSculpt';
import type {Reach} from './pose';
import {hand} from '../theatre/vignetteCostume';

const clay=0xd99471,gold=0xf2ce8b;
const hair=0x22131b;
const bell=(n:number)=>Math.exp(-n*n);

// Chin to hairline. Radii, depth of the cheeks, rear surface and nose.
const planes=[
 [-.112,.009,.058,.035,0],[-.108,.026,.076,.022,0],[-.099,.039,.084,-.006,0],
 [-.084,.051,.081,-.037,0],[-.069,.055,.084,-.058,0],[-.057,.059,.086,-.073,0],
 [-.045,.062,.083,-.088,.001],[-.036,.064,.083,-.094,.005],
 [-.031,.066,.083,-.094,.018],[-.024,.068,.084,-.097,.028],
 [-.018,.069,.083,-.099,.024],[-.010,.071,.082,-.102,.018],
 [.001,.072,.081,-.103,.015],[.011,.072,.081,-.105,.013],
 [.021,.072,.083,-.104,.011],[.034,.070,.084,-.102,.005],
 [.046,.068,.082,-.096,0],[.063,.065,.077,-.089,0],
 [.078,.061,.071,-.081,0],[.096,.050,.056,-.068,0],
 [.110,.031,.038,-.049,0],[.117,.005,.009,-.018,0]
];
function front(x:number,y:number){
 let i=1;while(i<planes.length-1&&planes[i][0]<y)i++;
 const a=planes[i-1],b=planes[i],f=(y-a[0])/(b[0]-a[0]);
 const get=(k:number)=>a[k]+f*(b[k]-a[k]);
 const u=Math.abs(x),q=u/get(1);
 const socket=bell((u-.031)/.017)*bell((y-.009)/.012);
 const cheek=bell((u-.043)/.019)*bell((y+.015)/.016);
 const hollow=bell((u-.041)/.015)*bell((y+.050)/.016);
 const z=get(2)*(1-.32*q*q-.68*q**6)+get(4)*bell(x/.0108)
  +.008*bell((u-.011)/.006)*bell((y+.029)/.005)+.005*cheek-.006*socket-.005*hollow;
 const value=.93-.38*socket-.27*hollow+.123*cheek-.25*bell(y/.007+5)*bell(x/.014)-.23*bell((y+.073)/.007);
 return {z,value}
}

export function portrait(s:Sculpt){
 const hi=s.high;
 s.grid(hi?48:32,planes.length-1,clay,(u,t)=>{
  const a=u*tau,[y,w,,back]=planes[Math.round(t*(planes.length-1))],x=w*sin(a);
  if(cos(a)<0)return [x,y,-cos(a)*back,.74];
  const p=front(x,y);
  return [x,y,p.z,p.value]
 },true);
 s.oval([0,-.076,.023],[.042,.029,.035],clay,12,7);
 for(const k of [-1,1]){
  const lid:Path[]=[],brow:Path[]=[],ridge:Path[]=[];
  const eyes=(u:number,v:number):[number,number,number]=>{
   const h=sin(Math.PI*u),x=k*(.015+.033*u),y=.006+.003*u+(.008*v-.003)*h;
   return [x,y,front(x,y).z+.0015+.0035*h]
  };
  s.grid(9,3,0xbfa597,eyes);
  const x=.031*k,y=.009,z=front(x,y).z+.0056;
  s.oval([x,y,z],[.005,.0046,.0023],0x21121a,9,6);
  if(hi)s.oval([x-.0016,y+.001,z+.0022],[.0012,.0012,.0007],0xffecd4,5,3);
  for(let i=0;i<10;i++){
   const t=i/9,[x,y,z]=eyes(t,1),h=sin(Math.PI*t);
   lid.push([x,y+.0005,z+.0002,.0008+.0016*h]);
   ridge.push([x,y+.0052,front(x,y+.0052).z+.0007,.00045+.00045*h]);
   const a=k*(.012+t*.045),b=.024+.006*h-.0008*t;
   brow.push([a,b,front(a,b).z+.0009,.0006+.0028*Math.sqrt(1-t),.0014])
  }
  s.sweep(lid,hair,5);s.sweep(brow,0x38212a,5);
  if(hi)s.sweep(ridge,0x854039,5);
  s.oval([k*.011,-.031,front(.011,-.031).z+.0005],[.004,.0019,.002],0x662d24,7,5,.24*k);
  s.oval([k*.070,-.009,-.004],[.011,.027,.016],clay,11,7,-k*.19);
  s.oval([k*.077,-.009,-.004],[.004,.018,.011],0xa45543,8,5,-k*.16);
  // A single, narrow falling line catches the counterlight in profile.
  s.oval([k*.078,-.029,.002],[.0045,.0045,.005],gold,7,4);
  s.sweep([[k*.078,-.028,.002,.0017],[k*.079,-.068,.002,.0012]],gold,6);
  s.oval([k*.079,-.069,.002],[.0053,.012,.0052],0xffde97,7,6,.10*k)
 }
 // Closed lips. This is the inhalation before the first sound.
 for(const k of [-1,1]){
  s.grid(16,4,k<0?0xc04446:0x9d1c30,(u,v)=>{
   const t=2*u-1,x=.025*t,h=1-t*t;
   const y=-.058+.002*t*t+.0007*t+k*h*(k>0?.0048+.002*bell((Math.abs(t)-.31)/.18):.007)*v;
   return [x,y,front(x,y).z+.0012+(.0027+.002*sin(Math.PI*v))*h,v*.42+.61]
  })
 }
 // A smooth off-centre part and one low twisted knot. The line over
 // the brow sweeps farther on the camera side than at the far temple.
 s.grid(hi?42:25,hi?14:10,hair,(u,t)=>{
  const a=tau*u,f=cos(a),h=.077*f-.015+.012*sin(2*a+.41);
  const v=Math.asin(h/.134)*(1-t)+1.568*t;
  const r=cos(v)*(1+.013*sin(9*a+3*t));
  return [.084*sin(a)*r,.006+.133*sin(v),-.012+f*.115*r,.86+.13*sin(12*a+4*t)]
 },true);
 for(const k of [-1,1]){
  for(let i=0;i<(hi?6:4);i++){
   const f=.0028*i,d=i===0?.016:.006;
   s.sweep([[-.024,.103+f,.067-f,.003],[.034*k,.085+f,.071-f,d],
    [.062*k,.065+f,.053-f,d],[.075*k,.040+f,.009-f,d*.83],
    [.077*k,.020+f,-.044-f,d*.91],[.055*k,-.004+f,-.087-f,d],
    [.008,-.022+f,-.102,.004]],i%3===2?0x502931:hair,7)
  }
  s.sweep([[k*.070,.053,.041,.009],[k*.076,.024,.024,.007],
    [k*.071,.003,.026,.004],[k*.066,-.012,.037,.0008]],hair,6)
 }
 s.oval([.011,-.021,-.120],[.055,.052,.054],hair,17,10,.26);
 for(let i=0;i<(hi?7:4);i++){
  const t=tau*i/(hi?7:4);
  s.oval([.011+.039*sin(t),-.022+.039*cos(t),-.129],[.017,.026,.031],
    i%3===2?0x412028:hair,9,6,-t+.49)
 }
}

export function gesture(s:Sculpt,r:Reach,side:number){
 // Sweep a single connected skin across the elbow. Along its bend use
 // a quadratic centre line tangent to both rigid bones, with the shared
 // hinge axis as the cross-section basis. No two intersecting cuffs.
 const profile=[
  [-.053,.008,.009],[-.049,.030,.031],[-.026,.053,.055],[0,.059,.061],
  [.042,.056,.058],[.095,.049,.052],[.166,.046,.048],
  [.192,.042,.044],[.214,.040,.043],[.239,.037,.039],
  [.261,.034,.036],[.278,.033,.036],[.293,.034,.036],
  [.308,.035,.037],[.329,.039,.040],[.349,.040,.042],
  [.377,.039,.040],[.397,.035,.037],[.448,.028,.032],
  [.500,.024,.026],[.526,.024,.023],[.54,.024,.020],[.549,.020,.017],[.56,.012,.009]
 ];
 const n=s.high?18:12;
 const rings=profile.map(([height,r,d],j)=>{
  const start=s.count;
  for(let i=0;i<n;i++){
   const a=tau*i/n;
   s.vertex(r*sin(a),height,d*cos(a),clay,.96+.04*cos(a)-.10*Math.exp(-((height-.292)**2)/.00163));
   if(j){
    const u=start+i,v=start+(i+1)%n;
    s.quad(u-n,v-n,u,v)
   }
  }
  return s.section(start)
 });
 const cuff=side>0?s.joint(()=>s.lathe([[.206,.026,.028],[.212,.027,.029],[.216,.026,.028]],gold,14)):null;
 const palm=s.joint(()=>hand(s,side,clay,side<0));
 const u=new Vector3(),v=new Vector3(),hinge=new Vector3(),axis=new Vector3(),basis=new Vector3();
 const centre=new Vector3(),pose=new Matrix4();
 return ()=>{
  u.copy(r.elbow).sub(r.shoulder).normalize();
  v.copy(r.wrist).sub(r.elbow).normalize();
  hinge.crossVectors(u,v).normalize();
  const arc=.123;
  for(let i=0;i<rings.length;i++){
   const h=profile[i][0],delta=h-.293;
   centre.copy(r.elbow);
   if(Math.abs(delta)<arc){
    const f=.5+.5*delta/arc;
    centre.addScaledVector(u,-arc*(1-f)**2).addScaledVector(v,arc*f*f);
    axis.copy(u).lerp(v,f).normalize()
   }else{
    axis.copy(delta<0?u:v);
    centre.addScaledVector(axis,delta)
   }
   basis.crossVectors(hinge,axis);
   pose.makeBasis(hinge,axis,basis).setPosition(centre.addScaledVector(axis,-h));
   rings[i].move(pose)
  }
  cuff?.move(r.fore);palm.move(r.palm)
 }
}
