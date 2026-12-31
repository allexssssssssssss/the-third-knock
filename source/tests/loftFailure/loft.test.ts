import test from 'node:test';
import {audit} from './audit';
for(const q of ['low','high'] as const)test('G32 '+q,()=>{const r=audit(q);console.log(r.before,r.after,r.maxStep)});
