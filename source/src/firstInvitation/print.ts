import {DataTexture,LinearFilter,LinearMipmapLinearFilter,SRGBColorSpace} from 'three';

// Original small roman capitals. Coordinates in a 100-unit em, down the page.
type P=[number,number];
const ink=0x38241d,red=0x863d28,bronze=0xad773e;
const width:Record<string,number>={'1':51,'6':64,'8':64,'2':65,A:79,O:77,T:72,'Û':76,P:65,'É':66,R:74,' ':29};
export function impression(){
 const W=1024,H=512,S=2,w=W*S,h=H*S;
 const plate=new Uint32Array(w*h).fill(0xf5e2b7);
 function poly(p:P[],c:number){
  const y=p.map(q=>q[1]*S),xs:number[]=[];
  for(let j=Math.max(0,Math.floor(Math.min(...y)));j<Math.min(h,Math.ceil(Math.max(...y)));j++){
   xs.length=0;
   for(let i=0;i<p.length;i++){
    const k=(i+1)%p.length;
    if((y[i]>j+.5)===(y[k]>j+.5))continue;
    xs.push(S*(p[i][0]+(p[k][0]-p[i][0])*(j+.5-y[i])/(y[k]-y[i])))
   }
   xs.sort((a,b)=>a-b);
   for(let i=1;i<xs.length;i+=2)plate.fill(c,j*w+Math.max(0,Math.round(xs[i-1])),j*w+Math.min(w,Math.round(xs[i])))
  }
 }
 function line(x:number,y:number,X:number,Y:number,r:number,c:number){
  const f=.5*r/Math.hypot(X-x,Y-y),a=(y-Y)*f,b=(X-x)*f;
  poly([[x-a,y-b],[x+a,y+b],[X+a,Y+b],[X-a,Y-b]],c)
 }
 function ellipse(x:number,y:number,a:number,b:number,c:number){
  poly(Array.from({length:42},(_,i)=>[x+a*Math.cos(i*.1496),y+b*Math.sin(i*.1496)]),c)
 }
 function word(text:string,cx:number,y:number,s:number,space:number,c:number){
  let x=cx-s*([...text].reduce((v,k)=>v+width[k]+space,0)-space)/2;
  for(const k of text){
   const l=(a:number,b:number,d:number,e:number,r=5)=>line(x+a*s,y+b*s,x+d*s,y+e*s,r*s,c);
   const dot=(a:number,b:number,r:number)=>ellipse(x+a*s,y+b*s,r*s,r*s,c);
   const arc=(a:number,b:number,rx:number,ry:number,from=0,to=2*Math.PI,heavy=14)=>{
    const ring:P[]=[];
    for(const side of [1,-1])for(let i=0;i<=42;i++){
     const t=from+(to-from)*(side===1?i:42-i)/42;
     ring.push([x+s*(a+(rx+side*heavy*.5)*Math.cos(t)),y+s*(b+(ry+side*2.45)*Math.sin(t))])
    }
    poly(ring,c)
   };
   const stem=(u:number)=>{l(u,3,u,98,14);l(u-16,2,u+16,2);l(u-16,98,u+16,98)};
   switch(k){
    case '1':l(28,2,28,98,14);l(3,14,32,2,6);l(4,98,50,98);break;
    case '6':arc(35,72,23,26);arc(41,56,29,54,Math.PI*.93,4.97);dot(51,8,7);break;
    case '8':arc(32,25,21,23);arc(32,73,24,25);break;
    case '2':arc(30,27,23,25,3.24,7.10);dot(10,21,7);l(46,44,5,94,7);l(3,93,58,93,14);l(56,100,62,77);break;
    case 'A':l(8,99,39,1,6);l(38,3,68,98,14);l(18,65,59,65);l(0,98,27,98);l(48,98,79,98);break;
    case 'O':arc(38,50,30,49);break;
    case 'T':stem(36);l(4,3,68,3,6);l(4,0,2,24);l(68,0,70,24);break;
    case 'Û':l(13,3,13,70,14);l(65,3,65,71,6);arc(39,69,26,29,0,Math.PI,8);
     l(0,2,30,2);l(51,2,76,2);l(19,-9,38,-25,6);l(36,-25,56,-9,6);break;
    case 'P':case 'R':stem(16);arc(32,26,25,24,-Math.PI/2,Math.PI/2);l(14,50,34,50);
     if(k==='R'){l(33,49,62,97,14);l(55,98,75,98)}break;
    case 'É':stem(16);l(14,2,60,2);l(58,1,61,23);l(17,48,48,48);l(48,33,48,64);
     l(14,98,62,98);l(60,99,65,76);l(26,-9,45,-25,7);break
   }
   x+=(width[k]+space)*s
  }
 }
 // Fine double rule and engine-turned corner fans.
 for(const d of [20,27,43]){
  const c=d===27?red:bronze,r=d===27?4:1.6;
  for(const x of [d,W-d])line(x,d,x,H-d,r,c);
  for(const y of [d,H-d])line(d,y,W-d,y,r,c)
 }
 for(const x of [72,952])for(const y of [72,440]){
  for(let i=0;i<16;i++){
   const a=i*Math.PI/8;line(x+8*Math.cos(a),y+8*Math.sin(a),x+33*Math.cos(a),y+33*Math.sin(a),i%2?2:4,red)
  }
  ellipse(x,y,10,10,bronze);ellipse(x,y,6,6,ink)
 }
 for(const sign of [-1,1]){
  for(let i=0;i<3;i++){
   const d=184+22*i;
   line(495+sign*d,131+i*6,495+sign*(403-i*19),131+i*6,i===1?3:1.4,bronze)
  }
  for(let i=0;i<13;i++){
   const x=495+sign*(98+16*i);
   line(x,408,x+sign*17,408,1.7,red);
   for(const j of [-1,1])line(x,408,x+sign*12,408+j*(13-i*.72),3.6,bronze)
  }
 }
 for(const x of [443,495,547]){
  ellipse(x,408,16,16,bronze);ellipse(x,408,13,13,0xf5e2b7);ellipse(x,408,9,9,red)
 }
 word('OPÉRA',495,103,.605,22,red);
 word('16 AOÛT 1821',485,231,.91,8,ink);
 const data=new Uint8Array(W*H*4);
 let seed=1821;
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const i=(H-1-y)*W*4+4*x,j=2*y*w+2*x;
  const fold=x-583+.022*y;
  const dx=x-917,dy=y-395,t=Math.max(0,Math.min(1,(dx*81+dy*48)/8865));
  const edge=Math.hypot(dx-81*t,dy-48*t);
  const shade=(.988+.032*(seed/4294967296-.5)+.009*Math.sin(.5*y+.005*x)
    -.126*Math.exp(-fold*fold/7)+.055*Math.exp(-((fold-4)**2)/16))*
    (1-.55*Math.exp(-((edge/61)**4))-.18*Math.exp(-((edge/87)**2)));
  for(let k=0;k<3;k++){
   const shift=16-8*k;
   data[i+k]=Math.min(255,shade*.25*(((plate[j]>>shift)&255)+((plate[j+1]>>shift)&255)+
    ((plate[j+w]>>shift)&255)+((plate[j+w+1]>>shift)&255)))
  }
  data[i+3]=255
 }
 const texture=new DataTexture(data,W,H);
 texture.colorSpace=SRGBColorSpace;texture.generateMipmaps=true;
 texture.magFilter=LinearFilter;texture.minFilter=LinearMipmapLinearFilter;texture.needsUpdate=true;
 return texture
}
