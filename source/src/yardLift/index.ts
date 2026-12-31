import * as T from 'three';
import type {Quality} from '../contracts';
import {ease} from '../director/math';
import {grainMap} from '../worksite/joinery';
import {barrel,eyeY,fallX,headY,line,parcel,pitch,plane,standard,winchX,winchY} from './rig';

/** A free-standing mast, tied back to the first completed working platform.
 * Its shoes and timber exist before the galleries rise around it. The only
 * cut it ignores is the construction course in this shot. */
export function createYardLift(quality:Quality) {
  const high=quality==='high',root=new T.Group();
  root.name='yard_lift';root.visible=false;
  const map=grainMap();
  const material=new T.MeshStandardMaterial({vertexColors:true,map,roughness:.82,side:T.DoubleSide});
  material.customProgramCacheKey=()=> 'yard-lift-independent-mast-v1';
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>','');
  };
  const part=(name:string,g:T.BufferGeometry)=>{
    const m=new T.Mesh(g,material);
    m.name='yard_'+name;
    m.userData={evidence:'invented',basis:'1821-carpentry'};
    root.add(m);
    return m;
  };
  const mast=part('mast',standard(high)),drum=part('windlass',barrel(high));
  const pack=part('load',parcel(high)),rope=part('fall',line(high));
  mast.position.z=plane;
  drum.position.set(winchX,winchY,plane);
  let live=true;
  function apply(t:number){
    root.visible=live&&t>=29.82&&t<35;
    if(!root.visible)return;
    const u=ease(30.14,32.35,t),travel=4.765*u,height=2.105+travel;
    // Enter the shot suspended and bring the bottom face level with the
    // next working deck. The fall remains vertical as the pack turns.
    pack.position.set(fallX,height,plane);
    pack.rotation.y=.112*(1-u)*Math.cos(2*Math.PI*u)-.045*u;
    const start=height+eyeY;
    rope.position.set(fallX,start,plane);
    rope.scale.y=headY-start;
    drum.rotation.z=.31+travel/pitch;
  }
  function dispose(){
    if(!live)return;
    live=false;root.visible=false;root.removeFromParent();
    for(const m of [mast,drum,pack,rope])m.geometry.dispose();
    root.clear();material.dispose();map.dispose();
  }
  return {root,apply,dispose};
}
