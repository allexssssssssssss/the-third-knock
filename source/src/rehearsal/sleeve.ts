import * as T from 'three';
import {type Kit,joint,sin,cos,linen,brass,skin,tint,tau} from './kit';
import {palm} from './gesture';
import {sea,blouse} from './wardrobe';

const V=T.Vector3;
export function arm(k:Kit,id:string,s:number,her:boolean){
  const b=k.batch(id+'.sleeve','tailored'),c=her?sea:blouse;
  const l=her?.293:.315,r=her?.248:.272,n=k.high?22:12;
  const {mesh,wrist}=palm(k,id,s,her);
  // One indexed sleeve. Sections approach a circular elbow fillet,
  // turn together, then continue to the turned cuff.
  const up=[[-.062,.011],[-.055,.033],[-.043,.048],[-.021,.061],[.003,.067],
    [.026,.065],[.052,.061],[.075,.06],[.094,.056],[.113,.058],[.132,.055]];
  const arcs=k.high?10:7;
  const rows=up.length+4+arcs+7,step=n+1;
  b.grid(n,rows-1,(u,v)=>{
    const angle=tau*u,inner=Math.max(0,-cos(angle));
    const squeeze=Math.max(0,1-Math.abs(v-.61)*4)*inner;
    const tone=.92+.037*cos(6*angle+v)-.25*squeeze-.18*(v<.11?1-v/.11:0);
    b.vertex([.05*cos(angle),v,.05*sin(angle)],c,u,v,tone);
  },true);
  for(let i=0;i<b.idx.length;i+=3){
    const v=b.idx[i+1];b.idx[i+1]=b.idx[i+2];b.idx[i+2]=v;
  }
  const split=b.xyz.length/3;
  b.loft([[r-.069,.047,.045],[r-.064,.049,.047],[r-.024,.044,.041],
    [r-.02,.044,.042],[r-.019,.027,.023]],linen,n,.021);
  b.loft([[r-.064,.05,.048],[r-.059,.05,.048]],her?brass:tint(c,.64),n);
  b.loft([[r-.029,.046,.043],[r-.026,.046,.043]],tint(linen,.61),n);
  b.egg(s*.044,r-.034,.005,.007,.007,.006,brass);
  b.loft([[r-.043,.029,.024],[r-.011,.028,.024],[r,.027,.022],[r+.013,.023,.018],
    [r+.022,.011,.01]],skin(her),n);
  const sleeve=b.mount(k.root);
  sleeve.frustumCulled=false;
  sleeve.userData.sections={rows,n};
  const g=sleeve.geometry;
  const pos=g.attributes.position as T.BufferAttribute,norm=g.attributes.normal as T.BufferAttribute;
  const home=pos.clone(),directions=norm.clone();
  pos.setUsage(T.DynamicDrawUsage);norm.setUsage(T.DynamicDrawUsage);
  const shoulder=joint(k.root,id+'.shoulder'),elbow=joint(k.root,id+'.elbow'),end=joint(k.root,id+'.wrist');
  const axis=new V(),pole=new V(),buf=new V(),lower=new T.Quaternion();
  const top=new V(),bottom=new V(),across=new V(),out=new V(),centre=new V();
  const tangent=new V(),along=new V(),cross=new V(),rot=new T.Matrix4();
  const rim=[.048,.053,.049,.052,.044,.048,.039];
  const a=shoulder.position,bend=elbow.position,w=end.position;
  joint(mesh,id+'.socket',wrist.x,wrist.y,wrist.z);
  function pose(chest:T.Object3D,action:number){
    a.set(s*(her?.163:.186),.442+.015*action,.009+.035*action)
      .applyQuaternion(chest.quaternion).add(chest.position);
    w.copy(wrist).applyQuaternion(mesh.quaternion).add(mesh.position);
    const d=axis.subVectors(w,a).length();axis.normalize();
    pole.set(s*(.58+.32*action),-1,-.49+.15*action).applyQuaternion(chest.quaternion);
    // Let the back of the holding hand guide the elbow. The outward
    // component keeps the upper sleeve clear of the waistcoat.
    if(!her)pole.normalize().lerp(buf.copy(wrist).normalize().applyQuaternion(mesh.quaternion),.75);
    pole.addScaledVector(axis,-pole.dot(axis)).normalize();
    const q=(d*d+l*l-r*r)/(2*d);
    bend.copy(a).addScaledVector(axis,q).addScaledVector(pole,Math.sqrt(Math.max(0,l*l-q*q)));
    top.subVectors(bend,a).normalize();bottom.subVectors(w,bend).normalize();
    across.crossVectors(top,bottom).normalize();
    const angle=top.angleTo(bottom),half=Math.tan(angle*.5);
    const radius=Math.min(.074,.119/Math.max(.001,half)),trim=radius*half;
    for(let j=0;j<rows;j++){
      let width=0,compression=0;
      if(j<up.length+4){
        const u=(j-up.length+1)*.25;
        const h=j<up.length?up[j][0]:.132+(l-trim-.132)*u;
        width=j<up.length?up[j][1]:.055-.005*u+.003*sin(u*9);
        compression=Math.max(0,u)*.7;
        centre.copy(a).addScaledVector(top,h);
        // Drape the sleeve head from the clavicle, not a ball at the joint.
        if(j<6){
          const f=1-j/6;
          buf.set(-s*.054,.004,-.016).applyQuaternion(chest.quaternion);
          centre.addScaledVector(buf,f*f);
        }
        tangent.copy(top);
      }else if(j<up.length+4+arcs){
        const t=(j-up.length-3)/arcs,theta=t*angle;
        out.crossVectors(top,across);
        centre.copy(bend).addScaledVector(top,-trim+radius*sin(theta))
          .addScaledVector(out,radius*(cos(theta)-1));
        tangent.copy(top).multiplyScalar(cos(theta)).addScaledVector(out,-sin(theta));
        width=.051+.004*sin(t*Math.PI);compression=.7+.3*sin(t*Math.PI);
      }else{
        const i=j-up.length-4-arcs,u=(i+1)/7;
        const h=trim+u*(r-.043-trim);
        centre.copy(bend).addScaledVector(bottom,h);
        tangent.copy(bottom);width=rim[i];compression=.7*(1-u);
      }
      out.crossVectors(tangent,across);
      for(let i=0;i<=n;i++){
        const ang=tau*i/n,cs=cos(ang),sn=sin(ang);
        const inner=Math.max(0,-cs),wrinkle=sin(1.82*j+2.8*sn+.39*s);
        const grain=.052*sin(5*ang+.21*j)+.021*cos(8*ang-.48*j);
        const strain=inner*compression;
        const gather=.118*wrinkle*strain+.047*sin(j*1.3+2*cs)*(1-compression);
        const w0=width*(her?.912:1)*(1+grain+gather);
        const x=cs<0&&compression>.62?Math.min(w0,radius*.84):w0;
        buf.copy(centre).addScaledVector(out,x*cs)
          .addScaledVector(across,w0*sn).addScaledVector(tangent,.0018*strain*wrinkle);
        pos.setXYZ(j*step+i,buf.x,buf.y,buf.z);
      }
    }
    // Central differences on the new surface include the local folds.
    for(let j=0;j<rows;j++)for(let i=0;i<=n;i++){
      const at=j*step+i;
      cross.fromBufferAttribute(pos,j*step+(i+1)%n).sub(buf.fromBufferAttribute(pos,j*step+(i+n-1)%n));
      along.fromBufferAttribute(pos,Math.min(rows-1,j+1)*step+i)
        .sub(buf.fromBufferAttribute(pos,Math.max(0,j-1)*step+i));
      buf.crossVectors(along,cross).normalize();
      norm.setXYZ(at,buf.x,buf.y,buf.z);
    }
    lower.setFromRotationMatrix(rot.makeBasis(out,bottom,across));
    for(let i=split;i<pos.count;i++){
      buf.fromBufferAttribute(home,i).applyQuaternion(lower).add(bend);
      pos.setXYZ(i,buf.x,buf.y,buf.z);
      buf.fromBufferAttribute(directions,i).applyQuaternion(lower);
      norm.setXYZ(i,buf.x,buf.y,buf.z);
    }
    pos.needsUpdate=norm.needsUpdate=true;
  }
  return {mesh,pose};
}
