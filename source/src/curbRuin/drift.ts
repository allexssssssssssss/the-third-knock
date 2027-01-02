import {type Shop,type Cut,type P,variation as rand,pi,sin,cos} from '../street/kit';
import {fallenScroll} from '../street/marquise';

// The additional spill is entirely beyond Z 2.35 and east of X -7.94.
// It is generated once. Changing the time restores the same chips.
const ridges=[
 [-6.13,4.32,1.46,1.62,.51],[-4.77,5.37,1.48,1.59,.72],
 [-2.54,4.46,1.87,1.66,.43],[-.89,5.62,1.61,1.65,.26],
 [1.67,4.57,1.65,2.13,.41],[3.7,4.25,1.44,1.65,.36],
 [6.45,4.15,1.59,1.65,.51]
];
export function elevation(x:number,z:number){
 let v=0;
 for(const [a,b,w,d,h] of ridges){
  const t=Math.max(0,1-((x-a)/w)**2-((z-b)/d)**2);v=Math.max(v,t*t*h)
 }
 return v*(.97+.074*sin(x*14+sin(z*7))+.074*cos(z*15.1+x*5.23))
}
function scree(g:Cut){
 const X=g.high?72:24,Z=g.high?25:9;
 const start=g.xyz.length/3;
 for(let j=0;j<=Z;j++)for(let i=0;i<=X;i++){
  const k=i+j*(X+1),x=-7.71+15.91*i/X,z=2.35+4.99*j/Z,h=elevation(x,z);
  const y=.147+h+(rand(k)-.51)*Math.min(.081,h*.48);
  const p=start+k;
  g.vertex([x,y,z],0xa29c92,.44+.45*rand(k*.31)+h*.34,0,2);
  if(j&&i)g.ids.push(p-X-2,p-1,p,p,p-X-1,p-X-2)
 }
}
// Sharp edges are split. Fragments lean, but always have a broad bed.
function piece(g:Cut,x:number,z:number,w:number,d:number,h:number,a:number,col:number,seed:number,large=false){
 const y=.17+elevation(x,z),n=large?7:g.high?5:4;
 const lean=.14+.42*rand(seed*15),ca=cos(a),sa=sin(a);
 const polygon=(top:boolean)=>Array.from({length:n},(_,i):P=>{
  const f=2*pi*(i+rand(seed+i)*.33)/n,rad=(.82+.26*rand(seed*57+i))*(top?.84:1);
  const u=w*rad*cos(f),v=d*rad*sin(f);
  const xx=x+u*ca+v*sa,zz=z-u*sa+v*ca;
  return [xx,top?y+h*(.84+lean*cos(f)+.18*rand(seed+5*i)):.159+Math.min(elevation(xx,zz)*.72,elevation(x,z)*.8),zz]
 });
 const low=polygon(false),high=polygon(true);
 const p:P=[x,y+h*(1+.24*rand(seed)),z];
 for(let i=0;i<n;i++){
  const j=(i+1)%n,ix=g.vertex(low[i],col,.2);
  g.vertex(low[j],col,.26);g.vertex(high[j],col,.76);g.vertex(high[i],col,.58+.4*rand(seed+i));
  g.ids.push(ix,ix+3,ix+2,ix,ix+2,ix+1);
  g.triangle(high[i],high[j],p,i%3===0&&large?0xac9580:col)
 }
}
export function apron(k:Shop){
 const g=k.cut('arcade_spill','drift','Art direction: broken stone, burnt rafters and twisted zinc catch on the outer walk');
 scree(g);
 const colours=[0x655a51,0xac947b,0x373337,0x9d785d,0x53453e,0x948672,0xb2a898,0x54403a];
 const count=g.high?1090:88;
 for(let i=0;i<count;i++){
  const j=i%ridges.length,[a,b,w,d]=ridges[j],t=rand(i+.35)*pi*2;
  const r=Math.sqrt(rand(i+.9))*1.27;
  const x=a+w*r*cos(t),z=b+d*r*sin(t);
  const size=.026+.203*rand(19*i+12)**3;
  if(z<2.35+size||z>7.44-size||x< -7.71+size*1.38||Math.abs(x)<.48&&Math.abs(z-4.06)<.6)continue;
  piece(g,x,z,size,size*(.36+.44*rand(41*i)),size*(.31+1.15*rand(13*i+1.2)),pi*rand(i+892),colours[Math.floor(8*rand(i+709))],i+11)
 }
 for(const [i,[x,z,w,h,r]] of [[-6.85,4.51,.438,.327,1.7],[-4.94,5.47,.47,.348,.62],[-4.31,6.24,.51,.273,.15],
  [-5.57,4.60,.45,.41,1.21],[-3.48,5.26,.419,.323,.19],[-2.5,4.61,.492,.32,.45],[1.86,5.38,.47,.41,.9],
  [2.82,3.74,.38,.248,1.4],[5.8,4.23,.48,.46,.6],[5.94,5.17,.39,.23,.35]].entries()){
   piece(g,x,z,w,.74*w,h,r,i%4===2?0x393337:0xb2a28b,i+576,true)
 }
 // A length of moulded stone, with a bevel and two fillets. Its lowest
 // arris sinks into the granular base. Fresh fracture across the grain.
 for(const [x,z,a] of [[-6.29,5.46,.37],[-2.30,4.22,-.28],[3.08,4.97,.58]]){
  const y=.196+elevation(x,z);
  const w=1.29;
  g.box(x,y+.108,z,w,.223,.474,0x92806d,.091,a,.073);
  for(const [lift,width,depth] of [[.23,.062,.5],[.289,.077,.442],[.35,.049,.403]]){
   g.box(x,y+lift,z+.026,w-.007,width,depth,0xc8b397,.091,a,.073)
  }
 }
 if(g.high){
  fallenScroll(g,-6.235,.633,4.168);fallenScroll(g,1.716,.575,4.213);
  for(let i=0;i<36;i++){
   const [x,z]=ridges[i%ridges.length],l=.42+rand(i+172)*1.36;
   const px=x+.78*(rand(i+23)*2-1),pz=z+rand(17*i+32)*1.42-.7;
   g.box(Math.max(-7.64+l*.54,px),.188+elevation(px,pz),pz,l,.063+.074*rand(i+15),.122,0x332c27,rand(i)-.5,pi*rand(i+2),.47*(rand(i+37)-.5));
  }
 }
 g.put(s=>s.age>=.712&&s.build>=.931&&s.foyer.fall>=.68)
}
