import {DataTexture,LinearFilter,Matrix4,Mesh,RedFormat,RepeatWrapping,type Group} from 'three';
import type {Quality} from '../contracts';

/** Unroll the small region where pads can reach. Splat the actual deformed
 * skin vertices, not the rigid joint ends. The maximum envelopes the pads
 * without darkening at higher vertex density or where fingers meet. */
export function contactField(cast:Group,q:Quality){
  const w=q==='high'?64:48,h=q==='high'?192:144;
  const data=new Uint8Array(w*h);
  const texture=new DataTexture(data,w,h,RedFormat);
  texture.wrapS=RepeatWrapping;
  texture.magFilter=texture.minFilter=LinearFilter;
  texture.needsUpdate=true;
  const pads:Mesh[]=[];
  cast.traverse(o=>{
    if(o instanceof Mesh&&/^finger_(thumb|index|middle|ring|little)_skin$/.test(o.name))pads.push(o);
  });
  const inverse=new Matrix4(),matrix=new Matrix4();
  const tau=Math.PI*2;
  // The target byte is a maximum, so contact samples may be reordered.
  // Start with the narrowest gaps. A 4 by 4 block can only be omitted
  // if its strongest possible byte cannot raise its current minimum.
  const cols=w/4,minimum=new Uint8Array(cols*h/4);
  // rx < 13 on both grids. Extend by 16 on each side so complete
  // blocks still wrap through the drum seam. Preserve double precision.
  const x2=new Float64Array(w+32),near=new Float64Array(w+32);
  const wrapped=Uint8Array.from({length:w+32},(_,i)=>(i-16+w)%w);
  // Fixed scratch for this cast. No state associated with a frame or seek.
  const capacity=pads.reduce((s,p)=>s+p.geometry.attributes.position.count,0);
  const coords=new Float64Array(capacity*5),next=new Int32Array(capacity);
  const bucket=new Int32Array(16);
  function paint(u:number,v:number,rx:number,ry:number,strength:number){
    // A nonzero byte requires t >= 1/sqrt(strength). Enlarge that
    // support slightly at floating-point ties, then round out to blocks.
    const factor=Math.sqrt(1-.9999/Math.sqrt(strength));
    const first=(Math.ceil(u-rx*factor)>>2)<<2,last=(Math.floor(u+rx*factor)>>2)<<2;
    const top=Math.max(0,Math.ceil(v-ry*factor)>>2),bottom=Math.min(h/4-1,Math.floor(v+ry*factor)>>2);
    for(let k=first;k<=last;k+=4){
      const p=((k-u)/rx)**2,q=((k+1-u)/rx)**2,r=((k+2-u)/rx)**2,s=((k+3-u)/rx)**2;
      const i=k+16;
      x2[i]=p;x2[i+1]=q;x2[i+2]=r;x2[i+3]=s;
      near[i]=Math.min(p,q,r,s);
    }
    for(let ty=top;ty<=bottom;ty++){
      const y=ty*4;
      const a=1-((y-v)/ry)**2,b=1-((y+1-v)/ry)**2;
      const c=1-((y+2-v)/ry)**2,d=1-((y+3-v)/ry)**2;
      const cap=Math.max(a,b,c,d);
      if(cap<=0 || strength*cap*cap < 1)continue;
      for(let x=first;x<=last;x+=4){
        const high=cap-near[x+16];
        if(high<=0)continue;
        const col=wrapped[x+16],block=ty*cols+(col>>2);
        if(((strength*high*high)|0)<=minimum[block])continue;
        const l=x2[x+16],m=x2[x+17],n=x2[x+18],o=x2[x+19];
        // For t <= 0 the signed square cannot increase an unsigned byte.
        // For t > 0 keep the exact order strength*t*t, then truncate.
        let least=255;
        for(let i=0;i<4;i++){
          const base=i===0?a:i===1?b:i===2?c:d,key=(y+i)*w+col;
          const p=base-l,q=base-m,r=base-n,s=base-o;
          const A=Math.max(data[key],(strength*p*Math.abs(p))|0),B=Math.max(data[key+1],(strength*q*Math.abs(q))|0);
          const C=Math.max(data[key+2],(strength*r*Math.abs(r))|0),D=Math.max(data[key+3],(strength*s*Math.abs(s))|0);
          data[key]=A;data[key+1]=B;data[key+2]=C;data[key+3]=D;
          least=Math.min(least,A,B,C,D);
        }
        minimum[block]=least;
      }
    }
  }
  function sample(baton:Group){
    data.fill(0);minimum.fill(0);bucket.fill(-1);let count=0;
    baton.updateWorldMatrix(true,false);
    inverse.copy(baton.matrixWorld).invert();
    for(const mesh of pads){
      let shown=true;
      for(let o:typeof mesh.parent=mesh;o&&o!==cast;o=o.parent)if(!o.visible){shown=false;break}
      if(!shown)continue;
      mesh.updateWorldMatrix(true,false);
      matrix.multiplyMatrices(inverse,mesh.matrixWorld);
      const e=matrix.elements,p=mesh.geometry.getAttribute('position');
      for(let i=0;i<p.count;i++){
        const a=p.getX(i),b=p.getY(i),c=p.getZ(i);
        const x=e[0]*a+e[4]*b+e[8]*c+e[12],z=e[2]*a+e[6]*b+e[10]*c+e[14];
        const d2=x*x+z*z;
        if(d2>.036*.036||d2<1e-10)continue;
        const y=e[1]*a+e[5]*b+e[9]*c+e[13];
        const radius=y<.21?.0184:y<.405?.0181:.0165;
        const gap=Math.max(0,Math.sqrt(d2)-radius);
        if(gap>=.017)continue;
        const strength=255*(1-gap/.017)**2;
        if(strength<1)continue;
        const spread=.0135+gap*.42;
        const u=(Math.atan2(x,z)/tau+.5)*w-.5,v=(y-.125)/.384*h-.5;
        const rx=spread*w/(tau*radius),ry=spread*h/.384;
        // A replaced mesh can have a larger grid than the initial cast.
        if(count>=capacity){paint(u,v,rx,ry,strength);continue}
        const bin=(gap*bucket.length/.017)|0,k=count*5;
        coords[k]=u;coords[k+1]=v;coords[k+2]=rx;coords[k+3]=ry;coords[k+4]=strength;
        next[count]=bucket[bin];bucket[bin]=count++;
      }
    }
    for(let b=0;b<bucket.length;b++)for(let i=bucket[b];i>=0;i=next[i]){
      const k=i*5;paint(coords[k],coords[k+1],coords[k+2],coords[k+3],coords[k+4]);
    }
    texture.needsUpdate=true;
  }
  return {texture,sample};
}
