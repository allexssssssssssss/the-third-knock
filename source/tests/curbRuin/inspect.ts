import assert from 'node:assert/strict';
import * as T from 'three';
import {createStreet,type StreetState} from '../../src/street';
import {variation} from '../../src/street/kit';
import type {Quality} from '../../src/contracts';
import {clearance} from '../../tools/frontWalk/measure';

const one={stage:1,hall:1,roof:1},zero={stage:0,hall:0,roof:0};
const ruin:StreetState={time:90,build:1,age:1,day:.89,lamps:0,attack:1,fall:one,smoke:zero,heat:zero,soot:one,
 foyer:{heat:0,soot:1,fall:1}};
const xz=(p:T.Vector3)=>p.x+','+p.z;
const bearing=(p:T.Vector3)=>Math.abs(p.y-.172)<1e-6;

// Recover closed bodies by welding equal vertex positions across the
// flat-shaded faces. The shadow collars are measured separately.
function solids(g:T.BufferGeometry){
 const p=g.attributes.position,index=g.index!;
 const vertices:T.Vector3[]=[],root:number[]=[];
 const byPosition=new Map<string,number>(),edges=new Map<string,number[]>();
 const shadow:T.Vector3[][]=[];
 function vertex(v:T.Vector3){
  const key=v.toArray().join(',');
  const known=byPosition.get(key);if(known!==undefined)return known;
  const id=vertices.push(v)-1;
  byPosition.set(key,id);root.push(id);return id
 }
 function find(i:number):number{return root[i]===i?i:root[i]=find(root[i])}
 const bottom=new Map<string,number>();
 let balcony=0,minArea=Infinity,dust=0;
 const faces:{id:number;tri:T.Triangle}[]=[];
 for(let i=0;i<index.count;i+=3){
  const t=[0,1,2].map(j=>new T.Vector3().fromBufferAttribute(p,index.getX(i+j)));
  const tri=new T.Triangle(t[0],t[1],t[2]);
  const area=tri.getArea();
  assert.ok(area>1e-10,'degenerate triangle '+i);
  if(t.every(a=>a.y>6)){balcony++;continue}
  assert.ok(t.every(a=>a.y>=.172-1e-7&&a.y<.8&&a.z>.835&&a.z<7.72));
  minArea=Math.min(area,minArea);
  const normal=tri.getNormal(new T.Vector3());
  if([.1738,.17347].some(y=>t.every(a=>Math.abs(a.y-y)<1e-7))){assert.ok(normal.y>.999);dust++;continue}
  if(t.every(a=>Math.abs(a.y-.1731)<1e-7)){
   assert.ok(normal.y>.999);shadow.push(t);continue
  }
  if(t.every(bearing))assert.ok(normal.y<-.999);
  const ids=t.map(vertex);
  faces.push({id:ids[0],tri});
  for(let j=0;j<3;j++){
   const a=ids[j],b=ids[(j+1)%3],key=Math.min(a,b)+'/'+Math.max(a,b);
   let pair=edges.get(key);if(!pair)edges.set(key,pair=[]);
   pair.push(Math.sign(a-b));root[find(a)]=find(b);
   if(bearing(t[j]))bottom.set(xz(t[j]),a)
  }
 }
 for(const pair of edges.values())assert.ok(pair.length===2&&pair[0]===-pair[1],'open or reversed face');
 assert.equal(balcony,15*12);
 const islands=new Map<number,{all:T.Vector3[];skirt:T.Vector3[];faces:T.Triangle[]}>();
 for(const [i,p] of vertices.entries()){
  const k=find(i);if(!islands.has(k))islands.set(k,{all:[],skirt:[],faces:[]});islands.get(k)!.all.push(p)
 }
 for(const {id,tri} of faces)islands.get(find(id))!.faces.push(tri);
 for(const face of shadow){
  const ids=face.map(p=>bottom.get(xz(p))).filter((k):k is number=>k!==undefined);
  assert.ok(ids.length&&ids.every(k=>find(k)===find(ids[0])));
  islands.get(find(ids[0]))!.skirt.push(...face)
 }
 return {pieces:[...islands.values()],dust,minArea,shadows:shadow.length,balcony}
}

