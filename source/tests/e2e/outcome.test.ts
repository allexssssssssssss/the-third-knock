import assert from 'node:assert/strict';
import test from 'node:test';
import {Game} from '../../src/app/session';
import {NIGHT,LAST_TICK} from '../../src/contracts';
import {finish} from '../../src/ui/pair';
import {drawing} from '../../src/ui/drawing';
import {ledger} from '../../src/ui/studio';
const fresh=(quick:boolean)=>new Game({quick,replay:false},{lang:'en',quality:'low',stable:true,audio:false},()=>{},()=>{},true);

test('ordinary and short entrances disclose the inspection and any preselected carpenter',()=>{
 const normal=fresh(false),brief=fresh(true);
 assert.equal(normal.pair.estimate.cost,10);
 assert.match(ledger(normal),/data-act="station:service"[^>]*aria-label="The original plan includes 10 coins for curtain inspections[^>]*>Inspection · 10 coins/);
 normal.station='service';
 assert.match(ledger(normal),/The original plan sets aside 10 coins for inspections\. They slow wear on the rails/);
 brief.begin();assert.equal(brief.pair.estimate.cost,40);assert.match(ledger(brief),/10 coins for inspection and 30 for a second carpenter/);
 assert.equal((drawing(NIGHT).match(/data-mark=/g)??[]).length,3);
 assert.equal((drawing(NIGHT).match(/data-bench=/g)??[]).length,24)
});
test('the outcome separates both runs, repair from loss, and moved scenery from the lost stage',()=>{
 const g=fresh(false),p=g.pair;g.mode='pair';
 p.input={...NIGHT,store:'depot',water:'pump',attic:'partition'};
 p.run('mark-first');p.seek(LAST_TICK);
 const item=finish(g);
 assert.match(item,/Base design/);assert.match(item,/Your design/);
 assert.match(item,/You moved the spare/);
 assert.ok(!item.includes('library'));assert.ok(!item.includes('→'));
 assert.equal((item.match(/data-state="lost"/g)??[]).length,4);
 assert.equal((item.match(/data-state="repairable"/g)??[]).length,2);
 assert.match(item,/Prediction missed/);assert.match(item,/2\.77 s/);
 assert.match(item,/10 coins/);assert.match(item,/45 coins/);
 p.input={...NIGHT};p.run('mark-first');p.seek(LAST_TICK);
 assert.doesNotMatch(finish(g),/data-act="first"/);
 g.mode='salvage';assert.doesNotMatch(finish(g),/class="outcomes"/)
})
