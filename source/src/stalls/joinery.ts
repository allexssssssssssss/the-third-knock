import {BufferGeometry,Color,Float32BufferAttribute} from 'three';
import type {Seating} from './plan';

type P=[number,number,number];
type UV=[number,number];
const tau=Math.PI*2;
const circle=(n:number,fn:(a:number)=>P)=>Array.from({length:n},(_,i)=>fn(tau*i/n));
const round=(x:number,p:number)=>Math.sign(x)*Math.pow(Math.abs(x),p);
const timber=(p:P):UV=>[p[0]*2+p[2]*.56,p[1]*1.5+p[2]];
const gold=0xf4b75c,patina=0x9d6326,white=0xffffff;

// A strip shares vertices along the grain, while separate pieces have
// sharp joints. One geometry per finish, irrespective of chair count.
export class Stock{
  private pos:number[]=[];
  private uv:number[]=[];
  private colours:number[]=[];
  private indices:number[]=[];
  private vertex(p:P,tint:number,uv:UV){
    const i=this.pos.length/3;
    this.pos.push(...p);this.uv.push(...uv);
    const c=new Color(tint);
    this.colours.push(c.r,c.g,c.b);return i;
  }
  skin(sections:P[][],tints:number[],project:(p:P)=>UV=timber){
    let previous:number[]=[];
    sections.forEach((ring,j)=>{
      const ids=ring.map(p=>this.vertex(p,tints[j]??tints[0],project(p)));
      if(j)ids.forEach((b,k)=>{
        const h=(k+1)%ids.length;
        this.indices.push(previous[k],previous[h],b, b,previous[h],ids[h]);
      });
      previous=ids;
    });
  }
  close(ring:P[],centre:P,tint:number,project:(p:P)=>UV=timber){
    const ids=ring.map(p=>this.vertex(p,tint,project(p))),c=this.vertex(centre,tint,project(centre));
    ids.forEach((i,k)=>this.indices.push(i,ids[(k+1)%ids.length],c));
  }
  // Tapered, raked rail, with its ends bedded into adjoining stock.
  rail(a:P,b:P,w:number,d:number,tint:number,scale=1,caps=true){
    const [x,y,z]=a,dx=b[0]-x,dy=b[1]-y,dz=b[2]-z;
    const l=Math.hypot(dx,dy,dz);
    const ax=Math.abs(dx)>Math.abs(dy)?-dy/l:1;
    const ay=Math.abs(dx)>Math.abs(dy)?dx/l:0;
    const bx=-dz*ay,by=dz*ax,bz=dx*ay-dy*ax;
    const corners=(p:P,m:number)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([s,t]):P=>[
      p[0]+(ax*w*s+bx/l*d*t)*m/2,p[1]+(ay*w*s+by/l*d*t)*m/2,p[2]+bz/l*d*t*m/2]);
    const r=corners(a,1),q=corners(b,scale);
    if(a[1]===0)for(const point of r)point[1]=0; // flat saw cut on the raked feet
    this.skin([r,q],[tint]);
    if(caps)for(const ring of [r,q])this.quad(ring,tint);
  }
  quad(pts:P[],tint:number,uv=pts.map(timber)){
    const [a,b,c,d]=pts.map((p,i)=>this.vertex(p,tint,uv[i]));
    this.indices.push(a,b,c,a,c,d);
  }
  finish(){
    const g=new BufferGeometry();
    g.setAttribute('position',new Float32BufferAttribute(this.pos,3));
    g.setAttribute('uv',new Float32BufferAttribute(this.uv,2));
    g.setAttribute('color',new Float32BufferAttribute(this.colours,3));
    g.setIndex(this.indices);g.computeVertexNormals();return g;
  }
}

