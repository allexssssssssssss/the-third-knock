import {DataTexture,RepeatWrapping,LinearFilter,LinearMipmapLinearFilter,SRGBColorSpace} from 'three';

type Pixel=[number,number,number,number?];
const wave=(x:number)=>Math.sin(2*Math.PI*x);
const distance=(x:number)=>Math.abs(x-Math.round(x));
const sat=(x:number)=>Math.max(0,Math.min(1,x));
const gauss=(x:number)=>Math.exp(-x*x);
const dye=(rgb:number[],s:number):Pixel=>[rgb[0]*s,rgb[1]*s,rgb[2]*s];

// Same texels in Node and WebGL. All maps tile, including the fine threads.
function weave(name:string,size:number,paint:(u:number,v:number,n:number)=>Pixel){
  const data=new Uint8Array(size*size*4);
  let seed=1873;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const p=paint((x+.5)/size,(y+.5)/size,seed/4294967296-.5),i=(y*size+x)*4;
    for(let k=0;k<4;k++)data[i+k]=Math.round(sat((p[k]??255)/255)*255);
  }
  const tex=new DataTexture(data,size,size);
  tex.name='stalls_'+name;tex.colorSpace=SRGBColorSpace;
  tex.wrapS=tex.wrapT=RepeatWrapping;
  tex.generateMipmaps=true;tex.magFilter=LinearFilter;tex.minFilter=LinearMipmapLinearFilter;
  tex.anisotropy=4;tex.needsUpdate=true;
  return tex;
}
/** The fixed Debret parterre uses only these three maps. Keep the full
 * set below for the independent chair-plan model. */
export function benchTextiles(high:boolean){
  const size=high?512:256;
  const wood=weave('quarter_sawn',256,(u,v,n)=>{
    const heart=u*9+.19*wave(v+u)+.11*wave(2*v-3*u);
    const pore=distance(heart+.055*wave(21*u+v));
    return dye([231,211,187],.98+.06*wave(heart*2)+.09*n-.16*gauss(pore*10)+.04*wave(u*65+heart));
  });
  const velvet=weave('buttoned_damask',size,(u,v,n)=>{
    const x=(u-.5)*3.5,y=(v-.50)*3.1;
    const a=distance(x+y),b=distance(x-y),r=Math.hypot(a,b);
    const seam=Math.min(a,b);
    const nap=.06*wave(97*u)*wave(89*v)+n*.095;
    const fold=.11*wave(3*(x+y))*wave(2*(x-y))*gauss(r*4);
    const light=.98+nap+fold-.28*gauss(seam*18)-.48*gauss(r*6)+.13*wave(x-y)*wave(x+y);
    if(r<.068)return dye([229,111,69],.65+.23*wave((x+y)*5));
    return dye([202,30,60],light);
  });
  const shade=weave('footprints',128,(u,v)=>{
    const x=Math.abs(2*u-1),z=Math.abs(2*v-1);
    const broad=.83*gauss(1.42*x)*gauss(1.4*z);
    const foot=.82*gauss((x-.52)*9)*gauss((z-.49)*9);
    return [20,9,5,245*sat(broad+foot)*sat(8*(1-Math.max(x,z)))];
  });
  return {wood,velvet,shade};
}
export function textiles(high:boolean){
  const {wood,velvet,shade}=benchTextiles(high),size=high?512:256;
  const cane=weave('octagonal_cane',size,(u,v,n)=>{
    const x=16*u,y=16*v;
    const dx=distance(x),dy=distance(y),p=distance(x+y),q=distance(x-y);
    const straight=Math.min(dx,dy),oblique=Math.min(p,q);
    const under=oblique<.108&&straight<.145&&wave(x/2+.15)*wave(y/2+.15)<0;
    const strand=straight<.145&&!under?straight/.145:oblique/.108;
    const shine=.83+.23*gauss(strand*1.5)+n*.08-(oblique<.13?.08:0);
    return [255*shine,217*shine,142*shine,strand>1?0:255];
  });
  function wool(u:number,v:number,n:number){
    const a=Math.min(u,1-u),y=distance(7*v);
    const wear=gauss((a-.39)*5)*(.16+.045*wave(2*v+u+wave(v*3)*.27)+.029*wave(8*v-2*u+wave(2*u)));
    const faded=.86+.16*n+.04*wave(v*139)+.04*wave(u*117)+wear;
    const k=Math.abs(a-.072);
    const vine=Math.abs(y+k*13-.34)<.065||k<.008&&y<.09;
    const thread=a<.012||Math.abs(a-.137)<.006||Math.abs(k-.042)<.006;
    if(thread||k<.034&&vine)return dye([175,130,74],faded-.16*wear);
    if(k<.042)return dye([104,44,39],faded);
    // Repeating eight-petal palmettes, worn through along the tread.
    const x=distance(u*6),z=distance(v*5),r=Math.hypot(x,z);
    const lobes=Math.cos(Math.atan2(z,x)*8);
    const petal=gauss((r-.23-.092*lobes)*23)+gauss(r*12);
    const gleam=petal*.27*(1-wear*3);
    return dye([32+wear*47+gleam*45,61+wear*24,70+wear*20],faded+gleam);
  }
  const carpet=weave('aubusson_runner',size,wool);
  const ash=weave('cindered_runner',256,(u,v,n)=>{
    const [r,g,b]=wool(u,v,n);
    const burn=.7*wave(u*2+wave(3*v)*.18)+.6*wave(4*v+u*2)+.34*wave(13*v-8*u)+.31*n;
    const remnant=sat(.57+burn*.54),dust=(r+g+b)/3;
    return [dust*.61+r*.37,dust*.59+g*.34,dust*.63+b*.26,remnant*255];
  });
  const print=weave('ash_imprint',128,(u,v,n)=>{
    const x=Math.abs(2*u-1),z=Math.abs(2*v-1);
    const foot=gauss((x-.52)*8)*gauss((z-.49)*8);
    return [112,98,83,255*sat(.48*foot+.32*gauss(2*x)*gauss(2*z)+n*.24)*sat(8*(1-Math.max(x,z)))];
  });
  return {wood,velvet,cane,carpet,ash,shade,print};
}
