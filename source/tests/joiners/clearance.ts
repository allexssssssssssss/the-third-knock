import * as T from 'three';
import {strict as assert} from 'node:assert';

// Enclose each pair of rings in a circular frustum. Clip the hand
// triangles to each height interval, including partial triangles. At a
// fixed y the tool is contained in a disc of radius r(y). In (x/r,z/r)
// a clipped polygon is still convex because r is positive and affine.
// A supporting line beyond the unit disc proves clearance at ANY yaw.
export function clearance(hand:T.Mesh,tool:T.Mesh,side:number,n:number){
  const crown=tool.getObjectByName('handle'+(side?1:-1))!.position;
  const g=tool.geometry.attributes.position,first=tool.userData.knobs[side];
  const rings=Array.from({length:11},(_,i)=>{
    const v=new T.Vector3().fromBufferAttribute(g,first+i*(n+1));
    return {y:v.y-crown.y,r:v.z};
  });
  const pos=hand.geometry.attributes.position,ix=hand.geometry.index!;
  const vertices=Array.from({length:pos.count},(_,i)=>new T.Vector3().fromBufferAttribute(pos,i));
  let faces=0,minimum=Infinity;
  function clip(poly:T.Vector3[],y:number,s:number){
    const out:T.Vector3[]=[];
    for(let i=0;i<poly.length;i++){
      const a=poly[i],b=poly[(i+1)%poly.length];
      if(s*(a.y-y)>=0)out.push(a);
      if((a.y-y)*(b.y-y)<0)out.push(a.clone().lerp(b,(y-a.y)/(b.y-a.y)));
    }
    return out;
  }
  for(let k=0;k<ix.count;k+=3){
    const tri=[vertices[ix.getX(k)],vertices[ix.getX(k+1)],vertices[ix.getX(k+2)]];
    for(let j=1;j<rings.length;j++){
      const lo=rings[j-1],hi=rings[j];
      if(hi.y<=lo.y||tri.every(v=>v.y>hi.y)||tri.every(v=>v.y<lo.y))continue;
      const poly=clip(clip(tri,lo.y,1),hi.y,-1);
      if(!poly.length)continue;
      faces++;
      const points=poly.map(v=>{
        const r=lo.r+(hi.r-lo.r)*(v.y-lo.y)/(hi.y-lo.y);
        return new T.Vector2(v.x/r,v.z/r);
      });
      let best=Infinity;
      const dir=new T.Vector2();
      for(let i=0;i<points.length;i++){
        const a=points[i],b=points[(i+1)%points.length],d=b.clone().sub(a);
        const p=a.clone().addScaledVector(d,Math.min(1,Math.max(0,-a.dot(d)/(d.lengthSq()||1))));
        if(p.lengthSq()<best){dir.copy(p);best=p.lengthSq()}
      }
      dir.normalize();
      for(const v of points)minimum=Math.min(minimum,dir.dot(v));
    }
  }
  assert.ok(faces>100&&minimum>1,hand.name+' clearance ratio '+minimum);
  return {faces,minimum};
}