export function chair(style:Seating,high:boolean){
  const frame=new Stock(),panel=new Stock(),trim=new Stock();
  const velvet=style==='velvet',cane=style==='cane',oak=style==='oak';
  const dark=oak?0x593521:cane?0x9a5928:0x602919;
  const warm=oak?0x986637:cane?0xe3a559:0xb9612f;
  const finish=oak?0x875029:cane?0xd99343:0x923f24;
  const backZ=(y:number)=>.198+(y-.42)*.159;
  const cap=velvet?1.048:cane?.988:.955;

  for(const sign of [-1,1]){
    const x=sign*.227;
    for(const front of [-1,1]){
      const z=front*.196;
      if(high){
        const turn=(h:number,r:number)=>circle(5,a=>[x*(1.06-h*.15)+r*Math.cos(a),h,z*(1.12-h*.3)+r*Math.sin(a)]);
        frame.skin([turn(0,.021),turn(.04,.026),turn(.084,.017),turn(.32,.035),turn(.39,.027)],
          [dark,warm,dark,warm,dark]);
        trim.skin([turn(.037,.027),turn(.056,.026)],[patina,gold]);
      }else frame.rail([x*1.06,0,z*1.12],[x,.4,z],.036,.036,finish,1.55,false);
    }
    // Rear stile continues through the arm, the front standard narrows
    // into its mortise. The rolled nose is a swept polygon, not a decal.
    frame.rail([x,.37,.19],[oak?x:sign*.239,oak?cap-.016:.683,backZ(oak?cap-.016:.683)],oak?.055:.036,oak?.052:.038,finish,.91);
    frame.rail([x,.38,-.17],[x*1.105,.624,-.167],.036,.04,dark,1.18,false);
    const armX=sign*.252;
    if(high&&oak){
      const block=(z:number,y:number,w:number):P[]=>[
        [armX-w,y-.022,z],[armX+w,y-.022,z],[armX+w,y+.006,z],
        [armX+w-.008,y+.016,z],[armX-w+.008,y+.016,z],[armX-w,y+.006,z]];
      const nose=block(-.244,.627,.025);
      frame.skin([nose,block(-.21,.638,.046),block(.18,.644,.034),block(.248,.643,.031)],[dark,warm,finish,dark]);
      frame.close(nose,[armX,.625,-.248],finish);
      trim.rail([armX,.64,-.19],[armX,.657,-.19],.015,.015,gold);
    }else if(high){
      const arm=(z:number,y:number,r:number)=>circle(6,a=>[armX+r*Math.cos(a),y+r*.79*Math.sin(a),z]);
      frame.skin([arm(-.246,.607,.013),arm(-.226,.626,.041),arm(-.152,.643,.036),arm(.205,.652,.032),arm(.25,.66,.025)],
        [dark,warm,finish,finish,dark]);
      frame.close(arm(-.246,.607,.013),[armX,.607,-.25],warm);
      trim.skin([arm(-.213,.631,.041),arm(-.199,.635,.04)],[gold,patina]);
    }else frame.rail([armX,.624,-.226],[armX,.651,.249],.068,.046,finish);
    if(high)frame.rail([x,.18,-.203],[x,.15,.207],.027,.025,dark,1,false);
  }
  // Rolled seat and its dark skirt.
  const m=high?12:8;
  const pad=(y:number,k:number)=>circle(m,a=>[.254*k*round(Math.cos(a),.37),y,-.019+.239*k*round(Math.sin(a),.37)]);
  const seatUV=([x,,z]:P):UV=>[x/.54+.5,z/.52+.54];
  frame.skin([pad(.338,.95),pad(.409,1)],[dark,warm]);
  if(cane)frame.skin([pad(.338,.95),pad(.338,.82),pad(.426,.83)],[dark,finish,dark]);
  else frame.close(pad(.338,.95),[0,.338,0],dark);
  if(velvet){
    const top=pad(.483,.847);
    panel.skin(high?[pad(.405,.99),pad(.428,1.038),pad(.459,1.01),top]:[pad(.403,1),top],[0xa5575d,white,white,white],seatUV);
    panel.close(top,[0,.502,-.022],white,seatUV);
    if(high)trim.skin([pad(.406,1.005),pad(.412,1.014)],[patina,gold]);
  }else if(cane){
    frame.skin([pad(.409,1),pad(.426,.83)],[warm,dark]);
    panel.close(pad(.423,.86),[0,.408,-.026],white,seatUV);
  }else{
    for(let i=-2;i<=2;i++){
      const x=i*.094;
      panel.rail([x,.413,-.244],[x,.42,.193],.088,.046,i%2?finish:warm,1,high);
    }
  }
  if(oak){
    // Pierced comb back with a cambered top rail.
    const slats=high?6:5;
    for(let i=0;i<slats;i++){
      const x=.348*(i/(slats-1)-.5);
      panel.rail([x*.91,.478,backZ(.478)],[x,.927,backZ(.927)],high?.035:.046,.031,i%2?finish:warm,1.16,false);
    }
    frame.rail([-.24,.47,.21],[.24,.47,.21],.065,.065,dark);
    const beam=(x:number)=>{
      const y=cap-.108*x*x/.25;
      return [[x,y-.063,backZ(y)-.031],[x,y+.02,backZ(y)-.031],[x,y+.02,backZ(y)+.03],[x,y-.063,backZ(y)+.03]] as P[];
    };
    frame.skin([beam(-.254),beam(-.16),beam(0),beam(.16),beam(.254)],[dark,finish,warm,finish,dark]);
    for(const x of [-.254,.254])frame.quad(beam(x),finish);
    for(const x of [-.225,.225])trim.rail([x,.91,.24],[x,.91,.327],.021,.021,gold);
  }else{
    const n=high?16:10;
    const centre=(cap+.47)/2,h=(cap-.47)/2;
    const back=(k:number,depth:number)=>circle(n,a=>{
      const v=round(Math.sin(a),velvet?.61:.43),y=centre+h*k*v;
      const x=.27*k*round(Math.cos(a),velvet?.70:.46)*(1+.07*v);
      return [x,y,backZ(y)+depth-.34*x*x];
    });
    const face=([x,y]:P):UV=>[x/.48+.5,(y-centre)/(h*1.87)+.5];
    frame.skin([back(.84,-.018),back(.966,-.036),back(1,0),back(.966,.036),back(.84,.018)],[dark,warm,finish,warm,dark]);
    frame.skin([back(.84,-.018),back(.84,.018)],[dark]);
    for(const dir of [-1,1]){
      if(velvet){
        const inner=back(high?.706:.86,.054*dir);
        if(high)panel.skin([back(.888,.019*dir),inner],[0xce8082,white],face);
        else panel.skin([back(.9,.016*dir),inner],[0xe19b9e,white],face);
        panel.close(inner,[0,centre,backZ(centre)+dir*.079],white,face);
      }
      if(high||dir<0)trim.skin([back(.921,dir*.034),back(.94,dir*.036)],[patina,gold]);
      if(high&&velvet)for(const [x,y,z] of back(.953,dir*.036)){
        trim.close([[x-.008,y,z],[x,y+.009,z],[x+.008,y,z],[x,y-.009,z]],[x,y,z+dir*.008],gold);
      }
    }
    if(cane)panel.close(back(.853,0),[0,centre,backZ(centre)],white,face);
  }
  return {frame:frame.finish(),panel:panel.finish(),trim:trim.finish()};
}
