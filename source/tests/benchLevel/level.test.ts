import test from 'node:test';
import {audit} from './audit';
for(const q of ['high','low'] as const)test('Bench level '+q,()=>{audit(q)});
