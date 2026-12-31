import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {Matrix4} from 'three';
import {NIGHT,LAST_TICK,FPS} from '../../src/contracts';
import {simulate} from '../../src/sim';
import {historyView} from '../../src/director/score';
import {flowAt, type Flow} from '../../src/director/transport';
import {reading} from '../../src/director/thermal';
import {Fire,RAIL_FLAME} from '../../src/director/fire';
import {FoldFire,foldPower,foldSeats} from '../../src/director/foldFire';
import {DOSE_REPAIRABLE} from '../../src/sim/constants';

test('visible contact progresses from the left stage return to the knot, opposite return and valance',()=>{
 assert.equal(foldSeats[0][3],DOSE_REPAIRABLE.stage);
 const starts=foldSeats.map(([, , ,a])=>a);
 assert.ok(starts.every((x,i)=>!i||x>starts[i-1]));
 for(let i=0;i<foldSeats.length;i++){
  const [, ,z,a,b,,,depth]=foldSeats[i],d=(a+b)*.5;
  assert.ok(z+depth/2<0);
  assert.equal(foldPower(i,a,1,1),0);assert.equal(foldPower(i,b,1,1),0);
  assert.equal(foldPower(i,d,.07,1),0);assert.equal(foldPower(i,d,.88,0),0);
  assert.ok(foldPower(i,d,.69,.74)>.8)
 }
});
test('in the historical run a burning fold is visible before the first free flame on either bank',()=>{
 const fire=new Fire('low');
 const at=(t:number)=>{
  const view=historyView(t),flow=flowAt(view)!;
  fire.fronts.apply(flow,view.fall.hall);
  const {heat,dose}=flow.frame.zones.stage;
  return {fold:foldPower(0,dose,heat,reading(flow).fire),
          banks:fire.fronts.peaks.map(power=>power>RAIL_FLAME[0])}
 };
 try{
  assert.deepEqual(at(113.55),{fold:0,banks:[false,false]});
  const first=at(114.28);
  assert.ok(first.fold>.10);
  assert.deepEqual(first.banks,[false,false]);
  assert.deepEqual(at(115.55).banks,[true,false]);
  assert.deepEqual(at(117.36).banks,[true,true]);
  assert.deepEqual(at(114.28),first);
  assert.deepEqual(at(135),{fold:0,banks:[false,false]})
 }finally{fire.dispose()}
});
for(const q of ['high','low'] as const)test(q+' • stage contact is confined, reversible and hidden under extinguished or absent fabric',()=>{
 const fire=new Fire(q),patch=new FoldFire(q,fire.turbulence);
 const m=patch.mesh,pose=new Matrix4(),im=m.instanceMatrix.array,col=m.instanceColor!.array;
 const saved=simulate({...NIGHT,initialFit:1,care:'repair',fabric:'treated'});
 const at=(tick:number):Flow=>({run:saved,frame:saved.at(tick),phase:tick/FPS,scale:1});
 const visit=(f?:Flow,draw=true)=>{
  const power=f?reading(f).fire:0;
  patch.apply(f,power,draw);
  assert.equal(m.visible,m.count>0);
  for(let i=0;i<m.count;i++){
   m.getMatrixAt(i,pose);
   assert.ok(pose.elements[14]+pose.elements[10]*.5<-.38);
   assert.ok(col[3*i]>0&&col[3*i]<=1)
  }
  return [m.count,...im.slice(0,m.count*16),...col.slice(0,m.count*3)]
 };
 try{
  assert.equal(m.material.uniforms.grain.value,fire.turbulence);
  const burning=flowAt(historyView(115.55))!;
  const active=visit(burning);assert.ok(active[0]>=2);
  for(const t of [0,1.8,18,46,109,113.5,114,119,123,129.1,146])assert.deepEqual(visit(flowAt(historyView(t))),[0],String(t));
  assert.ok(visit(flowAt(historyView(114.6)))[0]===1);
  assert.deepEqual(visit(burning,false),[0]);
  assert.deepEqual(visit({...burning,scale:0}),[0]);
  assert.deepEqual(visit(at(LAST_TICK)),[0]);
  assert.deepEqual(visit(burning),active);
  assert.deepEqual(visit(),[0]);
  assert.deepEqual(visit(burning),active)
 }finally{patch.dispose();fire.dispose()}
});
