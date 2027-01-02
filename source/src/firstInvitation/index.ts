import {invitationFinish} from '../surfaces/invitation';
import {Group} from 'three';
import type {Quality} from '../contracts';
import {card} from './card';
import {grip} from './hand';

const unit=(x:number)=>Number.isFinite(x)?Math.min(1,Math.max(0,x)):0;
export function createFirstInvitation(quality:Quality){
 const high=quality==='high',root=new Group(),paper=card(high),hand=grip(high);
 root.name='first_invitation';
 root.add(paper.mesh,...hand.parts);
 root.traverse(o=>Object.assign(o.userData,{evidence:'invented',
  basis:'Original engraved invitation and right hand for a premonition. No historic ticket reproduced.'}));
 const shade=invitationFinish(root);
 let lastD=0,lastP=0,dead=false;
 function apply(damage:number,pressure:number){
  if(dead)return;
  const d=unit(damage),p=unit(pressure);
  if(lastP===p&&lastD===d)return;
  shade(d);
  paper.bend(d,p);
  if(lastP!==p)hand.squeeze(p);
  lastP=p;lastD=d
 }
 function dispose(){
  if(dead)return;
  dead=true;root.removeFromParent();root.clear();
  hand.dispose();paper.dispose()
 }
 return {root,apply,dispose}
}
