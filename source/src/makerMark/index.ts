import * as T from 'three';
import {SITE,type Quality} from '../contracts';
import {Kit} from '../joiners/kit';
import type {Shot} from '../director/camera';
import {clamp,ease} from '../director/math';
import {handrail} from './timber';
import {ribbon} from './shaving';
import {buildGrip} from './grip';

const [X,Y,Z]=SITE.notch;
const seconds=(t:number)=>clamp(Number.isFinite(t)?t:0,0,2.4);
const start=.35,end=1.59;

export function markShot(elapsed:number,stable=false,aspect=16/9):Shot{
 const t=seconds(elapsed),u=stable?.5:ease(.12,2.1,t);
 const a=aspect>0&&Number.isFinite(aspect)?aspect:16/9;
 const fov=Math.atan(Math.max(.242,.219/Math.max(.34,a)))*360/Math.PI;
 return {pos:[X+.244-.012*u,Y+.277-.013*u,Z+.184-.007*u],
   look:[X-.003,Y+.004,Z-.003],fov,frameHeight:1,
   viewCentre:[.418+.037*u+.034*(1-ease(.62,1.25,a)),.47],mask:0,roll:0}
}

function setting(k:Kit,scene:T.Scene){
 // The two posts and mid-rail visible beneath the cutting surface are
 // part of the temporary timber setting of the first box.
 const frame=k.batch('mark.box','timber');
 for(const z of [4.02,Z-.36,Z+.36,6.48])frame.box(X,3.54,z,.13,.88,.13,0x78462a);
 frame.box(X,3.52,5.25,.08,.09,3.06,0x815337);
 for(const side of [-1,1])frame.box(X,3.54,Z+.72*side,.09,.92,.09,0x613921,-side*.58);
 for(let i=0;i<13;i++)frame.box(X+.09+.18*i,3.09,5.25,.178,.06,3.30,i%3?0x774c30:0x6b462e);
 // Muted boards across the void, far below the sitting place.
 for(let i=0;i<28;i++)frame.box(1.95,SITE.floor-.05,1.1+i*.369,10.5,.09,.363,i%3?0x4f372b:0x463122);
 frame.mount(k.root);
 const key=new T.DirectionalLight(0xffe0ad,2.7);
 key.position.set(-.49,1,-.39);
 const rim=new T.DirectionalLight(0xffd6ae,1.04);
 rim.position.set(.12,.39,-1);
 scene.add(key,rim,new T.HemisphereLight(0xe1e7f6,0x915d41,1.68));
 scene.background=new T.Color(0x362b26);
 scene.fog=new T.FogExp2(0x37271f,.151)
}

/** Stand-alone memory of the apprentice's mark. Seconds are elapsed
 * presentation time within the 2.4 second insert, including on rewind. */
export function createMakerMark(quality:Quality){
 const scene=new T.Scene(),k=new Kit(quality);
 scene.name='maker_mark_1821';k.root.name='mark.box_and_hand';scene.add(k.root);
 const rail=handrail(k,quality),tool=buildGrip(k),chip=ribbon(k,rail.curl);
 setting(k,scene);
 (k.material('metal') as T.MeshStandardMaterial).metalness=.49;
 const release=k.finish(),contact=new T.Vector3(),site=new T.Vector3(X,Y,Z);
 scene.traverse(o=>{o.userData.evidence='invented'});
 let dead=false;
 function apply(elapsed:number){
  if(dead)return;
  const t=seconds(elapsed),reach=1-ease(.015,start,t),lift=ease(end,2.05,t);
  const phase=clamp((t-start)/(end-start));
  const u=.19*phase+.81*ease(0,1,phase);
  rail.carve(u,contact);
  const pressure=ease(.28,.64,t)*(1-ease(1.37,1.68,t));
  const exit=ease(1.68,2.14,t);
  tool.position.set(contact.x+.014*reach+.133*exit,contact.y+.037*reach+.077*lift,
    contact.z-.018*reach-.179*exit);
  tool.rotation.set(-.026-.072*pressure-.081*exit,
    .693-.098*u+.042*reach,.71-.125*pressure-.136*lift,'YZX');
  rail.tip.copy(tool.position).sub(site);
  rail.grip.set(.097,.005,0).applyQuaternion(tool.quaternion).add(rail.tip);
  chip(contact,u,Math.max(0,t-end))
 }
 function dispose(){
  if(dead)return;
  dead=true;release();scene.clear()
 }
 apply(0);
 return {scene,apply,dispose}
}
