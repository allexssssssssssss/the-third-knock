import test from 'node:test';
import assert from 'node:assert/strict';
import {glassLevel} from '../../src/director/glassLevel';
import {high,low} from '../../src/director/glassCurve.generated';

test('glass heights use a finite linear fallback for unsupported inputs',()=>{
 for(const [total,index] of [[0,0],[279,-1],[279,279],[133,.5],[133,133],[412,1],[133,Number.NaN],[279,3]])
  assert.equal(glassLevel(total,index,.25,2,6),3);
 assert.equal(glassLevel(133,0,Number.NaN,2,6),2);
 assert.equal(glassLevel(279,0,1.01,2,6),6);
 assert.equal(glassLevel(279,0,-.01,2,6),2);
 assert.equal(glassLevel(279,0,.7,Infinity,6),6);
 assert.equal(glassLevel(279,0,.7,2,Infinity),2);
 assert.equal(glassLevel(279,0,.7,NaN,NaN),0)
});

for(const [total,s] of [[279,high],[133,low]] as const)test('packed glass '+total+' keeps exact endpoints and monotone, reversible segments',()=>{
 const data=Buffer.from(s,'latin1'),offset=(i:number)=>data.readUInt16LE(i*2);
 assert.equal(offset(0),2*(total+1));assert.equal(offset(total),data.length);
 let moving=0,maxStep=0;
 for(let i=0;i<total;i++){
  const p=offset(i),end=offset(i+1);
  if(p===end)continue;
  moving++;
  assert.ok(end>p+4&&(end-p-4)%3===0);
  // Preserve the live sub-quantum component. Reject a different layout.
  const a=data.readInt16LE(p)/4000+.000013,b=data.readInt16LE(p+2)/4000-.000041;
  const level=(t:number)=>glassLevel(total,i,t,a,b);
  assert.equal(level(0),a);assert.equal(level(1),b);
  assert.equal(glassLevel(total,i,.5,a+1,b),(a+1)*.5+b*.5);
  let t=0,y=a;
  for(let j=p+4;j<=end;j+=3){
   const next=j===end?1:data[j]/256,h=j===end?b:a+data.readInt16LE(j+1)/4000;
   assert.ok(next>t);assert.equal(level(next),h);
   let last=y;
   for(let k=1;k<=8;k++){
    const sample=level(t+(next-t)*k/8);
    assert.ok(sample>=Math.min(y,h)-1e-12&&sample<=Math.max(y,h)+1e-12);
    assert.ok((sample-last)*(h-y)>=-1e-12);
    last=sample
   }
   t=next;y=h
  }
  const seq=Array.from({length:257},(_,j)=>level(j/256));
  for(let j=256;j>0;j--){
   assert.equal(seq[j],level(j/256));
   maxStep=Math.max(maxStep,Math.abs(seq[j]-seq[j-1]))
  }
 }
 assert.ok(moving>total/2&&maxStep<.08)
});
