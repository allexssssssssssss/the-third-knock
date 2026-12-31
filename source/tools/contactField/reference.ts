// Exact C46 contactField kernel retained only for CPU and byte comparisons.
import {DataTexture,LinearFilter,Matrix4,Mesh,RedFormat,RepeatWrapping,type Group} from 'three';
import type {Quality} from '../../src/contracts';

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
  function sample(baton:Group){
    data.fill(0);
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
        const spread=.0135+gap*.42;
        const u=(Math.atan2(x,z)/tau+.5)*w-.5,v=(y-.125)/.384*h-.5;
        const rx=spread*w/(tau*radius),ry=spread*h/.384;
        const top=Math.max(0,Math.ceil(v-ry)),bottom=Math.min(h-1,Math.floor(v+ry));
        const first=Math.ceil(u-rx),last=Math.floor(u+rx);
        for(let j=top;j<=bottom;j++){
          const base=1-((j-v)/ry)**2;
          for(let k=first;k<=last;k++){
            const t=base-((k-u)/rx)**2;
            if(t<=0)continue;
            const key=j*w+(k+w)%w,value=strength*t*t;
            if(value>data[key])data[key]=value;
          }
        }
      }
    }
    texture.needsUpdate=true;
  }
  return {texture,sample};
}
