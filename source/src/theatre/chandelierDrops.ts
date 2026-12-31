import {Matrix4} from 'three';
import type {Quality} from '../contracts';

type Hoop={r:number;y:number;tube:number};
type Ring={r:number;count:number;sy:number;mount:number;stagger?:number};
const degree=Math.PI/180;
const large:Ring[]=[
 {r:.32,count:18,sy:1.45,mount:-1,stagger:.26},
 {r:.68,count:28,sy:1.35,mount:0},
 {r:1.25,count:36,sy:1.25,mount:-1,stagger:.84},
 {r:1.86,count:48,sy:1.42,mount:1},
 {r:1.62,count:32,sy:1.15,mount:-1,stagger:1.56},
 {r:1.44,count:36,sy:1.20,mount:2},
 {r:.96,count:28,sy:1.10,mount:3},
 {r:.56,count:18,sy:.98,mount:4},
];
const small:Ring[]=[
 {r:.36,count:12,sy:1.45,mount:-1,stagger:.30},
 {r:.68,count:16,sy:1.35,mount:0},
 {r:1.28,count:18,sy:1.25,mount:-1,stagger:.88},
 {r:1.84,count:28,sy:1.40,mount:1},
 {r:1.42,count:20,sy:1.15,mount:2},
 {r:.95,count:16,sy:1.05,mount:3},
];

// A vertical ray through the major polygon and the polygonal cross section
// of the actual torus, turned a quarter turn around X. A smooth radius
// misses the lower edge by millimetres at the centre of a long chord.
function underside(x:number,z:number,rim:Hoop,segments:number,sides:number){
 const theta=Math.atan2(z,x),step=Math.PI*2/segments;
 const middle=(Math.floor(theta/step)+.5)*step;
 const radial=Math.hypot(x,z)*Math.cos(theta-middle)/Math.cos(step*.5);
 const u=(radial-rim.r)/rim.tube;
 let low=Infinity;
 for(let k=0;k<sides;k++){
  const a=2*Math.PI*k/sides,b=2*Math.PI*(k+1)/sides;
  const den=Math.cos(b)-Math.cos(a);
  if(Math.abs(den)<1e-8)continue;
  const f=(u-Math.cos(a))/den;
  if(f>=0&&f<=1)low=Math.min(low,Math.sin(a)*(1-f)+Math.sin(b)*f)
 }
 if(!Number.isFinite(low))throw Error('Missing rim beneath a chandelier hanger');
 return rim.y+rim.tube*low
}

const step=6.875;
const bay=(i:number)=>Math.floor(i/6)*45+1;
// Keep the original order used by fracture, the brass hardware and the
// glass contact table. If the poses change, recalculate the glass contact table.
export function hangingDrops(q:Quality,tiers:readonly Hoop[],segments:number,sides:number){
 const high=q==='high';
 const prisms=[new Matrix4()]; // the finial is socketed into the stem
 const add=(x:number,y:number,z:number,sx:number,sy:number)=>{
  prisms.push(new Matrix4().makeScale(sx,sy,sx).setPosition(x,y,z))
 };
 for(const ring of high?large:small){
  for(let i=0;i<ring.count;i++){
   let a=(i/ring.count)*Math.PI*2;
   // Six large drops alternate with six smaller festoon beads per bay.
   // The phase keeps their centres on the same side of both break lines.
   if(high&&ring.mount===1)a=(bay(i)+(i%6===0?0:22.5+(i%6-3)*step))*degree;
   if(high&&ring.r===1.62&&i%8===0)a=(i*11.25+3)*degree; // clear the diagonal ribs
   const x=Math.sin(a)*ring.r,z=Math.cos(a)*ring.r;
   if(ring.stagger!==undefined){
    const dip=(i%2)*.06+(i%3===0?.04:0);
    add(x,ring.stagger-dip,z,.76,ring.sy)
   }else{
    const top=underside(x,z,tiers[ring.mount],segments,sides)-.0003;
    // Leave the shoulder clear of the waist, retaining its release group.
    const sy=ring.mount===2?Math.min(ring.sy,(top-1.5004)/.22):ring.sy;
    add(x,top-.22*sy,z,.76,sy)
   }
  }
 }
 const spans=high?8:4,beads=high?7:4;
 for(let s=0;s<spans;s++)for(let b=1;b<beads;b++){
  const t=b/beads;
  const a=high?(bay(s*6)+22.5+(b-3.5)*step)*degree:(s+t)*Math.PI*.5;
  const y=1.24-Math.sin(t*Math.PI)*.24-(high?.145:.075);
  add(Math.sin(a)*1.88,y,Math.cos(a)*1.88,.55,.72)
 }
 return prisms
}
