import {type Path, type Point, type Sculpt, cos, sin, tau} from '../theatre/vignetteSculpt';
import {ease,lerp} from '../director/math';
import {floor} from './pose';

const wine=0xb51332,rose=0xe52c41,flame=0xf7543c;
const skin=0xd99471,metal=0xeac88c;
const bell=(n:number)=>Math.exp(-n*n);

function skirtAt(a:number,t:number):[...Point,number]{
 // A bias-cut panel pulls the train to her left. Small folds branch off
 // the four load-bearing pleats and diminish towards the hip.
 const u=1-t,forward=cos(a),side=sin(a);
 const frontBias=Math.atan2(sin(a+.493),cos(a+.493));
 const fall=u**1.48;
 const train=fall*Math.max(0,cos(a-2.67))**4;
 const depth=(.015+.11*fall)*(1-.59*ease(.62,.85,t));
 const pleat=9*a+.98*sin(3*a+.32)+.49*t+.46*sin(2*a-2*t);
 const crest=sin(pleat)+.51*sin(13*a-.69*t+.29)+.32*sin(20*a+.39*t);
 const valley=bell((crest+.63)/.52);
 const hue=.88+.16*crest-.30*valley+.048*sin(3*a+17*t);
 const radius=1+depth*crest;
 const hip=bell((t-.805)/.136);
 const w=.132+.289*fall+.051*hip,d=.105+.245*fall+.039*hip;
 const x=.014+.052*fall+.154*train+w*side*radius-.089*bell((t-.39)/.27)*Math.max(0,-side);
 const z=-.009-.055*fall-.457*train+.039*hip+d*forward*radius+
  .102*bell(frontBias/.64)*bell((t-.44)/.28);
 const edge=floor(z)+.004+.005*(1+sin(7*a+.86))+.030*bell((frontBias+.12)/.45);
 return [x,lerp(edge,1.055,t),z,hue*(.46+.54*ease(0,.104,t))]
}
export function skirt(s:Sculpt){
 const n=s.high?106:68;
 s.grid(n,s.high?26:19,wine,(u,t)=>skirtAt(u*tau,t),true);
 // Turned-in silk hem follows the actual 1:24 rake along the full train.
 s.grid(n,1,rose,(u,t)=>{
  const [x,y,z,shade]=skirtAt(u*tau,0);
  return [x*(1-.017*t),y+.009*t,z*(1-.017*t),shade]
 },true);
 for(const side of [-1,1]){
  const x=side*.09+.017,z=side<0?.097:-.066;
  s.grid(12,5,0x23151b,(u,t)=>{
   const a=tau*u,b=Math.PI*.5*t,dx=.046*sin(a)*cos(b),dz=.112*cos(a)*cos(b),k=z+dz;
   return [x+dx+side*dz*.24,floor(k)+.079*sin(b),k,.48+t*.44]
  },true)
 }
}

// A single shape under both materials avoids a gap along the diagonal neckline.
const shape=[
 [1.01,.131,.098,-.004,.013],[1.067,.123,.093,.003,.008],
 [1.122,.132,.096,.008,.001],[1.207,.147,.112,.017,-.008],
 [1.247,.157,.129,.024,-.011],[1.279,.158,.131,.023,-.011],
 [1.311,.155,.116,.018,-.011],[1.356,.167,.096,.014,-.011],
 [1.388,.184,.078,.014,-.011],[1.407,.163,.072,.016,-.011],
 [1.429,.088,.061,.018,-.011],[1.445,.061,.052,.019,-.012],
 [1.484,.049,.048,.022,-.012],[1.532,.052,.056,.031,-.013],
 [1.562,.045,.045,.032,-.013]
];
function surface(a:number,h:number,seam=0):Point{
 let i=1;while(i<shape.length-1&&shape[i][0]<h)i++;
 const b=shape[i],c=shape[i-1],t=(h-c[0])/(b[0]-c[0]);
 const p=(j:number)=>lerp(c[j],b[j],t);
 const side=sin(a),f=cos(a);
 const notch=bell((h-1.403)/.016)*bell(side/.19)*Math.max(f,0);
 return [p(4)+side*(p(1)+seam),h,p(3)+f*(p(2)+seam)-.008*notch]
}
export function neckline(s:Sculpt){
 s.grid(s.high?40:27,shape.length-5,skin,(u,t)=>{
  const y=shape[4+Math.round(t*(shape.length-5))][0];
  return [...surface(u*tau,y),.74+.23*ease(1.285,1.428,y)-.25*ease(1.47,1.539,y)]
 },true);
 for(const k of [-1,1]){
  const collar:Path[]=[];
  for(let i=0;i<8;i++){
   const t=i/7;
   collar.push([...surface(k*(.07+.91*t),1.386+.012*t,-.0012),.0005+.0018*sin(t*Math.PI)])
  }
  s.sweep(collar,0xd99071,6)
 }
}
export function bodice(s:Sculpt){
 const n=s.high?50:34;
 const top=(a:number)=>1.295+.126*Math.max(0,sin(a)+.045)**1.39-.012*cos(a+.35);
 function wrap(a:number,t:number):[...Point,number]{
  const h=lerp(1.017,top(a),t),bias=27*t-.83*sin(a*4)+3.28*sin(a);
  const wrinkle=.55*sin(bias+.81*sin(4*t-a))+.31*sin(bias*1.9-.38);
  return [...surface(a,h,.012+.007*wrinkle),.94+.23*wrinkle-.18*ease(.94,1,t)]
 }
 s.grid(n,s.high?22:14,rose,(u,t)=>wrap(u*tau,t),true);
 // Rolled bias edge, low sash and a folded shoulder fall. The shape is
 // asymmetric even edge-on, with no wire, hoop or period bodice.
 const edge:Path[]=[];
 for(let i=0;i<=n;i++)edge.push([...surface(i*tau/n,top(i*tau/n),.016),.0042]);
 s.sweep(edge,flame,5);
 s.grid(n,6,wine,(u,t)=>{
  const a=u*tau,y=1.008+.063*t+.012*sin(a-.55);
  const p=.008*cos(13*t-1.55*sin(a)+.4);
  return [...surface(a,y,.024+p),.84+19*p]
 },true);
 s.grid(s.high?21:15,s.high?20:16,wine,(u,t)=>{
  const f=sin(Math.PI*t),k=.015*sin(u*15+.8*t)+.010*cos(23*u-.31);
  const x=.138-.010*t+.055*f+(.048+.113*f)*(u-.5);
  const z=-.014-.212*t-.040*f+(.105+.062*f)*(u-.5)+k;
  return [x+k*(.35+f),1.428-.938*t+.097*(u-.5)*t-.043*Math.abs(u-.5),z,.76+13*k-.18*t]
 });
 const band:Path[]=[];
 for(let i=0;i<11;i++){
  const t=i/10;
  band.push([.134-.005*t,1.408+.016*sin(Math.PI*t),.053-.129*t,.017,.007])
 }
 s.sweep(band,rose,8);
 s.oval([.137,1.420,.037],[.012,.013,.008],metal,9,5,-.35)
}
