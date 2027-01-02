import * as T from 'three';
import {Casts,type Mount} from './casts';
import {axes,bays} from '../street/kit';
import type {StreetReading} from '../director/streetTime';
import {elevation} from '../curbRuin/drift';
import {ease} from '../director/math';

// Invented carved panels and console profiles. Keep them apart from the
// dimensions derived from the survey. The break follows the actual bays.
export class CarvedStreet{
 readonly root=new T.Group();
 private panels:Casts[]=[];
 private consoles:Casts[]=[];
 private debris:Casts[]=[];
 constructor(){
  const pi=Math.PI;
  for(const removable of [false,true]){
   const blocks:Mount[]=[...bays,-21.9,21.9].filter(x=>(Math.abs(x)<6)===removable)
    .map(x=>[x,14.747,Math.abs(x)>20?-.014:.021,2.53]);
   const stone=new Casts('cartouche',blocks);
   stone.node.material.metalness=.016;stone.node.material.roughness=.854;
   stone.node.material.color.setRGB(.79,.685,.587);
   this.panels.push(stone);
   const arms:Mount[]=axes.filter((_,i)=>(i===3||i===5)===removable)
    .map(x=>[x,4.968,1.104,1.998,pi/2,0,-.114]);
   const iron=new Casts('ironConsole',arms);
   iron.node.material.color.setRGB(.365,.326,.304);iron.node.material.roughness=.583;
   this.consoles.push(iron);
   this.root.add(stone.node,iron.node)
  }
  const spill=(id:'cartouche'|'smoulder'|'spandrel'|'capital'|'ironConsole',rows:Mount[],tone:number)=>{
   const art=new Casts(id,rows);
   art.node.material.metalness=id==='ironConsole'?.48:.021;
   art.node.material.roughness=.83;art.node.material.color.setScalar(tone);
   this.debris.push(art);this.root.add(art.node);
  };
  const pile=(x:number,z:number,size:number,rise:number,yaw:number,tilt:number,roll=0):Mount=>
   [x,.172+elevation(x,z)+rise,z,size,yaw,tilt,roll];
  spill('smoulder',[
   pile(-6.35,5.04,2.75,.166,.62,.056,-.09),
   pile(-5.01,6.13,2.14,.098,-.43,-.14,.035),
   pile(-3.14,5.04,2.64,.194,.61,.058,.11),
   pile(-1.69,5.6,2.12,.071,.25,-.122,-.16),
   pile(2.28,3.78,2.44,.114,-.87,.07,.15),
   pile(4.92,4.46,2.38,.064,.78,-.04)
  ],.91);
  spill('capital',[
   pile(-6.67,5.89,.81,.208,-.69,.155,.63),
   pile(-3.52,3.19,.647,.118,.58,.43,.27),
   pile(2.2,5.22,.945,.298,-.45,-.25,1.33)
  ],.89);
  spill('spandrel',[
   pile(-5.45,5.31,1.37,.079,-.58,-1.098,.29),
   pile(5.49,5.75,1.32,.126,-1.55,-1.229)
  ],.69);
  spill('cartouche',[
   pile(-2.62,5.88,2.16,.157,.54,-1.284,.08),
   pile(1.71,4.37,1.79,.31,-.65,-1.14,.12)
  ],.788);
  spill('ironConsole',[
   pile(-5.23,4.32,2.08,.386,-.08,-1.11,-.37),
   pile(3.08,4.06,1.985,.384,-.38,-1.316,.04)
  ],.53)
 }
 apply(s:StreetReading){
  const {age,build,foyer:f,lamps,day}=s;
  const fallen=f.fall>=.68;
  for(let j=0;j<2;j++){
   const panel=this.panels[j],iron=this.consoles[j],standing=!fallen||j===0;
   panel.node.visible=build>=.706&&standing;
   iron.node.visible=build>=.931&&age>=.712&&standing;
   panel.update(.11*day+.087*lamps,.93*f.soot,.44*f.heat);
   iron.update(.48*lamps+.19*day,.85*f.soot,.47*f.heat);
  }
  for(const art of this.debris){
   art.node.visible=build>=.931&&age>=.712&&fallen;
   art.update(.22*day,.49+ease(.12,.91,f.soot)*.285,f.heat*.77);
  }
 }
 dispose(){for(const d of [...this.panels,...this.consoles,...this.debris])d.dispose();this.root.removeFromParent()}
}
