import type {Vector3,Vector4} from 'three';
import {SITE} from '../contracts';
import {ease} from './math';

/** View-dependent only, shared by both halves. Keep the extra scheduling
 * arithmetic off the ordinary house, gallery and street paths. */
export function boxSight(out:Vector4,eye:Vector3){
 const [x,y,z]=SITE.boxProbe;
 out.set(x-eye.x,y-eye.y,z-eye.z,0);
 out.w=1-ease(1.84,3.05,out.length());
 return out
}

/** The widths also define the existing lamp-lit layer in transport.ts. */
export const boxWidths=[1.36,.91,1.67] as const;
