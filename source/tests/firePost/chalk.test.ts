import assert from 'node:assert/strict';
import test from 'node:test';
import {Vector3} from 'three';
import {NIGHT,selected,type Inputs} from '../../src/contracts';
import {simulate,computeEstimate,getRunTelemetry} from '../../src/sim';
import {drawSegment,strokeFor,markAt,fractionAt,projectStave,chalkPoint} from '../../src/firePost/chalk';
import {viewFor} from '../../src/app/experiment';
import {Lens} from '../../src/director/camera';
import {createProtection} from '../../src/protection';

test('Chalk inverts every measured draw in all affordable bills without rewriting the pump history',()=>{
 let bills=0,pumps=0,strokes=0;
 const endings=new Set<number>();
 for(const work of ['accept','delay','hire'] as const)for(const care of ['neglect','inspect','repair'] as const)
 for(const fabric of ['ordinary','treated'] as const)for(let k=0;k<8;k++){
  const i:Inputs={...NIGHT,work,care,fabric,...(k&1?{store:selected.store}:{}),...(k&2?{water:selected.water}:{}),...(k&4?{attic:selected.attic}:{})};
  if(computeEstimate(i).cost>65)continue;
  const r=simulate(i),record=getRunTelemetry(r)!.service!.reserve,original=record.slice();
  bills++;
  const s=drawSegment(r);
  if(!i.water){assert.equal(s,null);continue}
  assert.ok(s);
  pumps++;endings.add(s.empty);
  assert.equal(drawSegment(r),s);
  assert.equal(strokeFor(s,NaN),null);assert.equal(strokeFor(s,Infinity),null);
  assert.equal(strokeFor(s,2),s.full);assert.equal(strokeFor(s,-1),s.empty);
  assert.equal(record[s.full],1);assert.equal(record[s.empty],0);
  for(let t=s.full;t<=s.empty;t++){
   const v=record[t]!;
   assert.equal(strokeFor(s,v),t);
   if(t<s.empty){
    assert.equal(strokeFor(s,.7*v+.3*record[t+1]!),t);
    assert.equal(strokeFor(s,.3*v+.7*record[t+1]!),t+1)
   }
   strokes++
  }
  assert.deepEqual(record,original)
 }
 assert.equal(bills,105);assert.equal(pumps,47);assert.ok(endings.size>=3);
 console.log({bills,pumps,strokes,distinctEndings:endings.size})
});

for(const q of ['high','low'] as const)test('Perspective and horizontal water on the actual moving ' + q + ' tank',()=>{
 const i:Inputs={...NIGHT,water:'pump'},run=simulate(i);
 const deck=createProtection(q),lens=new Lens();
 const rig=deck.root.getObjectByName('water_pump_group')!;
 const surface=deck.root.getObjectByName('water_tank_water')!;
 const s=drawSegment(run)!;
 const world=(reserve:number)=>{
  const p=chalkPoint(q,reserve);
  return new Vector3(p.x,p.y,p.z).applyMatrix4(rig.matrixWorld)
 };
 let worst=0,centering=0;
 try{
  for(const [w,h] of [[1920,1080],[320,568],[1280,720],[568,320]]){
   const shot={pos:[9.08,1.77,-3.6],look:[7.95,.94,-1.89],fov:64,roll:0,mask:0} as const;
   lens.set({...shot,pos:[...shot.pos],look:[...shot.look]},w!,h!);
   for(const t of [0,s.full,253,443,600,926,927,928,1255,1800,600,0]){
    const f=s.reserve[t]!;
    deck.apply(viewFor(run,t),i,{reserve:f,delivery:0});
    deck.root.updateMatrixWorld(true);
    const line=projectStave(q,rig.matrixWorld,lens.camera,w!,h!);
    assert.ok(line);
    if(f>0){
     const y=new Vector3(0,.008,0).applyMatrix4(surface.matrixWorld).y;
     assert.ok(Math.abs(y-world(f).y)<1e-7)
    }
    for(const level of [0,.025,.5,.75,.995,1,f]){
     const p=markAt(line,level),actual=world(level).project(lens.camera);
     const err=Math.hypot(p.x-(actual.x+1)*w!/2,p.y-(1-actual.y)*h!/2);
     worst=Math.max(worst,err);
     assert.ok(Math.abs(fractionAt(line,p.x,p.y)-level)<1e-11);
     if(level===.5)centering=Math.max(centering,Math.abs((line.full.y+line.empty.y)/2-p.y))
    }
   }
   lens.set({...shot,pos:[...shot.pos],look:[9.08,1.77,-5]},w!,h!);
   assert.equal(projectStave(q,rig.matrixWorld,lens.camera,w!,h!),null)
  }
  assert.ok(worst<.00001);assert.ok(centering>10);
  console.log(q,{worst,centering})
 }finally{deck.dispose()}
});
