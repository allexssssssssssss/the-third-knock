/** THE THIRD KNOCK · v1 · Codex owns this file. Metres, seconds and integer ticks.
 * +X audience right, +Y up, +Z from stage toward audience. Portal centre on stage floor = zero.
 * Angles in radians. Renderer snapshots are absolute, never incremental. */
import type { Group } from "three";
import type { Room } from './room';
export * from './room';
import type {Measures} from './night';
export * from './night';
export * from './views';

export type XYZ = readonly [number, number, number];
export const FPS = 30, LAST_TICK = 1800;
export const VERSION = 'le-peletier/1' as const;
export type Zone = 'stage' | 'hall' | 'roof';
export const ZONES: readonly Zone[] = ['stage', 'hall', 'roof'];
export const SITE = {
  hallWidth: 16.8, hallDepth: 22, hallHeight: 18.5,
  portalWidth: 12.6, portalHeight: 13.8, stageDepth: 24, floor: -1.0,
  // anchors in world coordinates. Architecture around them is a reconstruction.
  notch: [7.22,4.05,5.3], railTangent: [0,0,1], boxEye: [7.91,4.66,5.65],
  boxProbe: [6.97,4.25,5.3], rosette:[0,18.25,10.3],
  lamp: [0,12.15,10.3], lampBottom: 9.45, lampStopBottom:-0.86,
  chalk: [6.3,0.55,0.15], promptBox: [0,0.26,0.65], orchestra:[0,0.64,2.8],
  ignition: [-2.4,0.5,-3.8], stageVent:[0,17,-4], balcony:[-6.6,5,9]
} as const;
export type Work = 'accept' | 'hire' | 'delay';
export type Care = 'neglect' | 'inspect' | 'repair';
export type Fabric = 'ordinary' | 'treated';
export interface Inputs extends Partial<Room>,Measures {
  /** Replaying a ttk3 trial retains its fixed roof vent on both sides. */
  legacyRoof?:true;
  work: Work; care: Care; fabric: Fabric;
  /** Before the player's decision. Normalized. Extra hands/time can add up to 1/3. */
  initialFit: number; portalWidth: number; seed:number;
}
export const BASELINE: Readonly<Inputs> = Object.freeze({
  work:'accept',care:'inspect',fabric:'ordinary',initialFit:2/3,portalWidth:SITE.portalWidth,seed:1873
});
export const NIGHT:Readonly<Inputs>=Object.freeze({...BASELINE,period:'1873'});
export interface Estimate {
  /** Abstract coins and days after 16 August. */
  cost:number; delayDays:number; builtFit:number; finalFit:number;
}
export type Damage = 'intact'|'repairable'|'lost';
export interface ZoneState { smoke:number; heat:number; dose:number; damage:Damage }
export type EventName = 'start'|'jam'|'mark'|'smoke'|'spread'|'contain'|'repairable'|'lost';
export interface SimEvent { tick:number; kind:EventName; zone:Zone; cause:string }
export interface Frame {
  tick:number; /** fraction of opening blocked, 0 raised, 1 down */ closure:number;
  gapM:number; openM2:number; jammed:boolean; contained:boolean;
  zones:Record<Zone,ZoneState>;
  /** Cumulative tracer mass accounted for. removed includes exhausted and deposited. */
  balance:{emitted:number; inside:number; removed:number};
}
export interface Run {
  input: Inputs; estimate:Estimate; events:readonly SimEvent[];
  /** stable random access at integer 0..LAST_TICK. Fractions round, clamp limits. */
  at(tick:number):Frame;
  /** first time the edge crosses y=.55 and tracer reaches the box probe */
  markTick:number|null; smokeTick:number|null;
  /** fire contained + all three zones serviceable after repairs */
  saved:boolean;
}
export type Simulate = (input:Readonly<Inputs>)=>Run;
export type Quality = 'low' | 'high';
export type Era = 'timber'|'opera'|'night'|'ruin'|'repaired'|'dismantled';
export type Part = Zone | 'lamp';
export interface View {
  era:Era;
  /** 0 carpenter's partial structure, 1 complete hall. Blend permitted. */
  build:number; age:number;
  /** 0..1 absolute progression of the prepared motion for each part. */
  fall: Record<Part,number>;
  /** null means no experimental device on the historical route */
  /** Optional measured burnt-through fraction of the covered leaf. Visual only. */
  device:{fit:number;closure:number;jammed:boolean;breach?:number;char?:number}|null;
  /** 0..1 for visual staining by zone. Volumetric smoke, flame and particles belong to Codex. */
  soot:Record<Zone,number>;
  /** real elapsed artwork time. No wall clock in modules. */
  time:number;
}
export const EMPTY_VIEW:Readonly<View> = {
  era:'opera',build:1,age:0.55,fall:{stage:0,hall:0,roof:0,lamp:0},
  device:null,soot:{stage:0,hall:0,roof:0},time:0
};
export interface Theatre {
  /** A single root containing ALL geometry. No camera, lights, sky or renderer. */
  root:Group;
  /** Must support arbitrary scrubbing and applying A then B to one reused instance. */
  apply(view:Readonly<View>):void;
  dispose():void;
}
export type CreateTheatre = (quality:Quality)=>Theatre;
