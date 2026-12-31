import test from 'node:test';
import assert from 'node:assert/strict';
import {impulse,SPAN,SAMPLE_RATE,TRANSDUCER_GAIN} from '../../src/audio/impulse';
import {ordinate,tip} from '../../src/phonautograph/measurement';
import {paintTrace} from '../../src/ui/sootTrace';

// Inspect the actual vector commands without adding a DOM or canvas package.
// The browser pixel checks were run separately in C40.
class Path {
  static count=0;
  points:number[][]=[];
  constructor(){Path.count++}
  moveTo(x:number,y:number){this.points.push([x,y])}
  lineTo(x:number,y:number){this.points.push([x,y])}
  rect(){} roundRect(){} arc(){} closePath(){}
}
class Recorder {
  globalAlpha=1;
  depth=0;
  alpha=1;
  label='';
  pen=[0,0];
  lastTranslation=[0,0];
  scaleX=0;
  written=0;
  ink:Path|null=null;
  strokes=0;
  save(){this.depth++}
  restore(){this.depth--}
  translate(x:number,y:number){this.lastTranslation=[x,y]}
  scale(x:number){this.scaleX=x}
  clip(){if(this.depth===2)this.written=this.scaleX}
  rotate(){} setLineDash(){} fillRect(){}
  createLinearGradient(){return {addColorStop(){}}}
  fill(path:Path){
    if(path.points.length===5&&path.points[0][0]===0)this.pen=this.lastTranslation;
  }
  fillText(label:string){this.label=label;this.alpha=this.globalAlpha}
  stroke(path:Path){
    this.strokes++;
    if(path.points.length>10)this.ink=path;
  }
}
function close(actual:number,expected:number,eps=1e-7){
  assert.ok(Math.abs(actual-expected)<eps,actual+' vs '+expected);
}
function capture(c:Recorder,w:number,h:number,hit:1|2,t:number,lang:'en'='en'){
  c.ink=null;c.strokes=0;c.globalAlpha=1;c.written=0;c.label='';
  paintTrace(c as unknown as CanvasRenderingContext2D,13,22,w,h,hit,t,lang);
  assert.equal(c.depth,0);
  return c.ink as Path|null;
}

for(const hit of [1,2] as const)test('strike '+(hit+1)+' uses only signed original samples, one scale, real pen contact and reversible timing',()=>{
  const previous=Object.getOwnPropertyDescriptor(globalThis,'Path2D');
  Object.defineProperty(globalThis,'Path2D',{value:Path,configurable:true});
  try{
    const raw=impulse(hit===1?'opera':'relic'),before=raw.slice();
    for(const [w,h] of [[224,58],[320,72],[405,82]]){
      const c=new Recorder(),end=capture(c,w,h,hit,SPAN)!;
      assert.equal(c.label,hit===1?'II · Auditorium':'III · Ruins');
      const pts=end.points,left=pts[0][0],length=pts.at(-1)![0]-left;
      const x=Float64Array.from(pts,p=>(p[0]-left)/length);
      const y=Float64Array.from(pts,p=>(p[1]-12)/40);
      assert.ok(left>0&&left+length<w*80/h);
      close(x[0],0);close(y[0],.5);close(x.at(-1)!,1);
      for(let j=1;j<x.length;j++){
        assert.ok(x[j]>x[j-1]);
        const index=Math.min(raw.length-1,Math.round(x[j]*raw.length));
        if(j<x.length-1)close(x[j]*raw.length,index);
        close(y[j],ordinate(Math.fround(raw[index]*TRANSDUCER_GAIN)));
      }
      if(hit===2){
        const silent=4440/SAMPLE_RATE/SPAN;
        const i=x.findIndex(t=>Math.abs(t-silent)<1e-8);
        assert.ok(i>0&&y[i-1]!==.5);
        assert.ok(y.slice(i).every(v=>v===.5));
      }else{
        assert.ok(y.some((v,i)=>x[i]>.25&&Math.abs(v-.5)>.01));
      }
      const paths=Path.count;
      for(const age of [2.4,.16,.185,1.3,3.8,.28,0,-.23,-.415,1.3]){
        const line=capture(c,w,h,hit,age,'en');
        const f=Math.max(0,Math.min(1,age/SPAN));
        assert.equal(line,f>0?end:null);
        close(c.written,length*f);
        close(c.pen[0],left+length*f);
        close(c.pen[1],12+40*tip({x,y},f));
        assert.equal(c.label,hit===1?'II · Auditorium':'III · Ruins');
        if(age===-.415)close(c.alpha,.5);
        if(age===3.8)assert.ok(c.alpha>0&&c.alpha<1);
      }
      assert.equal(Path.count,paths,'no new paths while writing or seeking');
      for(const t of [-1,-.60,4.15,7]){
        capture(c,w,h,hit,t);assert.equal(c.strokes,0);assert.equal(c.label,'');
      }
    }
    assert.deepEqual(raw,before);
  }finally{
    if(previous)Object.defineProperty(globalThis,'Path2D',previous);
    else Reflect.deleteProperty(globalThis,'Path2D');
  }
});
