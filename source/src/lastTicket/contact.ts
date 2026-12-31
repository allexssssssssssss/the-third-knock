import {Mesh,Vector3,Vector4,type BufferAttribute,type Group} from 'three';
import {ease} from '../director/math';
import {flat,halfDepth,halfWidth,shoulder,side} from './handset';

// In the straight portion of the case, its cross section is the sum of a
// rectangle and a disk. Vertex-only clamping misses the chords at the edge.
// For each nearby triangle find the closest point of its projected edges to
// the core, then lay the soft pad against that tangent, in phone millimetres.
function cushion(points:Vector3[],triangles:ArrayLike<number>){
  let dx=0,dz=0,d2=0;
  function candidate(x:number,z:number){
    const u=Math.max(0,x-side),v=z-Math.min(flat,Math.max(-flat,z));
    const s=u*u+v*v;
    if(s<d2){dx=u;dz=v;d2=s}
  }
  function edge(a:Vector3,b:Vector3){
    candidate(a.x,a.z);
    const x=b.x-a.x,z=b.z-a.z;
    const h=(a.z+b.z>0?flat:-flat);
    const t=((side-a.x)*x+(h-a.z)*z)/(x*x+z*z);
    if(t>0&&t<1)candidate(a.x+t*x,a.z+t*z);
  }
  function settle(p:Vector3){
    const k=side*dx+flat*Math.abs(dz)+shoulder-dx*p.x-dz*p.z;
    if(k<=0)return;
    // Keep the closely spaced bands of the bent knuckle together when
    // lifting a long chord off the back bevel, especially on the coarse rig.
    if(dz<0&&p.z>-flat)for(const v of points){
      if(v===p)continue;
      const r2=p.distanceToSquared(v);
      if(r2>=9)continue;
      const d=k*(1-ease(.2,9,r2));
      v.x+=dx*d;v.z+=dz*d;
    }
    p.x+=dx*k;p.z+=dz*k;
  }
  for(let i=0;i<triangles.length;i+=3){
    const a=points[triangles[i]],b=points[triangles[i+1]],c=points[triangles[i+2]];
    if(Math.min(a.x,b.x,c.x)>=halfWidth||Math.min(a.z,b.z,c.z)>=halfDepth||
        Math.max(a.z,b.z,c.z)<=-halfDepth)continue;
    d2=shoulder*shoulder;
    edge(a,b);edge(b,c);edge(c,a);
    if(d2>=shoulder*shoulder)continue;
    if(d2<1e-12){dx=1;dz=0}
    else{const length=Math.sqrt(d2);dx/=length;dz/=length}
    settle(a);settle(b);settle(c);
  }
}

function tap(p:Vector3,press:number){
  // The rig seats a point on the nearer of two rectangular faces. As the
  // thumb rolls, that choice can flip at the base of its pad. Unfold this
  // short patch on to glass along x+z (continuous across that switch).
  const seam=ease(1,2.5,p.z)*(1-ease(37.1,39,p.x))*ease(8,10,p.y)*(1-ease(14.5,17,p.y));
  const move=seam*Math.max(0,halfDepth-p.z);
  p.z+=move;p.x-=move;
  const k=press*(1-ease(33,54,p.x))*ease(-3,9,p.z);
  p.x-=3.15*k;p.y-=.91*k;p.z-=Math.min(2.15*k,Math.max(0,p.z-halfDepth));
}

export function contact(phone:Group){
  const wrist=phone.parent!;
  phone.updateMatrix();
  const toPhone=phone.matrix.clone().invert();
  const pads:Vector4[]=[];
  function layer(name:string,sign:number,pad?:Vector4){
    const m=wrist.getObjectByName(name);
    if(!(m instanceof Mesh))throw Error('Missing handset grip '+name);
    const g=m.geometry,pos=g.getAttribute('position') as BufferAttribute;
    const nor=g.getAttribute('normal') as BufferAttribute;
    const xyz=pos.array.slice(),normal=nor.array.slice();
    const points=Array.from({length:pos.count},()=>new Vector3());
    // A later Digit.apply rewrites the complete skin. Never restore an old
    // phone pose over it, even when seeking directly into the handoff.
    let stamp=-1;
    function restore(){
      if(stamp===pos.version){
        pos.array.set(xyz);nor.array.set(normal);
        pos.needsUpdate=nor.needsUpdate=true;
        if(g.boundingBox)g.computeBoundingBox();
      }
      stamp=-1;
    }
    function fit(press:number){
      restore();
      if(!pad&&!press)return;
      xyz.set(pos.array);normal.set(nor.array);
      for(let i=0;i<points.length;i++){
        const p=points[i].fromBufferAttribute(pos,i).applyMatrix4(toPhone).multiplyScalar(1000);
        p.x*=sign;
        if(sign>0)tap(p,press);
      }
      if(pad){
        cushion(points,g.index!.array);
        // The soft shadow follows the actual overhanging fingertip silhouette.
        let sumX=0,sumY=0,weight=0;
        for(const p of points)if(p.z>0&&p.x<48){
          const w=(48-p.x)**2*ease(0,7,p.z);
          sumX+=w*p.x;sumY+=w*p.y;weight+=w;
        }
        if(weight)pad.set(sign*sumX/weight,sumY/weight-.8,sign>0?11:8,sign>0?10:8);
      }
      for(let i=0;i<points.length;i++){
        const p=points[i];p.x*=sign;p.multiplyScalar(.001).applyMatrix4(phone.matrix);
        pos.setXYZ(i,p.x,p.y,p.z);
      }
      pos.needsUpdate=true;stamp=pos.version;
      g.computeVertexNormals();
      if(g.boundingBox)g.computeBoundingBox();
    }
    return {fit,restore};
  }
  const skins=['index','middle','ring','little','thumb'].map(name=>{
    const pad=new Vector4(0,0,1,1);pads.push(pad);
    return layer('finger_'+name+'_skin',name==='thumb'?1:-1,pad);
  });
  const nail=layer('nail_thumb',1);
  return {
    pads,
    apply(t:number){
      const press=ease(.17,.39,t)*(1-ease(.42,.69,t));
      for(const skin of skins)skin.fit(press);
      nail.fit(press);
    },
    restore(){for(const skin of skins)skin.restore();nail.restore()}
  };
}
