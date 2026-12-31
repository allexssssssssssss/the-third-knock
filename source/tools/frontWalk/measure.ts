import * as T from 'three';
import {canStroll,frontBounds,frontEntries,frontEye,frontStrip} from '../../src/frontWalk';
import type {Quality,Run} from '../../src/contracts';
import {viewFor} from '../../src/app/experiment';
import {Lens} from '../../src/director/camera';
import {Transport} from '../../src/director/transport';
import {StreetStage} from '../../src/director/streetStage';
import {streetAt} from '../../src/director/streetTime';

// Construct the actual assembled street without a renderer. The post shader
// is immaterial to the physical meshes and ray projections measured here.
export function fixture(q:Quality){
 const gas=new Transport(),post=new T.ShaderMaterial(),stage=new StreetStage(q,gas,post,f=>f);
 const lens=new Lens();
 function place(run:Run,tick:number,p:Point&{yaw:number;pitch?:number;fov?:number}=frontEntries[0],yaw=p.yaw,pitch=p.pitch??0,aspect=16/9){
  const {x,z}=p,h=frontEye(x,z),d=Math.cos(pitch),source={view:viewFor(run,tick),run,frame:run.at(tick)};
  lens.set({pos:[x,h,z],look:[x+d*Math.sin(yaw),h+Math.sin(pitch),z-d*Math.cos(yaw)],
   fov:p.fov??76,roll:0,mask:0,exterior:true,atEntrance:true},aspect*720,720);
  stage.apply(source,lens.camera,gas,'A');stage.scene.updateMatrixWorld(true);
  return streetAt(source)
 }
 return {scene:stage.scene,lens,place,dispose(){stage.dispose();gas.dispose();post.dispose()}}
}

type Point={x:number;z:number};
type TestPoint={x:number;z:number;distance:number};

// Unit quads/cubes for shader-positioned dust, streams and mist are not solids.
const gasOrWater=new Set(['broken_bay_mortar','water_Mesh','steam_condensate_wisps']);

function area(a:Point,b:Point,c:Point){return (b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x)}
function near(p:Point,a:Point,b:Point){
 const u=b.x-a.x,v=b.z-a.z;
 const f=Math.min(1,Math.max(0,((p.x-a.x)*u+(p.z-a.z)*v)/(u*u+v*v||1)));
 return Math.hypot(p.x-a.x-f*u,p.z-a.z-f*v)
}
function crossing(a:Point,b:Point,c:Point,d:Point){
 return area(a,b,c)*area(a,b,d)<0&&area(c,d,a)*area(c,d,b)<0
}
function slice(tr:T.Vector3[],y:number){
 const poly:T.Vector3[]=[];
 for(let i=0,j=tr.length-1;i<tr.length;j=i++){
  const a=tr[j],b=tr[i];
  if((a.y>y)!==(b.y>y))poly.push(a.clone().lerp(b,(y-a.y)/(b.y-a.y)));
  if(b.y<=y)poly.push(b)
 }
 return poly
}

