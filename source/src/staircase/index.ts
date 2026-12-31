import type {Quality} from '../contracts';
import {Kit} from './kit';
import {stairs} from './stairs';
import {hall} from './hall';
import {props} from './props';
export {stairEntries,stairBounds,stairEye,canClimb} from './route';
export function createStaircase(quality:Quality){
  const kit=new Kit(quality);
  stairs(kit);hall(kit);props(kit);
  return kit.build();
}
