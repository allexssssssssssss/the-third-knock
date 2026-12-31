import {DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping} from 'three';
import {clamp, seeded} from './math';
import type {Quality} from '../contracts';

/** Linear data only. All channels, including alpha, are independent measurements.
 * Mip filtering is important for the opposite bank of boxes and their reflections. */
function map(name:string, w:number, h:number, data:Uint8Array){
 const t=new DataTexture(data,w,h);
 t.name='loge_'+name;
 t.wrapS=t.wrapT=RepeatWrapping;
 t.generateMipmaps=true;
 t.magFilter=LinearFilter;
 t.minFilter=LinearMipmapLinearFilter;
 t.needsUpdate=true;
 return t
}

// R: irregular clouds. G: individual pits. B: branching checks. A: fibres.
// All four are periodic so we can work in metres, including on the long apron.
function stock(size:number){
 const random=seeded(18731028), n=size*size;
 const field=new Float32Array(n), bytes=new Uint8Array(4*n);
 for(let cells=4,gain=.47;cells<size;cells*=2,gain*=.6){
  const values=Float32Array.from({length:cells*cells},()=>random()-.5);
  for(let y=0,k=0;y<size;y++){
   const v=y*cells/size,b=Math.floor(v),f=v-b,s=f*f*(3-2*f);
   const lo=b*cells,hi=((b+1)%cells)*cells;
   for(let x=0;x<size;x++,k++){
    const u=x*cells/size,a=Math.floor(u),c=(a+1)%cells,g=u-a,t=g*g*(3-2*g);
    field[k]+=gain*((1-s)*((1-t)*values[lo+a]+t*values[lo+c])+s*((1-t)*values[hi+a]+t*values[hi+c]))
   }
  }
 }
 for(let k=0;k<n;k++){
  const x=(k%size)/size,y=Math.floor(k/size)/size;
  const r=field[k],p=field[(k+(size>>1))%n],rough=random();
  const turn=2*Math.PI*(x+.033*r+.018*p+.003*Math.sin(y*2*Math.PI));
  const knot=18*turn+2.35*Math.sin(3*turn)+.93*Math.sin(7*turn);
  const band=.5+.24*Math.cos(knot)+.11*Math.cos(knot*2-.42)+.27*p;
  bytes[4*k]=255*clamp(.5+1.6*r);
  bytes[4*k+1]=255*rough;
  bytes[4*k+3]=255*clamp(band+.27*r+.18*(rough-.5))
 }
 // Split checks follow the long grain. Short transverse branches break off
 // the lip. Max coverage keeps the junctions from accumulating bright dots.
 function check(x:number,y:number,a:number,length:number,width:number,branch:boolean){
  const heading=a;
  for(let i=0;i<length;i++){
   const radius=(.55+.45*Math.sin(Math.PI*i/length))*width;
   const l=Math.floor(x),b=Math.floor(y);
   for(let j=b-2;j<=b+2;j++)for(let k=l-2;k<=l+2;k++){
    const d=(k-x)*(k-x)+(j-y)*(j-y);
    if(d>(radius+.6)**2)continue;
    const index=4*((j&(size-1))*size+(k&(size-1)))+2;
    bytes[index]=Math.max(bytes[index],255*clamp(radius+.55-Math.sqrt(d)))
   }
   if(branch&&random()<.029)check(x,y,a+(random()>.5?1:-1)*(1.05+.6*random()),size*(.025+.11*random()),.67*width,false);
   a+=.16*(heading-a)+.52*(random()-.5);
   x+=.76*Math.cos(a);y+=.76*Math.sin(a)
  }
 }
 for(let i=0;i<31;i++)check(size*random(),size*random(),Math.PI*.5+.34*(random()-.5),size*(.08+.59*random()),.43+size*.004*random(),true);
 return map('pores',size,size,bytes)
}

type Pt=[number,number];
/** A stamp is built in relief, then differentiated. It contains no painted
 * light direction. Changing the position of the gas lamps changes the carving. */
