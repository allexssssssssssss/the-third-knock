import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../../src/app/session';
import { BASELINE,LAST_TICK,ZONES,type Inputs } from '../../src/contracts';
import { decodeReceipt } from '../../src/engineering/receipt';
import { simulate } from '../../src/sim';
import { recordFor } from '../../src/printshop/record';
import { mount } from '../../src/printshop/press';
import { downloadPair,makeCard } from '../../src/printshop';

function game(input:Partial<Inputs>={},lang:'ru'|'en'='ru'){
  const g=new Game({quick:true,replay:false},{lang,quality:'high',stable:true,audio:false},()=>{},undefined,true);
  g.pair.input={...BASELINE,...input};
  g.pair.guess=lang==='ru'?'mark-first':'smoke-first';
  assert.ok(g.run());
  g.pair.seek(LAST_TICK);
  return g;
}

test('public API and uncropped, isotropic mount',()=>{
  assert.equal(typeof makeCard,'function');assert.equal(typeof downloadPair,'function');
  for(const [w,h] of [[390,844],[430,932],[768,1024],[1024,768],[1280,720],[2400,600],[1,1]]){
    const m=mount(w,h);
    assert.ok(Math.abs(m.width/m.height-w/h)<1e-9);
    assert.ok(m.x>=60&&m.y>=60&&m.x+m.width<=1340&&m.y+m.height<=895);
  }
});

const fixtures:[string,Partial<Inputs>,string,number|null,number|null,number|null][]=[
  ['save',{work:'delay',care:'repair',fabric:'treated'},'saved',13,347,null],
  ['boxes',{work:'hire'},'boxes',25,null,484],
  ['loss',{},'nothing',null,null,452],
  ['price only',{initialFit:1,work:'hire'},'nothing',null,null,484],
  ['smoulder',{work:'delay',fabric:'treated'},'smoulder',13,null,487]
];
for(const lang of ['ru','en'] as const)for(const [name,input,verdict,div,mark,smoke] of fixtures){
  test(lang+' / '+name,()=>{
    const g=game(input,lang),p=g.pair,r=p.choice,before=JSON.stringify(g);
    const d=recordFor(g);
    assert.equal(JSON.stringify(g),before);
    assert.equal(d.kind,'run');
    assert.equal(p.verdict,verdict);
    assert.deepEqual([p.divergence,r.markTick,r.smokeTick],[div,mark,smoke]);
    assert.ok(d.divergence.startsWith(div===null?'0 ·':(lang==='ru'?'Такт ':'Tick ')+div+' ·'));
    if(name==='price only'){
      assert.equal(p.stats.costOnlyNullResult,true);
      assert.match(d.divergence,/\+18 /);
      assert.equal(d.title,lang==='ru'?'Ложи уцелели':'The boxes survived');
    }
    const no=lang==='ru'?'нет':'none';
    assert.equal(d.events[2][1],[mark??no,smoke??no].join(' / '));
    const chalk=lang==='ru'?'Край у мела':'Edge at chalk',box=lang==='ru'?'Дым в ложе':'Smoke in the box';
    assert.equal(d.events[0][1],lang==='ru'?chalk:box);
    assert.equal(d.events[1][1],mark===null?box:chalk);
    assert.equal(d.terms[4][1].split(' ')[0],String(r.estimate.cost));
    assert.match(d.terms[5][1],r.estimate.delayDays?/6 (сентября|September)/:/16 (августа|August)/);
    const labels=lang==='ru'?{lost:'Утрачено',intact:'Цело',repairable:'Нужен ремонт'}:
      {lost:'Lost',intact:'Intact',repairable:'Needs repair'};
    ZONES.forEach((z,j)=>assert.deepEqual(d.zones[j].slice(1),
      [p.base,r].map(run=>labels[run.at(LAST_TICK).zones[z].damage])));
    assert.ok(d.code);
    assert.match(d.code,/^ttk1-[a-zA-Z0-9._-]+$/);
    assert.deepEqual(decodeReceipt(d.code),{input:r.input,tick:LAST_TICK,guess:p.guess,split:p.split,angle:p.angle});
  });
}

test('print references the committed run and final tick, independent of draft and playhead',()=>{
  const g=game({seed:4294967295,initialFit:.5,portalWidth:13.2,work:'delay',care:'neglect',fabric:'treated'},'en');
  const p=g.pair;p.angle='stage';p.split=.975;p.seek(1);
  p.input={...BASELINE};
  const d=recordFor(g);assert.equal(d.kind,'run');assert.ok(d.code);
  const receipt=decodeReceipt(d.code)!;
  assert.deepEqual(receipt,{input:p.choice.input,tick:LAST_TICK,guess:'smoke-first',angle:'stage',split:.975});
  assert.deepEqual(simulate(receipt.input).at(receipt.tick),p.choice.at(LAST_TICK));
  assert.equal(p.tick,1);
  const readCode=()=>{
    const card=recordFor(g);
    assert.equal(card.kind,'run');
    return card.code;
  };
  p.split=0;assert.equal(readCode(),null);
  p.split=.5;p.guess=null;assert.equal(readCode(),null);
});

test('salvage never reads a stale trial',()=>{
  for(const lang of ['ru','en'] as const){
    const g=game({work:'hire'},lang);g.mode='salvage';
    Object.defineProperty(g,'pair',{get(){throw Error('trial accessed')}});
    const d=recordFor(g);
    assert.equal(d.kind,'salvage');
    assert.ok(!('code' in d)&&!('terms' in d)&&!('zones' in d));
    assert.doesNotMatch(JSON.stringify(d),/ttk1|монет|coins|1800|1821/);
  }
});
