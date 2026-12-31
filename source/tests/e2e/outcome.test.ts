import assert from 'node:assert/strict';
import test from 'node:test';
import {Game} from '../../src/app/session';
import {NIGHT,LAST_TICK} from '../../src/contracts';
import {finish} from '../../src/ui/pair';
import {drawing} from '../../src/ui/drawing';
import {ledger} from '../../src/ui/studio';
const fresh=(quick:boolean)=>new Game({quick,replay:false},{lang:'ru',quality:'low',stable:true,audio:false},()=>{},()=>{},true);

test('ordinary and short entrances disclose the inspection and any preselected carpenter',()=>{
 const normal=fresh(false),brief=fresh(true);
 assert.equal(normal.pair.estimate.cost,10);
 assert.match(ledger(normal),/data-act="station:service"[^>]*aria-label="В исходной смете осмотр занавеса за 10 монет[^>]*>Осмотр · 10 мон\./);
 normal.station='service';
 assert.match(ledger(normal),/В исходной смете 10 монет на осмотр\. Он замедляет износ направляющей/);
 brief.begin();assert.equal(brief.pair.estimate.cost,40);assert.match(ledger(brief),/осмотр за 10 и второй мастер за 30/);
 assert.equal((drawing(NIGHT).match(/data-mark=/g)??[]).length,3);
 assert.equal((drawing(NIGHT).match(/data-bench=/g)??[]).length,24)
});
test('the outcome separates both runs, repair from loss, and moved scenery from the lost stage',()=>{
 const g=fresh(false),p=g.pair;g.mode='pair';
 p.input={...NIGHT,store:'depot',water:'pump',attic:'partition'};
 p.run('mark-first');p.seek(LAST_TICK);
 const item=finish(g);
 assert.match(item,/Базовый проект/);assert.match(item,/Ваш проект/);
 assert.match(item,/Запасные декорации вы успели вывезти/);
 assert.ok(!item.includes('библиотек'));assert.ok(!item.includes('→'));
 assert.equal((item.match(/data-state="lost"/g)??[]).length,4);
 assert.equal((item.match(/data-state="repairable"/g)??[]).length,2);
 assert.match(item,/Прогноз не сбылся/);assert.match(item,/2,77 с/);
 assert.match(item,/10 мон\./);assert.match(item,/45 мон\./);
 p.input={...NIGHT};p.run('mark-first');p.seek(LAST_TICK);
 assert.doesNotMatch(finish(g),/data-act="first"/);
 g.mode='salvage';assert.doesNotMatch(finish(g),/class="outcomes"/)
})
