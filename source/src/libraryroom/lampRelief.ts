import { BufferAttribute, BufferGeometry } from 'three';
import type { Quality } from '../contracts';
import { LAMP_X, LAMP_Z, LAMP_BASE_Y } from './layout';
import { chased, heights } from './lampLeaf';

// A turned bronze foot and one chased reservoir, not eight intersecting appliqués.
// The original study supplied the repeated leaves and sixteen flutes. The fitting
// at the burner and the table footprint belong to the room. Dimensions in mm.
type Section = readonly [radius: number, rise: number, polish: number, flute?: number];
const foot: Section[] = [
  [69,3.7,.22], [75,3.7,.23], [84,3.7,.28], [89,3.9,.34],
  [91.3,4.6,.46], [92,6,.86], [92,16,.86], [91.1,18.7,1.07],
  [89.3,19.1,.52], [88.8,19.8,.54], [84.2,22.5,.89], [78.7,27.6,.84],
  [76,35.2,.85], [75.2,38.5,1.08], [72.2,39.5,.45], [72,41,.72],
  [54,49.5,.79], [51.6,55.5,.94], [47,60.1,.56], [46.5,62.2,1.14],
];
const stem: Section[] = [
  [41.8,66.9,.69,.10], [34.5,74.6,.91,.58], [27.2,86.4,.93,.63],
  [22.5,101,.89,.55], [20.8,118.5,.85,.47], [21.7,132.5,.9,.48],
  [25.2,143,.96,.54], [32.5,150.6,.76,.18],
];
const bead: Section[] = [
  [31.8,152,.5], [36.3,154,.86], [37.7,155.8,1.12],
  [37.1,159,.86], [34.5,161,.36], [35.6,163,.88],
];
const neck: Section[] = [
  [73,254,.7], [68,262,.71], [60,269,.77], [51.5,273,.83], [31,275,.49],
  [27,276,.53], [27.5,278,1.1], [26,280,.75], [26,296,.66],
];
const tau = Math.PI*2;
const sin = Math.sin, cos = Math.cos, hypot = Math.hypot;
const clamp = (n:number) => Math.min(1,Math.max(0,n));

// The desk blotter starts at the lamp's x and extends from z=-.86.
// One small bearing falls on the 3 mm cloth, the other two on walnut.
function bearingHeight(turn:number) {
  const overCloth = Math.abs(turn-1/8);
  const wood = Math.min(Math.abs(turn-1/2), Math.abs(turn-3/4));
  const distance = Math.min(overCloth,wood);
  const base = overCloth<wood ? 3 : 0;
  return base+(3.7-base)*clamp((distance-1/24)*32);
}

