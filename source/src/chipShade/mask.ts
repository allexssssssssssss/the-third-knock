import type {BufferGeometry} from 'three';
import type {Quality} from '../contracts';
import {LANDED_SLABS,OPENING_CUTS,SLAB_TOP_Y} from '../foyerChips';

// Common interior space. Row zero faces -Z, as in an unflipped DataTexture.
export const left=-8,near=-2.3,span=10.8,depth=4.6;

// Rasterize projected triangles at texel centres. The nearest low surface
// wins, independent of winding, submission order and overlapping pieces.
export function footprint(g:BufferGeometry,w:number,h:number){
 const out=new Uint8Array(w*h),p=g.attributes.position.array,id=g.index?.array;
 const sx=w/span,sz=h/depth;
 for(let i=0,n=id?id.length:p.length/3;i<n;i+=3){
  const a=3*(id?id[i]:i),b=3*(id?id[i+1]:i+1),c=3*(id?id[i+2]:i+2);
  const y=p[a+1]-SLAB_TOP_Y,by=p[b+1]-SLAB_TOP_Y,cy=p[c+1]-SLAB_TOP_Y;
  const low=Math.min(y,by,cy);
  if(low<-.0001||low>=.065)continue;
  const x=(p[a]-left)*sx-.5,z=(p[a+2]-near)*sz-.5;
  const u=(p[b]-p[a])*sx,v=(p[b+2]-p[a+2])*sz;
  const r=(p[c]-p[a])*sx,s=(p[c+2]-p[a+2])*sz;
  const det=u*s-r*v;
  if(Math.abs(det)<1e-8)continue;
  const x0=Math.max(0,Math.ceil(x+Math.min(0,u,r))),x1=Math.min(w-1,Math.floor(x+Math.max(0,u,r)));
  const z0=Math.max(0,Math.ceil(z+Math.min(0,v,s))),z1=Math.min(h-1,Math.floor(z+Math.max(0,v,s)));
  const inv=1/det;
  for(let j=z0;j<=z1;j++){
   const dz=j-z;
   for(let k=x0;k<=x1;k++){
    const dx=k-x,t=(dx*s-dz*r)*inv,l=(dz*u-dx*v)*inv;
    if(t< -1e-7||l< -1e-7||t+l>1.0000001)continue;
    const d=y+t*(by-y)+l*(cy-y);
    if(d>=.065)continue;
    const f=1-Math.max(0,d)/.065;
    const index=j*w+k;
    out[index]=Math.max(out[index],Math.round(255*f*f))
   }
  }
 }
 return out
}

// Separable symmetric filter. Keep nearly the same spread in metres
// at both resolutions. The atlas margin exceeds the filter radius.
function blur(a:Uint8Array,b:Uint8Array,w:number,h:number,step:number,high:boolean){
 for(let j=3;j<h-3;j++){
  const end=(j+1)*w-3;
  for(let i=j*w+3;i<end;i++){
   const first=a[i-step]+a[i+step],second=a[i-2*step]+a[i+2*step];
   b[i]=high?(10*a[i]+8*first+4*second+a[i-3*step]+a[i+3*step]+18)/36
            :(6*a[i]+4*first+second+8)/16
  }
 }
}

// Clip by actual broken edge samples, once per column, including bay gaps.
function clip(data:Uint8Array,w:number,h:number){
 let start=0;
 for(const bay of LANDED_SLABS){
  for(let n=8*bay.index;n<8*bay.index+8;n++){
   const a=OPENING_CUTS[n],b=OPENING_CUTS[n+1];
   const lo=a.x*.912+bay.ox,hi=b.x*.912+bay.ox;
   const end=Math.ceil((hi-left)*w/span-.5);
   for(;start<end;start++){
    const t=(left+(start+.5)*span/w-lo)/(hi-lo);
    const bottom=t<0?h:Math.ceil((((1-t)*a.l+t*b.l)*.81+bay.oz-near)*h/depth-.5);
    const top=Math.ceil((((1-t)*a.r+t*b.r)*.81+bay.oz-near)*h/depth-.5);
    for(let i=0;i<bottom;i++)data[i*w+start]=0;
    for(let i=top;i<h;i++)data[i*w+start]=0
   }
  }
 }
 for(let j=0;j<h;j++)data.fill(0,j*w+start,(j+1)*w)
}

export function bake(g:BufferGeometry,q:Quality){
 const high=q==='high',width=high?624:432,height=high?264:184;
 const data=footprint(g,width,height),tmp=new Uint8Array(data.length);
 blur(data,tmp,width,height,1,high);
 blur(tmp,data,width,height,width,high);
 clip(data,width,height);
 return {width,height,data}
}
