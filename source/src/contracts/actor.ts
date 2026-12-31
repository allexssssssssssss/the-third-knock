import type {Group} from 'three';
import type {Quality} from './index';
/** Right-handed first-person puppet space, units metres. Camera looks down -Z, +Y up.
 * Put the visible point of CONTACT precisely at (0,0,0) in the returned root for ALL poses.
 * Codex positions the root in the world and orchestrates the contact trajectory.
 * Reaching from screen bottom right, dorsal hand facing camera (+Z, slightly up).
 * Left variant mirrors X about 0. No root transform changes in apply. */
export type Person = 'carpenter'|'father'|'stagehand'|'researcher'|'patron'|'today';
export type Grip = 'point'|'baton'|'cord'|'rope'|'phone'|'palm';
export type Pose={person:Person;grip:Grip;flex:number;time:number};
export interface Performer {root:Group;apply(p:Readonly<Pose>):void;dispose():void}
export type CreatePerformer=(quality:Quality,left?:boolean)=>Performer;