// A continuous extrusion from pavement up to y=2.56 m is stricter
// than a swept capsule. Test the whole polygon, including its corners.
export function clearance(scene:T.Scene,damaged=true){
 const boundary:Point[]=[
  ...frontStrip.map(([x,z])=>({x,z})),
  ...[...frontStrip].reverse().map(([x,,z])=>({x,z:damaged?z:frontBounds[3]}))
 ];
 const contact:Record<string,TestPoint>={},seen:Record<string,number>={},lower:Record<string,number>={};
 const [left,back,right,front]=frontBounds;
 const vectors=[new T.Vector3(),new T.Vector3(),new T.Vector3()];
 const m=new T.Matrix4(),bounds=new T.Box3();
 scene.traverseVisible(o=>{
  if(!(o instanceof T.Mesh)||o.name==='distant_sky'||gasOrWater.has(o.name))return;
  const g=o.geometry as T.BufferGeometry,p=g.attributes.position,index=g.index,name=o.name;
  const start=g.drawRange.start,stop=Math.min(start+g.drawRange.count,index?.count??p.count);
  if(!g.boundingBox)g.computeBoundingBox();
  if(o instanceof T.SkinnedMesh)o.computeBoundingBox(); // do not test the crew in bind pose
  const base=name==='vestibule_stairs'?.49401:.17201;
  const top=2.56;
  const count=o instanceof T.InstancedMesh?o.count:1;
  if(count)seen[name]=count;
  for(let inst=0;inst<count;inst++){
   if(o instanceof T.InstancedMesh){o.getMatrixAt(inst,m);m.premultiply(o.matrixWorld)}
   else m.copy(o.matrixWorld);
   bounds.copy(o instanceof T.SkinnedMesh?o.boundingBox!:g.boundingBox!).applyMatrix4(m);
   const far=Math.hypot(Math.max(0,left-bounds.max.x,bounds.min.x-right),
    Math.max(0,base-bounds.max.y,bounds.min.y-top),Math.max(0,back-bounds.max.z,bounds.min.z-front));
   lower[name]=Math.min(lower[name]??Infinity,far);
   if(bounds.min.y>top||bounds.max.y<=base||bounds.min.x>right+2||
      bounds.max.x<left-2||bounds.min.z>front+2||bounds.max.z<back-2)continue;
   for(let i=start;i<stop;i+=3){
    for(let j=0;j<3;j++){
     const v=index?index.getX(i+j):i+j;
     if(o instanceof T.SkinnedMesh)o.getVertexPosition(v,vectors[j]);
     else vectors[j].fromBufferAttribute(p,v);
     vectors[j].applyMatrix4(m)
    }
    const [a,b,c]=vectors;
    if(Math.min(a.y,b.y,c.y)>top||Math.max(a.y,b.y,c.y)<=base)continue;
    if(Math.min(a.x,b.x,c.x)>right+2||Math.max(a.x,b.x,c.x)<left-2||
       Math.min(a.z,b.z,c.z)>front+2||Math.max(a.z,b.z,c.z)<back-2)continue;
    const poly=Math.max(a.y,b.y,c.y)>top?slice(vectors,top):vectors;
    let distance=contact[name]?.distance??Infinity;
    // Also cover a broad face entirely surrounding the walk polygon.
    if(poly.length>=3){
     const p=boundary[0];
     for(let j=2;j<poly.length;j++){
      const a=area(poly[0],poly[j-1],p),b=area(poly[j-1],poly[j],p),c=area(poly[j],poly[0],p);
      if(a*b>0&&b*c>0){distance=0;break}
     }
    }
    let location:Point=poly[0];
    // All obstacle faces compared to each full edge of the walk polygon.
    for(let j=0,k=poly.length-1;j<poly.length;k=j++){
     const u=poly[k],v=poly[j];
     if(canStroll(u.x,u.z,damaged)){distance=0;location=u;break}
     for(let h=0,g=boundary.length-1;h<boundary.length;g=h++){
      const p=boundary[g],q=boundary[h];
      if(crossing(u,v,p,q)){distance=0;location=p;break}
      const d1=near(u,p,q),d2=near(p,u,v);
      if(d1<distance){distance=d1;location=u}
      if(d2<distance){distance=d2;location=p}
     }
    }
    if(distance<(contact[name]?.distance??Infinity))contact[name]={x:location.x,z:location.z,distance}
   }
  }
 });
 return {contact,seen,lower}
}

