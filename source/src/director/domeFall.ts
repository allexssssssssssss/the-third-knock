import * as T from 'three';
import {bindScan} from '../surfaces/scans';
import {SITE,type Quality,type View} from '../contracts';
import {GRAVITY_MPS2 as g} from '../kinetics';
import type {ReleaseTimes} from './fracture';
import {ImpactAir} from './impactAir';
import {OpeningFall} from './openingFall';
import {heldFall} from './score';
import {DomeSkin} from './domeSkin';
import {ease,pulse} from './math';
import {cz} from './domeMotion';
import type {Weather} from './air';

const tierFalls=[
 [2.02,-5.06,-.9,5.28,1.24],[2.5,-4.89,-.82,11.36,1.46],
 [3.76,-5.2,9.6,16.35,.81],[3.9,-3.2,9.6,17.8,.91],[4.2,-3.4,11.5,18.1,.74],
 [5.1,-3.42,-.73,14.97,1.08],[5.22,-2.26,-.7,15.93,1.31]
];
const hubRest=.26,hubFlight=Math.sqrt(2*(SITE.rosette[1]-hubRest)/g);

/** Destruction in the auditorium. No external failure, new ignition or
 * player action is inferred from a decorative element coming loose. */
export class DomeFall{
 readonly root=new T.Group();
 readonly skin:DomeSkin;
 readonly first:OpeningFall;
 private rafters:T.Mesh;
 private air:ImpactAir;
 private hub:T.Object3D;
 private patches:T.Mesh[];
 readonly transmission:T.DataTexture;
 constructor(theatre:T.Group,q:Quality,eddy:T.IUniform){
  this.patches=['intact','left_breach','rear_breach','right_breach'].map(n=>
   theatre.getObjectByName('dome_fresco_'+n) as T.Mesh);
  // The ceiling and both failure meshes share the same registered paint.
  const fresco=this.patches[0].material as T.MeshStandardMaterial;
  fresco.map=bindScan(fresco,'fresco').value;
  this.hub=theatre.getObjectByName('rosette_hub')!;
  this.skin=new DomeSkin(q,this.patches[0].material as T.Material);
  this.rafters=theatre.getObjectByName('roof_broken_rafters') as T.Mesh;
  this.transmission=this.skin.transmission(this.rafters);
  this.first=new OpeningFall(q,this.patches[0].material as T.MeshStandardMaterial);
  this.air=new ImpactAir(q,eddy,'auditorium',134,1);
  this.root.name='auditorium_break';this.root.add(this.skin.root,this.first.root,this.air.root);
  this.root.userData={evidence:'invented',basis:'Illustrative fracture of the decorative plaster and its keys'}
 }
 private rosette(t:number){
  // After the broken suspension has cleared the lamp, the loosened ring
  // tips, falls to one side and stays visible among the benches.
  const u=Math.max(0,t-.93),flight=Math.min(u,hubFlight),k=flight/hubFlight;
  const rest=Math.max(0,u-hubFlight),settle=ease(0,.51,rest);
  const kick=rest<.85?Math.abs(Math.sin(rest*13.9))*.23*Math.exp(-3.9*rest)*(1-ease(.58,.85,rest)):0;
  const zrot=.305+.29*Math.sin(k*Math.PI);
  this.hub.visible=true;
  this.hub.rotation.set(-.09*k,.19*k,-k*zrot+.147*settle+.08*kick);
  this.hub.position.set(-3.79*k-.74*settle,SITE.rosette[1]-.5*g*flight*flight+kick-.366*settle,cz+1.16*k+.29*settle)
 }
 apply(v:View,times:ReleaseTimes,w:Weather,plate=false,story=false){
  const {hall,roof}=times;
  const past=v.era==='ruin'||v.era==='night'&&v.time>=8;
  const open=past&&roof>0;
  const warning=story&&v.time>=0&&v.time<5.06;
  const clearance=warning?.8:1;
  this.hub.scale.set(clearance,1,clearance);
  for(const a of this.patches)a.visible=!open&&!warning;
  this.skin.root.visible=open;
  this.air.begin();
  const flash=warning?heldFall(v.time):-1;
  this.first.apply(flash,this.air);
  if(warning){
   // In the vision the old four-piece LOD must not swing behind the
   // falling plaster, nor should the broken attic appear in a single cut.
   const rim=this.patches[0].parent!;
   rim.position.y=0;rim.rotation.z=0;this.rafters.visible=false;
   const sag=ease(.57,1.17,flash),sway=pulse(.57,.8,.84,1.22,flash);
   this.hub.position.set(0,SITE.rosette[1]-.29*sag,cz);
   this.hub.rotation.set(.06*sag,0,-.11*sag-.027*sway);
   this.hub.visible=true
  }
  if(open){
   // Seat the rim where the outer leaves are keyed. Its original tilt
   // would otherwise open a regular strip of sky under the broken edge.
   const rim=this.patches[0].parent!;
   rim.position.y=0;rim.rotation.z=0;
   this.skin.apply(roof);this.rosette(roof);
   if(!plate&&roof<7.4){
    for(const leaf of this.skin.leaves){
     const age=roof-leaf.delay;
     if(age>0&&age<1.3){
      const f=leaf.pivot;
      this.air.cloud(f.x,f.y-.51*age-.23,f.z,.32+age*1.05,age,.24*pulse(0,.21,.47,1.3,age),.12*w.glow,w.day)
     }
     const impact=roof-leaf.hit;
     if(impact>0&&impact<2.23){
      const f=leaf.impact,u=1-Math.exp(-2.4*impact);
      this.air.cloud(f.x-.62*impact,f.y+.63*u,f.z+.32*impact,.37+1.56*u,impact,
       .31*pulse(0,.13,.46,2.23,impact),.17*w.burn,w.day)
     }
    }
   }
  }
  if(!plate&&past&&hall>0&&hall<8.1){
   for(const [birth,x,y,z,r] of tierFalls){
    const d=hall-birth;if(d<=0||d>=2.81)continue;
    const u=1-Math.exp(-1.95*d),low=y<1;
    this.air.cloud(x+.49*u,y+(low?1.31:-.82)*u,z-.34*d,r*(.32+u*1.39),d,
     pulse(0,.26,.69,2.81,d)*(low?.73:.38),w.burn*.35,w.day)
   }
  }
  this.air.end()
 }
 dispose(){
  this.hub.scale.set(1,1,1);
  for(const p of this.patches)p.visible=true;
  this.first.dispose();this.transmission.dispose();this.skin.dispose();this.air.dispose();this.root.removeFromParent();this.root.clear()
 }
}
