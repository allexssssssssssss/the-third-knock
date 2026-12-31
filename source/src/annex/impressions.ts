import * as T from 'three';
import {noise,pi,tau,sin,cos} from './kit';

// Invented stationery, no facsimile or score. One small mipmapped sheet
// per room. Page and ticket rectangles share it, including in the mirror.
// Coordinates are in nominal press units, increasing down the page.
const iron=0x251b1b, faded=0x544037, vermilion=0x992929, slate=0x305263;
type XY=[number,number];

class Press {
  readonly data:Uint8Array;
  readonly s:number;
  readonly width:number;
  constructor(high:boolean,silk=false){
    this.s=high?1:.5;
    this.width=1024*this.s;
    this.data=new Uint8Array(this.width*512*this.s*4);
    let seed=8548;
    for(let p=0;p<this.data.length;p+=4){
      seed=Math.imul(1664525,seed)+1013904223|0;
      const x=(p/4%this.width)/this.s,y=Math.floor(p/4/this.width)/this.s;
      const vignette=silk||x>804?1:Math.min(1,Math.min(x%400,400-x%400,y,512-y)*.029);
      const fibre=7*(seed/2147483648)+2*sin(y*.73)+3*cos(.071*x)*sin(.052*y+.031*x);
      const d=fibre-(1-vignette)*28;
      this.data[p]=240+d;this.data[p+1]=219+d;this.data[p+2]=180+d;
      this.data[p+3]=255;
    }
  }
  // Coverage of a small round, soft-edged impression in the paper.
  dab(x:number,y:number,r:number,c:number,a=1){
    const s=this.s,w=this.width;
    x*=s;y*=s;r*=s;
    const x0=Math.max(0,Math.floor(x-r)),x1=Math.min(w-1,Math.ceil(x+r));
    const y0=Math.max(0,Math.floor(y-r)),y1=Math.min(w*.5-1,Math.ceil(y+r));
    const m=this.data;
    for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++){
      const l=(j*w+i)*4,d=Math.sqrt((x-i)**2+(y-j)**2);
      const k=a*Math.max(0,Math.min(1,r+.49-d));
      if(k<=0)continue;
      m[l]+=((c>>16)-m[l])*k;
      m[l+1]+=(((c>>8)&255)-m[l+1])*k;
      m[l+2]+=((c&255)-m[l+2])*k;
    }
  }
  line(x:number,y:number,u:number,v:number,c=iron,r=1.2,a=.9){
    const n=Math.max(1,Math.ceil(Math.hypot(u-x,v-y)/Math.max(1,r)));
    for(let i=0;i<=n;i++)this.dab(x+(u-x)*i/n,y+(v-y)*i/n,r,c,a);
  }
  path(points:XY[],c=iron,r=1.2,a=.9){
    for(let i=1;i<points.length;i++)this.line(...points[i-1],...points[i],c,r,a);
  }
  bow(fn:(t:number)=>XY,c=iron,r=1.2,a=.9,n=52){
    let start=fn(0);
    for(let j=1;j<=n;j++){
      const p=fn(j/n);this.line(...start,...p,c,r,a);start=p;
    }
  }
  oval(x:number,y:number,w:number,h:number,c=iron,r=1.2,a=.9){
    this.bow(t=>[x+w*cos(tau*t),y+h*sin(tau*t)],c,r,a,40);
  }
  // Loose cursive gestures at varied pressure, never a transcription.
  scrawl(x:number,y:number,width:number,h:number,seed:number,c=iron){
    const limit=x+width;
    let i=seed;
    const slant=(noise(seed)-.57)*.051;
    while(x<limit-5){
      const y0=y+(noise(i)-.5)*h*.27,l=h*(.28+.42*noise(i+6.2)),b=h*(.34+noise(i+.2)*.85);
      const q=h*(noise(i+.7)>.84?.58:.09);
      if(noise(i*1.09)>.74){
        this.bow(t=>[x+l*t+l*.39*sin(t*tau)+b*.31*sin(t*pi),y0-q-b*sin(tau*t)*.83],
          c,h*.027+.34,.61,17);
      }else{
        const curl=noise(i*2.034);
        this.bow(t=>{
          const line=Math.sin(t*pi);
          const rise=line*(.71+.22*curl+.21*sin(t*5.27));
          return [x+l*t+b*.44*rise+l*.17*sin(t*tau),y0-b*rise+q*Math.sin(tau*t)];
        },c,h*.025+.35,.57,11);
        this.line(x+l*.63,y0+q*.3,x+l*1.16,y0-.36*b,c,h*.021+.3,.44);
      }
      x+=l*(noise(++i)>.86?2:1);y+=slant*l;
    }
  }
  thumb(x:number,y:number){
    for(let j=0;j<13;j++){
      const r=2+j*1.74;
      this.bow(t=>{
        const a=t*5.7+.41+sin(j)*.19;
        const v=1.58*r*sin(a);
        return [x+r*cos(a)+.24*v+.52*sin(a*3),y+v];
      },faded,.59,.032+.09*noise(j),34);
    }
    for(let j=0;j<30;j++)this.dab(x+29*noise(j)-14,y+52*noise(5+j)-26,4+noise(j)*6,faded,.011);
  }
}

