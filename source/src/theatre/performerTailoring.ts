import {BufferAttribute,BufferGeometry,LatheGeometry,Quaternion,Vector2,Vector3} from 'three';
import type {Quality} from '../contracts';
import {mergeNormalized} from './geometry';

export type Garment='linen'|'roll'|'period'|'modern';
// Pattern measurements in mm from the wrist. Follow the turn around the
// front edge and under the next layer, leaving no exposed open rim.
type Cut=[depth:number,width:number,height:number,shade:number];
const patterns:Record<Garment,Cut[]>={
 linen:[[116,41,34,.61],[86,40,31,.66],[79,39,30,.69],[75,39.3,30,.80],[69,39.7,31,.92],
  [59,38.7,30,1],[47,38,29.6,1],[37,37.4,28.9,.97],[34,37.7,29.3,1],
  [31,37.6,29.2,.99],[29,36.7,28.3,.84],[29,35.2,26.5,.62],[32,33.5,25,.50],[47,30,22,.35]],
 roll:[[203,43,36,.52],[208,55,47,.71],[207,58.2,50.1,.86],[202,60,52.6,.97],
  [197,60.4,53,1],[188,59.1,52.1,1],[184,57,50,.89],[182,54,47,.55],
  [184,52,45,.49],[180,53.1,46,.78],[174,55.9,48.3,.97],
  [160,54.2,46.5,1],[148,52.9,45,.92],[143,51.8,43.9,.79],[140.5,49.5,41.2,.54],
  [143,47.7,39,.5],[139,48.85,40.25,.73],[136,51.65,43.15,.96],[127,51,42.2,1],
  [118,48,39.8,1],[114,46.2,38,.92],[112,43.5,35,.80],[113,40.7,32.5,.63],[121,35,28,.36]],
 period:[[770,82,75,.93],[600,78,69,.97],[472,74,66,.99],[392,70,61,1],[348,68,59,1],
  [310,66,57,1],[280,64.5,55,1],[255,63,54,1],[231,61,52,1],[207,59,50,1],
  [190,57,48,1],[173,55,46,1],[156,53.5,45,1],[145,52.9,44.5,.92],
  [138,52.5,43.5,.88],[132,51,42.8,.78],[128,51.3,43.1,.93],[125,51.3,43.1,.97],
  [115,50.9,42.4,1],[107,50.5,42,1],[96,49.8,41.4,1],[87,49.2,40.5,.98],
  [82,49.5,40.6,1],[79,49.1,40.3,.95],[77,47.7,38.5,.8],[77,46,36.5,.66],
  [80,43.5,34.8,.55],[91,39,29,.46],[108,36,26,.42]],
 modern:[[770,83,76,.98],[520,74,65,1],[405,68,58,1],[335,64,55,1],[295,62,54,1],
  [246,61,52.8,1],[212,60,51.5,1],[179,58.1,49.9,1],[152,56.5,48.6,.99],
  [128,55,47,.96],[112,53,45,.97],[103,51,43,.97],[98,48,40,.86],
  [95,44,36,.56],[94,41.3,34.2,.61],[92,43.5,35.4,.79],[89,44,36.4,.97],
  [82,43,35,1],[62,41,33.4,1],[49,40.6,33,.97],[47,40.8,33.3,.96],
  [44,40.8,33.4,1],[42,39.6,32.4,.91],[41,38,31,.71],[44,36,29,.54],[58,31,23,.38]]
};
const tau=2*Math.PI;
const sq=(x:number)=>x*x;
const bell=(x:number,s:number)=>Math.exp(-sq(x/s));
const delta=(x:number)=>Math.atan2(Math.sin(x),Math.cos(x));
const smooth=(v:number)=>{const t=Math.min(1,Math.max(0,v));return t*t*(3-2*t)};
const kinds={linen:0,roll:1,period:2,modern:3} as const;
type Tuck=[centre:number,depth:number,reach:number,bias:number,width:number,lift:number];
// Short diagonal tension lines, each tapering away within the panel.
// Compression beside the peak makes highlights change as the arm turns.
const oldPleats:Tuck[]=[
 [-2.1,164,.83,23,13,4.2],[-2.59,193,.92,-34,15,5.7],[-1.68,220,.72,27,18,3.6],
 [-2.73,259,1.26,44,21,5.3],[-1.28,293,1.14,-36,24,3.6],
 [.68,179,.72,31,15,3.2],[1.96,201,1.05,-27,14,4.5],[2.57,223,1,34,16,3.7],
 [1.65,248,1.28,-23,21,4.4],[.26,304,1.24,38,24,3.4],[2.15,331,1.3,40,27,2.7],
 [-2.15,375,1.35,-60,27,3.7],[-1.25,448,.92,58,36,3.5],[1.75,417,.96,-48,29,3.1],
];
const newPleats:Tuck[]=[
 [-1.17,122,1,16,11,3.4],[-2.04,145,.87,-21,12,3.1],[-1.28,173,1.06,-37,19,5.5],
 [-2.20,207,1.15,26,18,3.4],[-1.51,239,.92,45,22,3.8],
 [.4,141,1,22,14,3.4],[1.82,163,.94,-30,13,3.2],[2.25,195,1.23,40,17,4.5],
 [2.01,244,1.25,-40,19,4.1],
];