// Horizon: evaluate real triangle/eye-plane intersections. The static base
// set alone must conceal the edge of the pavement. Frustum-culled rental
// houses and foreground figures can only add to that coverage.
export function skyline(scene:T.Scene,point:Point,count=720){
 const {x,z}=point,y=frontEye(x,z);
 const visible=['adjoining_houses','seven_arcades','pavilion_portals','pavilion_inner_returns',
  'vestibule_stairs','panelled_doors','doors_in_lobby','stage_shell','hall_shell'];
 const dist=new Float64Array(count).fill(Infinity);
 const step=Math.PI*2/count;
 const vertices=[new T.Vector3(),new T.Vector3(),new T.Vector3()];
 const a=new T.Vector3(),b=new T.Vector3(),d=new T.Vector3(),e=new T.Vector3(),m=new T.Matrix4();
 for(const name of visible){
  const o=scene.getObjectByName(name);
  if(!(o instanceof T.Mesh)||!o.visible)continue;
  const g=o.geometry as T.BufferGeometry,p=g.attributes.position,index=g.index;
  const start=g.drawRange.start,stop=Math.min(start+g.drawRange.count,index?.count??p.count);
  for(let inst=0,n=o instanceof T.InstancedMesh?o.count:1;inst<n;inst++){
   if(o instanceof T.InstancedMesh){o.getMatrixAt(inst,m);m.premultiply(o.matrixWorld)}
   else m.copy(o.matrixWorld);
   for(let i=start;i<stop;i+=3){
    for(let j=0;j<3;j++)vertices[j].fromBufferAttribute(p,index?index.getX(i+j):i+j).applyMatrix4(m);
    const [u,v,w]=vertices;
    if(Math.min(u.y,v.y,w.y)>y||Math.max(u.y,v.y,w.y)<=y)continue;
    const normal=d.subVectors(v,u).cross(e.subVectors(w,u));
    if(o.material.side===T.FrontSide&&normal.dot(e.set(x,y,z).sub(u))<=0)continue;
    let first=true;
    for(let j=0,k=2;j<3;k=j++){
     const p=vertices[j],q=vertices[k];
     if((p.y>y)!==(q.y>y)){
      (first?a:b).copy(p).lerp(q,(y-p.y)/(q.y-p.y));
      first=false
     }
    }
    const ax=a.x-x,az=a.z-z,bx=b.x-x,bz=b.z-z;
    const cross=ax*bz-az*bx;
    if(Math.abs(cross)<1e-10)continue;
    const start=Math.atan2(az,ax),end=start+Math.atan2(cross,ax*bx+az*bz);
    for(let t=Math.ceil(Math.min(start,end)/step-.5);t<=Math.max(start,end)/step-.5;t++){
     const angle=step*(t+.5),i=(t+count)%count;
     const depth=cross/((bz-az)*Math.cos(angle)-(bx-ax)*Math.sin(angle));
     if(depth>0)dist[i]=Math.min(dist[i],depth)
    }
   }
  }
 }
 return {count,miss:dist.reduce((n,d)=>n+(d>150?1:0),0),
  near:Math.min(...dist),far:Math.max(...dist)}
}

// A straight-down probe is deliberately more precise than a sole, so the
// 5 mm joint shows the supporting pavement below both tread boxes.
// Exclude the proxy unit cube of GPU smoke instancing (ImpactAir), whose
// actual positions are defined by the centre/radius attributes on the GPU.
export function sightlines({scene,lens}:ReturnType<typeof fixture>){
 const meshes:T.Mesh[]=[];
 scene.traverseVisible(o=>{
  if(o instanceof T.Mesh&&!gasOrWater.has(o.name))meshes.push(o)
 });
 const rc=new T.Raycaster();
 function first(){
  const h=rc.intersectObjects(meshes,false)[0];
  if(!h)throw Error('missing surface');
  return {mesh:h.object.name,y:h.point.y,d:h.distance}
 }
 function plumb(x:number,z:number,dy= -1){
  rc.set(new T.Vector3(x,frontEye(x,z),z),new T.Vector3(0,dy,0));
  return first()
 }
 rc.setFromCamera(new T.Vector2(),lens.camera);
 const centre=first();
 const surfaces={
  porch:plumb(0,-.35),lastStone:plumb(0,.018),joint:plumb(0,.0225),firstTread:plumb(0,.028),
  bottleneck:plumb(-7.28,.422),upper:plumb(-9.55,.492),lower:plumb(-9.55,.501),
  beforePaving:plumb(-9.55,.832),paving:plumb(-9.55,.843),pavement:plumb(-9.55,7.18),
  bollard:plumb(-10.38,7.89),kerb:plumb(-9.55,8.214),street:plumb(-9.55,8.62),
  across:plumb(0,4.06),arch:plumb(0,-.35,1),shelter:plumb(-6.24,.422,1),sky:plumb(-9.55,7.18,1)
 };
 return {centre,surfaces}
}
