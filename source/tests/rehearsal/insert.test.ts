import test from 'node:test';
import {boundaries,inspectInsert} from './takes';
test('exact boundaries and invalid inputs',boundaries);
for(const q of ['high','low'] as const)
  test(q+' insert, gaze, grip, sleeves, visible frame, stable lens and repeat',()=>{inspectInsert(q)});
