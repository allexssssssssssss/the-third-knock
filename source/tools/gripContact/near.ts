import {Box3,Mesh,Ray,Triangle,Vector3} from 'three';
import type {Cast} from '../../src/director/actors';

// Supplement the staff clearance check with a local finger collision
// check. These meshes share the same wrist frame. Expand boxes by 3 mm,
// then test vertices, edges and segment/triangle intersections.
class Face extends Triangle {
  box=new Box3();
  vertices=[this.a,this.b,this.c];
}
function surface(o:Mesh){
  const g=o.geometry,id=g.index!.array,p=g.getAttribute('position');
  const faces=Array.from({length:id.length/3},()=>new Face());
  return ()=>{
    for(let i=0;i<faces.length;i++){
      const f=faces[i];
      for(let j=0;j<3;j++)f.vertices[j].fromBufferAttribute(p,id[3*i+j]).multiplyScalar(1000);
      f.box.setFromPoints(f.vertices);
    }
    return faces;
  };
}
const v=new Vector3(),edge=new Ray(),w=new Vector3();
function separation(a:Face[],b:Face[]){
  let sq=9;
  for(const s of a){
    s.box.expandByScalar(3);
    for(const t of b){
      if(!s.box.intersectsBox(t.box))continue;
      for(let i=0;i<3;i++){
        for(const [x,y] of [[s,t],[t,s]]){
          const p=x.vertices[i],q=x.vertices[(i+1)%3];
          sq=Math.min(sq,y.closestPointToPoint(p,v).distanceToSquared(p));
          edge.origin.copy(p);edge.direction.subVectors(q,p).normalize();
          const len=p.distanceToSquared(q);
          if(edge.intersectTriangle(y.a,y.b,y.c,false,v)&&p.distanceToSquared(v)<=len)return 0;
          if(x===s)for(let k=0;k<3;k++){
            const d=edge.distanceSqToSegment(y.vertices[k],y.vertices[(k+1)%3],w);
            if(w.distanceToSquared(p)<=len)sq=Math.min(sq,d);
          }
        }
      }
    }
    s.box.expandByScalar(-3);
  }
  return Math.sqrt(Math.max(0,sq));
}
export function neighbours(cast:Cast){
  const [index,middle,thumb]=['index','middle','thumb'].map(name=>{
    const mesh=(id:string)=>surface(cast.hands[0].root.getObjectByName(id) as Mesh);
    const skin=mesh('finger_'+name+'_skin'),nail=mesh('nail_'+name);
    return ()=>skin().concat(nail());
  });
  return ()=>{
    const a=thumb(),b=index(),c=middle();
    return [separation(a,b),separation(a,c),separation(b,c)];
  };
}
