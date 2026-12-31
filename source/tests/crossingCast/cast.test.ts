import test from 'node:test';
import {audit} from './audit';
for(const role of ['guest','runner'] as const)for(const q of ['high','low'] as const)
 test(role+' '+q,()=>{audit(role,q)});