function ledger(p:Press){
  for(const x of [0,400]){
    p.scrawl(x+60,66,177,28,x+157);
    p.bow(t=>[x+50+t*196,75+3*sin(t*4)],iron,.8);
    p.scrawl(x+282,66,60,16,47+x,vermilion);
    for(const u of [40,95,257,266,319,361])p.line(x+u,89,x+u,468,vermilion,u===257?1.9:.94,.67);
    for(let i=0;i<=15;i++){
      const y=92+25*i;
      p.line(x+32,y,x+366,y,i%5?slate:vermilion,i%5?.72:1.13,.53);
      const id=x+i*11.3;
      if(i>=(x?9:15)||noise(id)<.13)continue;
      p.scrawl(x+51,y+19,24,12,id,slate);
      p.scrawl(x+106,y+19,66+58*noise(id+1),15,id+2);
      for(const u of [279,329])if(noise(id+u)>.18)p.scrawl(x+u,y+19,25,14,id+u);
      if(noise(65+id)>.58)p.path([[x+20,y+9],[x+24,y+14],[x+36,y-3]],vermilion,1.7);
    }
    const y=x?296:442;
    p.line(x+87,y+8,x+351,y-14,vermilion,1.6,.67);
    p.line(x+84,y+12,x+353,y-8,vermilion,.9);
  }
  p.scrawl(565,398,138,30,75,slate);
  p.bow(t=>[534+190*t+22*sin(t*7),410+sin(t*11)*9],iron);
  p.thumb(761,357);
  // Two printed tear-offs in the side strip. Only ornamental marks.
  for(const y of [0,109]){
    const c=y?slate:iron;
    for(const i of [0,4])p.path([[824+i,10+y+i],[1009-i,10+y+i],[1009-i,y+90-i],[824+i,y+90-i],[824+i,10+y+i]],c);
    for(let i=0;i<14;i++)p.dab(962,y+17+i*5,1.1,c);
    for(let i=0;i<4;i++)p.oval(861,50+y,18-i,29-i*3,c,.92,.69);
    p.path([[852,42+y],[856,59+y],[866,59+y],[870,42+y]],c,2);
    p.line(853,48+y,869,48+y,c,1.7);
    for(let i=-1;i<2;i++)p.line(861+i*4,47+y,861+i*3,57+y,c,.99);
    p.line(855,64+y,867,64+y,c,1.8);
    p.scrawl(889,45+y,58,13,21,c);
    p.line(887,50+y,950,50+y,c,1.2);
    p.scrawl(897,68+y,41,11,55,c);
    p.scrawl(971,52+y,20,16,74,vermilion);
    p.oval(971,65+y,17,15,vermilion,1.4,.71);
  }
}

function rehearsal(p:Press){
  const arrow=(x:number,y:number,a:number,c=vermilion)=>{
    for(const s of [-1,1])p.line(x,y,x-19*cos(a+s*.48),y-19*sin(a+s*.48),c,2);
  };
  const foot=(x:number,y:number,a:number,right:boolean)=>{
    const point=(u:number,v:number):XY=>[x+u*cos(a)-v*sin(a),y+u*sin(a)+v*cos(a)];
    const shape:XY[]=[[-4,24],[-7,16],[-4,4],[-9,-13],[-7,-23],[2,-26],[9,-22],[8,-10],[5,4],[6,17],[3,24],[-4,24]];
    p.path(shape.map(([u,v])=>point(right?-u:u,v)),slate,1.45);
    p.line(...point(-4,11),...point(4,11),slate,2.5);
    p.line(...point(-4,-16),...point(3,-16),slate,2);
    p.line(...point(0,-19),...point(1,-5),slate,3,.71);
  };
  p.scrawl(60,72,204,38,227);
  p.bow(t=>[45+t*233,84-6*sin(t*4)],iron,1.4);
  p.scrawl(293,65,57,16,314,slate);
  p.scrawl(56,123,234,19,184);
  p.scrawl(56,150,164,16,74);
  p.scrawl(263,155,61,16,81,vermilion);
  p.line(224,155,266,141,vermilion,1.2);
  p.path([[43,193],[44,368],[350,366],[349,194]],faded,1.3,.73);
  p.bow(t=>[46+t*302,192-15*sin(pi*t)],faded,1.6);
  for(let j=0;j<7;j++){
    const x=79+j*40,y=220+22*sin(pi*j/6);
    p.oval(x,y,5,5,slate,2);
    p.line(x-4,334,x+5,320,iron,2);
    p.line(x+5,334,x-4,320,iron,2);
  }
  p.bow(t=>[77+243*t,231+74*sin(pi*t)],vermilion,2.3);
  arrow(320,231,-.86);
  p.bow(t=>[279-162*t,318-71*sin(t*pi)],faded,1.4);
  arrow(117,318,2.23,faded);
  p.scrawl(58,413,223,18,88);
  p.line(52,411,294,394,vermilion,2.3);
  p.scrawl(79,451,159,22,516,vermilion);
  p.thumb(47,428);

  p.scrawl(467,67,145,26,305);
  p.scrawl(619,65,46,15,781);
  p.oval(710,59,28,21,vermilion,1.8);
  p.path([[702,48],[698,68],[716,55],[711,67]],vermilion,2.1);
  p.bow(t=>[455+229*t,78+5*cos(t*7)],iron,1.45);
  const steps:XY[]=[[524,333],[479,258],[517,166],[609,137],[693,181],[694,286],[610,315]];
  steps.forEach(([x,y],i)=>{
    const a=-.66+i*.758;
    foot(x-12*cos(a),y-12*sin(a),a-.29,false);
    foot(x+12*cos(a),y+12*sin(a),a+.43,true);
  });
  p.bow(t=>[592-68*cos(t*5.5-.52),235-58*sin(t*5.5-.52)],vermilion,2);
  arrow(574,291,3.46);
  p.path([[568,204],[617,250],[610,231]],vermilion,1.5);
  p.line(621,197,567,252,vermilion,1.7);
  p.scrawl(456,393,228,21,622,slate);
  p.scrawl(453,426,136,20,710);
  p.scrawl(453,460,214,16,83);
  p.thumb(749,373);
}

