import test from 'node:test';
import assert from 'node:assert/strict';
import {Game} from '../../src/app/session';
import {testPin,stopReport} from '../../src/ui/drop';
import {SITE,type Inputs} from '../../src/contracts';

function setup(){
 const g=new Game({quick:true,premiere:true,replay:false},{lang:'en',quality:'low',audio:false,stable:true},()=>{});
 g.begin();
 const edit=(change:Partial<Inputs>)=>{
  g.pair.input={...g.pair.input,...change};
  g.test.configure(g.pair.input)
 };
 return {g,d:g.test,edit}
}

test('A measured change follows the rehearsal into the house, not an estimate of fit',()=>{
 const {g,d,edit}=setup();
 assert.equal(testPin(g),'');
 d.go();d.advance(.4);
 assert.ok(d.value.gapM<SITE.portalHeight);
 assert.equal(testPin(g),'');
 d.advance(8);
 const first=d.value.gapM;
 assert.match(testPin(g),/5\.57 m/);
 assert.equal(d.reading.current?.gapM,first);
 edit({work:'hire'});
 assert.match(testPin(g),/Test again/);
 assert.match(stopReport(d)[1],/5\.57 m/);
 d.pull(1);
 const second=d.value.gapM;
 assert.equal(d.reading.deltaM,first-second);
 assert.match(stopReport(d)[0],/reduced by 4\.05 m/);
 assert.match(stopReport(d)[1],/1\.52 m/);
 assert.match(testPin(g),/1\.52 m/);
 const marked=d.reading;
 edit({work:'delay'});
 assert.deepEqual(d.reading,marked);
 edit({work:'accept'});
 d.seek(d.last);
 assert.equal(d.reading.deltaM,second-first);
 assert.match(stopReport(d)[0],/widened by 4\.05 m/);
 assert.match(testPin(g),/5\.57 m/);
});

test('Interrupted pulls, rewinding and repeated drops do not displace a completed stop',()=>{
 const {g,d,edit}=setup();
 d.pull(1);
 const first=d.value.gapM;
 edit({work:'hire'});
 d.pull(.22);d.seek(d.last-1);
 assert.equal(d.reading.current,null);
 edit({care:'repair'});
 assert.equal(d.previous,first);
 d.go();d.advance(8);
 assert.equal(d.value.gapM,0);
 assert.equal(d.previous,first);
 assert.equal(d.reading.deltaM,first);
 assert.match(testPin(g),/Test · closed/);
 assert.match(stopReport(d)[1],/burn through/);
 const measured=d.reading;
 d.go();d.seek(0);
 assert.equal(d.done,false);assert.equal(d.value.gapM,SITE.portalHeight);
 assert.match(testPin(g),/Test · closed/);
 d.pull(1);
 assert.deepEqual(d.reading,measured);
 edit({fabric:'treated'});
 assert.deepEqual(d.reading,measured);
 // A fresh start never inherits the markings of the previous night.
 g.begin();
 assert.equal(d.previous,null);assert.equal(testPin(g),'');
 assert.equal(d.reading.current,null);assert.equal(d.done,false);
});

test('Editing unseen fields cannot reveal a new mark or move a stop between portal widths',()=>{
 const {g,d,edit}=setup();
 d.seek(d.last);
 const marked=d.reading.current;
 const before={...g.pair.input};
 g.pair.input={...before,work:'hire'};
 assert.match(testPin(g),/Test again/);
 assert.equal(d.reading.current,marked);
 edit({portalWidth:before.portalWidth+.1});
 assert.equal(testPin(g),'');
 assert.equal(d.previous,null);
 d.pull(1);
 assert.equal(d.previous,null);
 edit(before);
 assert.equal(testPin(g),'');
 assert.equal(d.previous,null);
});
