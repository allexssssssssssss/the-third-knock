import type {Mesh, Group, BufferGeometry} from 'three';
import {thresholdGeometry,recessBoxPier} from './boxThresholdGeometry';

const radius=.18;
const obstacles=[
  // Both chair frames, the upholstered backs and the optional crest caps.
  [8.22,4.01,8.84,4.68],[8.30,6.00,8.88,6.64],
  // The full depth of the moulding, including the plinths.
  [9.188,3.60,9.35,4.84],[9.188,5.66,9.35,6.90]
] as const;

/** Horizontal body clearance in the first right box. A13 owns movement
 * beyond the seam and checks the moving leaf on the corridor side. */
export function canWalkBox(x:number,z:number):boolean {
  if(!(x>=7.50&&x<=9.35&&z>=4.06&&z<=6.44))return false;
  // Four low corbels project slightly beyond the parapet. Between the
  // middle two a visitor can stand directly over the chisel mark.
  if(x<7.525&&Math.abs(z-5.25)>.18)return false;
  for(const [x0,z0,x1,z1] of obstacles){
    const dx=Math.max(0,x0-x,x-x1),dz=Math.max(0,z0-z,z-z1);
    if(dx*dx+dz*dz<radius*radius-1e-12)return false;
  }
  return true;
}

const names=['hero_box_wood','hero_box_velvet','hero_box_gilt','auditorium_outer_shell','hero_box_remnant'] as const;
const visits=new WeakMap<Group,(enabled?:boolean)=>void>();
const surveys=new WeakSet<Group>();

/** Called after FirstTier.show. Keep the real aperture even after the upper
 * bay and trim have gone. FirstTier.hide can still restore all originals. */
export function setBoxSurvey(root:Group,active:boolean):void {
  if(active){
    surveys.add(root);
    setBoxVisit(root,true);
  }else if(surveys.delete(root))visits.get(root)?.();
}

/** Call after theatre.apply for each side, with the original theatre.root.
 * The first visit snapshots the finished hall, after the ground-floor doors
 * have been cut. Outside a visit the actual original buffers are restored. */
export function setBoxVisit(root:Group,enabled:boolean):void {
  const visit=visits.get(root);
  if(visit){visit(enabled);return;}
  if(!enabled)return;
  const trim=root.getObjectByName('hero_box_finishes');
  const bay=root.getObjectByName('hall_bay_upper_right');
  const repair=root.getObjectByName('hero_notch_repair_inlay');
  const broken=root.getObjectByName('hero_box_ruin_splinter');
  const timber=root.getObjectByName('hero_box_timber');
  const accessible=()=>!repair?.visible&&(
    trim?.visible&&bay?.visible&&bay.position.lengthSq()===0||
    surveys.has(root)&&!timber?.visible&&(trim?.visible||broken?.visible)
  );
  if(!accessible())return;
  const meshes=names.map(name=>root.getObjectByName(name)).filter((o):o is Mesh=>(o as Mesh|undefined)?.isMesh===true);
  if(meshes.length!==names.length)return;
  const bindings=meshes.map(mesh=>({
    mesh,original:mesh.geometry,opened:thresholdGeometry(mesh.name,mesh.geometry)
  }));
  const pier=root.getObjectByName('hall_ruin_stubs') as Mesh|undefined;
  const uncut=pier?.geometry;
  let recess:BufferGeometry|undefined;
  let active=false,requested=false;
  const toggle=(show?:boolean)=>{
    if(show!==undefined)requested=show;
    const next=requested&&!!accessible();
    if(pier&&uncut){
      const inside=next&&surveys.has(root)&&pier.visible;
      if(inside)recess??=recessBoxPier(uncut);
      if(recess)pier.geometry=inside?recess:uncut;
    }
    if(next===active)return;
    active=next;
    for(const part of bindings)part.mesh.geometry=next?part.opened:part.original;
  };
  // Theatre owns the original wood geometry and disposes it even if a
  // visit is active. The alternative buffers have no shared attributes.
  const owner=bindings[0].original;
  const release=()=>{
    owner.removeEventListener('dispose',release);
    surveys.delete(root);visits.delete(root);toggle(false);
    for(const part of bindings)part.opened.dispose();
    recess?.dispose();
  };
  owner.addEventListener('dispose',release);
  visits.set(root,toggle);toggle(true);
}
