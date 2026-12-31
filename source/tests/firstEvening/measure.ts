import {Box3,Group,Mesh,Ray,Triangle,Vector3,type Object3D,type PerspectiveCamera} from 'three';
import type {Quality} from '../../src/contracts';
import {Lens,storyCamera} from '../../src/director/camera';
import {createPerformer} from '../../src/theatre/performer';
import {createShaving} from '../../src/firstEvening';

export function sample(q:Quality){
  const all=new Group(),hand=createPerformer(q),shaving=createShaving(q,hand);
  all.add(hand.root,shaving.root);
  const lens=new Lens(),camera=lens.camera;
  const chip=shaving.root.getObjectByName('carpenter_shaving') as Mesh;
  const part=(name:string)=>hand.root.getObjectByName(name) as Mesh;
  const tick=(t:number,w=1280,h=720,stable=false)=>{
    lens.set(storyCamera(t,stable,w/h),w,h);
    hand.root.visible=false;
    shaving.apply(camera,t);all.updateMatrixWorld(true);
  };
  return {all,hand,shaving,lens,camera,part,chip,tick,
    dispose(){shaving.dispose();hand.dispose()}};
}
export function screen(node:Object3D,camera:PerspectiveCamera,w:number,h:number){
  const box=new Box3(),p=new Vector3();
  node.traverseVisible(o=>{
    if(!(o instanceof Mesh))return;
    const pos=o.geometry.getAttribute('position');
    for(let i=0;i<pos.count;i++){
      p.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld).project(camera);
      box.expandByPoint(p.set((1+p.x)*w/2,(1-p.y)*h/2,p.z));
    }
  });
  return box;
}

export function tipSamples(chip:Mesh,hand:Group){
  const pos=chip.geometry.getAttribute('position');
  const points:Vector3[]=[];
  for(let i=0;i<pos.count;i++){
    const p=new Vector3().fromBufferAttribute(pos,i);
    if(p.clone().applyMatrix4(chip.matrixWorld).distanceTo(hand.position)<.007)
      points.push(p);
  }
  return points;
}

// Signed clearance of the actual held end from the skinned pad triangles.
// All inputs use world space. A small negative result denotes compression.
export function gapMm(chip:Mesh,points:Vector3[],skin:Mesh){
  const p=skin.geometry.getAttribute('position'),ix=skin.geometry.index!;
  const verts=Array.from({length:p.count},(_,i)=>
    new Vector3().fromBufferAttribute(p,i).applyMatrix4(skin.matrixWorld));
  const triangles:Triangle[]=[];
  for(let i=0;i<ix.count;i+=3)
    triangles.push(new Triangle(verts[ix.getX(i)],verts[ix.getX(i+1)],verts[ix.getX(i+2)]));
  const hit=new Vector3(),normal=new Vector3(),v=new Vector3();
  let gap=Infinity;
  for(const sample of points){
    let best=Infinity,side=1;
    v.copy(sample).applyMatrix4(chip.matrixWorld);
    for(const tri of triangles){
      tri.closestPointToPoint(v,hit);
      const d=hit.distanceToSquared(v);
      if(d<best){
        best=d;side=Math.sign(tri.getNormal(normal).dot(hit.sub(v).negate()));
      }
    }
    gap=Math.min(gap,Math.sqrt(best)*side);
  }
  return gap*1000;
}

export function normals(mesh:Mesh){
  const pos=mesh.geometry.getAttribute('position'),normal=mesh.geometry.getAttribute('normal');
  const index=mesh.geometry.index!;
  const p=new Vector3(),a=new Vector3(),b=new Vector3(),n=new Vector3();
  let reversed=0,flat=0,minDot=1,maxError=0;
  for(let i=0;i<normal.count;i++)
    maxError=Math.max(maxError,Math.abs(n.fromBufferAttribute(normal,i).length()-1));
  for(let i=0;i<index.count;i+=3){
    const j=index.getX(i),k=index.getX(i+1),l=index.getX(i+2);
    p.fromBufferAttribute(pos,j);
    a.fromBufferAttribute(pos,k).sub(p).cross(b.fromBufferAttribute(pos,l).sub(p));
    if(a.lengthSq()<1e-24)flat++;
    n.fromBufferAttribute(normal,j).add(b.fromBufferAttribute(normal,k)).add(b.fromBufferAttribute(normal,l));
    const dot=n.normalize().dot(a.normalize());
    minDot=Math.min(dot,minDot);
    if(dot<=0)reversed++;
  }
  return {reversed,flat,minDot,maxError};
}

