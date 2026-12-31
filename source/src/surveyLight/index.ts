import type {Group,HemisphereLight,Mesh,MeshStandardMaterial,PointLight} from 'three';
import type {View} from '../contracts';

/** The stair model owns the opaline material, sky bounce and window light.
 * Change only uniforms or transforms and only when crossing the boundary
 * between a cold inspection and an ordinary view. StairStage still drives
 * every point intensity from its own soot and smoke samples. */
export function createStairSurveyLight(root:Group){
  const globes=root.getObjectByName('opaline') as Mesh|undefined;
  const glass=globes?.material as MeshStandardMaterial|undefined;
  const bounce=root.getObjectByName('plaster_bounce') as HemisphereLight|undefined;
  const window=root.children.find(o=>{
    const p=o as PointLight;
    return p.isPointLight&&p.color.b>p.color.r&&p.position.z<0;
  }) as PointLight|undefined;
  if(!glass?.isMeshStandardMaterial||glass.name!=='stair_lamp'||!bounce?.isHemisphereLight||!window)
    throw new Error('Missing staircase globes, sky bounce or landing window');

  const tint=glass.color.clone(),emission=glass.emissiveIntensity,rough=glass.roughness;
  const sky=bounce.color.clone(),ground=bounce.groundColor.clone(),up=bounce.position.clone();
  const reach=window.distance;
  let cold=false,disposed=false;

  const apply=(plate:boolean)=>{
    if(disposed||plate===cold)return;
    cold=plate;
    if(plate){
      // The vertices already carry amber (#ffdc94). Recover a warm ivory
      // reflector under daylight. Keep the surrounding brass untouched.
      glass.emissiveIntensity=0;
      glass.color.setRGB(.59,.807,1.58);
      glass.roughness=.38;
      // The return window is at +Z. Let its indirect light cross the stair
      // from above, opposed by the existing blue source on the half-landing.
      bounce.color.set(0xc9dff9);
      bounce.groundColor.set(0xa19990);
      bounce.position.set(.05,.86,.51);
      window.distance=11.8;
    }else{
      glass.emissiveIntensity=emission;
      glass.color.copy(tint);
      glass.roughness=rough;
      bounce.color.copy(sky);
      bounce.groundColor.copy(ground);
      bounce.position.copy(up);
      window.distance=reach;
    }
  };
  return {apply,dispose(){apply(false);disposed=true}};
}

type BoxTake={plate?:boolean;boxDoor?:number;view:Pick<View,'era'>&Partial<Pick<View,'fall'>>};

/** Call AFTER Stage.apply has set the practical for this pass. Its position,
 * colour and intensity are all rewritten by Stage on EVERY following pass. */
export function applyBoxSurveyLight(light:PointLight,take:BoxTake):void {
  if(!take.plate||take.boxDoor===undefined)return;
  // With the hall standing, the study light reflects straight into the
  // visitor's eye at the notch. Move its reflection along the polished rail
  // and let the existing daylight catch the open side of the groove.
  if(take.view.era==='night'&&take.view.fall?.hall===0){
    light.position.z=6.37;
    light.intensity=16;
    return;
  }
  if(take.view.era!=='ruin')return;
  // The cut runs diagonally. A spill from +Z grazes the exposed grain.
  // From the other side the brighter half of this V is almost edge-on.
  light.position.set(6.60,4.71,5.60);
  light.color.set(0xe2edfa);
  light.intensity=9.6;
}
