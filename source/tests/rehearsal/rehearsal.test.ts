import test from 'node:test';
import {measure} from './inspect';
for(const q of ['high','low'] as const)
  test(q+' stage, 241 poses, gaze, boots, folio, rigging, reversal and ownership',()=>{measure(q)});
