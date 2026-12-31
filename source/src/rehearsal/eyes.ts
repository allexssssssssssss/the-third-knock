import * as T from 'three';
import {ease} from './kit';

type Head=T.Mesh<T.BufferGeometry,T.Material>;

// Two visual axes, one fixation. Project onto a plane 11 mm in front
// of each eye centre. Pattern UVs in the shader are in millimetres.
export function focusPair(a:Head,b:Head,stageA:T.Group,stageB:T.Group,book:T.Mesh){
  const other=new T.Vector3(),target=other.clone(),local=other.clone();
  const inverse=new T.Quaternion();
  const home=new T.Vector3();
  function partner(src:Head,srcRoot:T.Group,root:T.Group){
    return other.set(0,.0057,.072).applyQuaternion(src.quaternion).add(src.position)
      .applyQuaternion(srcRoot.quaternion).add(srcRoot.position)
      .sub(root.position).applyQuaternion(inverse.copy(root.quaternion).invert());
  }
  function set(m:Head,blink:number,r:number,slant:number){
    local.subVectors(target,m.position).applyQuaternion(inverse.copy(m.quaternion).invert());
    const scale=11/Math.max(.02,local.z-.065);
    const l=(local.x+r)*scale,h=(local.x-r)*scale;
    const dy=(local.y-.0057)*scale;
    m.material.userData.pupils.set(l,dy+l*slant,h,dy-h*slant);
    m.material.userData.gaze.set(blink,(l+h)*.5,dy);
  }
  return (t:number,signal:number,reader:number)=>{
    target.copy(partner(b,stageB,stageA));
    home.set(0,0,1.4).applyQuaternion(a.quaternion).add(a.position);
    target.lerp(home,ease(t,2.83,3.94));
    set(a,signal,.030,.079);
    target.set(0,.042,-.014).applyQuaternion(book.quaternion).add(book.position);
    target.lerp(partner(a,stageA,stageB),ease(t,1.655,1.795));
    home.set(0,0,2).applyQuaternion(b.quaternion).add(b.position);
    target.lerp(home,ease(t,2.57,3.03));
    set(b,reader,.031,.034);
  };
}
