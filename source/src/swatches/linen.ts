import {cloth,outline,random,type Point} from './cut';

type Ink = CanvasRenderingContext2D;
export function path(points: readonly Point[], closed = true) {
  const shape = new Path2D();
  shape.moveTo(...points[0]);
  for (let i=1;i<points.length;i++) shape.lineTo(...points[i]);
  if (closed) shape.closePath();
  return shape;
}

export function ink(c: Ink, shape: Path2D, color: string, width: number) {
  c.lineWidth=width;
  c.strokeStyle=color;
  c.stroke(shape);
}

const ridge = (x:number) => 1/(1+x*x);
const W=256, H=320;
// Plain weave. Warp and weft alternately lie on top of each other. Lifted
// threads catch light on their upper-left edge and sink into the next shed.
function weave(c: Ink) {
  const image = c.createImageData(W,H), a=image.data;
  const r=random(7753821), tone=()=>Float32Array.from({length:200},()=>r()-.5);
  const yarn=tone(),cross=tone(),dyelot=tone();
  const warp=new Float32Array(W), weft=new Float32Array(W), light=new Float32Array(W);
  for (let i=0;i<W;i++) {
    const x=i*200/W;
    warp[i]=6+x*.535+.25*Math.sin(x*.371)+.13*Math.sin(x*.612);
    weft[i]=5+.157*Math.sin(.223*x)+.22*Math.sin(x*.071);
    light[i]=16*Math.sin(.055*x-.5)+6*Math.sin(.193*x+3)+2*Math.sin(.631*x);
  }
  let seed=81443;
  for (let j=0;j<H;j++) {
    const y=j*250/H;
    const px=y*.016+.15*Math.sin(.189*y)-.42*Math.sin(.059*y);
    const py=y*.586+.18*Math.sin(.313*y)+.12*Math.sin(.815*y);
    const sway=.004+.008*Math.sin(.032*y);
    const skew=.022-y*.000148;
    const delta=18-.119*y+4*Math.sin(y*.056+3)+2*Math.sin(.244*y)+1.4*Math.sin(y*.96);
    const pressure=63/(49+.41*y), spread=1/(4+.097*y);
    for(let i=0;i<W;i++){
      const x=i*200/W;
      const u=warp[i]+px+sway*(x-90);
      const v=weft[i]+py+skew*x;
      const iu=u|0,iv=v|0, vertical=(iu+iv)&1;
      const across=(vertical?u-iu:v-iv)-.372;
      const along=(vertical?v-iv:u-iu)-.43;
      const slub=yarn[iu]*18+cross[iv]*17+dyelot[(iu*3+iv)%199]*7;
      const relief=19-103*across*across-59*along*along;
      const q=(x-99+y*.038)*spread;
      const fold=pressure*(29*ridge(q+1)-49*ridge(q-.24)+18*ridge(q-1.6))
        + 13*ridge((x-149+y*.119)*.14)-24*ridge((x-158+y*.094)*.107);
      seed=(Math.imul(seed,1664525)+1013904223)|0;
      const value=light[i]+delta+fold+slub+relief+(seed>>>24)*.107-13.6;
      const k=(j*W+i)*4;
      a[k]=122+1.12*value+(vertical?5:-5);
      a[k+1]=134+value;
      a[k+2]=139+.90*value+(vertical?-5:5);
      a[k+3]=255;
    }
  }
  c.putImageData(image,0,0);
}

function selvedge(c: Ink) {
  const strip=(x:number)=>path(Array.from({length:50},(_,i)=>cloth(x/160,i/49)),false);
  c.save();
  c.clip(path(outline));
  ink(c,strip(4),'#17212762',10);
  ink(c,strip(9.8),'#12171c43',6.3);
  ink(c,strip(9.4),'#070d1499',1.3);
  ink(c,strip(7.7),'#fff3cf79',1.6);
  ink(c,strip(1.9),'#ffedcd39',2);
  ink(c,strip(.45),'#34374172',1);
  const r=random(8842);
  c.lineCap='round';
  for(let i=0;i<60;i++){
    const v=(i+.18)/60;
    const [x,y]=cloth(.036,v);
    ink(c,path([[x-1.24,y+1.4],[x+2.6,y+.37]],false),'#252324b0',1.25);
    ink(c,path([[x-1.34,y+.64],[x+1.97+r()*.72,y-.46]],false),r()>.19?'#e1d7bcba':'#c6c1ab9f',.92)
  }
  c.restore();
}

