import {type Batch,type Point,sin,cos,tau,tint} from './kit';

// Millimetres in the moving tool frame. The finish line on the workpiece is
// 4 mm ahead of the origin. The *lower* edge is ground, the part visible
// above the wedge is the struck, eased end of the same piece of steel.
const c=cos(.56),s=sin(.56);
const at=(x:number,y:number,z:number):Point=>[.001*x,.001*y,.001*z];
const iron=(h:number,n:number,z:number)=>at(4-h*s+n*c,h*c+n*s,z);
const bed=(y:number)=>4-(7+s*y)/c;
const mouth=(y:number)=>8+.09*y+.94*Math.max(0,y-62);

// One uninterrupted cheek along each side, with real apertures through
// both faces of the body. The sloped bed seats the 7 mm back of the iron.
function stock(b:Batch){
  const heel=-209,toe=207.5,pale=0xc68c50,dark=0x61321a,side=0xa86a40;
  const profile=[
    [0,40,dark,.76],[1.35,41.5,dark,.97],[5.1,41.5,dark,1.03],[5.6,41.5,dark,.62],
    [6.2,41.5,side,.88],[10,41.5,side,1.1],[14,41.5,side,.94],[23,41.5,side,1.13],
    [27,41.5,side,.89],[39,41.5,side,1.09],[45,41.5,side,.92],[51,41.5,side,1.18],
    [54,41.5,side,.98],[60,41.5,side,.95],[62,41.4,side,1.12],[65,38.7,pale,1.06],[67,36,pale,1.25]
  ];
  const n=b.high?32:18;
  for(const sign of [-1,1]){
    b.grid(n,profile.length-1,(u,v)=>{
      const j=Math.round(v*(profile.length-1)),[y,z,col,tone]=profile[j];
      const x=sign>0?heel+(toe-heel)*u:toe+(heel-toe)*u;
      const split=j>4&&j<13?4*u*(1-u)*(.91*sin(.031*x+v*3)+.5*sin(.047*x-1.6*v)):0;
      const streak=1+.087*sin(.019*x+3*j)+.042*cos(.033*x-2*j);
      const burnish=1+.16*cos(x*.026+sign)*Math.max(0,(j-13)/3);
      b.vertex(at(x,y+split,z*sign),col,u,v,tone*streak*burnish)
    });
    // End grain is darker, with the same section as the long cheeks.
    const x=sign<0?heel:toe;
    b.grid(b.high?9:5,profile.length-1,(u,v)=>{
      const [y,z,col,tone]=profile[Math.round(v*(profile.length-1))],w=z*(1-u*2)*sign;
      b.vertex(at(x,y,w),col,u,v,tone*(.77+.097*sin(1.07*Math.hypot(y+31,w-23))))
    });
    // The upper lip has been knocked back where curls rub it on their
    // way out. Let the exposed end grain catch the light from the bay.
    const inside=[0,29,48,62,67];
    b.grid(2,inside.length-1,(u,v)=>{
      const y=inside[Math.round(v*(inside.length-1))];
      const x=bed(y)+(mouth(y)-bed(y))*u;
      b.vertex(at(x,y,30*sign),0xbc804a,u,v,.19+v*v)
    });
  }
  for(const y of [0,67]){
    const z=y?36:40,left=bed(y),right=mouth(y);
    const span=(x0:number,x1:number,z0:number,z1:number,count:number)=>{
      const segments=y?(b.high?8:5):1;
      b.grid(count,segments,(u,v)=>{
        const x=x0+u*(x1-x0),w=z0+(z1-z0)*(y?1-v:v);
        const foot=Math.min(Math.hypot(x+158,w),Math.hypot(x-139,w));
        const shadow=Math.max(0,1-Math.abs(foot-30)/26);
        const nearBed=Math.max(0,1-Math.abs(x-left)/38);
        const shade=.98-.31*shadow*shadow-.44*nearBed+.09*sin(.013*x+.57*w);
        b.vertex(at(x,y,w),y?pale:dark,u,v,shade)
      })
    };
    for(const sign of [-1,1])span(left,right,sign<0?-z:30,sign<0?-30:z,3);
    span(heel,left,-z,z,y?n/2:1);span(right,toe,-z,z,y?n/2:1);
  }
  b.quad(at(bed(0),0,-30),at(bed(0),0,30),at(bed(67),67,30),at(bed(67),67,-30),0x35201b);
  b.quad(at(mouth(0),0,30),at(mouth(0),0,-30),at(mouth(62),62,-30),at(mouth(62),62,30),0xa96835);
  b.quad(at(mouth(62),62,30),at(mouth(62),62,-30),at(mouth(67),67,-30),at(mouth(67),67,30),0xdba55f);
}

