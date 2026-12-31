import test from 'node:test';
import {detail} from './detail';

for(const q of ['high','low'] as const)
  test(q+' actual surfaces, stitched wrists, hems, gaze, shaving flight and scrub',()=>{detail(q)});