function hull(points:T.Vector3[]){
 const p=[...new Map(points.map(a=>[xz(a),a])).values()].sort((a,b)=>a.x-b.x||a.z-b.z);
 function chain(q:T.Vector3[]){
  const line:T.Vector3[]=[];
  for(const a of q){
   while(line.length>1){
    const b=line[line.length-2],c=line[line.length-1];
    if((c.x-b.x)*(a.z-b.z)-(c.z-b.z)*(a.x-b.x)>0)break;
    line.pop()
   }
   line.push(a)
  }
  line.pop();return line
 }
 return [...chain(p),...chain(p.reverse())]
}
// Signed lower bound along a separating axis of the convex envelopes.
function axisGap(a:T.Vector3[],b:T.Vector3[]){
 let best=-Infinity;
 for(let i=0,j=a.length-1;i<a.length;j=i++){
  const u=a[j],v=a[i],x=v.z-u.z,z=u.x-v.x;
  let min=Infinity;
  for(const p of b)min=Math.min(min,x*(p.x-u.x)+z*(p.z-u.z));
  best=Math.max(best,min/Math.hypot(x,z))
 }
 return best
}

// The fascia, securing plates and rivets are carried by the parts
// underneath. Recover their actual seat plane from the largest downward
// triangle, then require coplanar *touch* over a non-collinear patch.
function support(faces:T.Triangle[]){
 const downward=faces.filter(t=>{const n=t.getNormal(new T.Vector3());return n.y<-.90&&Math.abs(n.z)<1e-5})
  .sort((a,b)=>b.getArea()-a.getArea());
 assert.ok(downward.length);
 return downward[0].getPlane(new T.Plane())
}
// A tilted seating face extends through space, but a bent sheet outside
// the footprint may rise above it. Clip every lower triangle to the
// convex plan of the upper piece before checking the separating plane.
function under(plane:T.Plane,foot:T.Vector3[],triangles:T.Triangle[]){
 for(const t of triangles){
  let poly=[t.a,t.b,t.c];
  if(poly.every(p=>plane.distanceToPoint(p)>-1e-6))continue;
  for(let j=0;j<foot.length&&poly.length;j++){
   const a=foot[j],b=foot[(j+1)%foot.length];
   const side=(v:T.Vector3)=>(b.x-a.x)*(v.z-a.z)-(b.z-a.z)*(v.x-a.x);
   const points:T.Vector3[]=[];
   for(let k=0;k<poly.length;k++){
    const c=poly[k],d=poly[(k+1)%poly.length],u=side(c),v=side(d);
    if(u>=0)points.push(c);
    if((u>=0)!==(v>=0))points.push(c.clone().lerp(d,u/(u-v)))
   }
   poly=points
  }
  if(poly.some(p=>plane.distanceToPoint(p)<-1e-6))return false
 }
 return true
}
function contacts(a:T.Vector3[],af:T.Triangle[],b:T.Vector3[],bf:T.Triangle[],plane:T.Plane){
 const close=(p:T.Vector3)=>Math.abs(plane.distanceToPoint(p))<1e-6;
 const within=(p:T.Vector3,faces:T.Triangle[])=>{
  const v=new T.Vector3();
  return faces.some(f=>f.closestPointToPoint(p,v).distanceTo(p)<1e-6)
 };
 const common=[...a.filter(p=>close(p)&&within(p,bf)),...b.filter(p=>close(p)&&within(p,af))];
 if(common.length<3)return 0;
 const poly=hull(common);
 let area=0;
 for(let i=2;i<poly.length;i++)area+=new T.Triangle(poly[0],poly[i-1],poly[i]).getArea();
 return area
}

