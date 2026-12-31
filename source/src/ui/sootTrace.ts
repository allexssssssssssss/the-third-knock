import {impulse,SPAN} from '../audio/impulse';
import {clamp,pulse} from '../director/math';
import {etching,tip,type Etching} from '../phonautograph/measurement';

type Hit = 1 | 2;
type Pen = CanvasRenderingContext2D;
const left=18, top=12, travel=40, pivot=8, reach=11;
const labels={en:['II · Auditorium','III · Ruins'],ru:['II · Зал','III · Руины']};
const records: (Etching|undefined)[]=[];
const solid: number[]=[];

// A 2,400-point etching squeezed onto 180–350 pixels turns into a solid
// triangle. Keep the actual time and sign of the largest deflection in
// each 8 ms interval. Both labels and all sizes read the same plate.
function plate(hit:Hit):Etching {
  const raw=etching(impulse(hit===1?'opera':'relic'));
  const end=raw.x.length-1,stride=8;
  const x=new Float64Array(Math.ceil(end/stride)+4),y=new Float64Array(x.length);
  let last=end-1,n=1;
  y[0]=.5;
  while(last>0&&raw.y[last]===.5)last--;
  for(let i=1;i<=last;i+=stride){
    let at=i;
    for(let j=i+1;j<i+stride&&j<=last;j++){
      if(Math.abs(raw.y[j]-.5)>Math.abs(raw.y[at]-.5))at=j;
    }
    x[n]=raw.x[at];y[n++]=raw.y[at];
  }
  // Keep the true transition to silence. Do not extend the last audible
  // oscillation across a partially empty bin, or invent an extra tail.
  if(last<end-1){
    if(x[n-1]!==raw.x[last]){x[n]=raw.x[last];y[n++]=raw.y[last]}
    x[n]=raw.x[last+1];y[n++]=raw.y[last+1];
  }
  x[n]=1;y[n++]=raw.y[end];
  return {x:x.subarray(0,n),y:y.subarray(0,n)};
}

// Paths live in an 80-unit-high instrument. Only the length of the paper
// varies. Keep the current canvas path untouched, even during clipping.
function rectangle(x:number,y:number,w:number,h:number){
  const p=new Path2D();p.rect(x,y,w,h);return p;
}

function makeCase(c:Pen,w:number){
  function metal(x:number,y:number,dx:number,dy:number){
    const g=c.createLinearGradient(x,y,x+dx,y+dy);
    g.addColorStop(0,'#4e2c16');g.addColorStop(.14,'#be8741');
    g.addColorStop(.33,'#fae3a7');g.addColorStop(.49,'#c28d44');
    g.addColorStop(.83,'#6a3919');g.addColorStop(1,'#b5864b');
    return g;
  }
  const length=w-left-40,mid=w/2;
  const bed=new Path2D();
  bed.moveTo(1,12);bed.lineTo(9,4);bed.lineTo(w-9,4);bed.lineTo(w-1,12);
  bed.lineTo(w-1,69);bed.lineTo(w-9,77);bed.lineTo(9,77);bed.lineTo(1,69);bed.closePath();
  const paper=c.createLinearGradient(0,8,0,57);
  paper.addColorStop(0,'#0e0d0c');paper.addColorStop(.45,'#2d2b27');
  paper.addColorStop(.74,'#24221f');paper.addColorStop(1,'#131210');
  const grain=new Path2D(),divisions=new Path2D();
  for(let i=0;i<12;i++){
    const x=12+(i*83)%(w-49), y=14+(i*23)%38;
    grain.rect(x,y,Math.min(w-12-x,28+i*7),.55);
  }
  for(let i=0;i<=24;i++)divisions.rect(left+length*i/24-.45,55,.9,i%6===0?-4:-1.6);
  const plaque=new Path2D();
  plaque.moveTo(mid-79,66);plaque.lineTo(mid-70,56.5);plaque.lineTo(mid+70,56.5);
  plaque.lineTo(mid+79,66);plaque.lineTo(mid+70,75.5);plaque.lineTo(mid-70,75.5);plaque.closePath();
  const ivory=c.createLinearGradient(0,56,0,77);
  ivory.addColorStop(0,'#b08143');ivory.addColorStop(.16,'#ffe9b7');
  ivory.addColorStop(.85,'#d7ad71');ivory.addColorStop(1,'#6c401c');
  const stud=new Path2D();stud.arc(0,0,5.7,0,Math.PI*2);
  const handle=new Path2D();handle.roundRect(-8,-5.7,32,11.4,3);
  const grips=new Path2D();
  for(let i=8;i<21;i+=2)grips.rect(i,-4,1,7.5);
  const blade=new Path2D();
  blade.moveTo(0,0);blade.lineTo(-1.6,-.26);blade.lineTo(-2.6,-1);
  blade.lineTo(2.6,-1);blade.lineTo(1.6,-.26);blade.closePath();
  const steel=c.createLinearGradient(-2,0,2,0);
  steel.addColorStop(0,'#8e8879');steel.addColorStop(.33,'#fff9e6');
  steel.addColorStop(.47,'#d3cbbb');steel.addColorStop(.6,'#746858');steel.addColorStop(1,'#e2cb98');
  return {w,length,mid,bed,paper,grain,divisions,plaque,ivory,stud,handle,grips,blade,steel,
    roller:metal(0,0,10,0),rail:metal(0,3,0,7),brass:metal(0,-6,0,12),screw:metal(-5,-4,9,10),
    frame:rectangle(0,0,w,80),unit:rectangle(0,0,1,1),lines:[] as Path2D[]};
}

