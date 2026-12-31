import test from 'node:test';
import assert from 'node:assert/strict';
import {LAST_TICK,NIGHT,type Inputs} from '../../src/contracts';
import {Game} from '../../src/app/session';
import {ECHO_WINDOW_MS,afterFire,outcomes,strips} from '../../src/phonautograph/source';
import {phonautograph} from '../../src/phonautograph';
import {impulse} from '../../src/audio/impulse';
import {examine,bounds} from '../../src/phonautograph/measurement';
import {thirdEcho} from '../../src/thirdEcho';

function completed(change:Partial<Inputs>={},lang:'en'|'ru'='en'){
 const g=new Game({quick:true,replay:false,premiere:true},{lang,quality:'low',audio:false,stable:true},()=>assert.fail());
 g.pair.input={...NIGHT,...change};
 assert.ok(g.pair.run('smoke-first'));
 g.pair.seek(LAST_TICK);g.mode='pair';g.overlay='acoustic';
 g.afterEcho={listener:'box',lining:'velvet'};
 return g
}

test('last knock is sealed until the last frame and outside its dedicated instrument',()=>{
 const g=completed({water:'pump'});
 g.pair.seek(LAST_TICK-1);
 assert.equal(afterFire(g),null);
 assert.equal(outcomes(g),null);
 assert.equal(strips(g)[0],impulse('opera','box','velvet'));
 assert.doesNotMatch(phonautograph(g),/ph-replies/);
 g.pair.seek(LAST_TICK);
 for(const mode of ['salvage','present','memory','ledger','story'] as const){
  g.mode=mode;assert.equal(outcomes(g),null)
 }
 g.mode='pair';g.overlay='finish';assert.equal(outcomes(g),null);
 g.overlay='acoustic';assert.ok(outcomes(g));g.afterEcho=null;
 assert.equal(outcomes(g),null);assert.match(phonautograph(g),/lining:relic/)
});

test('first lens window excludes the dry strike but catches a faint roof return',()=>{
 const dry=impulse('relic','box','velvet');
 const {start}=bounds(ECHO_WINDOW_MS);
 assert.ok(dry[start-1]!==0);
 assert.ok(dry.subarray(start).every(v=>v===0));
 const levels:number[]=[];
 for(const input of [{},{attic:'partition'},{water:'pump'},{work:'hire',fabric:'treated'}] as const){
  const g=completed(input);
  const [a,b]=strips(g);
  assert.deepEqual(a,dry);
  levels.push(examine(b,ECHO_WINDOW_MS).rms)
 }
 assert.equal(levels[0],0);
 assert.ok(levels[1]>0&&levels[1]<levels[2]&&levels[2]<levels[3])
});

test('lab and trial are undisturbed, even when A displayed history before the end',()=>{
 const g=completed({work:'delay',care:'repair',water:'pump'});
 g.pair.history=true;g.listener='rose';g.acousticRoom='relic';
 const {pair:p}=g;
 assert.equal(p.choice.saved,false);
 const before=JSON.stringify([p.input,p.tick,p.guess,p.history,p.split,p.finish,p.alternativeFinish]);
 for(const listener of ['box','rose'] as const)for(const lining of ['velvet','timber'] as const){
  g.afterEcho={listener,lining};
  const [a,b]=strips(g);
  assert.equal(a,thirdEcho(p.base,listener,lining).samples);
  assert.equal(b,thirdEcho(p.choice,listener,lining).samples);
  assert.ok(outcomes(g)![1].returnEnergy>0);
  assert.equal(strips(g)[1],b);
 }
 assert.equal(before,JSON.stringify([p.input,p.tick,p.guess,p.history,p.split,p.finish,p.alternativeFinish]));
 g.afterEcho=null;
 assert.equal(strips(g)[1],impulse('relic','rose','timber'));
});

test('the non-audio comparison names both outcomes without asserting a win',()=>{
 for(const lang of ['en','ru'] as const){
  const g=completed({attic:'partition'},lang);
  const before=JSON.stringify(g),markup=phonautograph(g);
  assert.match(markup,/ph-replies/);
  assert.match(markup,lang==='ru'?/отзвук от крыши/:/faint roof echo/);
  assert.match(markup,lang==='ru'?/Удар без эха/:/No echo/);
  assert.doesNotMatch(markup,/lining:relic|1857|autoplay|<audio/);
  assert.equal(markup.match(/<b>A \+ B<\/b>/g)?.length,2);
  assert.equal(JSON.stringify(g),before)
 }
});

test('a copied design without its breach readings cannot masquerade as an intact portal',()=>{
 const g=completed({work:'delay',care:'repair',water:'pump'});
 const original=g.pair.choice;
 assert.ok(outcomes(g)![1].paths.portalOpenFrac>.2);
 g.pair.choice={...original};
 assert.equal(afterFire(g),null);
 assert.equal(outcomes(g),null);
 g.pair.choice=original;
 assert.ok(outcomes(g)![1].paths.portalOpenFrac>.2)
});
