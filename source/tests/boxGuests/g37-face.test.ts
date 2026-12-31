import test from 'node:test';
import {inspect} from '../../tools/guest/G37/inspect';
for(const role of ['lady','usher'] as const)for(const q of ['high','low'] as const)
 test('G37 '+role+' '+q+' blink, lip, neck, hands, seek and attention',()=>{console.log(inspect(role,q))});