type Row=[height:number,back:number,face:number,halfWidth:number,edge:number,col:number];
// An octagonal section gives four real arrises without washing the entire
// broad face with their normals. Leave the back of the wedge open on its seat.
function sections(b:Batch,rows:Row[],edge:number,wood=false){
  let prev:Point[]=[];
  for(const [h,base,face,r,e,col] of rows){
    const ring=[[face,-r+e],[face,r-e],[face-e,r],[base+e,r],
      [base,r-e],[base,-r+e],[base+e,-r],[face-e,-r]].map(([n,z])=>iron(h,n,z));
    if(!prev.length){
      if(!wood){
        // Sweep the small secondary bevel down to a single edge in contact
        // with the rail. The two end fans close directly on that edge.
        const a=iron(0,0,-29.5),d=iron(0,0,29.5);
        b.quad(a,ring[0],ring[1],d,col);
        b.quad(d,ring[4],ring[5],a,col);
        for(const j of [1,2,3,5,6,7]){
          const k=b.vertex(j<4?d:a,col);b.vertex(ring[j],col);b.vertex(ring[(j+1)%8],col);
          b.idx.push(k,k+1,k+2)
        }
      }else cap(b,ring,col,true)
    }else for(let i=0;i<8;i++){
      if(wood&&i===4)continue;
      if(!wood&&i===0&&h>116&&h<=141.5)continue;
      const j=(i+1)%8;
      const dye=i%2?edge:i===0?col:tint(col,i===4?.42:.68);
      b.quad(prev[i],ring[i],ring[j],prev[j],dye)
    }
    prev=ring
  }
  cap(b,prev,wood?0xb67b43:0x8d8980,false)
  if(!wood){
    // Slightly crowned above the key. The seat stays flat. Interpolated
    // normals let a narrow reflection follow the stroke across the steel.
    const exposed=rows.filter(row=>row[0]>=116&&row[0]<=141.5);
    b.grid(b.high?10:6,exposed.length-1,(u,v)=>{
      const [h,,face,r,e,col]=exposed[Math.round(v*(exposed.length-1))];
      const z=(1-2*u)*(r-e);
      const arch=(v===0||v===1?0:.58*sin(v*Math.PI))*4*u*(1-u);
      b.vertex(iron(h,face+arch,z),col,u,v,.98+.055*sin(u*34+v)+.06*cos(u*14))
    })
  }
}
function cap(b:Batch,ring:Point[],col:number,reverse:boolean){
  const first=b.xyz.length/3;
  for(const p of ring)b.vertex(p,col);
  for(let i=1;i<ring.length-1;i++)b.idx.push(first,first+i+(reverse?0:1),first+i+(reverse?1:0))
}

const rake=.14,pinX=-27,pinY=83,pinR=6;
const angle=.56-Math.atan(rake);
// The pin is tangent to the ramp of the wooden key in section. A vertex of
// the cylinder lies on the tangent, even in the coarser tessellation.
const hPin=-(pinX-4)*s+pinY*c,nPin=(pinX-4)*c+pinY*s;
const ramp=(h:number)=>nPin-pinR*Math.hypot(1,rake)+rake*(h-hPin);
function bridge(b:Batch,m:Batch){
  const n=m.high?24:14;
  const axis=(i:number)=>angle+tau*i/n;
  const around=(i:number,z:number,r=pinR)=>{
    const a=axis(i);return at(pinX+r*cos(a),pinY+r*sin(a),z)
  };
  m.grid(n,1,(u,v)=>m.vertex(around(u*n,(v-.5)*72),0xa36c38,u,v),true);
  for(const sign of [-1,1]){
    // Bored cheeks keep both ends of the pin on the stock. There is no
    // extra sheet of metal or painted line over the front arris.
    const lip=(i:number,z:number,bevel=0)=>{
      const a=axis(i),y=sin(a);
      return at(pinX+cos(a)*(15-6*Math.min(y,0)-bevel),pinY+Math.max(-16,(y>0?11-bevel:30)*y),z*sign)
    };
    for(let i=0;i<n;i++){
      const j=i+1;
      b.quad(around(i,30*sign),around(j,30*sign),lip(j,30),lip(i,30),0x664125);
      if(lip(i,30)[1]>.067||lip(j,30)[1]>.067){
        b.quad(lip(i,30),lip(j,30),lip(j,35),lip(i,35),0x98582c);
        b.quad(lip(i,35),lip(j,35),lip(j,36,1.1),lip(i,36,1.1),0xd79852)
      }
      b.quad(lip(i,36,1.1),lip(j,36,1.1),around(j,36*sign),around(i,36*sign),0x8c532b)
    }
    const button=[[36,6,0x50301c],[36,7.6,0x50301c],[37.1,7.6,0x89522b],[38.5,6.6,0xbf8f4d],[43.8,6.0,0x915929],[45.3,5.2,0xc99e5c],[46,2,0x957047]];
    m.grid(n,button.length-1,(u,v)=>{
      const [z,r,col]=button[Math.round(v*(button.length-1))];
      m.vertex(around(u*n,z*sign,r),col,u,v,1+.1*sin(18*u+v))
    },true);
    for(let i=0;i<n;i++){
      const k=m.vertex(at(pinX,pinY,46*sign),0x8e6d48);
      m.vertex(around(i,46*sign,2),0x8e6d48);m.vertex(around(i+1,46*sign,2),0x8e6d48);
      m.idx.push(k,k+1,k+2)
    }
  }
}
export function planeIron(body:Batch,metal:Batch){
  stock(body);
  sections(metal,[
    [1,-.5,0,29.5,.11,0xcfc5b2],[14,-7,0,29.5,.44,0x948f84],
    [78,-7,0,29.5,.62,0x594635],[116,-7,0,29.5,.75,0x534332],
    [122,-7,-.14,29.45,.83,0x66523b],[130,-7,-.45,29.3,.95,0x765e44],
    [138,-7,-.94,28.8,1.18,0x7c654e],[141.5,-7,-1.28,27.2,1.33,0x88725d],
    [144,-6.8,-1.73,24.5,1.45,0x908274],[145,-5.75,-2.15,21,1.12,0xada697]
  ],0x938976);
  sections(body,[
    [30,0,ramp(30),20,.81,0x74431d],[74,0,ramp(74),22,1.45,0x986033],
    [90,0,ramp(90),23,1.55,0x754520],[102,0,ramp(102),24,1.7,0xab6c32],
    [109,0,ramp(109)+2,24,1.9,0xbd7b33],[113,0,ramp(113)+2,22,1.9,0xdb9c55],
    [115,0,ramp(115)+.2,20,1.75,0xd29551]
  ],0xcd8e46,true);
  bridge(body,metal);
}
