import {Group, Matrix4, Mesh, type BufferGeometry, type Object3D} from 'three';
import type {Quality} from '../contracts';
import {coat} from './coat';
import {head} from './cap';
import {sleeve} from './sleeve';

type Costume={apply():void;dispose():void};
const active=new WeakMap<Group,Costume>();

/** Dress one assembled stage watch. The watch retains the materials, pivots,
 * facial expression, glove contact and all control of its performance. */
export function createPumpTailor(root:Group,quality:Quality):Costume {
  const previous=active.get(root);
  if(previous)return previous;
  const part=(name:string)=>root.getObjectByName('ff_left_'+name);
  const spine=part('spine'), body=part('torso'), face=part('face');
  const l=part('uarm_L'),r=part('uarm_R'),fl=part('farm_L'),fr=part('farm_R');
  const left=part('hand_L_mesh')?.parent,right=part('hand_R_mesh')?.parent;
  if(!(body instanceof Mesh && face instanceof Mesh && spine?.parent && left && right &&
      l instanceof Mesh && r instanceof Mesh && fl instanceof Mesh && fr instanceof Mesh))
    return {apply(){},dispose(){}};

  const pelvis:Object3D=spine.parent, high=quality==='high', shirt=coat(high);
  const a=sleeve(shirt.left,-1,l,fl,left), b=sleeve(shirt.right,1,r,fr,right);
  const swaps:[Mesh,BufferGeometry,BufferGeometry][]=[
    [body,body.geometry,shirt.geometry],[face,face.geometry,head(face.geometry,high)],
    [l,l.geometry,a.top],[fl,fl.geometry,a.bottom],[r,r.geometry,b.top],[fr,fr.geometry,b.bottom],
  ];
  for(const [mesh,,geometry] of swaps){
    geometry.name='workwear_'+mesh.name;
    mesh.geometry=geometry;
  }
  const toSpine=new Matrix4();
  const costume:Costume={
    apply(){
      if(active.get(root)!==costume)return;
      toSpine.multiplyMatrices(pelvis.matrix,spine.matrix).invert();
      a.apply(toSpine);
      b.apply(toSpine);
    },
    dispose(){
      if(active.get(root)!==costume)return;
      active.delete(root);
      for(const [mesh,original,geometry] of swaps){
        if(mesh.geometry===geometry)mesh.geometry=original;
        geometry.dispose();
      }
    },
  };
  active.set(root,costume);
  return costume;
}
