import {DoubleSide,Group,Mesh,MeshPhysicalMaterial,MeshStandardMaterial} from 'three';
import type {Quality} from '../contracts';
import {identify,release} from '../finish/assembly';
import {Sculpt} from '../theatre/vignetteSculpt';
import {bodice,neckline,skirt} from './dress';
import {gesture,portrait} from './figure';
import {lightPool} from './pool';
import {entrancePoint,Pose} from './pose';

/** One invented, silent entrance in the restored theatre. The director
 * controls visibility. All joints use the same absolute evening clock. */
export function createFirstEntrance(q:Quality){
 const root=new Group(),p=new Pose();
 root.name='first_entrance';root.position.set(...entrancePoint);root.visible=false;
 const silk=new Sculpt(q==='high'),skin=new Sculpt(q==='high');
 skirt(silk);
 const waist=silk.count;
 silk.frame=p.chest;
 const upper=silk.joint(()=>bodice(silk));
 skin.frame=p.chest;
 const neck=skin.joint(()=>neckline(skin));
 const head=skin.joint(()=>portrait(skin));
 const lead=gesture(skin,p.lead,-1),answer=gesture(skin,p.reply,1);
 const light=lightPool(p);
 const dress=new Mesh(silk.finish(),new MeshPhysicalMaterial({vertexColors:true,side:DoubleSide,
  roughness:.47,specularIntensity:.51,sheen:.46,sheenColor:0xff6147,sheenRoughness:.65}));
 dress.name='entrance_folded_silk';dress.userData.waist=waist;
 const face=new Mesh(skin.finish(),new MeshStandardMaterial({vertexColors:true,side:DoubleSide,roughness:.71}));
 face.name='entrance_performer';
 root.add(dress,face,light.mesh);
 identify(root,'Invented soloist and cue on the restored stage. First entrance, before a sound.');
 let disposed=false;
 function apply(active:boolean,time:number){
  if(disposed)return;
  root.visible=active;
  if(!active)return;
  const t=Number.isFinite(time)?Math.min(24,Math.max(19.15,time)):19.15;
  p.apply(t);
  upper.turn(0,0,0);neck.turn(0,0,0);head.move(p.head);
  lead();answer();light.move(t)
 }
 function dispose(){
  if(disposed)return;
  disposed=true;root.visible=false;release(root);root.clear()
 }
 apply(true,19.15);
 for(const m of [face,dress]){
  m.geometry.computeBoundingSphere();m.geometry.computeBoundingBox();
  m.geometry.boundingSphere!.radius+=.62;m.geometry.boundingBox!.expandByScalar(.62)
 }
 root.visible=false;
 return {root,apply,dispose}
}