// Angles between the actual two faces at every common edge. This catches
// a bad fold even when the vertex normals on both sides look identical.
export function junction(palm:Mesh,thumb:Mesh){
  const u=thumb.geometry.getAttribute('uv');
  let ring=1;
  while(ring<u.count&&u.getY(ring)===0)ring++;
  const edge=(mesh:Mesh,first:number)=>{
    const g=mesh.geometry,ix=g.index!,p=g.getAttribute('position'),n=g.getAttribute('normal');
    const faces:Vector3[]=[],a=new Vector3(),b=new Vector3(),c=new Vector3(),t=new Vector3(),s=new Vector3();
    let reversed=0,minDot=1;
    for(let i=0;i<ix.count;i+=3){
      const ids=[ix.getX(i),ix.getX(i+1),ix.getX(i+2)];
      a.fromBufferAttribute(p,ids[0]);b.fromBufferAttribute(p,ids[1]);c.fromBufferAttribute(p,ids[2]);
      const normal=new Vector3().subVectors(b,a).cross(t.subVectors(c,a)).normalize();
      if(mesh===palm&&a.x<-.021&&a.y>.004&&a.y<.066){
        s.fromBufferAttribute(n,ids[0]).add(t.fromBufferAttribute(n,ids[1])).add(t.fromBufferAttribute(n,ids[2]));
        const dot=s.normalize().dot(normal);
        minDot=Math.min(dot,minDot);if(dot<0)reversed++;
      }
      for(const j of ids){
        const k=j-first;
        if(k>=0&&k<ring&&ids.includes(first+(k+1)%ring))faces[k]=normal;
      }
    }
    return {faces,reversed,minDot};
  };
  const last=palm.geometry.getAttribute('position').count-ring;
  const a=edge(palm,last),b=edge(thumb,0);
  const angles=Array.from({length:ring},(_,i)=>a.faces[i].angleTo(b.faces[i])*180/Math.PI);
  return {ring,reversed:a.reversed,minDot:a.minDot,maxDegrees:Math.max(...angles),
    meanDegrees:angles.reduce((x,y)=>x+y,0)/ring};
}

// Separate the dorsal bend from contacts hidden below it. All three
// geometries live directly in the performer's wrist frame.
export function firstWeb(palm:Mesh,index:Mesh,middle:Mesh){
  const faces:{t:Triangle,box:Box3}[]=[];
  const edges=new Map<number,Vector3>();
  let maxDegrees=0;
  for(const mesh of [palm,index,middle]){
    const g=mesh.geometry,p=g.getAttribute('position'),ix=g.index!;
    const verts=Array.from({length:p.count},(_,i)=>new Vector3().fromBufferAttribute(p,i));
    for(let i=0;i<ix.count;i+=3){
      const ids=[ix.getX(i),ix.getX(i+1),ix.getX(i+2)];
      const a=verts[ids[0]],b=verts[ids[1]],c=verts[ids[2]];
      const t=new Triangle(a,b,c),m=t.getMidpoint(new Vector3());
      if(mesh===palm&&m.x>-.033&&m.x<-.009&&m.y>.051&&m.y<.092&&m.z>.004){
        const normal=t.getNormal(new Vector3());
        for(let k=0;k<3;k++){
          const j=ids[k],l=ids[(k+1)%3],key=Math.min(j,l)*p.count+Math.max(j,l);
          const prev=edges.get(key);
          if(prev)maxDegrees=Math.max(maxDegrees,prev.angleTo(normal)*180/Math.PI);
          else edges.set(key,normal);
        }
      }
      const box=new Box3().setFromPoints([a,b,c]);
      if(box.min.x<=-.010&&box.max.x>=-.028&&box.min.y<=.110&&box.max.y>=.060&&box.max.z>=-.020)
        faces.push({t,box});
    }
  }
  faces.sort((a,b)=>a.box.min.x-b.box.min.x);
  const ray=new Ray(),hit=new Vector3();
  function cuts(a:Vector3,b:Vector3,t:Triangle){
    ray.origin.copy(a);ray.direction.subVectors(b,a);
    if(!ray.intersectTriangle(t.a,t.b,t.c,false,hit))return false;
    const d2=hit.distanceToSquared(a);
    return d2>1e-14&&d2<ray.direction.lengthSq()-1e-14;
  }
  const pierces=(a:Triangle,b:Triangle)=>cuts(a.a,a.b,b)||cuts(a.b,a.c,b)||cuts(a.c,a.a,b);
  let crossings=0;
  for(let i=0;i<faces.length;i++)for(let j=i+1;j<faces.length;j++){
    if(faces[j].box.min.x>faces[i].box.max.x)break;
    if(!faces[i].box.intersectsBox(faces[j].box))continue;
    const a=faces[i].t,b=faces[j].t;
    if([a.a,a.b,a.c].some(v=>v.equals(b.a)||v.equals(b.b)||v.equals(b.c)))continue;
    if(pierces(a,b)||pierces(b,a))crossings++;
  }
  return {maxDegrees,crossings};
}
