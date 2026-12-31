import * as T from 'three';
import type {Quality} from '../contracts';
import type {StreetReading} from './streetTime';
import {clamp} from './math';
import {tagEvidence} from '../brigade/geom';
import {Frame} from '../westLance/form';
import {makeHose} from '../westLance/line';
import {operator} from '../westLance/crew';

export {WEST_START} from '../westLance/line';

const basis='Invented position of two adult firefighters and their branch line on the existing western pavilion terrace';
const finite=(n:number)=>Number.isFinite(n)?n:0;

function build(q:Quality){
 const batch=new Frame(q==='high');
 makeHose(batch.part('west_hose_and_nozzle'));
 const front=operator(batch,0),rear=operator(batch,1);
 const {mesh,cue,dispose}=batch.build();
 tagEvidence(mesh,basis);
 return {mesh,dispose,pose(t:number,flow:number,day:number){
  front(t,flow);rear(t,flow);
  const light=(1-day)*(.9+.07*Math.sin(16.3*t)+.043*Math.cos(21.84*t));
  cue.value.set(light,.84*(1-day));
 }};
}

/** Uses the first published jet, unchanged, above the pavilion deck.
 * The same attack gate raises the ladders and deploys the exterior crew. */
export class WestLance {
 readonly root=new T.Group();
 private rig?:ReturnType<typeof build>;
 private closed=false;
 constructor(private readonly quality:Quality){
  this.root.name='west_lance';
  tagEvidence(this.root,basis);
  this.root.visible=false;
 }
 apply(s:StreetReading){
  if(this.closed)return;
  if(!(s.build>=.94&&s.attack>.32)){this.root.visible=false;return}
  if(!this.rig){
   this.rig=build(this.quality);
   this.root.add(this.rig.mesh);
  }
  this.root.visible=true;
  this.rig.pose(finite(s.time),clamp(finite(s.water)),clamp(finite(s.day)));
 }
 dispose(){
  if(this.closed)return;
  this.closed=true;this.root.visible=false;this.rig?.dispose();this.rig=undefined;
  this.root.removeFromParent();this.root.clear();
 }
}
