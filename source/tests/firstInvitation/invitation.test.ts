import {audit} from './audit';
import test from 'node:test';
for(const q of ['high','low'] as const)test('Invitation '+q,()=>{audit(q)});
