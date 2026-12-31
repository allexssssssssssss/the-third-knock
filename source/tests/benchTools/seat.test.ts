import test from 'node:test';
import {seat} from './seat';
for(const q of ['high','low'] as const)for(const a of [false,true])test('Plane seat '+q+' A37 '+a,()=>{seat(q,a)});