export function inspect(q:Quality){
 const street=createStreet(q),scene=new T.Scene();scene.add(street.root);
 const part=(name:string)=>street.root.getObjectByName(name) as T.Mesh;
 const mesh=part('gallery_remains'),g=mesh.geometry;
 try{
  for(const [build,fall,visible] of [[.6799,1,false],[1,.6799,false],[.68,.68,true],[1,1,true],[1,0,false],[1,1,true]] as const){
   street.apply({...ruin,build,foyer:{...ruin.foyer,fall}});
   assert.equal(mesh.visible,visible);assert.equal(mesh.geometry,g)
  }
  const {pieces,dust,minArea,shadows,balcony}=solids(g);
  const rc=new T.Raycaster(),down=new T.Vector3(0,-1,0),up=new T.Vector3();
  const ground=[part('curb_and_forecourt'),part('vestibule_stairs')];
  let toes=0,largestGap=0,shadowed=0;
  const bodies=pieces.map(({all,skirt,faces})=>{
   const toe=all.filter(bearing);
   const foot=hull([...all,...skirt]);
   const volume6=faces.reduce((n,{a,b,c})=>n+a.dot(b.clone().cross(c)),0);
   assert.ok(volume6>0,'inverted or flat body');
   const seat=toe.length?null:support(faces);
   if(seat){
    for(const p of all)assert.ok(seat.distanceToPoint(p)<1e-6,'invalid seat '+JSON.stringify(p.toArray()));
    return {foot,all,faces,seat,props:0}
   }
   assert.ok(toe.length>=3);
   if(skirt.length)shadowed++;
   const sole=hull(toe);
   for(const p of all)assert.ok(axisGap(sole,[p])<=1e-6,'body overhang beyond base');
   for(const v of toe){
    rc.set(up.set(v.x,1,v.z),down);
    const hit=rc.intersectObjects(ground,false)[0];
    assert.equal(hit.object.name,'curb_and_forecourt');
    largestGap=Math.max(largestGap,Math.abs(hit.point.y-v.y));toes++
   }
   // The complete solid and its contact shading must stay inside a
   // separate cell. Include overhangs, not just ground triangles.
   return {foot,all,faces,seat,props:0}
  });
  let separation=Infinity,fittings=0,smallestSeat=Infinity;
  const canopy=new Set<typeof bodies[number]>();
  for(let i=0;i<bodies.length;i++)for(let j=0;j<i;j++){
   const a=bodies[i].foot,b=bodies[j].foot;
   const gap=Math.max(axisGap(a,b),axisGap(b,a));
   if(gap<=0){
    let okay=false;
    for(const [u,v] of [[bodies[i],bodies[j]],[bodies[j],bodies[i]]]){
     if(!u.seat)continue;
     const d=Math.min(...v.all.map(p=>u.seat!.distanceToPoint(p)));
     if(d< -1e-6&&!under(u.seat,u.foot,v.faces))continue;
     const area=contacts(u.all,u.faces,v.all,v.faces,u.seat);
     if(area>1e-4){
      u.props++;fittings++;canopy.add(u);canopy.add(v);
      smallestSeat=Math.min(smallestSeat,area)
     }
     okay=true;break
    }
    assert.ok(okay,'overlap '+JSON.stringify([i,j,a[0],b[0],gap]));
    continue
   }
   if(!bodies[i].seat&&!bodies[j].seat)separation=Math.min(separation,gap)
  }
  const carried=bodies.filter(b=>b.seat);
  for(const a of carried){
   const width=Math.max(...a.foot.map(p=>p.x))-Math.min(...a.foot.map(p=>p.x));
   assert.equal(a.props,width>1.5?2:1,'missing support '+JSON.stringify(a.foot[0]))
  }
  const canopyTriangles=[...canopy].reduce((total,b)=>total+b.faces.length,dust);
  const anchors:number[]=[];
  function check(x:number,z:number){
   rc.set(up.set(x,1,z),down);
   const results=rc.intersectObject(mesh,false),hit=results[0];
   if(z!==4.06)assert.ok(results.some(p=>bearing(p.point)),'lost original ground contact '+x+' '+z);
   assert.ok(hit&&hit.point.y>.19,'missing support '+x+' '+z);
   anchors.push(hit.point.y)
  }
  for(let i=-7;i<=7;i++){
   const x=i*1.04;
   for(let j=0;j<5;j++)check(x,variation(i*46+j)*5.53+1.16);
   if(i%3===0)check(x,4.06)
  }
  const reserve=clearance(scene,true).contact.gallery_remains.distance;
  const geomBytes=Object.values(g.attributes).reduce((v,p)=>v+p.array.byteLength,g.index!.array.byteLength);
  return {q,dust,fittings,smallestSeat,canopyTriangles,carried:carried.length,triangles:g.index!.count/3,geomBytes,balcony,shadows,bodies:bodies.length,shadowed,toes,largestGap,
   separation,minArea,reserve,anchors}
 }finally{street.dispose()}
}
