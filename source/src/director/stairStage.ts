import {createStairSurveyLight} from '../surveyLight';
import {createUsherSigns,type UsherSignsHandle} from '../usherSigns';
import {Scene,Color,FogExp2,PointLight,type ShaderMaterial} from 'three';
import type {Quality,Run} from '../contracts';
import {StairAir,stairLevel} from './stairAir';
import {createStaircase} from '../staircase';

/** Two historical levels joined by an explicitly conjectural stairwell.
 * The observer reads the trial but cannot feed it back into the model. */
export class StairStage{
 readonly scene=new Scene();
 private survey:ReturnType<typeof createStairSurveyLight>;
 private model:ReturnType<typeof createStaircase>;
 private signs:UsherSignsHandle;
 private lights:{node:PointLight,normal:number,cool:boolean}[]=[];
 readonly air:StairAir;
 constructor(q:Quality,filter:ShaderMaterial,compose:(fog:string)=>string){
  this.air=new StairAir(filter,compose);
  this.model=createStaircase(q);
  this.survey=createStairSurveyLight(this.model.root);
  this.scene.name='inspection_staircase';
  this.scene.background=new Color(0x30251e);
  this.scene.fog=new FogExp2(0x775742,.018);
  // The production lens grades linear light and blooms lamps. Reduce the
  // wall wash at source so that carving survives beside a lit wick.
  this.model.root.traverse(item=>{
   if(item instanceof PointLight){
    const cool=item.color.b>item.color.r;
    item.intensity*=cool?.69:.56;
    this.lights.push({node:item,normal:item.intensity,cool})
   }
  });
  this.signs=createUsherSigns('staircase',q);
  this.scene.add(this.model.root,this.signs.root)
 }
 apply(run:Run|undefined,tick:number,cold=false){
  const {air}=this;
  air.apply(run,tick,cold);
  this.survey.apply(cold);
  // One shared patina for the flight. Read the deposit halfway up
  // the painted signs and let the material vary it with elevation.
  this.signs.apply(cold?1:air.daylight,stairLevel(air.field,5.65,2));
  for(const {node,normal,cool} of this.lights){
   const y=node.position.y;
   const soot=stairLevel(air.field,y,2),smoke=stairLevel(air.field,y,0);
   node.intensity=(cold?(cool?normal*1.65:0):normal)*Math.exp(-(cool?1.1:2.25)*soot-1.65*smoke)
  }
 }
 dispose(){this.signs.dispose();this.survey.dispose();this.air.dispose();this.model.dispose();this.scene.clear()}
}
