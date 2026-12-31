import {BufferGeometry,Color,Float32BufferAttribute} from 'three';
import type {Quality} from '../contracts';
import {stavesPerTank,tank} from './section';

// Pump-group metres. The three existing skids end at y=.10. Face centres
// stay on the original rays, including the witness point looking down -Z.
const {x:X,z:Z,outer,inner}=tank,iron=outer+.0053;
const {sin,cos,tan,PI}=Math;
type P=[number,number,number,number,number]; // x y z u v
const dye=new Color();

class Batch {
  pos:number[]=[];rgb:number[]=[];uv:number[]=[];
  tri(a:P,b:P,c:P,tint:number,gain=1){
    const l=dye.setHex(tint).multiplyScalar(gain);
    for(const p of [a,b,c]){
      this.pos.push(p[0],p[1],p[2]);
      this.uv.push(p[3],p[4]);
      this.rgb.push(l.r,l.g,l.b);
    }
  }
  quad(a:P,b:P,c:P,d:P,tint:number,gain=1){
    this.tri(a,b,c,tint,gain);this.tri(a,c,d,tint,gain);
  }
  finish(){
    const g=new BufferGeometry();
    g.setAttribute('position',new Float32BufferAttribute(this.pos,3));
    g.setAttribute('color',new Float32BufferAttribute(this.rgb,3));
    g.setAttribute('uv',new Float32BufferAttribute(this.uv,2));
    g.computeVertexNormals();
    return g;
  }
}

// The existing ten-sided suction boss runs along X. Cut its actual projected
// polygon into the affected oak faces. The short inner end stops at x=.24.
const bore=Array.from({length:10},(_,i)=>{
  const t=.22+2*PI*i/10;
  return {z:.14+.058*cos(t),y:.26+.058*sin(t)};
});
function opening(z:number){
  let lo=Infinity,hi=-Infinity;
  for(let i=0;i<10;i++){
    const a=bore[i],b=bore[(i+1)%10];
    if(z<Math.min(a.z,b.z)-1e-10||z>Math.max(a.z,b.z)+1e-10)continue;
    const y=a.y+(b.y-a.y)*(z-a.z)/(b.z-a.z);
    lo=Math.min(lo,y);hi=Math.max(hi,y);
  }
  return [lo,hi];
}

function side(w:Batch,a:P,b:P,lower:number,upper:number,inside:boolean,tint:number,gain:number){
  const at=(t:number,y:number):P=>[a[0]+t*(b[0]-a[0]),y,a[2]+t*(b[2]-a[2]),a[3]+t*(b[3]-a[3]),a[4]+.57*y];
  const panel=(l:number,r:number,botL:number,botR:number,topL:number,topR:number)=>{
    const A=at(l,botL),B=at(l,topL),C=at(r,topR),D=at(r,botR);
    if(inside)w.quad(B,A,D,C,tint,gain);
    else w.quad(A,B,C,D,tint,gain);
  };
  if(Math.min(a[0],b[0])>=.24||Math.min(a[2],b[2])>.198||Math.max(a[2],b[2])<.082){
    panel(0,1,lower,lower,upper,upper);return;
  }
  const cuts=[0,1];
  const add=(t:number)=>{if(t>1e-8&&t<1-1e-8)cuts.push(t)};
  for(const p of bore)add((p.z-a[2])/(b[2]-a[2]));
  add((.24-a[0])/(b[0]-a[0]));
  cuts.sort((u,v)=>u-v);
  for(let i=1;i<cuts.length;i++){
    const l=cuts[i-1],r=cuts[i],mid=at((l+r)*.5,0);
    if(mid[0]>=.24||!Number.isFinite(opening(mid[2])[0])){
      panel(l,r,lower,lower,upper,upper);continue;
    }
    const [lb,lt]=opening(at(l,0)[2]),[rb,rt]=opening(at(r,0)[2]);
    panel(l,r,lower,lower,lb,rb);
    panel(l,r,lt,rt,upper,upper);
  }
}

function staves(w:Batch,n:number){
  const slope=tan(PI/n);
  const bottom:P=[X,.10,Z,.5,.5],floor:P=[X,.16,Z,.5,.5];
  for(let i=0;i<n;i++){
    const theta=i*2*PI/n,c=cos(theta),s=sin(theta);
    const tint=i%2?0x7a5434:0x89603d,gain=1+.046*sin(8.7*i);
    // Keep each stave within a single grain lane in the original oak map.
    // V follows gravity in the local barrel frame. No horizontal tile seam.
    const u=.125+.25*((i*3)%4),v=.04+.16*((i*.381966)%1);
    const p=(r:number,t:number,y:number):P=>[X+r*c-t*s,y,Z+r*s+t*c,u+.101*t/(outer*slope),v+.57*y];
    const row=(r:number,y:number)=>{
      const a=r-.0022;
      return [p(a,-a*slope,y),p(r,-r*slope+.0026,y),p(r,r*slope-.0026,y),p(a,a*slope,y)];
    };
    const foot=row(outer,0),end=row(outer,1.3368),top=row(outer-.0032,1.34);
    for(let j=0;j<3;j++){
      side(w,foot[j],foot[j+1],.10,1.3368,false,tint,gain*(j===1?1:j===0?.61:.79));
      w.quad(end[j],top[j],top[j+1],end[j+1],tint,gain*(j===1?1.17:.81));
      const a=foot[j],b=foot[j+1];
      w.tri(bottom,[a[0],.10,a[2],a[0],a[2]],[b[0],.10,b[2],b[0],b[2]],0x563922);
    }
    const inside=(r:number,sign:number,y:number)=>p(r,r*slope*sign,y);
    const l=inside(inner+.0025,-1,1.34),r=inside(inner+.0025,1,1.34);
    w.tri(top[0],l,top[1],tint,.86);
    w.quad(top[1],l,r,top[2],0x9c7249,gain);
    w.tri(top[2],r,top[3],tint,.86);
    w.quad(l,inside(inner,-1,1.3375),inside(inner,1,1.3375),r,tint,1.06);
    side(w,inside(inner,-1,0),inside(inner,1,0),.16,1.3375,true,tint,gain*.84);
    const a=inside(inner,-1,.16),b=inside(inner,1,.16);
    w.tri(floor,[b[0],.16,b[2],b[0],b[2]],[a[0],.16,a[2],a[0],a[2]],0x563922);
  }
}

