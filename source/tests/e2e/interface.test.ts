import {test} from 'node:test';
import assert from 'node:assert/strict';
import {FPS,LAST_TICK,SITE} from '../../src/contracts/index';
import {frames,scenarios} from '../../src/contracts/fixtures';
test('coordinate anchors, clock and independent controls',()=>{
 assert.equal(LAST_TICK/FPS,60);
 assert.ok(SITE.notch[0]<SITE.boxEye[0] && SITE.boxEye[0]<SITE.hallWidth/2);
 assert.ok(SITE.lampStopBottom > SITE.floor && SITE.lampStopBottom - SITE.floor < 0.2);
 assert.ok(SITE.rosette[1] > SITE.lamp[1] && SITE.lamp[1] > SITE.lampBottom);
 assert.deepEqual({...scenarios.original,work:'hire'},scenarios.extra);
 assert.equal(frames.original.device,null);
 assert.equal(frames.close.device!.closure,0.5);
});
