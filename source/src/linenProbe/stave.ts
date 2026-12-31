import {Surface,sample,tau,type P,type Sample} from './surface';

const {sin,cos,abs}=Math;
const axes=(a:number)=>{
 const c=cos(a),s=-sin(a),f=(v:number)=>Math.sign(v)*Math.pow(abs(v),.67);
 return [f(c),f(s)]
};

/** A light, chamfered ash strip. One metre in local +Y. Scaling it
 * along that axis leaves the diameter and the tied collar unchanged. */
export function stave(high:boolean){
 const b=new Surface(high),n=high?16:8,rows:Sample[][]=[];
 const stops=[
   [0,7.1,.42],[8,7.8,.47],[14,8,.64],[24,8.35,.88],
   [70,8.52,1],[210,8.86,.97],[570,9.3,.96],[910,9.74,.94],
   [988,9.83,.87],[998,9.38,.83],[1000,8.15,.84]
 ];
 for(const [y,r,l] of stops){
  const row:Sample[]=[];
  for(let i=0;i<n;i++){
   const a=tau*i/n,[ux,uz]=axes(a);
   const variation=1+.016*sin(3*a+.005*y)*sin(y*Math.PI/1000);
   const x=r*ux*variation,z=.84*r*uz*variation;
   const shade=l*(.94+.08*cos(4*a+.24)+.045*sin(3*a+y*.01));
   row.push(sample([x,y,z],i%4===2?0xc7a171:0xd9b484,shade,[x,z,y]))
  }
  rows.push(row)
 }
 b.loft(rows);return b.finish()
}

function wrapping(b:Surface){
 // The head is gathered into a short neck against the back of the pad.
 // Its first section is buried in the pleat, inside the wall-facing half.
 const rows:Sample[][]=[],n=b.high?20:12;
 for(const [h,r,gain,l] of [
   [0,12.5,.4,.47],[6,14.4,1.08,.67],[13,13.8,1.4,.94],[20,12.5,1.2,.98],
   [26,10.6,.64,.76],[30,9.55,.14,.53],[39,9.14,.28,.59],[42,9.72,.45,.83],[43,8.2,.1,.66]
 ]){
  const row:Sample[]=[];
  for(let j=0;j<n;j++){
   const a=tau*j/n,ridge=.73*sin(a*5+h*.12)+.26*cos(7*a-h*.083);
   const d=r+ridge*gain,tilt=(h>40?.68:.34)*cos(3*a-.16*h);
   row.push(sample([d*cos(a),h+tilt,-d*sin(a)],0xf1dfbb,l*(.89+.15*ridge)))
  }
  rows.push(row)
 }
 b.loft(rows)
}

export function lashing(high:boolean){
 const b=new Surface(high);
 wrapping(b);
 const turns=4.25,n=high?64:37,spiral:P[]=[];
 for(let i=0;i<=n;i++){
  const t=i/n,a=tau*turns*t+.58;
  const r=10.63-.55*t+.15*sin(3*a);
  spiral.push([r*cos(a),27.8+11.7*t+.37*sin(a+.41),-r*sin(a)])
 }
 b.cord(spiral,1.51,0xb28b56,high?6:4,0);
 const passes:P[][]=[
  [[-6,29,-7],[-1,27,-10],[5,26.6,-10],[10.4,28.3,-7.2],[11.3,34.5,-5.3],
    [10.6,39.2,-4],[8.8,41.4,-3],[6.9,39.2,-4.8],[5.3,36,-6.2]],
  [[9,28,-5],[11.1,29,-4],[12.6,30.5,-6.5],[11.2,32.4,-8.7],[8.3,33.2,-9.6],
    [6.8,31.7,-9.1],[7.3,29,-8.4],[9.1,27.5,-6.3],[10.3,26.7,-4.6]],
  [[9.5,30.3,-6],[10,32.5,-8.8],[9,36,-10.6],[7.3,40.5,-11],[7.7,44,-10],[8.5,48,-10.7],[10,51,-11.2]],
  [[10.5,31,-6],[12.9,33,-5.4],[13.2,36,-3.9],[12.7,40,-2.5],[12.9,43,-2.1]]
 ];
 passes.forEach((p,i)=>b.cord(p,i<2?1.52:1.04,i===0?0xd4b07e:0xae8050,high?6:4,i<2?.04:.67));
 return b.finish()
}
