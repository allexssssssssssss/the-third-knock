import {Euler,Group,Matrix4,Mesh,MeshStandardMaterial,Quaternion,Vector3,type PerspectiveCamera} from 'three';
import type {Quality} from '../contracts';
import type {Performer} from '../contracts/actor';
import {storyCamera} from '../director/camera';
import {clamp,ease} from '../director/math';
import {releaseFinger} from './open';
import {fitThenar} from './thenar';
import {planeCurl} from './wood';

const release=44.96;
const rollIn=new Quaternion().setFromEuler(new Euler(.078,-.045,-.05,'YXZ'));
const up=new Vector3(0,1,0);
function seat(t:number){
  const shot=storyCamera(t,true);
  const position=new Vector3(...shot.pos);
  const rotation=new Quaternion().setFromRotationMatrix(
    new Matrix4().lookAt(position,new Vector3(...shot.look),up));
  return {position,rotation};
}

// The hand is eye-relative, but once free the wood carries the velocity
// of the moving seat shot. Sample the rail, never the previous frame.
const origin=seat(release),before=seat(release-.0005),after=seat(release+.0005);
export function createShaving(quality:Quality,hand:Performer){
  const root=new Group();
  root.name='first_evening';root.visible=false;
  root.userData.evidence='invented';
  const wood=new MeshStandardMaterial({vertexColors:true,roughness:.80,metalness:0});
  wood.name='fresh_planed_wood';
  const pieces=planeCurl(quality).map(({geometry,centre},i)=>{
    const mesh=new Mesh(geometry,wood);
    mesh.name=i?'shaving_flake_'+i:'carpenter_shaving';
    root.add(mesh);
    const axis=new Vector3(4.5-2*i,-8.1+6*i,-2.3-7*i);
    const speed=axis.length();axis.normalize();
    const drift=new Vector3(-.028*i,.035*(i%2),-.017*i);
    return {mesh,centre,axis,speed,drift};
  });
  const index=releaseFinger(hand.root,'index'),thumb=releaseFinger(hand.root,'thumb');
  const euler=new Euler(),grip=new Quaternion(),offset=new Vector3();
  const launch=new Quaternion(),pan=new Quaternion(),spin=new Quaternion();
  const v=new Vector3(),p=new Vector3(),a=new Vector3(),local=new Vector3();
  const pose={person:'carpenter' as const,grip:'cord' as const,flex:0,time:0};
  let thenar:(()=>void)|undefined;
  let disposed=false;

  function apply(camera:PerspectiveCamera,t:number){
    root.visible=false;
    if(disposed||!(t>=43.8&&t<45.98))return;
    const wrist=hand.root;
    wrist.visible=t<45.65;
    if(!wrist.visible)return;
    const u=Math.max(0,t-release);
    const low=1-ease(43.81,44.30,t),turn=1-ease(44.14,44.93,t);
    const fold=1-(1-clamp(u/.143))**2,down=ease(.068,.54,u);
    const narrow=1-ease(.46,1.08,camera.aspect);
    // On a phone draw the elbow in, leaving the full pinch inside the frame.
    offset.set(.061-.034*narrow+(.018-.013*narrow)*turn+.174*low,
      -.011+.025*narrow-.010*turn-.445*low,-.25-.047*narrow-.017*turn-.018*low);
    grip.setFromEuler(euler.set(.12-.05*turn,1.10+.18*narrow-(.48-.22*narrow)*turn,
      -.40-.44*narrow+.066*turn,'ZYX')).multiply(rollIn);
    pose.time=t;
    hand.apply(pose);
    thenar??=fitThenar(wrist,quality);
    thenar();
    index(fold);thumb(fold);
    wrist.quaternion.copy(camera.quaternion).multiply(grip);
    wrist.rotateY(.092*fold);wrist.rotateZ(.18*down);
    wrist.position.set(.026*fold+.16*down,-.012*fold-.439*down,-.022*down)
      .add(offset).applyQuaternion(camera.quaternion).add(camera.position);

    // Keep falling well below even the portrait frame, then clear the stage.
    root.visible=u<.41;
    if(!root.visible)return;
    if(u===0){
      for(const {mesh,centre} of pieces){
        mesh.quaternion.copy(wrist.quaternion);
        mesh.position.copy(centre).applyQuaternion(wrist.quaternion).add(wrist.position);
      }
      return;
    }
    const now=seat(t);
    const moving=now.position.distanceToSquared(camera.position)<1e-10;
    if(moving){
      pan.copy(now.rotation).invert().multiply(camera.quaternion);
      launch.copy(origin.rotation).multiply(pan);
    }else launch.copy(camera.quaternion);
    for(const {mesh,centre,axis,speed,drift} of pieces){
      local.copy(centre).applyQuaternion(grip).add(offset);
      v.copy(drift).applyQuaternion(launch);
      if(moving){
        local.applyQuaternion(pan);
        v.addScaledVector(p.copy(local).applyQuaternion(after.rotation).add(after.position)
          .sub(a.copy(local).applyQuaternion(before.rotation).add(before.position)),1000);
      }
      mesh.position.copy(local).applyQuaternion(moving?origin.rotation:launch)
        .add(moving?origin.position:camera.position).addScaledVector(v,u);
      mesh.position.y-=4.905*u*u;
      mesh.quaternion.copy(launch).multiply(spin.setFromAxisAngle(axis,u*speed)).multiply(grip);
    }
  }
  return {root,apply,dispose(){
    if(disposed)return;
    disposed=true;root.visible=false;root.removeFromParent();
    for(const {mesh} of pieces)mesh.geometry.dispose();
    wood.dispose();
  }};
}
