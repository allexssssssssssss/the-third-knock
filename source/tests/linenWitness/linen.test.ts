import test from 'node:test';
import assert from 'node:assert/strict';
import {drawLinen} from '../../src/linenWitness';

// Standalone Node tests. Compare the actual vector commands, not rendered fixtures.
class Path{
 points:(string|number)[]=[];
 moveTo(...p:number[]){this.points.push('move',...p)}
 lineTo(...p:number[]){this.points.push('line',...p)}
 quadraticCurveTo(...p:number[]){this.points.push('quadratic',...p)}
 bezierCurveTo(...p:number[]){this.points.push('cubic',...p)}
 rect(...p:number[]){this.points.push('rect',...p)}
 closePath(){this.points.push('close')}
}
const previous=Object.getOwnPropertyDescriptor(globalThis,'Path2D');
test.before(()=>Object.defineProperty(globalThis,'Path2D',{value:Path,configurable:true}));
test.after(()=>{if(previous)Object.defineProperty(globalThis,'Path2D',previous);else Reflect.deleteProperty(globalThis,'Path2D')});
class Gradient{
 stops:(number|string)[]=[];
 constructor(readonly coordinates:number[]){}
 addColorStop(q:number,c:string){this.stops.push(q,c)}
}
class Probe{
 log:{op:string,style:string|Gradient,path:Path,width:number,alpha:number}[]=[];
 stack:object[]=[];
 globalAlpha=1;
 strokeStyle:string|Gradient='red';fillStyle:string|Gradient='blue';
 lineCap='square';lineJoin='bevel';lineWidth=4;
 factors=[1,1];dash=[2,1];
 save(){
  const {stack,log,...state}=this;
  stack.push(state)
 }
 restore(){Object.assign(this,this.stack.pop())}
 setLineDash(d:number[]){this.dash=d}
 scale(x:number,y:number){this.factors=[x,y]}
 createLinearGradient(...coordinates:number[]){return new Gradient(coordinates)}
 stroke(p:Path){this.record('stroke',this.strokeStyle,p)}
 fill(p:Path){this.record('fill',this.fillStyle,p)}
 fillRect(...p:number[]){const path=new Path();path.rect(...p);this.fill(path)}
 clip(p:Path){this.record('clip','',p)}
 record(op:string,style:string|Gradient,path:Path){
  this.log.push({op,style,path,width:this.lineWidth,alpha:this.globalAlpha})
 }
}
function draw(soot:number,side:0|1,w=130,h=72){
 const p=new Probe();
 drawLinen(p as unknown as CanvasRenderingContext2D,w,h,soot,side);
 const log=p.log;p.log=[];
 assert.deepEqual(p,new Probe());
 return log
}
test('Exact replay after other samples, sizes, and fabric sides',()=>{
 for(const [w,h] of [[66,35],[82,44],[130,72]]){
  const first=draw(.1652,0,w,h);
  draw(.0211,1);draw(1,0,66,35);
  assert.deepEqual(draw(.1652,0,w,h),first);
  assert.notDeepEqual(draw(0,0,w,h),draw(0,1,w,h))
 }
});
test('Both fabric sides share exactly one transfer pattern and use the unscaled field value',()=>{
 const pattern=draw(.1652,0).filter(x=>x.alpha<1).map(({alpha,...r})=>r);
 assert.ok(pattern.length>1);
 for(const side of [0,1] as const)for(const value of [.0211,.0419,.0964,.1652,.3,.9]){
  const ink=draw(value,side,66,35).filter(x=>x.alpha<1);
  assert.ok(ink.every(x=>x.alpha===value));
  assert.deepEqual(ink.map(({alpha,...r})=>r),pattern)
 }
});
test('The unsampled swatch stays clean. Only the clipped cloth touches the canvas',()=>{
 const clean=draw(0,0);
 assert.ok(clean.every(x=>x.alpha===1));
 assert.equal(clean.filter(x=>x.op==='clip').length,2);
 assert.equal(clean[0].op,'clip');
 assert.deepEqual(clean[0].path.points,['rect',0,0,128,68]);
 assert.ok(draw(.1,0).length>clean.length);
 for(const v of [NaN,-.3,Infinity])assert.deepEqual(draw(v,0),clean);
 assert.deepEqual(draw(1.25,1),draw(1,1));
 for(const n of [0,-1,NaN,Infinity])assert.equal(draw(.1,0,n,35).length,0)
})