// Shape-preserving cubic interpolation. At a hem the direction reverses,
// so the derivative must vanish rather than overshoot the next layer.
function slope(a:number,b:number){
 return a*b<=0?0:2*a*b/(a+b);
}
function resample(kind:Garment,high:boolean){
 const cuts=patterns[kind],rows:Cut[]=[];
 for(let i=0;i+1<cuts.length;i++){
  const p=cuts[i],q=cuts[i+1],a=cuts[i-1]??p,b=cuts[i+2]??q;
  const tight=p[0]<356&&p[0]>104;
  const spacing=tight?(high?8.8:15.5):(high?24:43);
  const count=Math.min(5,Math.max(1,Math.ceil(Math.abs(p[0]-q[0])/spacing)));
  for(let j=0;j<count;j++){
   const u=j/count,v=1-u;
   if(!j){rows.push(p);continue}
   rows.push(p.map((s,k)=>{
    const diff=q[k]-s;
    return s+smooth(u)*diff+u*v*(v*slope(s-a[k],diff)-u*slope(diff,b[k]-q[k]));
   }) as Cut);
  }
 }
 rows.push(cuts[cuts.length-1]);
 return rows;
}
function seam(kind:Garment,d:number){
 if(kind==='modern')return -1.17+.22*Math.sin((d-83)*.007);
 if(kind==='roll')return -2.58+.076*Math.sin((d-104)*.044);
 return -2.65+.00052*(d-95)+.025*Math.sin((d-110)*.036);
}

function cutPoint(kind:Garment,cut:Cut,a:number){
 const [d,rx,rz,ao]=cut;
 const c=Math.cos(a),s=Math.sin(a),centre=seam(kind,d);
 const work=kind==='roll', shirt=kind==='linen', jacket=kind==='modern';
 const arm=!work&&!shirt;
 const ease=arm?smooth((d-(jacket?98:131))/28):0;
 const stack=(work?1:.33)*(.42*Math.cos(3*a+.018*d)+.31*Math.sin(5*a-.008*d));
 let fold=0,shade=ao;
 if(ease>0){
  for(const [phase,at,reach,bias,w,height] of jacket?newPleats:oldPleats){
   if(Math.abs(d-at)>Math.abs(bias)+w*3.4)continue;
   const da=delta(a-phase);
   const u=(d-at-bias*Math.sin(da)+7*(1-Math.cos(da)))/w;
   const strength=height*bell(da,reach)*ease;
   const hollow=bell(u-.89,.57);
   fold+=strength*(bell(u,.91)-.7*hollow-.28*bell(u+1.22,.77));
   shade-=strength*.034*hollow;
  }
  // Longer creases leave the fastening and open toward the elbow.
  const taper=bell(d-211,126)*ease;
  fold+=taper*(1.13*Math.cos(3*a-.005*d)+1.48*Math.sin(5*a+.008*d));
  fold-=2.65*taper*bell(delta(a+2.12+.0021*(d-163)),.135);
  fold+=1.73*taper*bell(delta(a+2.32+.0021*(d-163)),.155);
 }
 if(work){
  // The cuff is turned twice. The unequal angles of the turns distinguish
  // a rolled shirt from a row of parallel bands on a tube.
  const kink=d-156+Math.sin(a+.23)*6+Math.cos(2*a)*4;
  fold-=1.55*bell(kink,4.5)*bell(delta(a+2.13),.75);
  fold+=1.18*Math.sin(3*a-.009*d)+.72*Math.cos(6*a+.014*d);
  fold+=1.43*bell(d-129,18)*Math.sin(2*a+.02*d);
 }
 const cross=delta(a-centre)*rx;
 const top=bell(cross,3.1),lip=bell(cross+3.6,1.9);
 const outer=smooth((ao-.49)/.36);
 const edge=(shirt?.55:work?1.04:jacket?.8:1.12)*outer;
 fold+=edge*(top-.52*lip);
 shade-=.075*lip*outer;
 const placket=kind==='period'?smooth((171-d)/43):shirt?1:0;
 if(placket){
  fold+=placket*outer*(.88*bell(cross-6,9)-.67*bell(cross-14.8,1.7));
  shade-=.12*placket*outer*bell(cross-15,2.5);
 }
 if(jacket){
  // Gathers born at the knit band quickly lose depth down the forearm.
  fold+=1.57*bell(d-113,19)*Math.cos(11*a+.019*d+.77*Math.sin(3*a));
 }
 const rise=work?6*Math.sin(a+.023*d)+3.2*Math.sin(2*a-.005*d)+1.4*Math.cos(3*a+.007*d):
  (arm?2.7:1.9)*Math.sin(a-.41)+1.1*Math.sin(2*a+.01*d)+ease*4.3*Math.cos(2*a-.004*d);
 const fullness=stack+fold;
 const x=(rx+fullness)*c+Math.max(0,d-90)*.015;
 const z=(rz+fullness)*s;
 return {x:x*.001,y:(rise-d)*.001,z:z*.001,shade,centre};
}

