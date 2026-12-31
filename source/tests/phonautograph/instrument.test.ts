import test from 'node:test';
import assert from 'node:assert/strict';
import {impulse,trace,SPAN,SAMPLE_RATE} from '../../src/audio/impulse';
import {Game} from '../../src/app/session';
import {phonautograph} from '../../src/phonautograph';
import {bounds,examine,etching,ordinate,tip,reading,END_MS,COUNT} from '../../src/phonautograph/measurement';

test('40 ms aperture stays inside the record at both ends',()=>{
  assert.equal(END_MS,SPAN*1000);assert.equal(COUNT,.04*SAMPLE_RATE);
  assert.deepEqual(bounds(-1),bounds(0));assert.deepEqual(bounds(3000),bounds(END_MS));
  assert.deepEqual(bounds(0),{ms:0,left:0,start:0,end:960,offset:0});
  assert.deepEqual(bounds(END_MS),{ms:2400,left:2360,start:56640,end:57600,offset:1});
  for(let ms=0;ms<=END_MS;ms++){
    const {start,end,offset}=bounds(ms);
    assert.equal(end-start,COUNT);assert.ok(start>=0&&end<=SPAN*SAMPLE_RATE);
    assert.ok(Math.abs(start+offset*COUNT-ms*24)<1e-9);
  }
});
test('RMS uses the original samples with no transducer gain or per-view scaling',()=>{
  const arr=impulse('opera','rose','timber');
  for(const ms of [0,1,19,20,42,176,500,722,1011,1872,2390,2400]){
    const from=24*Math.max(0,Math.min(2360,ms-20));
    const part=arr.slice(from,from+960);
    const {rms}=examine(arr,ms);
    assert.equal(rms,Math.sqrt(part.reduce((sum,v)=>sum+v*v,0)/960));
    assert.ok(rms>0);assert.ok(parseFloat(reading(rms,false))>0);
  }
  assert.equal(reading(0,true),'0 · тишина');
  assert.equal(reading(0,false),'0 · silent');
  assert.ok(parseFloat(reading(1e-14,false))>0);
});
test('both positions have distinct responses, except for the isolated strike',()=>{
  for(const lining of ['timber','velvet'] as const){
    assert.notDeepEqual(impulse('opera','rose',lining),impulse('opera','box',lining));
    assert.deepEqual(impulse('relic','rose',lining),impulse('relic','box',lining));
  }
});
for(const listener of ['box','rose'] as const){
  test(listener+' / comparison, direct arrival and exact silence in ruins',()=>{
    const a=impulse('opera',listener,'velvet'),v=impulse('opera',listener,'velvet');
    const b=impulse('opera',listener,'timber'),r=impulse('relic',listener,'timber');
    assert.deepEqual(a,v);assert.deepEqual(etching(a),etching(v));assert.notDeepEqual(a,b);
    assert.deepEqual(a.slice(0,216),r.slice(0,216));assert.ok(examine(r,0).rms>0);
    assert.equal(examine(r,205).rms,0);
    for(const t of [600,1100,2200,2400]){
      assert.ok(examine(b,t).rms>examine(a,t).rms);
      assert.equal(examine(a,t).rms,examine(v,t).rms);
      assert.equal(examine(r,t).rms,0);
    }
  });
  test(listener+' / signed peaks retain their time and the tip retraces the same path',()=>{
    for(const samples of [impulse('opera',listener),impulse('opera',listener,'timber'),impulse('relic',listener)]){
      const original=samples.slice(),e=etching(samples),peaks=trace(samples,2400);
      assert.equal(tip(e,0),.5);assert.equal(e.x[0],0);assert.equal(e.x.at(-1),1);
      assert.equal(tip(e,1),e.y.at(-1));
      for(let j=0;j<peaks.length;j++){
        const start=j*24,values=original.slice(start,start+24);
        const index=values.findIndex(v=>Math.abs(v)===Math.max(...values.map(Math.abs)));
        assert.equal(e.x[j+1],(start+index)/samples.length);
        assert.equal(e.y[j+1],ordinate(peaks[j]));
        assert.equal(tip(e,e.x[j+1]),e.y[j+1]);
        assert.ok(e.y[j+1]>0&&e.y[j+1]<1);
      }
      const t=.15739,first=tip(e,t);tip(e,.8);assert.equal(tip(e,t),first);
      assert.deepEqual(samples,original);
    }
  });
}
test('a common monotone signed curve, no offset or artificial tail',()=>{
  let prev=1;
  for(let i=-1000;i<=1000;i++){
    const y=ordinate(i/1000);assert.ok(y<prev);prev=y;
    assert.ok(Math.abs(y+ordinate(-i/1000)-1)<1e-12);
  }
  assert.ok(etching(new Float32Array(57600)).y.every(y=>y===.5));
});
test('RU/EN markup does not depend on the DOM, alter Game or start audio',()=>{
  for(const lang of ['ru','en'] as const){
    const g=new Game({quick:false,replay:false},{quality:'high',audio:false,lang,stable:true},()=>assert.fail());
    const before=JSON.stringify(g),html=phonautograph(g);
    assert.equal(JSON.stringify(g),before);
    assert.match(html,lang==='ru'?/Фоноавтограф/:/Phonautograph/);
    assert.deepEqual([...html.matchAll(/data-act="([^"]+)"/g)].map(m=>m[1]),
      ['sound','hear:box','hear:rose','lining:timber','lining:velvet','lining:relic','strike:0','strike:1']);
    assert.doesNotMatch(html,/autoplay|<audio|data-act="close"/);
    assert.equal(html.match(/<canvas/g)?.length,4);assert.match(html,/role="slider"/);
  }
});
