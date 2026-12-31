import test from 'node:test';
import {audit} from './audit';
for(const q of ['high','low'] as const)test('G31 A14 + film + probe '+q,()=>{audit(q)});
