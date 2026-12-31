import {Euler,Quaternion,Vector3,type Mesh} from 'three';
import {mix,sin,cos,tau} from './kit';

// Ease into the end of a movement without a hard stop. All directions in
// this file belong to the upper chest, not to the upright room.
function soften(v:number,knee:number,end:number){
  const u=Math.abs(v)-knee;
  return u<=0?v:Math.sign(v)*(knee+(end-knee)*Math.tanh(u/(end-knee)))
}

export function carriage(chest:Mesh,head:Mesh,old:boolean,neck:number,n:number){
  const inv=new Quaternion(),local=new Quaternion(),swing=new Quaternion(),ring=new Quaternion();
  const e=new Euler(),up=new Vector3(0,1,0),v=up.clone(),p=v.clone(),end=v.clone(),normal=v.clone();
  const pos=chest.geometry.getAttribute('position'),norm=chest.geometry.getAttribute('normal');
  // Each solve starts from the same shoulder anchor. Alternating the two
  // characters twice accounts for the small movement of the other head.
  function face(work:Vector3,partner:Vector3,toPeer:number,nod:number,breathe:number){
    inv.copy(chest.quaternion).invert();
    v.subVectors(work,head.position).applyQuaternion(inv).normalize();
    // The pupils lead the last few degrees to the edge under the hands.
    // Keep the ears level with the shoulders instead of levelling the
    // tilted face against the horizon after each turn.
    const down=Math.asin(-v.y);
    const guide=Math.atan2(v.x,v.z);
    const pitch=down-.208;
    const turn=guide*.78;
    v.subVectors(partner,head.position).applyQuaternion(inv).normalize();
    const x=soften(mix(pitch,Math.asin(-v.y),toPeer)+nod+.009*breathe,.493,.589);
    const y=soften(mix(turn,Math.atan2(v.x,v.z),toPeer),1.018,1.144);
    const roll=(old?.015:-.021)+.019*breathe-.127*y;
    local.setFromEuler(e.set(x,y,roll,'YXZ'));
    head.quaternion.copy(chest.quaternion).multiply(local);
    // Rotate about the base of the skull. A short forward glide follows
    // flexion. Neither the chin nor the ears are the pivot.
    end.set(0,.042,.014).applyQuaternion(local);
    end.y+=.626+.044*Math.max(0,x);
    end.z+=.023+(old?.003:0);
    head.position.copy(end).applyQuaternion(chest.quaternion).add(chest.position)
  }
  const t=[0,0,.44,.78,1],rx=[0,0,.054,.056,.046],rz=[0,0,.052,.053,.043];
  function skin(){
    // Leave the two rows bedded inside the shirt and cravat fixed. Roll the
    // upper edge into the skull using swing only, so yaw cannot braid the loft.
    v.set(0,-.024,-.012).applyQuaternion(local).add(end);
    swing.setFromUnitVectors(up,normal.copy(up).applyQuaternion(local));
    for(let j=2;j<=4;j++){
      const f=t[j];
      ring.identity().slerp(swing,.62*f*f);
      for(let i=0;i<=n;i++){
        const u=i===n?0:tau*i/n,s=sin(u),c=cos(u),index=neck+j*(n+1)+i;
        p.set(s*rx[j],0,c*rz[j]).applyQuaternion(ring);
        pos.setXYZ(index,p.x+v.x*f*f,p.y+mix(.529,v.y,f),p.z+v.z*f*f);
        normal.set(s/rx[j],0,c/rz[j]).applyQuaternion(ring).normalize();
        norm.setXYZ(index,normal.x,normal.y,normal.z)
      }
    }
    pos.needsUpdate=norm.needsUpdate=true
  }
  return {face,skin}
}
