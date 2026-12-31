import test from 'node:test';
import {check} from '../../tools/guest/G36/measure';
for(const role of ['lady','usher'] as const)for(const q of ['high','low'] as const)
 test('G36 party / gaze / contacts / bidirectional seek '+role+' '+q,()=>{check(role,q)});