/** Indexed smooth panels. Keep one UV seam on the grain with common
 * position and lighting on both sides of the seam. */
export function tailor(q:Quality,kind:Garment){
 const high=q==='high',rows=resample(kind,high);
 const count=high?(kind==='linen'?40:48):(kind==='linen'?24:28);
 const stride=count+1,n=rows.length*stride;
 const pos=new BufferAttribute(new Float32Array(n*3),3);
 const uv=new BufferAttribute(new Float32Array(n*2),2);
 const pattern=new BufferAttribute(new Float32Array(n*4),4);
 const index:number[]=[];
 let along=0;
 for(let i=0;i<rows.length;i++){
  const cut=rows[i];
  if(i){
   const p=rows[i-1];
   along+=Math.hypot(p[0]-cut[0],.5*(p[1]+p[2]-cut[1]-cut[2]));
  }
  for(let j=0;j<=count;j++){
   const k=i*stride+j, v=cutPoint(kind,cut,(j%count)*tau/count);
   pos.setXYZ(k,v.x,v.y,v.z);
   uv.setXY(k,j/count,along*.001);
   pattern.setXYZW(k,kinds[kind],v.shade,v.centre,cut[0]);
   if(j<count&&i+1<rows.length)index.push(k,k+stride,k+1,k+1,k+stride,k+stride+1);
  }
 }
 const g=new BufferGeometry();
 g.setIndex(index);
 g.setAttribute('position',pos);
 g.setAttribute('uv',uv);
 g.setAttribute('tailor',pattern);
 g.computeVertexNormals();
 const normal=g.getAttribute('normal'),a=new Vector3(),b=new Vector3();
 for(let i=0;i<rows.length;i++){
  const k=i*stride;
  a.fromBufferAttribute(normal,k).add(b.fromBufferAttribute(normal,k+count)).normalize();
  normal.setXYZ(k,a.x,a.y,a.z);
  normal.setXYZ(k+count,a.x,a.y,a.z);
 }
 g.computeBoundingSphere();
 return g;
}

// A stud is mounted on a real row of the triangulated panel. Its shank
// penetrates the panel, while the face follows both local slopes. This
// also avoids changes of clearance between low and high tessellations.
export function fastenings(linen:BufferGeometry,period:BufferGeometry){
 const parts:BufferGeometry[]=[];
 const point=new Vector3(),slope=new Vector3(),along=new Vector3(),axis=new Vector3();
 const read=(p:ReturnType<BufferGeometry['getAttribute']>,k:number,v:Vector3)=>v.fromBufferAttribute(p,k);
 for(const [panel,d,r] of [[linen,47,4.6],[period,96,5.15],[period,115,5]] as const){
  const pattern=panel.getAttribute('tailor'),pos=panel.getAttribute('position');
  let row=0,stride=1;
  while(stride<pos.count&&pattern.getW(stride)===pattern.getW(0))stride++;
  while(row<pos.count&&pattern.getW(row)!==d)row+=stride;
  if(row>=pos.count)throw new Error('Missing button row in cuff');
  const a=pattern.getZ(row)+.134;
  const slot=(1+a/tau)*(stride-1),k=row+Math.floor(slot);
  read(pos,k,point);
  read(pos,k+1,slope).sub(point);
  point.addScaledVector(slope,slot-Math.floor(slot));
  read(pos,k+stride,along).sub(read(pos,k-stride,axis));
  axis.crossVectors(along,slope).normalize();
  const section=[[.04,-2.1],[1.85,-1.85],[1.9,.48],[r-.52,.55],[r,.91],[r,1.47],
   [r-.39,1.97],[r-1.08,2.01],[r-1.31,1.53],[r-1.88,1.39],[.035,1.55]];
  const button=new LatheGeometry(section.map(([radius,y])=>new Vector2(radius*.001,y*.001)),14);
  button.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0,1,0),axis));
  button.translate(point.x,point.y,point.z);
  parts.push(button);
 }
 return mergeNormalized(parts);
}
