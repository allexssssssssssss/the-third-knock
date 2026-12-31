import {type Kit,type Batch,type Point,walnut,green,oak,gold,honey,carmine,sin,cos,pi,tau} from './kit';
import {fanSilk} from './impressions';

function paintedFan(k:Kit,seat:Batch){
  const leaf=k.batch('forgotten_fan','paint','Invented folding fan, painted silk and braided loop');
  k.mat('paint').map=fanSilk(k.high);
  const x=-13.251,z=-1.998,n=14;
  const g=k.metal,b=k.detail;
  const rib=(u:number,r:number,h=0):Point=>{
    const a=-2.13+2.27*u;
    const f=cos(tau*n*u);
    return [x+r*cos(a),.612+.019*r+.023*f*r+h,z+r*sin(a)];
  };
  leaf.grid(n*2,6,(u,v)=>{
    const r=.139+v*(.211+.001*cos(tau*n*u));
    leaf.vertex(rib(u,r),0xfffafa,u,.998-.996*v,.935-.06*cos(tau*n*u));
  });
  const ivory=0xe9cb92;
  for(let i=0;i<=n;i++){
    const u=i/n;
    b.rod(rib(u,.007),rib(u,.145),.0046,ivory,.0086,5);
    g.rod(rib(u,.101,.007),rib(u,.118,.008),.0038,gold,.003,5);
    if(k.high&&i!==0&&i!==n)g.rod(rib(u,.139,.001),rib(u,.35,.0008),.00098,gold,.00059,4);
    if(i===0||i===n){
      b.rod(rib(u,.026,.005),rib(u,.356,.006),.007,0x38201c,.0094,6);
      g.rod(rib(u,.049,.012),rib(u,.343,.015),.0015,gold,.002,4);
      for(let j=0;j<4;j++)g.post(...rib(u,.26+.024*j,.013),.0045,.004,gold,.0025,6);
    }
  }
  g.post(x,.605,z,.019,.023,gold,.015,12);
  g.post(x,.628,z,.009,.004,green,.008,10);
  g.post(x,.632,z,.003,.002,honey,.001,7);
  for(const s of [-1,1]){
    g.cord(t=>[x-.249*t+.016*s*sin(pi*t),.617+.004*sin(9*t),z+.19*t+.024*s*sin(pi*t)],
      .0033,s>0?gold:0xe4ae63,14,5);
  }
  const end=x-.249;
  g.cord(t=>[end-.009*sin(pi*t),.616-.075*t*t,-1.808+.042*sin(t*1.84)],.0056,gold,8,5);
  g.post(end,.508,-1.768,.013,.033,honey,.009,9);
  b.post(end,.424,-1.768,.022,.082,carmine,.011,10);
  for(let i=0;i<9;i++){
    const a=tau*i/9;
    seat.rod([end+.01*sin(a),.51,-1.768+.01*cos(a)],
      [end+.024*sin(a),.421+.009*cos(i*2.6),-1.768+.024*cos(a)],.0039,i%2?gold:0xb03d36,.005,4);
  }
}

export function banquette(k:Kit){
  const b=k.detail,g=k.metal;
  const seat=k.batch('tufted_velvet','upholstery','Invented banquettes and forgotten fan cord');
  const z=-2.16;
  for(const s of [-1,1]){
    const x=12.95*s;
    b.box(x,.39,z,2.08,.158,.73,walnut);
    b.box(x,.427,z,2.095,.038,.751,oak);
    g.box(x,.451,z,2.099,.012,.757,gold);
    b.box(x,.324,z,2.09,.027,.737,oak);
    seat.box(x,.517,z,2.032,.117,.707,carmine);
    const tuft=(u:number,v:number)=>{
      const i=8*u,j=3*v;
      return cos(pi*i)*cos(pi*j);
    };
    seat.grid(k.high?48:32,k.high?18:12,(u,v)=>{
      const q=tuft(u,v);
      const edge=Math.min(1,Math.min(u,1-u)*49,Math.min(v,1-v)*19);
      const f=Math.max(0,q)**6;
      const h=.578+.027*edge-.014*f;
      seat.vertex([x+2.04*(u-.5),h,z+.71*(.5-v)],carmine,0,0,.918+.11*edge-.38*f);
    });
    for(const t of [-1,1]){
      seat.rod([x-1.02,.57,z+.351*t],[x+1.02,.57,z+.351*t],.008,0xc54647,.008,6);
      seat.rod([x+1.016*t,.57,z-.356],[x+1.016*t,.57,z+.356],.008,0xc54647,.008,6);
      for(const r of [-1,1]){
        const u=x+t*.91,v=z+r*.29;
        b.post(u,0,v,.047,.33,oak,.078);
        g.post(u,.028,v,.061,.035,gold,.054,6);
        g.post(u,.264,v,.077,.016,gold,.081,6);
      }
    }
    for(let i=1;i<8;i++)seat.post(x+2.04*(i/8-.5),.5895,z+(i%2?1:-1)*.1183,.013,.008,0x6f1725,.01,6);
  }
  paintedFan(k,seat);
}
