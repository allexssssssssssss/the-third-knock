import test from 'node:test';
import assert from 'node:assert/strict';
import {BASELINE,FPS,LAST_TICK,NIGHT,ZONES,type Run} from '../../src/contracts';
import {simulate,openStageFire,getRunTelemetry,roofExchange,roofOpening,telemetryByteSize} from '../../src/sim';
import {pathSample} from '../../src/engineering/path';
import {decodeReceipt,encodeReceipt} from '../../src/engineering/receipt';
import {fractureAt} from '../../src/kinetics';
import {Game} from '../../src/app/session';
import {bookmark,replayBookmark} from '../../src/app/revisit';
import {recordFor} from '../../src/printshop/record';

const legacy=simulate({...NIGHT,legacyRoof:true});
const current=simulate(NIGHT);
const oldCode='ttk3-ano000-2_3-12.6-1873-1800-m-500-court6';
const currentCode=oldCode.replace('ttk3','ttk4');
const loss=(r:Run)=>r.events.find(e=>e.kind==='lost'&&e.zone==='roof')!.tick;
function fingerprint(r:Run){
 const z=r.at(LAST_TICK).zones.roof,m=getRunTelemetry(r)!;
 return [z.heat,z.dose,m.massRoof[LAST_TICK],m.exhaustRoof[LAST_TICK],m.box[LAST_TICK]];
}

test('ttk3 keeps the original numerical trajectories on both sides through save, rewind and reload',()=>{
 const g=new Game({quick:false,replay:false},{lang:'ru',quality:'low',stable:true,audio:false},()=>{},()=>{},true);
 for(const code of [oldCode,currentCode,oldCode]){
  assert.ok(replayBookmark(g,code));
  const {base,choice}=g.pair;
  const a=fingerprint(base),b=fingerprint(choice);
  assert.equal(bookmark(g),code);
  const proof=recordFor(g);
  assert.equal(proof.kind,'run');
  assert.equal(proof.code,code);
  assert.equal(loss(base),1561);assert.equal(loss(choice),1510);
  if(code===oldCode){
   // Measured before the additional outlet was introduced.
   assert.deepEqual(a,[.27266365844396007,12.839537696248264,.4322494607893532,
    .0007218590851196697,1.5419118018723876]);
   assert.deepEqual(b,[.2793429299074862,13.42055694998841,.43531321123809047,
    .0007269755659868101,1.5619092451460228]);
   assert.equal(base.input.legacyRoof,true);assert.equal(choice.input.legacyRoof,true);
  }else{
   assert.equal(base.input.legacyRoof,undefined);assert.equal(choice.input.legacyRoof,undefined);
   assert.ok(roofOpening(base,1561)===0&&roofOpening(choice,1561)>0);
   assert.ok(a[0]<.15&&b[0]<.15);
  }
  g.pair.seek(101);
  assert.equal(roofOpening(choice,g.pair.tick),0);
  g.pair.seek(LAST_TICK);
  assert.deepEqual(fingerprint(base),a);assert.deepEqual(fingerprint(choice),b);
  assert.equal(bookmark(g),code);
 }
});

test('the night prefix and exactly three binary equipment bits are required',()=>{
 for(const code of [oldCode,currentCode]){
  const r=decodeReceipt(code)!;
  assert.equal(encodeReceipt(r),code);
  for(const replacement of ['ano','ano00','ano0000','ano002','ano01x','hrt111']){
   assert.equal(decodeReceipt(code.replace('ano000',replacement)),null);
  }
  for(const token of ['court7','constructor','house2'])assert.equal(decodeReceipt(code.replace('court6',token)),null);
  for(const prefix of ['ttk5','ttk04','TTK4','ttk2','ttk1']){
   assert.equal(decodeReceipt(code.replace(/^ttk[34]/,prefix)),null);
  }
  assert.equal(decodeReceipt(code.replace('-1800-','-01800-')),null);
  assert.throws(()=>encodeReceipt({...r,input:{...BASELINE,legacyRoof:true},angle:'house'}),RangeError);
 }
});

