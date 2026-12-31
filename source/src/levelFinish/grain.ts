import {DataTexture,LinearFilter,LinearMipmapLinearFilter,RepeatWrapping,RGFormat} from 'three';

// One small tile, stored lengthwise. Only integer periods cross the seam.
// R carries the latewood and short pores. G carries the signed slope across
// the same fibres, so minification fades the relief with the colour.
export function planeGrain(){
 const w=128,h=64,bytes=new Uint8Array(w*h*2);
 const {sin,cos,PI,round,max,min}=Math;
 const byte=(x:number)=>round(max(0,min(1,x))*255);
 for(let j=0;j<h;j++){
  const y=2*PI*(j+.5)/h;
  for(let i=0;i<w;i++){
   const x=2*PI*(i+.5)/w;
   const wave=9*y+1.23*sin(2*y+sin(x))+.79*sin(x+y)+.39*sin(2*x+3*y)+.25*sin(5*x+2*y);
   const late=(.5+.5*cos(wave))**4;
   const pores=(.5+.5*cos(2*wave+.8*sin(7*x+y)+2.4*sin(3*y)))**3;
   const split=sin(9*x+2*y)*sin(2*x+8*y);
   const grain=.60+.103*cos(4*y+.8*sin(2*x))+.049*split
     -late*(.30+.1*cos(2*x+5*y))-pores*(.14+.09*sin(5*x-3*y));
   bytes[2*(i+w*j)]=byte(grain);
  }
 }
 for(let i=0;i<w*h;i++){
  const d=bytes[2*((i+w)%(w*h))]-bytes[2*((i+w*h-w)%(w*h))];
  bytes[2*i+1]=byte(.5-.93*d/255)
 }
 const t=new DataTexture(bytes,w,h,RGFormat);
 t.name='Level · planed grain';
 t.wrapS=t.wrapT=RepeatWrapping;t.minFilter=LinearMipmapLinearFilter;t.magFilter=LinearFilter;
 t.generateMipmaps=true;t.needsUpdate=true;
 return t
}
