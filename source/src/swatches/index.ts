import {centre,damage,random,study,type Sample} from './cut';
import {backing,ink} from './linen';

type Ink = CanvasRenderingContext2D;
type Study = ReturnType<typeof study>;

function ring(scale:number,scatter=0,seed=1) {
  const shape=new Path2D(),r=random(seed);
  for(let i=0;i<damage.length;i++){
    const [x,y]=damage[i], a=scale+scatter*(r()-.5);
    if(i===0) shape.moveTo(x*a,y*a);
    else shape.lineTo(x*a,y*a);
  }
  shape.closePath();
  return shape;
}

function singe(c:Ink,{hole,stain,strength}:Study){
  if(!stain) return;
  const r=random(2067218);
  c.save();
  c.translate(...centre);
  c.globalCompositeOperation='source-atop';
  // The smoke halo follows the field, while the much sharper crust follows
  // the actual break. Damage stays visible in an intact piece as a warm tint.
  const heat=Math.min(1,Math.sqrt(strength)*3.9);
  const reach=stain-hole+6.6;
  c.save();
  c.scale(.965,1.086);
  const smoke=c.createRadialGradient(0,0,hole*.67,-stain*.043,-stain*.074,stain*1.14+9);
  smoke.addColorStop(0,'#1c1513f9');
  smoke.addColorStop(.24,'#362117d7');
  smoke.addColorStop(.49,'#5b3324b0');
  smoke.addColorStop(.74,'#8e522a4b');
  smoke.addColorStop(1,'#975a3400');
  c.globalAlpha=heat;
  c.fillStyle=smoke;
  c.fillRect(-120,-130,240,260);
  c.restore();
  // Only the fibres beside the opening keep the exact imprint of its edge.
  const cuff=Math.min(13,reach*.57);
  for(let i=4;i>=0;i--){
    const t=i/4;
    c.fillStyle=i>=3?'#744120':i>=1?'#392217':'#221d1a';
    c.globalAlpha=heat*(.39-.31*t);
    c.fill(ring(hole+cuff*(.17+.95*t),1.2+t*9,110761+i*34564));
  }
  c.globalAlpha=1;
  const flecks=[new Path2D(),new Path2D(),new Path2D()];
  for(let i=0;i<172+stain*6;i++){
    const [x,y]=damage[(r()*damage.length)|0],dist=hole+reach*(.05+1.32*r()**1.8);
    const tuft=flecks[(r()*3)|0];
    const px=x*dist,py=y*dist;
    tuft.moveTo(px,py);
    const len=.21+r()**3*3.1;
    if(r()<.6) tuft.lineTo(px+.1,py+len);
    else tuft.lineTo(px+len,py-.05)
  }
  c.globalAlpha=heat;
  ink(c,flecks[0],'#4523179a',.67);
  ink(c,flecks[1],'#1f1510b9',.82);
  ink(c,flecks[2],'#ffcd8b75',.61);
  c.globalAlpha=1;
  if(hole>0){
    const edge=ring(hole);
    c.fillStyle='#37241ae1';c.fill(ring(hole*1.067,1.8));
    ink(c,edge,'#181619',3.3);
    const fibres=[new Path2D(),new Path2D(),new Path2D()];
    const ashes=new Path2D();
    for(let i=0;i<damage.length;i++){
      const [x,y]=damage[i],rad=hole+.49+3.1*r()**2;
      const a=x*rad,b=y*rad;
      const strand=fibres[(r()*3)|0];
      strand.moveTo(a,b);
      const len=(.43+3.1*r()**3)*Math.min(1,hole/19);
      if(Math.abs(x)>Math.abs(y)) strand.lineTo(a+len*Math.sign(x),b+.2);
      else strand.lineTo(a+.23,b+len*Math.sign(y));
      if(r()<.11) {
        const [u,v]=damage[(i+2)%damage.length];
        ashes.moveTo(a,b);ashes.lineTo(u*rad,v*rad)
      }
    }
    ink(c,fibres[0],'#100f11cd',1.31);
    ink(c,fibres[1],'#a4876785',.89);
    ink(c,fibres[2],'#422e23ce',1.26);
    ink(c,ashes,'#cfbda382',.71);
    // Erase all the way through the fabric. A dark disk cannot substitute
    // for the original background at the centre.
    c.globalCompositeOperation='destination-out';
    c.fillStyle='#000';c.fill(edge);
    c.globalCompositeOperation='source-over';
    const ends=new Path2D();
    for(let i=0;i<damage.length;i++){
      if(r()>.226*Math.min(1,hole/53))continue;
      const [x,y]=damage[i],a=x*hole,b=y*hole;
      const len=(.43+3.1*r()**3)*Math.min(1,hole/25);
      ends.moveTo(a+x*.35,b+y*.35);
      if(Math.abs(x)>Math.abs(y)) ends.lineTo(a-len*Math.sign(x),b+.27);
      else ends.lineTo(a+.23,b-len*Math.sign(y))
    }
    ink(c,ends,'#28201d',.87*Math.min(1,hole/35))
  }
  c.restore()
}

/** Illustrated heat test only. Dimensions and layout belong to the caller.
 * A fraction of the fabric footprint, not the canvas, is cut out. */
export function clothSample(canvas:HTMLCanvasElement,spec:Sample):void {
  const {width,height}=canvas;
  if(!width||!height)return;
  const c=canvas.getContext('2d',{willReadFrequently:true});
  if(!c) return;
  c.save();
  try{
    c.resetTransform();
    c.globalCompositeOperation='source-over';
    c.globalAlpha=1;
    c.filter='none';c.shadowColor='transparent';
    c.setLineDash([]);c.lineJoin='round';c.lineCap='butt';
    c.clearRect(0,0,width,height);
    c.imageSmoothingEnabled=true;
    c.imageSmoothingQuality='medium';
    c.drawImage(backing(canvas.ownerDocument),0,0,width,height);
    c.scale(width/200,height/250);
    singe(c,study(spec));
  }finally{c.restore()}
}
