import {DataTexture,LinearFilter,LinearMipmapLinearFilter,RepeatWrapping} from 'three';
import type {Quality} from '../contracts';
import {seeded} from '../director/math';

// A small seamless relief tile, in linear data. R is oxidation/mineral wash,
// G shallow planishing, B pores and A fine scores. No pre-painted lighting.
export function makeGrain(q:Quality){
 const n=q==='high'?256:128,mask=n-1,k=n/256,random=seeded(453122),data=new Uint8Array(4*n*n);
 const byte=(p:number)=>Math.max(0,Math.min(255,Math.round(p)));
 const curve=(x:number)=>x*x*(3-2*x);
 for(let j=0;j<data.length;j+=4)data[j]=128;
 for(let cells=4,amp=129;cells<=128;cells*=2,amp*=.66){
  const field=Float32Array.from({length:cells*cells},()=>random()-.5);
  for(let y=0;y<n;y++){
   const v=y*cells/n,b=Math.floor(v),t=curve(v-b),lo=b*cells,hi=((b+1)%cells)*cells;
   for(let x=0;x<n;x++){
    const u=x*cells/n,a=Math.floor(u),c=(a+1)%cells,s=curve(u-a);
    const v0=field[lo+a]+(field[lo+c]-field[lo+a])*s;
    const v1=field[hi+a]+(field[hi+c]-field[hi+a])*s;
    const i=4*(y*n+x);
    data[i]=byte(data[i]+amp*(v0+(v1-v0)*t))
   }
  }
 }
 function impression(channel:number,x:number,y:number,rx:number,ry:number,strength:number){
  const l=Math.floor(x-rx),r=Math.ceil(x+rx),b=Math.floor(y-ry),t=Math.ceil(y+ry);
  for(let j=b;j<=t;j++)for(let i=l;i<=r;i++){
   const u=(i-x)/rx,v=(j-y)/ry,h=1.-u*u-v*v;
   if(h<=0)continue;
   const at=4*((j&mask)*n+(i&mask))+channel;
   data[at]=Math.max(data[at],byte(strength*h*h))
  }
 }
 for(let i=0;i<736;i++){
  const r=(3.9+random()*11)*k;
  impression(1,random()*n,random()*n,r,r*(.58+.6*random()),47+random()*192)
 }
 // A few uneven pockets in each grain cluster. Thin pores lose contrast
 // instead of turning into high-contrast dots on the small map.
 for(let i=0;i<302;i++){
  const x=random()*n,y=random()*n;
  for(let p=0;p<6;p++){
   const r=.64+k*(p?.21+random()*.97:.97+random()*2.23);
   impression(2,x+k*(random()-.5)*16,y+k*(random()-.5)*11,r,r*(.51+random()*.62),55+random()*181)
  }
 }
 for(let i=0;i<195;i++){
  const x=random()*n,y=random()*n,l=5+random()**2*84,a=(random()-.5)*(i<160?.19:1.04);
  const w=.41+.55*random(),depth=59+random()*188,bow=(random()-.5)*1.46;
  for(let j=0;j<l;j++){
   const t=j/l,bend=4*t*(1-t),u=x+(a*j+bow*bend)*k;
   impression(3,u,y+j*k,.41+k*w,.82,depth*bend)
  }
 }
 const tex=new DataTexture(data,n,n);
 tex.name='jamb_relief';tex.wrapS=tex.wrapT=RepeatWrapping;
 tex.magFilter=LinearFilter;tex.minFilter=LinearMipmapLinearFilter;
 tex.generateMipmaps=true;tex.needsUpdate=true;
 return tex
}