type Ring = {start:number; count:number};
export function lampRelief(quality:Quality):BufferGeometry {
  const fine = quality==='high', relief=atob(chased);
  const rings:Ring[]=[];
  let size=0;
  function add(n:number, rows:number) {
    for(let j=0;j<rows;j++){rings.push({start:size,count:n});size+=n}
  }
  add(fine?40:24,foot.length);
  add(fine?64:32,stem.length);
  add(fine?40:24,bead.length);
  add(fine?128:64,heights.length);
  add(fine?48:24,neck.length);

  const points = new Float32Array((size+2)*3);
  const normals = new Float32Array(points.length);
  const colors = new Float32Array(points.length);
  const indices = new Uint16Array(size*6);
  const radii = new Float32Array(size), levels = new Float32Array(size);
  const leafStart=foot.length+stem.length+bead.length;
  const turning=[...foot,...stem,...bead];
  for(let i=0;i<rings.length;i++){
    const {start,count}=rings[i], row=i-leafStart;
    for(let j=0;j<count;j++){
      const k=start+j,t=j/count,angle=t*tau;
      let r:number,h:number,intensity:number;
      if(row>=0 && row<heights.length){
        // Eight crests, cut to face the library's close shot. On low, prefilter
        // each pair of samples to avoid a broken line across the tips.
        const step=fine?1:2,column=(j*step+10)%16;
        const v=4*(row*16+column);
        const sample=(n:number)=>fine ? relief.charCodeAt(v+n) :
          (.5*relief.charCodeAt(v+n)+.25*(relief.charCodeAt(v+n+(column===0?60:-4))+
            relief.charCodeAt(v+n+(column===15?-60:4))));
        const ink=sample(1);
        r=sample(0)/3;h=heights[row];
        normals[3*k+1]=(sample(2)-127)/127;
        normals[3*k+2]=(sample(3)-127)/127;
        intensity=.5+1.16*clamp((ink-37)/81);
      }else{
        const [radius,y,tone,flute]=i<leafStart ? turning[i] : neck[row-heights.length];
        const ridge=flute ? cos(16*angle) : 0;
        r=radius+(flute??0)*ridge;
        h=i===1||i===2 ? bearingHeight(t) : y;
        intensity=tone*(1+ridge*(flute??0)*.49);
      }
      radii[k]=r;levels[k]=h;
      points[3*k]=LAMP_X+sin(angle)*r*.001;
      points[3*k+1]=LAMP_BASE_Y+h*.001;
      points[3*k+2]=LAMP_Z+cos(angle)*r*.001;
      // Warmer waxed highlights, darker protected metal in the hollows.
      const wear=clamp((intensity-.45)*1.21);
      colors[3*k]=intensity*(.58+.115*wear);
      colors[3*k+1]=intensity*(.30+.173*wear);
      colors[3*k+2]=intensity*(.089+.086*wear);
    }
  }
  // Interpolate the adjacent profiles at this azimuth, including transitions
  // between the fine leaf rows and the coarser turned collars.
  function sampleAt(ring:Ring,t:number,field:Float32Array){
    const s=t*ring.count,j=Math.floor(s),a=ring.start+j;
    return field[a]+(field[ring.start+(j+1)%ring.count]-field[a])*(s-j);
  }
  let cursor=0;
  for(let i=0;i<rings.length;i++){
    const ring=rings[i],{start,count}=ring;
    const below=rings[i-1],above=rings[i+1];
    for(let j=0;j<count;j++){
      const t=j/count,k=start+j;
      const left=start+(j+count-1)%count,right=start+(j+1)%count;
      const dr0=below?radii[k]-sampleAt(below,t,radii):1;
      const dy0=below?levels[k]-sampleAt(below,t,levels):0;
      const dr1=above?sampleAt(above,t,radii)-radii[k]:0;
      const dy1=above?sampleAt(above,t,levels)-levels[k]:1;
      const a=hypot(dr0,dy0),b=hypot(dr1,dy1);
      const tr=dr0/a+dr1/b,ty=dy0/a+dy1/b;
      let radial=ty,up=-tr;
      let tangent=(tr*(levels[right]-levels[left])-ty*(radii[right]-radii[left]))/
        (2*radii[k]*sin(tau/count));
      if(i>=leafStart && i<leafStart+heights.length){
        const vertical=normals[3*k+1],across=normals[3*k+2];
        const mix=hypot(radial,up,tangent)*1.6;
        up+=vertical*mix; tangent+=across*mix;
        radial+=Math.sqrt(Math.max(0,1-vertical*vertical-across*across))*mix;
      }
      const length=hypot(radial,up,tangent);
      const si=sin(t*tau),co=cos(t*tau);
      normals[3*k]=(radial*si+tangent*co)/length;
      normals[3*k+1]=up/length;
      normals[3*k+2]=(radial*co-tangent*si)/length;
    }
    // Zip the two rings, always advancing to the smaller azimuth. No
    // duplicated seam, T-junction, hidden leaf bases or independent shells.
    if(above){
      let j=0,l=0;
      while(j<count||l<above.count){
        const lo=start+j%count,hi=above.start+l%above.count;
        indices[cursor++]=lo;
        if((j+1)*above.count<=(l+1)*count){
          indices[cursor++]=start+(++j)%count;
          indices[cursor++]=hi;
        }else{
          indices[cursor++]=above.start+(++l)%above.count;
          indices[cursor++]=hi;
        }
      }
    }
  }
  for(const top of [0,1]){
    const pole=size+top,{start,count}=rings[top?rings.length-1:0];
    points[3*pole]=LAMP_X;points[3*pole+1]=LAMP_BASE_Y+(top?.296:.0037);points[3*pole+2]=LAMP_Z;
    normals[3*pole+1]=top?1:-1;
    colors.set(colors.subarray(start*3,start*3+3),pole*3);
    for(let j=0;j<count;j++){
      indices[cursor++]=pole;
      indices[cursor++]=start+(j+1-top)%count;
      indices[cursor++]=start+(j+top)%count;
    }
  }
  const g=new BufferGeometry();
  g.setAttribute('position',new BufferAttribute(points,3));
  g.setAttribute('normal',new BufferAttribute(normals,3));
  g.setAttribute('color',new BufferAttribute(colors,3));
  g.setIndex(new BufferAttribute(indices,1));
  return g;
}
