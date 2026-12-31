import {DataTexture,LinearFilter,LinearMipmapLinearFilter,RedFormat,UnsignedByteType,
  type BufferGeometry} from 'three';

// Both occluders are rigid in their own XZ frame. Bake only on installation
// or when a new level stock appears. Sample under the tool, including the
// hidden sole and bevels. A thin shaving contributes only where it actually is.
export const castX=-.34, castZ=.16;

// Run both axes through the same filter. Treat the edges as zero-padded,
// leaving the long interior loop free of per-pixel bounds checks.
function sweep(src:Uint8Array,dst:Uint8Array,lines:number,size:number,step:number,stride:number,r:number){
  const half=r*step,inv=1/(2*r+1);
  dst.fill(0);
  for(let k=0;k<lines;k++){
    const row=k*stride;
    const end=row+(size-r)*step;
    let sum=0;
    for(let i=row;i<row+half;i+=step)sum+=src[i];
    for(let i=row;i<row+half;i+=step){
      sum+=src[i+half];
      dst[i]=sum*inv+.5;
    }
    for(let i=row+half;i<end;i+=step){
      sum+=src[i+half];
      if(sum===0)continue; // Nothing entering or leaving this empty window.
      dst[i]=sum*inv+.5;
      sum-=src[i-half];
    }
    for(let i=end;i<end+half;i+=step){
      dst[i]=sum*inv+.5;
      sum-=src[i-half];
    }
  }
}

function blur(data:Uint8Array, scratch:Uint8Array, width:number, height:number, radius:number){
  for(let pass=0;pass<2;pass++){
    sweep(data,scratch,height,width,1,width,radius);
    sweep(scratch,data,width,height,width,1,radius);
  }
}

function raster(pixels:Uint8Array,width:number,height:number,soft:boolean,
                x:number,z:number,bx:number,bz:number,cx:number,cz:number,
                ah:number,bh:number,ch:number){
  // Both G28R and the level stock are solid. View from the worktop:
  // the first face along each projection ray has the smallest gap and
  // therefore the greatest weight. Back faces cannot increase that weight.
  const det=bx*cz-cx*bz;
  if(det<1e-8)return;
  const x0=Math.max(0,Math.ceil(x+Math.min(0,bx,cx))),x1=Math.min(width-1,Math.floor(x+Math.max(0,bx,cx)));
  const z0=Math.max(0,Math.ceil(z+Math.min(0,bz,cz))),z1=Math.min(height-1,Math.floor(z+Math.max(0,bz,cz)));
  for(let j=z0;j<=z1;j++)for(let k=x0;k<=x1;k++){
    const m=((k-x)*cz-(j-z)*cx)/det,n=((j-z)*bx-(k-x)*bz)/det;
    if(m<0||n<0||m+n>1)continue;
    const gap=ah+m*(bh-ah)+n*(ch-ah);
    const load=soft?255/(1+12*gap):255/(1+gap*gap*148000);
    const at=j*width+k;
    if(load>pixels[at])pixels[at]=load+.5;
  }
}

function project(g:BufferGeometry, floor:number, width:number, height:number, pitch:number,
                 pixels:Uint8Array,shadow:Uint8Array){
  const pos=g.attributes.position, index=g.index;
  const scale=1/pitch;
  const u=width*.5-.5,v=height*.5-.5;
  pixels.fill(0);shadow.fill(0);
  for(let i=0,end=index?.count??pos.count;i<end;i+=3){
    const a=index?index.getX(i):i,b=index?index.getX(i+1):i+1,c=index?index.getX(i+2):i+2;
    const ah=Math.max(0,pos.getY(a)-floor),bh=Math.max(0,pos.getY(b)-floor),ch=Math.max(0,pos.getY(c)-floor);
    // Read each triangle only once for both the close and oblique passes.
    const ax=pos.getX(a),az=pos.getZ(a),bx=pos.getX(b),bz=pos.getZ(b),cx=pos.getX(c),cz=pos.getZ(c);
    if(Math.min(ah,bh,ch)<=.05){
      const x=ax*scale+u,z=az*scale+v;
      raster(pixels,width,height,false,x,z,bx*scale+u-x,bz*scale+v-z,cx*scale+u-x,cz*scale+v-z,ah,bh,ch);
    }
    const x=(ax+castX*ah)*scale+u,z=(az+castZ*ah)*scale+v;
    raster(shadow,width,height,true,x,z,
      (bx+castX*bh)*scale+u-x,(bz+castZ*bh)*scale+v-z,
      (cx+castX*ch)*scale+u-x,(cz+castZ*ch)*scale+v-z,ah,bh,ch);
  }
}

export function footprint(name:string,width:number,height:number,pitch:number){
  const data=new Uint8Array(width*height);
  const texture=new DataTexture(data,width,height,RedFormat,UnsignedByteType);
  texture.name=name;
  texture.magFilter=LinearFilter;
  texture.minFilter=LinearMipmapLinearFilter;
  texture.generateMipmaps=true;
  texture.needsUpdate=true;
  // Scratch belongs to the baker only. The tool baker dies at installation.
  const shadow=new Uint8Array(data.length),temp=new Uint8Array(data.length);
  function bake(g:BufferGeometry, floor:number){
    project(g,floor,width,height,pitch,data,shadow);
    blur(data,temp,width,height,Math.ceil(.003/pitch));
    blur(shadow,temp,width,height,Math.round(.007/pitch));
    for(let i=0;i<data.length;i++){
      const a=data[i],b=shadow[i];
      if((a|b)!==0)data[i]=.61*a+.28*b+.5;
    }
    texture.needsUpdate=true;
  }
  return {texture,bake};
}
