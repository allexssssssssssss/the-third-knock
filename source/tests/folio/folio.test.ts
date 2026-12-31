import {test} from 'node:test';
import assert from 'node:assert/strict';
import {familyBook,mountBook} from '../../src/folio';
import {Game} from '../../src/app/session';
import {shelf,notebook} from '../../src/ui/notes';
import {setLang,type Lang} from '../../src/ui/print';
import {computeEstimate} from '../../src/sim';
import {COINS} from '../../src/app/experiment';

function setup(lang:Lang){
  // The shared locale setter writes just document.documentElement.lang.
  Object.defineProperty(globalThis,'document',{configurable:true,value:{documentElement:{lang}}});
  try{setLang(lang)}finally{Reflect.deleteProperty(globalThis,'document')}
  const g=new Game({quick:false,replay:false},{lang,quality:'high',audio:false,stable:true},()=>{});
  g.overlay='book';return g;
}
const state=(g:Game)=>JSON.stringify([g,[...g.read]]);
const acts=(s:string)=>[...s.matchAll(/data-act="leaf:(\d+)"/g)].map(m=>Number(m[1]));

for(const lang of ['ru','en'] as const){
  test(lang+' / access boundaries and invalid indices',()=>{
    const g=setup(lang),entries=shelf();g.read=new Set([0,3,6,10]);
    for(const max of [0,...entries.flatMap(s=>[s.at-.01,s.at])]){
      g.story.max=max;
      for(const i of [-1,0,1,2,3,4,5,6,7,1.5,NaN,Infinity]){
        g.page=i;
        const html=familyBook(g);
        assert.deepEqual(acts(html),entries.flatMap((s,k)=>s.at<=max?[k]:[]));
        entries.forEach((s,k)=>{
          const visible=k===i&&s.at<=max;
          assert.equal(html.includes(s.quote),visible);
          assert.equal(html.includes(s.href),visible);
        });
        assert.doesNotMatch(html,/data-sketch|adopt:|data-act="version"|data-act="close"/);
        assert.equal(html.includes('promptVoice'),i===3&&max>=entries[3].at);
      }
    }
  });
  test(lang+' / sources, plates, marks and exact dialogue',()=>{
    const g=setup(lang);g.unlocked=true;g.read=new Set([0,3,6,20]);
    const plates=new Set<string>();
    shelf().forEach((s,k)=>{
      g.page=k;
      const before=state(g),html=familyBook(g);
      assert.equal(state(g),before);assert.equal(familyBook(g),html);
      for(const part of [s.short,s.quote,s.translation,s.limit,s.name,s.href,s.source])assert.ok(html.includes(part),part);
      assert.deepEqual(acts(html),[0,1,2,3,4,5,6]);
      assert.equal(html.match(/✓/g)?.length,3);
      assert.match(html,/3 \/ 7/);assert.match(html,/data-act="version"/);
      assert.equal(html.includes('data-sketch'),k===1);
      const svg=html.match(/<svg class="fb-plate"[\s\S]*?<\/svg>/g)!;
      assert.equal(svg.length,1);assert.match(svg[0],/<title>[^<]+<\/title>/);plates.add(svg[0]);
      if(k===3){
        const old=notebook(3,0,true,g.read);
        for(const phrase of [old.match(/<span lang="fr">([^<]+)/)![1],old.match(/<small>([^<]+)/)![1]])assert.ok(html.includes(phrase));
        assert.equal(html.match(/data-act="promptVoice"/g)?.length,1);
      }
    });
    assert.equal(plates.size,7);assert.equal(typeof mountBook,'function');
  });
  test(lang+' / every estimate, including full fit and unaffordable options',()=>{
    const g=setup(lang);g.unlocked=true;g.page=1;
    let over=0;
    for(const initialFit of [.5,2/3,1])for(const care of ['neglect','inspect','repair'] as const)
    for(const fabric of ['ordinary','treated'] as const)for(const work of ['accept','hire','delay'] as const){
      const input={...g.pair.input,work,care,fabric,initialFit};g.pair.input=input;
      const before=state(g),html=familyBook(g),est=computeEstimate(input);
      assert.equal(state(g),before);
      assert.equal(html.includes('data-act="adopt:'+work+'"'),est.cost<=COINS);
      if(est.cost>COINS){over++;assert.match(html,/data-commit disabled/);assert.ok(!html.includes('adopt:'))}
      assert.equal(/Стык уже готов|joint is complete/.test(html),initialFit===1);
      for(const w of ['accept','hire','delay'] as const){
        const e=computeEstimate({...input,work:w});
        const piece=html.split('data-work="'+w+'"')[1].split('</button>')[0];
        assert.ok(piece.includes('aria-pressed="'+(w===work)+'"'));
        assert.ok(piece.includes('<span>'+Math.round(e.builtFit*100)+'%</span>'));
        assert.ok(piece.includes('<small>'+e.cost+' '));
        assert.ok(piece.includes('+'+e.delayDays+' '));
      }
    }
    assert.ok(over>0);
  });
}

