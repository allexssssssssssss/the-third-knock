import {Mesh,Vector3,type Object3D} from 'three';
import type {Cast} from '../../src/director/actors';
type P=[number,number];
type Plane=[number,number,number];

// Construct a conservative convex cross-section from the actual mesh.
// Both grip rails are straight throughout the finger contact region.
// A positive gap remains positive for the rounded end caps as well.
function planes(o:Mesh){
  const pos=o.geometry.getAttribute('position'),pts:P[]=[];
  for(let i=0;i<pos.count;i++){
    if((o.material as {name:string}).name==='last_ticket_graphite'&&Math.abs(pos.getY(i))<.066)continue;
    pts.push([pos.getX(i)*1000,pos.getZ(i)*1000]);
  }
  pts.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const half=(src:P[])=>{
    const hull:P[]=[];
    for(const c of src){
      while(hull.length>1){
        const a=hull[hull.length-2],b=hull[hull.length-1];
        if((b[0]-a[0])*(c[1]-a[1])>(b[1]-a[1])*(c[0]-a[0])+1e-10)break;
        hull.pop();
      }
      hull.push(c);
    }
    hull.pop();return hull;
  };
  const loop=half(pts).concat(half(pts.reverse()));
  return loop.map(([x,z],i):Plane=>{
    const [u,v]=loop[(i+1)%loop.length],len=Math.hypot(u-x,v-z);
    return [(v-z)/len,(x-u)/len,(x*v-z*u)/len];
  });
}
function intersects(p:P[],hull:Plane[],offset:number){
  for(const [a,b,c] of hull){
    const clipped:P[]=[];
    let u=p[p.length-1],prev=a*u[0]+b*u[1]-c-offset;
    for(const v of p){
      const d=a*v[0]+b*v[1]-c-offset;
      if((prev>0)!==(d>0)){
        const f=prev/(prev-d);
        clipped.push([u[0]+f*(v[0]-u[0]),u[1]+f*(v[1]-u[1])]);
      }
      if(d<=0)clipped.push(v);
      u=v;prev=d;
    }
    if(!clipped.length)return false;
    p=clipped;
  }
  return true;
}
export function local(o:Mesh,phone:Object3D){
  const mat=phone.matrixWorld.clone().invert().multiply(o.matrixWorld);
  const p=o.geometry.getAttribute('position');
  return Array.from({length:p.count},(_,i)=>new Vector3().fromBufferAttribute(p,i).applyMatrix4(mat).multiplyScalar(1000));
}
export function surfaces(cast:Cast){
  cast.group.updateMatrixWorld(true);
  const root=cast.hands[0].root,phone=root.getObjectByName('prop_phone')!;
  const profiles=['phone_body','phone_screen'].map(name=>planes(phone.getObjectByName(name) as Mesh));
  // Key vertices occur only between the two 66 mm tangent lines.
  const body=phone.getObjectByName('phone_body') as Mesh;
  const key=(body.material as {name:string}).name==='last_ticket_graphite'
    ?local(body,phone).filter(v=>Math.abs(v.y)<66):[];
  const mid=(c:'x'|'y'|'z')=>{
    const v=key.map(p=>p[c]),lo=Math.min(...v),hi=Math.max(...v);
    return [(lo+hi)*.5,(hi-lo)*.5];
  };
  const [cx,rx]=mid('x'),[cy,ry]=mid('y'),[cz,rz]=mid('z');
  const result:Record<string,{side:number,glass:number,buttonBound:number,contactY:number}>= {};
  root.traverseVisible(o=>{
    if(!(o instanceof Mesh)||!/^finger_.*_skin$|^nail_|^performer_palm$/.test(o.name))return;
    const points=local(o,phone),id=o.geometry.index!.array;
    let button=Infinity,contactY=0;
    const gap=[20,20];
    for(let i=0;i<id.length;i+=3){
      const a=points[id[i]],b=points[id[i+1]],c=points[id[i+2]];
      const abc=[a,b,c];
      if(key.length){
        const bound=(u:number,v:number,w:number,r:number)=>Math.max(0,Math.min(u,v,w)-r,-Math.max(u,v,w)-r);
        const dx=bound(a.x-cx,b.x-cx,c.x-cx,rx);
        const y=bound(a.y-cy,b.y-cy,c.y-cy,ry);
        const dz=bound(a.z-cz,b.z-cz,c.z-cz,rz);
        button=Math.min(button,Math.hypot(dx,y,dz));
      }
      const tri=abc.map((v):P=>[v.x,v.z]);
      for(let j=0;j<2;j++){
        const hull=profiles[j];
        if(!intersects(tri,hull,gap[j]))continue;
        let lo=-8,hi=gap[j];
        for(let l=0;l<19;l++){
          const mid=(lo+hi)*.5;
          if(intersects(tri,hull,mid))hi=mid;else lo=mid;
        }
        gap[j]=hi;
        if(hi<=gap[1-j])contactY=(a.y+b.y+c.y)/3;
      }
    }
    const round=(n:number)=>+n.toFixed(5);
    result[o.name]={side:round(gap[0]),glass:round(gap[1]),buttonBound:round(button),contactY:round(contactY)};
  });
  return result;
}