function stamp(textile:boolean, high:boolean){
 const w=textile?(high?256:128):(high?640:384),h=textile?w:w*3/8;
 const scale=w/(textile?256:640),z=new Float32Array(w*h),leaf=new Float32Array(w*h);
 function dab(x:number,y:number,r:number,height:number,gold:number){
  x*=scale;y*=scale;r=Math.max(.7,r*scale);
  for(let j=Math.ceil(y-r);j<=y+r;j++)for(let i=Math.ceil(x-r);i<=x+r;i++){
   const sphere=1-((i-x)**2+(j-y)**2)/(r*r);
   if(sphere<=0)continue;
   const k=((j+h)%h)*w+(i+w)%w;
   const v=height*Math.sqrt(sphere);
   if(v>z[k]){
    z[k]=v;
    leaf[k]=gold*clamp(4*sphere)
   }
  }
 }
 function sweep(a:Pt,b:Pt,c:Pt,width:number,height:number,gold:number,leafShape=false){
  const n=Math.ceil(scale*(Math.hypot(a[0]-b[0],a[1]-b[1])+Math.hypot(c[0]-b[0],c[1]-b[1])));
  for(let i=0;i<=n;i++){
   const t=i/n,s=1-t;
   const f=leafShape?.06+.94*Math.sin(Math.PI*t):1;
   dab(s*s*a[0]+2*t*s*b[0]+t*t*c[0],s*s*a[1]+2*t*s*b[1]+t*t*c[1],width*f,height*f,gold)
  }
 }
 if(textile){
  // Red-on-red silk damask. The flower in the corner completes across four tiles.
  for(const c of [0,128]){
   for(const s of [-1,1]){
    const at=(x:number,y:number):Pt=>[c+s*x,c+y];
    sweep(at(0,-104),at(97,-32),at(41,18),3,2,.85);
    sweep(at(41,18),at(26,37),at(33,72),2,2,.8);
    sweep(at(2,-43),at(45,-11),at(55,-56),10,6,.97,true);
    sweep(at(3,-21),at(18,26),at(47,12),9,6,.88,true);
    sweep(at(0,14),at(15,43),at(27,35),6,5,.94,true);
    sweep(at(0,-72),at(28,-39),at(40,-54),5,5,.85,true);
    dab(...at(42,-20),5,3,1);
    dab(...at(26,58),4,3,1)
   }
   sweep([c,c-30],[c,c+1],[c,c+60],9,5,1,true);
   dab(c,c+78,5,3,1);dab(c,c-79,5,3,1)
  }
 }else{
  // Hollow lower fillet, bead and reel, a broad ovolo under the velvet.
  for(let j=0;j<h;j++){
   const y=j/scale;
   for(const [centre,width,rise,gilt] of [[8,8,7,.52],[22,4,5,1],[50,7,6,.18],[58,2.8,4,.92],
    [195,3,3,1],[207,8,7,.18],[220,4,4,.94],[234,8,5,.56]]){
    const v=rise*Math.sqrt(Math.max(0,1-((y-centre)/width)**2));
    if(!v)continue;
    for(let i=j*w;i<(j+1)*w;i++)if(v>z[i]){z[i]=v;leaf[i]=gilt}
   }
  }
  for(let i=0;i<20;i++){
   dab(i*32,35,7.2,7,.92);
   sweep([i*32+11,35],[i*32+16,35],[i*32+21,35],3.3,4,.56)
  }
  // Paired volutes, raised leaves and small seed heads flank the existing
  // three-dimensional cartouche. The stem runs out in a curled tip.
  for(const s of [-1,1]){
   const at=(x:number,y:number):Pt=>[320+s*x,y];
   sweep(at(74,127),at(151,51),at(211,129),5.8,6,.92);
   sweep(at(211,129),at(251,182),at(277,143),5,6,.97);
   sweep(at(277,143),at(289,119),at(261,116),4,6,1);
   dab(...at(261,119),9,10,1);
   sweep(at(127,99),at(144,152),at(182,154),12,10,.82,true);
   sweep(at(149,96),at(182,139),at(196,120),9,9,1,true);
   sweep(at(162,98),at(189,70),at(220,85),9,9,.89,true);
   sweep(at(194,114),at(236,95),at(244,76),9,8,.97,true);
   sweep(at(191,112),at(222,83),at(250,101),6,7,.46,true);
   sweep(at(214,134),at(222,177),at(254,180),9,9,.77,true);
   sweep(at(129,104),at(128,162),at(100,170),7,8,.57,true);
   for(let i=0;i<5;i++)dab(...at(126+i*8,177-i*i*.5),4-i*.25,5,.78);
   // Palmette where the two boxes meet.
   sweep(at(320,103),at(300,110),at(291,136),7,7,.95,true);
   sweep(at(320,114),at(305,136),at(302,165),6,6,.90,true);
   sweep(at(320,103),at(308,95),at(304,93),4,5,.85,true);
  }
  sweep([0,104],[0,146],[0,178],7,7,1,true);
  dab(0,102,7,9,.88);dab(0,86,5,6,1)
 }
 const data=new Uint8Array(w*h*4);
 for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k++){
  const left=y*w+(x+w-1)%w,right=y*w+(x+1)%w;
  const bottom=(y+h-1)%h*w+x,top=(y+1)%h*w+x;
  const dx=(z[left]-z[right])*scale*.5,dy=(z[bottom]-z[top])*scale*.5;
  const inv=1/Math.sqrt(1+dx*dx+dy*dy);
  const d=Math.round(6*scale);
  const surround=z[y*w+(x+w-d)%w]+z[y*w+(x+d)%w]+z[(y+h-d)%h*w+x]+z[(y+d)%h*w+x];
  data[4*k]=Math.round(127.5*(1+dx*inv));
  data[4*k+1]=Math.round(127.5*(1+dy*inv));
  data[4*k+2]=255*clamp(1-.039*Math.max(0,surround-3*z[k]));
  data[4*k+3]=255*leaf[k]
 }
 return map(textile?'damask':'parapet',w,h,data)
}

export function finishMaps(q:Quality){
 const high=q==='high';
 return {stock:stock(high?256:128),frieze:stamp(false,high),damask:stamp(true,high)}
}
