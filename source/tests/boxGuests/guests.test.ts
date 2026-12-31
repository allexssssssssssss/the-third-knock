import test from 'node:test';
import {audit} from './audit';
for(const role of ['lady','usher'] as const)for(const q of ['high','low'] as const)test(role+' '+q,()=>{
 const r=audit(role,q);console.log(role,q,r.contact.cuts,r.gaps,r.all,r.motion,r.excursion)
});
