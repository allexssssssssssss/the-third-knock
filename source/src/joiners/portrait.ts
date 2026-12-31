import {Vector3,Quaternion,type Object3D} from 'three';
import type {Kit} from './kit';
import {carving} from './carvedHead';
import {modelEyes} from './faceDetail';

export function portrait(k:Kit,old:boolean,name:string){
  const {head,lids,sockets}=carving(k,old,name);
  modelEyes(lids.material,old);
  const inv=new Quaternion(),peer=new Vector3(),a=new Vector3(),b=new Vector3();
  const {look,other}=lids.material.userData;
  // Fit the two globe centres to the actual curved socket meshes.
  const aim=(u:Vector3,o:Vector3,amount:number,target:Vector3,blend:number)=>{
    a.copy(target).sub(head.position).applyQuaternion(inv).sub(o).normalize();
    b.copy(peer).sub(head.position).applyQuaternion(inv).sub(o).normalize();
    a.lerp(b,blend).normalize();
    u.set(amount,Math.min(4.5,Math.max(-3.1,-12*a.y)),Math.min(4,Math.max(-4,12*a.x)));
  };
  return {head,blink:(amount:number,target:Vector3,partner:Object3D,blend:number)=>{
    peer.set(0,.006,.067).applyQuaternion(partner.quaternion).add(partner.position);
    inv.copy(head.quaternion).invert();
    aim(look,sockets[0],amount,target,blend);aim(other,sockets[1],amount,target,blend)
  }};
}