test('only an actual support loss in a new trial can open the upper outlet',()=>{
 const t=loss(current);
 assert.deepEqual(legacy.events,current.events);
 assert.equal(current.saved,legacy.saved);
 assert.equal(roofOpening(current,t+24),0);
 assert.ok(roofOpening(current,t+25)>0);
 assert.equal(roofOpening(current,t+87),1);
 assert.equal(roofOpening(current,NaN),0);
 assert.deepEqual(roofExchange(current,t+24.9),roofExchange(current,t+25));
 for(let n=0;n<=t+24;n++)assert.deepEqual(current.at(n),legacy.at(n));
 assert.deepEqual(fractureAt(current,t+44),fractureAt(legacy,t+44));
 const fixed=getRunTelemetry(legacy)!,moving=getRunTelemetry(current)!;
 assert.deepEqual(moving.fire,fixed.fire);
 assert.equal(telemetryByteSize(moving)-telemetryByteSize(fixed),2*(LAST_TICK+1)*8);
 for(const key of Object.keys(fixed) as (keyof typeof fixed)[]){
  const a=fixed[key],b=moving[key];
  if(a instanceof Float64Array&&b instanceof Float64Array){
   assert.deepEqual(a.subarray(0,t+25),b.subarray(0,t+25),key);
  }
 }
 const shut=simulate({...NIGHT,attic:'partition'});
 assert.equal(shut.at(LAST_TICK).zones.hall.damage,'lost');
 assert.deepEqual(shut.events,simulate({...shut.input,legacyRoof:true}).events);
 assert.equal(shut.at(LAST_TICK).zones.roof.damage,'repairable');
 assert.equal(roofOpening(shut,LAST_TICK),0);
 assert.equal(getRunTelemetry(shut)?.roof,undefined);
 // The final tick can itself be the failure. Never compress the remaining fall.
 const late=simulate({...NIGHT,initialFit:.5,work:'hire',care:'repair'});
 assert.equal(loss(late),LAST_TICK);assert.equal(roofOpening(late,LAST_TICK),0);
 assert.ok(fractureAt(late,LAST_TICK).lampImpact!>LAST_TICK);
});

test('the new vent conserves tracer and cooling changes only subsequent thermal exposure',()=>{
 let fraction=0,extra=0;
 const m=getRunTelemetry(current)!;
 for(let n=0;n<=LAST_TICK;n++){
  const x=roofExchange(current,n),path=pathSample(current,n);
  assert.ok(x.opening>=fraction&&x.opening<=1);
  assert.equal(x.opening,roofOpening(current,n));
  assert.equal(x.exhaustPerSec,path.ratePerSec.exhaustRoof);
  assert.ok(x.extraPerSec>=0&&x.extraPerSec<=x.exhaustPerSec&&x.coolingPerSec>=0);
  assert.equal(x.extraPerSec>0,x.opening>0);
  assert.equal(x.coolingPerSec>0,x.opening>0);
  fraction=x.opening;extra+=x.extraPerSec/FPS;
  assert.ok(Math.abs(path.cumulative.residual)<1e-10);
  for(const z of ZONES)assert.ok(Math.abs(path.zoneResidual[z])<1e-12);
  assert.ok(m.massRoof[n]>=0);
  if(n===0)continue;
  const f=current.at(n),prev=current.at(n-1);
  assert.ok(f.zones.roof.dose>=prev.zones.roof.dose);
  // Recover the normal vent from the previous mass and this tick's exchange.
  const available=m.massRoof[n-1]+m.hallToRoof[n]-m.roofToHall[n];
  assert.ok(Math.abs(x.exhaustPerSec-x.extraPerSec-.05*available)<1e-12);
  if(x.opening>0){
   const after=f.zones.roof.heat;
   assert.ok(Math.abs(x.coolingPerSec-.11*x.opening*(after+x.coolingPerSec/FPS))<1e-12);
  }
 }
 const z=current.at(LAST_TICK).zones.roof;
 assert.ok(extra>0&&m.fire[LAST_TICK]<.001);
 assert.equal(z.damage,'lost');assert.ok(z.heat<legacy.at(LAST_TICK).zones.roof.heat);
 assert.ok(Math.abs(z.heat-.1410579713470238)<1e-12);
 assert.ok(Math.abs(m.massRoof[LAST_TICK]-.29881605888278223)<1e-12);
 const at=roofExchange(current,1618);
 roofExchange(legacy,1800);roofExchange(current,0);
 assert.deepEqual(roofExchange(current,1618),at);
});

test('the open chronicle and both early receipt families retain their recorded readings',()=>{
 const v1=simulate(BASELINE),v2=simulate({...BASELINE,seating:'cane',aisles:'side',drape:'short'});
 const history=openStageFire();
 assert.deepEqual(fingerprint(v1),[.69008412360254,14.73593027896344,.5682241179021167,
   .0009489375444048129,1.7268078183326934]);
 assert.deepEqual(fingerprint(v2),[.5213778076970825,10.30455096992447,.4940159526595428,
   .0008250094817240853,1.5039111158477771]);
 assert.deepEqual(fingerprint(history),[.2942019880936503,15.10555498593117,.4409083277285609,
   .0007363194426999778,1.620825618506643]);
 for(const r of [v1,v2,legacy,history]){
  const x=roofExchange(r,LAST_TICK);
  assert.equal(x.opening+x.extraPerSec+x.coolingPerSec,0);
  assert.ok(x.exhaustPerSec>0);
  assert.equal(getRunTelemetry(r)?.roof,undefined);
 }
});
