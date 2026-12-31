import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { NIGHT, FPS, type Quality, type Run } from '../../src/contracts';
import { simulate } from '../../src/sim';
import { getRunTelemetry, registerRunTelemetry } from '../../src/sim/telemetry';
import { viewFor } from '../../src/app/experiment';
import { historyView, scoreTime } from '../../src/director/score';
import { streetAt, type StreetSource } from '../../src/director/streetTime';
import { streamReach } from '../../src/director/streetHeat';
import { Streams } from '../../src/director/streams';
import { createStreet } from '../../src/street';
import { createCondensate, evaluateCondensate } from '../../src/condensate';
import { envelope } from '../../tools/condensate/arrival-envelope';

function fixture(q: Quality) {
  const street=createStreet(q), water=new Streams(street.jets,q), steam=createCondensate(street.jets,q);
  const scene=new T.Scene();
  scene.add(street.root,water.root,steam.root);
  const mesh=steam.root.children[0] as T.Mesh<T.BufferGeometry,T.ShaderMaterial>;
  const uniforms=mesh.material.uniforms;
  function draw(source: StreetSource, driver = source) {
    const s=streetAt(source);
    street.apply(s);
    water.apply(s.water,s.time);
    steam.apply(s,water.impacts,water.reach,driver);
    const age=Array.from(uniforms.sourceAge.value as Float32Array);
    const intensity=(uniforms.hitPos.value as T.Vector4[]).map(p=>p.w);
    const hits=water.impacts.map(h=>h.w);
    assert.deepEqual(intensity,evaluateCondensate(street.jets,s,water.impacts,water.reach).map(r=>r.intensity));
    return {s,age,intensity,hits};
  }
  return {draw,street,steam,water,mesh,uniforms,dispose(){steam.dispose();water.dispose();street.dispose();scene.clear()}};
}
const trial=(run:Run,tick:number):StreetSource=>({run,frame:run.at(tick),view:viewFor(run,tick)});
const record=(t:number):StreetSource=>({view:historyView(t)});
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-6, a+' vs '+b);

test('actual NIGHT impacts start at the wall, limit early motion and keep the hot core',()=>{
  const run=simulate(NIGHT);
  for (const q of ['low','high'] as const) {
    const f=fixture(q);
    try {
      const before=f.draw(trial(run,1586));
      assert.ok(f.water.reach > before.hits[2]*1.22);
      assert.deepEqual(before.intensity,[0,0,0]);
      assert.deepEqual(before.age,[0,0,0]);
      const first=f.draw(trial(run,1587));
      assert.ok(first.intensity[2]>.004);
      assert.deepEqual(first.age,[0,0,0]);
      const start=f.draw(trial(run,1591));
      assert.equal(start.hits[1],2);
      close(start.age[2],4/FPS);
      const cloud=envelope(f.mesh,2,start.age[2]), original=envelope(f.mesh,2,2.15);
      assert.ok(cloud.maxAge<=4/FPS && cloud.height<.25 && cloud.radius<.1);
      assert.ok(original.height>.55 && original.radius>cloud.radius*2);
      const peak=f.draw(trial(run,1602));
      close(peak.age[2],.5);
      close(peak.intensity[2],.399398031);
      const core=envelope(f.mesh,2,peak.age[2]), old=envelope(f.mesh,2,2.15);
      assert.equal(core.candidates,old.candidates);
      assert.ok(core.core>=old.core && core.height>.35 && core.height<1);
      assert.deepEqual(f.draw(trial(run,1654)).age,[0,0,0]);
      assert.equal(f.steam.root.visible,false);
      assert.deepEqual(f.draw(trial(run,1591)),start);
      assert.deepEqual(f.draw(trial(run,1591)),start);
    } finally { f.dispose() }
  }
});

test('edited clock ages each real hot surface independently, including a reverse seek',()=>{
  const f=fixture('high');
  try {
    assert.deepEqual(f.draw(record(111.68)).age,[0,0,0]);
    const late=f.draw(record(122.55));
    close(late.age[0],2.15); close(late.age[2],2.15);
    const opening=f.draw(record(119.65));
    close(opening.age[2],2.15);
    assert.equal(opening.age[1],0);
    assert.ok(opening.age[0]>.6 && opening.age[0]<.7);
    assert.equal(f.draw(record(119.58)).intensity[0],0);
    // Independent reconstruction from the official street readings on the
    // absolute screen grid, using the retained, stationary cornice contact.
    let first=opening.s.time;
    for(let k=Math.floor(first*FPS); k>=0; k--){
      const s=streetAt(record(scoreTime(k/FPS)));
      if(!evaluateCondensate(f.street.jets,s,f.water.impacts,streamReach(s.water))[0].active)break;
      first=k/FPS;
    }
    close(opening.age[0],opening.s.time-first);
    const side=f.draw(record(115.79));
    assert.ok(side.age[2]>0 && side.age[2]<.12 && side.age[0]===0);
    assert.deepEqual(f.draw(record(122.55)),late);
    assert.deepEqual(f.draw(record(119.65)),opening);
    const cold=f.draw(record(139));
    assert.deepEqual(cold.age,[0,0,0]);
    assert.equal(f.steam.root.visible,false);
  } finally {f.dispose()}
});

test('split trials retain their own contact starts and reset on invalid hits or loss of reach',()=>{
  const f=fixture('low');
  try {
    const a=trial(simulate(NIGHT),1591), b=trial(simulate({...NIGHT,water:'pump'}),1591);
    const saved=trial(simulate({...NIGHT,store:'depot'}),1591);
    const aa=f.draw(a);
    close(aa.age[2],4/FPS);
    close(f.draw(b).age[2],3/FPS);
    assert.deepEqual(f.draw(saved).age,[0,0,0]);
    assert.deepEqual(f.draw(a),aa);
    f.steam.apply(aa.s,[],f.water.reach,a);
    assert.deepEqual(Array.from(f.uniforms.sourceAge.value),[0,0,0]);
    f.steam.apply(aa.s,f.water.impacts,.3,a);
    assert.equal(f.steam.root.visible,false);
    f.steam.apply(aa.s,f.water.impacts,f.water.reach);
    close(f.uniforms.sourceAge.value[2],2.15);
    assert.deepEqual(f.draw(a),aa);
  } finally {f.dispose()}
});

test('a cold cache only reads the bounded past, pauses do not resample and gaps restart the clock',()=>{
  const f=fixture('low'), run=simulate(NIGHT),seen:number[]=[];
  let now=1602;
  const shadow:Run={...run,at(tick:number){
    assert.ok(tick<now && tick>=now-66,'out-of-window read '+tick);
    seen.push(tick);
    return run.at(tick);
  }};
  const data=getRunTelemetry(run)!;
  const service=data.service!,response=service.response.slice();
  response[1598]=0; // Isolated copy. A single dry frame ends the previous interval.
  registerRunTelemetry(shadow,{...data,service:{...service,response}});
  function seek(t:number){
    now=t;
    const real=trial(run,t);
    return f.draw(real,{...real,run:shadow});
  }
  try {
    const a=seek(1602);
    close(a.age[2],3/FPS);
    // The instrument also reads the same frame while sampling its fire.
    assert.deepEqual([...new Set(seen)],[1601,1600,1599,1598]);
    seen.length=0;
    assert.deepEqual(seek(1602),a);
    assert.deepEqual(seen,[]);
    close(seek(1591).age[2],4/FPS);
    assert.deepEqual(seek(1602),a);
  } finally {f.dispose()}
});
