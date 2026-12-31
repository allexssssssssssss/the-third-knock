import assert from 'node:assert/strict';
import test from 'node:test';
import {measure} from '../../tools/c70-yard/measure';

for(const quality of ['high','low'] as const){
  test(quality+' | hoist, mortise, temporary stop and chalk gesture share the working stage',()=>{
    // The full offline survey checks the entire move in steps of 50 ms.
    // Keep just the two holds and the closest approaches in the quick suite.
    const result=measure(quality,[11,11.45,12.65,13.2,14,15.5,15.81,16.3,16.7,17.2]);
    assert(result.fitted,'The measured parts must be in the real assembled worksite');
    assert.equal(result.triangles.length,3);
    assert(result.triangles.reduce((a,b)=>a+b)<=(quality==='high'?18000:9000));
    assert(result.deckContact>100&&result.deckGap<1e-6&&result.minAboveDeck>=-1e-6,
      'The laid turns and lower wooden cheek must bear on stage_floor');
    assert(result.postGap<1e-6&&result.footGap<1e-6,'The keys sit against the post and return');
    assert(result.beam-result.joint>.075&&result.beam-result.joint<.111,
      'The near end must be cut away to about half the depth of the beam');
    assert(result.wheelGap<1e-5,'The fall must touch the actual sheave throughout the bend');
    assert(result.minCentreline>=.03-1e-7&&result.minCentreline<=.0301,
      'The returned tail crosses on top of a turn, neither floating nor cutting through');
    for(const shot of result.views){
      assert(shot.cordGapPx>5&&Number.isFinite(shot.cordGapPx),'Keep clear of the snap line');
      assert(shot.handGap>.025&&Number.isFinite(shot.handGap),'Keep the keys clear of the moving hand');
    }
    const [x,y,u,v]=result.views[0].block14;
    assert(x>0&&y>0&&u<1280&&v<720&&u-x>155&&v-y>40,
      'The wide chalk shot must still show the tackle at a readable size');
  });
}