type Case=ReturnType<typeof makeCase>;
const cases=new WeakMap<Pen,Case>();

function screw(c:Pen,k:Case,x:number,y:number,angle:number){
  c.save();c.translate(x,y);c.rotate(angle);
  c.fillStyle=k.screw;c.fill(k.stud);c.strokeStyle='#361a0c';c.lineWidth=1.2;c.stroke(k.stud);
  c.fillStyle='#ffde97';c.fillRect(-3.8,.2,7.6,1);
  c.fillStyle='#472810';c.fillRect(-3.8,-1,7.6,1.4);c.restore();
}

function mount(c:Pen,k:Case,label:string){
  const {w,mid}=k;
  c.fillStyle='#30190d';c.fill(k.bed);c.lineWidth=1.6;c.strokeStyle='#aa7540';c.stroke(k.bed);
  c.fillStyle=k.paper;c.fillRect(7,8,w-14,48);
  c.fillStyle='rgba(232,214,178,.075)';c.fill(k.grain);
  c.fillStyle='#ab8b57';c.fill(k.divisions);
  c.fillStyle=k.rail;c.fillRect(7,3,w-14,7);
  c.fillStyle='#825329';c.fillRect(9,56,w-18,1.5);c.fillRect(8,74,w-16,1);
  for(let i=0;i<2;i++){
    c.save();c.translate(i?w-12:2,0);
    c.fillStyle=k.roller;c.fillRect(0,9,10,47);
    c.fillStyle='#341b10';c.fillRect(0,13,10,1.5);c.fillRect(0,51,10,1.5);
    c.fillStyle='#edcb83';c.fillRect(0,14.5,10,.75);c.fillRect(0,52.5,10,.75);
    c.restore();
    screw(c,k,i?w-12:12,66,i?-.4:.75);
    c.fillStyle='#ac723a';c.fillRect(i?mid+84:24,65.5,mid-108,1);
  }
  c.fillStyle=k.ivory;c.fill(k.plaque);
  c.strokeStyle='#693917';c.lineWidth=1;c.stroke(k.plaque);
  c.fillStyle='#301c0e';c.font='700 16px Manrope, sans-serif';
  c.textAlign='center';c.textBaseline='middle';c.fillText(label,mid,66,136);
}

function write(c:Pen,k:Case,hit:Hit,f:number){
  const record=records[hit]??=plate(hit);
  let line=k.lines[hit];
  if(!line){
    line=k.lines[hit]=new Path2D();
    line.moveTo(left,top+travel*.5);
    for(let i=1;i<record.x.length;i++)line.lineTo(left+k.length*record.x[i],top+travel*record.y[i]);
  }
  // Clip the same polyline used for the quill's position, including the
  // literal zero-amplitude section of the recording in the ruins.
  const dx=k.length*f,x=left+dx,y=top+travel*tip(record,f);
  if(dx>0){
    c.save();
    c.translate(left,0);c.scale(dx,80);c.clip(k.unit);c.scale(1/dx,1/80);c.translate(-left,0);
    c.strokeStyle='#ffedc7';c.lineWidth=1.08;c.lineJoin='round';c.stroke(line);
    c.restore();
  }
  const drop=y-pivot;
  c.save();c.translate(x,y);c.rotate(Math.atan2(reach,drop));c.scale(1,Math.hypot(reach,drop));
  c.fillStyle=k.steel;c.fill(k.blade);c.restore();
  c.save();c.translate(x+reach,pivot);
  c.fillStyle=k.brass;c.fill(k.handle);c.lineWidth=1.2;c.strokeStyle='#3a1c0c';c.stroke(k.handle);
  c.fillStyle='#623716';c.fill(k.grips);c.restore();
  screw(c,k,x+reach,pivot,-.74);
}

// After blow II the scar sweeps down and right. In a tall frame keep
// the dial just left of that path. In a shallow frame it must also clear
// the centered impact itself and the fixed-height subtitle underneath.
export function traceBox(w:number,h:number){
  const narrow=w<608,tall=narrow&&h>=500&&h>w;
  const x=Math.round(clamp(w*.037,9,68));
  const width=Math.round(tall?clamp(.555*w,170,288):Math.min(w*.415,clamp(.3*w,224,405)));
  const height=Math.round(clamp(width*.205,Math.min(58,width*.31),82));
  const y=Math.round(tall?Math.min(h*.608,h*.716-height):Math.min(h*.60,h*.691-height));
  return {x,y,width,height}
}

// Give the scar a clear path when the camera leaves the close-up.
export const TRACE_FADE_END=3.85;

/** CSS-pixel bounds and seconds relative to the second or third blow. */
export function paintTrace(ctx:CanvasRenderingContext2D,x:number,y:number,width:number,height:number,
  hit:1|2,age:number,lang:'ru'|'en'):void {
  const opacity=pulse(-.6,-.23,3.08,TRACE_FADE_END,age);
  if(!opacity||!(width>0&&height>0))return;
  const scale=height/80,w=width/scale;
  let k=cases.get(ctx);
  if(!k||k.w!==w){k=makeCase(ctx,w);cases.set(ctx,k)}
  ctx.save();
  try{
    ctx.translate(x,y);ctx.scale(scale,scale);ctx.clip(k.frame);
    ctx.globalAlpha*=opacity;ctx.globalCompositeOperation='source-over';
    ctx.shadowColor='transparent';ctx.filter='none';ctx.setLineDash(solid);
    mount(ctx,k,labels[lang][hit-1]);
    write(ctx,k,hit,clamp(age/SPAN));
  }finally{ctx.restore()}
}