function cutEnds(c:Ink) {
  const r=random(947062);
  const colours=['#a4a9a8','#737c80','#596266','#858989','#b8bab1','#cac6b6'];
  const loops=new Path2D();
  for(let side=0;side<3;side++){
    const n=side===1?138:106;
    for(let j=0;j<n;j++){
      const t=(j+r())/n;
      const [x,y]=side===0?cloth(t,.007):side===1?cloth(.992,t):cloth(t,.992);
      const h=side===2?9.8:side===1?5.7:6.2;
      const len=2.1+h*(.12+.48*r()+r()**7)*(.68+.35*Math.sin(29*t+side));
      const lean=(r()-.5)*3.1+(side===2?2*Math.sin(12*t):0);
      const dx=side===1?len:lean,dy=side===1?lean:side===2?len:-len;
      const strand=new Path2D();
      strand.moveTo(x,y);
      strand.quadraticCurveTo(x+.58*dx+r()-.5,y+.51*dy+r()-.5,x+dx,y+dy);
      ink(c,strand,colours[(r()*colours.length)|0],.42+.85*r());
      if(r()<.1){
        loops.moveTo(x,y);
        loops.bezierCurveTo(x+1.3*dx+5,y+dy,x+dx-1,y+1.45*dy,
          x+dx*.61+r()*5,y+dy*.56+1.7)
      }
    }
  }
  ink(c,loops,'#a49e8f',.57);
  const pulled=new Path2D();
  pulled.moveTo(176,143);pulled.bezierCurveTo(189,141,179,161,188,169);
  pulled.moveTo(146,223);pulled.bezierCurveTo(142,247,158,228,158,240);
  pulled.moveTo(168,222);pulled.bezierCurveTo(172,233,141,237,136,232);
  pulled.moveTo(24,222);pulled.bezierCurveTo(22,231,46,242,54,232);
  pulled.moveTo(37,23);pulled.bezierCurveTo(38,13,51,13,52,19);
  pulled.moveTo(175,46);pulled.bezierCurveTo(186,47,194,61,181,72);
  ink(c,pulled,'#9b9990',.85)
}

function tuck(c: Ink) {
  // A short visible shank, a slit and its shadow directly on the cloth.
  const pad=c.createRadialGradient(99,28,.2,99,28,8.5);
  pad.addColorStop(0,'#1c130bbb');pad.addColorStop(1,'#21160c00');
  c.fillStyle=pad;c.fillRect(90,19,18,18);
  const shank=path([[98.7,28],[110,10]],false);
  c.save();c.clip(path(outline));
  c.translate(2.2,2);
  ink(c,shank,'#2c201a4f',2.93);
  c.restore();
  ink(c,path([[96,28.6],[100.7,28.9]],false),'#f3d9b477',1.1);
  ink(c,path([[97,27.8],[100,27.5]],false),'#221a15',1.6);
  ink(c,shank,'#503015',2.3);ink(c,shank,'#c29c51',1.42);
  ink(c,path([[98.16,27.8],[109.46,9.8]],false),'#fff3bf',.67);
  const head=c.createRadialGradient(108.2,7.94,.25,109.8,9.85,4.56);
  head.addColorStop(0,'#fffada');head.addColorStop(.18,'#fff0ad');
  head.addColorStop(.52,'#d7a24a');head.addColorStop(.86,'#60371c');head.addColorStop(1,'#9e6828');
  c.fillStyle=head;c.beginPath();c.arc(110,10,4.47,0,2*Math.PI);c.fill();
}

// One fixed-resolution textile backing shared by the two samples.
// No readback, DOM insertion, retained customer canvas or per-size cache.
let fabric: HTMLCanvasElement | undefined;
export function backing(doc:Document) {
  if(fabric) return fabric;
  const copy=doc.createElement('canvas');
  copy.width=W;copy.height=H;
  const c=copy.getContext('2d',{willReadFrequently:true})!;
  weave(c);
  c.scale(W/200,H/250);
  const silhouette=path(outline);
  c.globalCompositeOperation='destination-in';
  c.fill(silhouette);
  c.globalCompositeOperation='source-over';
  c.save();c.clip(silhouette);
  ink(c,silhouette,'#39363472',2.5);
  c.restore();
  selvedge(c);
  cutEnds(c);
  tuck(c);
  fabric=copy;
  return copy;
}