export function impressions(high:boolean,dance:boolean){
  const p=new Press(high);
  if(dance)rehearsal(p);else ledger(p);
  return print(p,dance?'invented_blocking_diagram':'invented_wicket_ledger');
}

// A painted plum branch and two birds extend across the fan pleats.
export function fanSilk(high:boolean){
  const p=new Press(high,true);
  const ink=0x30231e,teal=0x214646,gilt=0xb58647;
  const branch=(a:XY,b:XY,w:number,id:number)=>{
    const angle=Math.atan2(b[1]-a[1],b[0]-a[0]);
    let [x,y]=a;
    for(let i=1;i<=16;i++){
      const t=i/16;
      const u=a[0]+(b[0]-a[0])*t+4*noise(id+i*2);
      const v=a[1]+(b[1]-a[1])*t+6*noise(id+3*i);
      const r=(1-t*.85)*w;
      p.line(x,y,u,v,ink,r,.82);
      p.line(x,y-r*.59,u,v-r*.56,gilt,r*.24,.54);
      if(i%3===0&&i>4){
        const s=i%2?1:-1;
        const a=angle+s*(.42+.61*noise(i));
        for(let j=0;j<16;j++){
          const f=j/16;
          p.dab(u+cos(a)*f*83,v+sin(a)*f*83,15*sin(f*pi),j<8?teal:0x396359,.68);
        }
        p.line(u,v,u+cos(a)*67,v+sin(a)*67,gilt,1.5,.45);
      }
      x=u;y=v;
    }
  };
  branch([8,429],[566,196],18,72);
  branch([237,343],[371,57],11,153);
  branch([114,387],[108,136],8,201);
  branch([391,270],[751,341],10,65);
  branch([1015,63],[842,381],10,67);
  const blossom=(x:number,y:number,size:number,id:number)=>{
    for(let i=0;i<5;i++){
      const a=tau*i/5+.76*noise(id+i)*.48;
      const u=x+cos(a)*size*.56,v=y+sin(a)*size*.56;
      p.dab(u,v,size*.48,0x7c1831,.92);
      p.dab(u-3,v-4,size*.394,i%2?0xcd4442:0xdf8060,.99);
      p.line(x,y,u,v,0xa62b37,1.61,.61);
    }
    p.dab(x,y,size*.36,0x85252a,.96);
    for(let i=0;i<9;i++){
      const a=tau*i/9;
      p.dab(x+size*.24*sin(a),y+size*.27*cos(a),3.5,0xfcd58b);
    }
    p.dab(x,y,4,ink);
  };
  for(const [i,[x,y,r]] of [[143,222,76],[86,312,56],[286,321,54],[329,165,57],[420,188,43],
    [531,262,79],[620,347,43],[783,351,35],[852,284,66],[925,217,42],[898,135,52]].entries())blossom(x,y,r,i);
  for(const [x,y,s] of [[654,185,1],[776,115,.64]]){
    for(const side of [-1,1]){
      for(let j=0;j<32;j++){
        const t=j/32,a=(t+.17)*pi;
        p.dab(x+side*(117*t+18*sin(t*pi))*s,y-(89*sin(a)-44)*s,
          s*(2+18*sin((1-t)*1.6)),ink);
      }
      p.line(x,y,x+13*side*s,y+48*s,ink,s*4.7);
    }
    p.dab(x,y-16*s,s*10,ink);
  }
  for(const y of [8,44,473,504])p.line(0,y,1023,y,teal,8);
  for(const y of [22,490]){
    p.line(0,y,1023,y,gilt,3);
    for(let i=0;i<35;i++)p.oval(30*i,y,19,10,teal,2);
  }
  return print(p,'invented_painted_fan');
}

function print(p:Press,name:string){
  const tex=new T.DataTexture(p.data,p.width,p.width/2);
  tex.name=name;
  tex.colorSpace=T.SRGBColorSpace;
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
  tex.generateMipmaps=true;tex.anisotropy=4;tex.needsUpdate=true;
  return tex;
}
