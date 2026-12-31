import {Mesh,Quaternion,Vector3,type Group,type BufferGeometry} from 'three';
import {ease} from '../director/math';

// "cord" maintains the pinch by design. Open ONLY the last two joints
// of these two fingers, after Performer has rebuilt the skin for this frame.
// Neither rest data nor shared materials, wrist or palm are modified.
export function releaseFinger(root:Group,name:'index'|'thumb'){
  const skin=(root.getObjectByName('finger_'+name+'_skin') as Mesh).geometry as BufferGeometry;
  const nail=(root.getObjectByName('nail_'+name) as Mesh).geometry as BufferGeometry;
  const joint=root.getObjectByName('finger_'+name+'_pip')!;
  const end=root.getObjectByName('finger_'+name+'_dip')!;
  const tip=root.getObjectByName('contact_'+name+'_tip')!;
  const wrist=joint.parent!,arm=wrist.parent!;
  const uv=skin.getAttribute('uv');
  let cols=1;
  while(cols<uv.count&&uv.getY(cols)===0)cols++;
  const rows=uv.count/cols;
  const first=new Float32Array(rows),last=new Float32Array(rows);
  const a=new Vector3(),b=new Vector3(),p=new Vector3(),local=new Quaternion();
  const proximal=new Quaternion(),distal=new Quaternion(),turn=new Quaternion();
  const index=name==='index';
  const axis=index?new Vector3(1,0,0):new Vector3(-.48,-.87,-.085).normalize();
  let ready=false;
  function bind(){
    // Measure arc distance, not row index. Extra folds at a knuckle pack
    // many rows into a millimetre. Blending over those alone flips the skin.
    const attr=skin.getAttribute('position');
    let u=0,v=0,dist=0,pip=Infinity,dip=Infinity;
    for(let i=0;i<rows;i++){
      a.set(0,0,0);
      for(let j=0;j<cols;j++)a.add(p.fromBufferAttribute(attr,i*cols+j));
      a.multiplyScalar(1/cols);
      if(i)dist+=a.distanceTo(b);
      b.copy(a);first[i]=dist;
      const d=a.distanceToSquared(joint.position),e=a.distanceToSquared(end.position);
      if(d<pip){pip=d;u=dist}
      if(e<dip){dip=e;v=dist}
    }
    for(let i=1;i<rows;i++){
      const s=first[i];
      first[i]=ease(Math.max(0,u-.012),u+.014,s);
      last[i]=ease(v-.013,v+.006,s);
    }
    ready=true;
  }
  function bend(point:Vector3){
    return point.sub(end.position).applyQuaternion(distal).add(end.position)
      .sub(joint.position).applyQuaternion(proximal).add(joint.position);
  }
  function update(g:BufferGeometry,plate:boolean,angle:number){
    const pos=g.getAttribute('position'),normal=g.getAttribute('normal');
    const n=plate?pos.count:cols;
    for(let i=plate?0:1;i<(plate?1:rows);i++){
      const lo=plate?1:first[i],hi=plate?1:last[i];
      if(!lo&&!hi)continue;
      proximal.setFromAxisAngle(b,angle*(index?.34:.32)*lo);
      distal.setFromAxisAngle(b,angle*(index?.38:.23)*hi);
      turn.multiplyQuaternions(proximal,distal);
      for(let k=i*n;k<(i+1)*n;k++){
        bend(p.fromBufferAttribute(pos,k));
        pos.setXYZ(k,p.x,p.y,p.z);
        p.fromBufferAttribute(normal,k).applyQuaternion(turn).normalize();
        normal.setXYZ(k,p.x,p.y,p.z);
      }
    }
    pos.needsUpdate=normal.needsUpdate=true;
    if(g.boundingBox)g.computeBoundingBox();
    if(g.boundingSphere)g.computeBoundingSphere();
  }
  return (amount:number)=>{
    if(!amount)return;
    if(!ready)bind();
    local.multiplyQuaternions(arm.quaternion,wrist.quaternion).invert();
    b.copy(axis).applyQuaternion(local);
    update(skin,false,amount);
    // All the vertices of the nail and its bed undergo one rigid transform.
    update(nail,true,amount);
    bend(tip.position);
    end.position.sub(joint.position).applyQuaternion(proximal).add(joint.position);
  };
}
