import test from 'node:test';
import assert from 'node:assert/strict';
import {clothSample} from '../../src/swatches';
import {area,centre,damage,outline,random,study,surface,type Point} from '../../src/swatches/cut';

const raw={char:.672,breachFrac:.26},protectedCloth={char:.00768,breachFrac:0};

test('both cuttings use the same material footprint and heat mark',()=>{
  const a=study(raw),b=study(protectedCloth);
  assert.ok(a.hole>0&&a.stain>a.hole);
  assert.equal(b.hole,0);
  assert.ok(b.stain>0&&b.stain<a.stain/5);
  assert.equal(study({char:0,breachFrac:0}).stain,0);
  assert.ok(surface>33000&&surface<35000);
  // Keep 15 design units at the raw bottom edge for loose warp ends.
  assert.ok(outline.every(([x,y])=>x>12&&x<184&&y>11&&y<235))
});

test('the opening is a simple, directed ring wholly inside the woven piece',()=>{
  const {hole}=study(raw);
  let u=Infinity,v=-Infinity;
  for(let i=0;i<damage.length;i++){
    const [x,y]=damage[i],q=damage[(i+1)%damage.length];
    assert.ok(x*q[1]-y*q[0]>0,'radial order');
    const px=centre[0]+x*hole,py=centre[1]+y*hole;
    // Keep the folded left selvedge, pin and loose ends intact.
    assert.ok(px>35&&px<165&&py>35&&py<205);
    const radius=Math.hypot(x,y);u=Math.min(u,radius);v=Math.max(v,radius)
  }
  assert.ok(v-u>.34)
});

test('lost area scales quadratically in radius and remains independent of tint',()=>{
  // Full footprint includes the fringe measured on an unheated 240 × 300 piece.
  const unheated=35000;
  for(let i=0;i<=260;i++){
    const breachFrac=i*.001;
    const r=study({char:1,breachFrac}).hole;
    assert.equal(study({char:0,breachFrac}).hole,r);
    const p=damage.map(([x,y]):Point=>[x*r,y*r]);
    assert.ok(Math.abs(area(p)/unheated-breachFrac)<.0025)
  }
});

test('a dark scorch cannot cut a hole, and invalid numbers do not escape the bounds',()=>{
  for(const char of [0,.00768,.672,1,7,NaN])assert.equal(study({char,breachFrac:0}).hole,0);
  assert.deepEqual(study({char:NaN,breachFrac:Infinity}),study({char:0,breachFrac:0}));
  assert.deepEqual(study({char:3,breachFrac:1}),study({char:1,breachFrac:.26}));
  assert.deepEqual(study({char:-.12,breachFrac:-.04}),study({char:0,breachFrac:0}))
});

test('seeds and results do not depend on previous cuttings',()=>{
  const a=random(921),b=random(921),first=study(raw);
  for(let i=0;i<80;i++){
    const p=a();assert.equal(p,b());
    study({char:p,breachFrac:p*.26})
  }
  assert.deepEqual(study(raw),first)
});

test('zero-sized and unavailable contexts are harmless',()=>{
  assert.equal(clothSample({width:0,height:160} as HTMLCanvasElement,raw),undefined);
  const c={width:240,height:300,getContext:()=>null} as unknown as HTMLCanvasElement;
  assert.equal(clothSample(c,raw),undefined);
  assert.deepEqual([c.width,c.height],[240,300])
});
