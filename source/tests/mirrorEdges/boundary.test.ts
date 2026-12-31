import test from 'node:test';
import {boundary} from './boundary';
for(const q of ['high','low'] as const)test('All ten frame ends '+q,()=>{boundary(q)});