// Shallow relief on the lower arris only. The barrel outlet reaches .31774,
// so leave a little daylight above it without interrupting the .32 hoop.
const notch=[[.086,0],[.108,.0145],[.130,.02085],[.146,.02085],[.168,.0157],[.193,0]];
function relief(z:number){
  for(let i=1;i<notch.length;i++){
    const [a,l]=notch[i-1],[b,h]=notch[i];
    if(z>=a&&z<=b)return l+(h-l)*(z-a)/(b-a);
  }
  return 0;
}
function hoop(m:Batch,n:number,y:number){
  const half=tan(PI/n);
  for(let i=0;i<n;i++){
    const t=2*PI*i/n,c=cos(t),s=sin(t),cut=y===.32&&c<-.8;
    const middle=(outer+iron)*.5;
    const split=[-half,half];
    if(cut)for(const [z] of notch){
      const k=((z-Z)/middle-s)/c;
      if(k>-half&&k<half)split.push(k);
    }
    split.sort((a,b)=>a-b);
    const section=(k:number)=>{
      const p=(r:number,h:number):P=>[X+r*(c-k*s),h,Z+r*(s+k*c),k,h];
      const lift=cut?relief(Z+middle*(s+k*c)):0;
      const low=y-.022+lift;
      return [p(outer,low),p(iron-.0015,low),p(iron,low+(lift>.018?.0009:.0016)),
        p(iron,y+.0204),p(iron-.0015,y+.022),p(outer,y+.022)];
    };
    const colours=[0x292d30,0x444a51,0x32373d,0x69717a,0x454c54];
    let last=section(split[0]);
    for(let j=1;j<split.length;j++){
      const next=section(split[j]);
      // The concealed back sits flush on the oak. Omit an overlapping skin.
      for(let k=0;k<5;k++)m.quad(last[k],last[k+1],next[k+1],next[k],colours[k],1+.048*sin(i*7.7+y*9));
      last=next;
    }
  }
}

// The original 6 x 4 pin axes, 22 mm diameter and crown radius are retained.
// Split any foot spanning a corner so both halves actually sit on the flats.
function rivet(m:Batch,n:number,y:number,t:number){
  const c=cos(t),s=sin(t);
  const a=2*PI/n,closest=Math.round(t/a)*a;
  const cuts:number[]=[];
  for(const seam of [closest-a/2,closest+a/2]){
    const offset=iron*sin(seam-t)/cos(a/2);
    if(Math.abs(offset)<.011)cuts.push(offset);
  }
  const p=(r:number,d:number,h:number):P=>[X+r*c-d*s,y+h,Z+r*s+d*c,d,h];
  const seat:P[]=[],shaft:P[]=[],head:P[]=[];
  const place=(d:number,h:number)=>{
    const angle=Math.round((t+Math.atan2(d,iron))/a)*a-t;
    const radius=(iron-d*sin(angle))/cos(angle);
    seat.push(p(radius,d,h));shaft.push(p(.576,d,h));
    head.push(p(.583,d*.76,h*.76));
  };
  for(let i=0;i<8;i++){
    const l=i*PI/4,r=l+PI/4;
    const x=.011*sin(l),x2=.011*sin(r),h=.011*cos(l);
    place(x,h);
    for(const seam of cuts){
      const f=(seam-x)/(x2-x);
      if(f>1e-8&&f<1-1e-8)place(seam,h+f*(.011*cos(r)-h));
    }
  }
  const crown=p(.587,0,0);
  for(let i=0;i<seat.length;i++){
    const j=(i+1)%seat.length;
    m.quad(seat[i],seat[j],shaft[j],shaft[i],0x383e45);
    m.quad(shaft[i],shaft[j],head[j],head[i],0x454c54);
    m.tri(head[i],head[j],crown,0x565e67);
  }
}

/** Static, local and invented. The caller retains the skids, brass fittings,
 * water, pump and materials, and merges these non-indexed parts as usual. */
export function buildCooperage(quality:Quality,baseWood:BufferGeometry[],baseIron:BufferGeometry[]):void {
  const high=quality==='high',n=stavesPerTank(quality);
  const w=new Batch(),m=new Batch();
  staves(w,n);
  for(const y of [.32,.62,.98,1.28]){
    hoop(m,n,y);
    // Centre the single pin over the suction outlet on the shallower web.
    if(high)for(let i=0;i<6;i++)rivet(m,n,y+(y===.32&&i===3?.009:0),i*2*PI/6+.25);
  }
  baseWood.push(w.finish());baseIron.push(m.finish());
}
