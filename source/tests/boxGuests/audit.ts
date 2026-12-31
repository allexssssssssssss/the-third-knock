import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Box3,Mesh,MeshStandardMaterial,BufferGeometry,Vector3 as V,Triangle} from 'three';
import {createBoxGuest} from '../../src/boxGuests';
import type {Grip} from '../../src/boxGuests/arms';
import type {Quality} from '../../src/contracts';
import {SCONCE_POSITIONS_Z,EAST_PILASTERS_Z,FLOOR_Y} from '../../src/boxpassage/collision';

type Part=Mesh<BufferGeometry,MeshStandardMaterial>;
type Role='lady'|'usher';
function state(parts:Part[]){
 const hash=createHash('sha256');
 for(const m of parts){
  hash.update(JSON.stringify(m.matrixWorld.elements));
  for(const a of Object.values(m.geometry.attributes))hash.update(a.array)
 }
 return hash.digest('hex')
}

// Hand and prop share one rigid transform. Compare actual fingertip
// vertices to the triangles of the two broad faces of the first solid.
function touch(m:Part){
 const {front,back,prop,pin}=m.userData.grip as Grip;
 const g=m.geometry,p=g.attributes.position,idx=g.index!;
 const A=new V(),B=new V(),C=new V(),v=new V(),nearest=new V(),tri=new Triangle(A,B,C);
 const bounds=new Box3();
 for(let j=prop[0];j<prop[0]+24;j++)bounds.expandByPoint(v.fromBufferAttribute(p,j));
 assert(Math.abs(bounds.max.z-bounds.min.z-2*pin)<1e-7);
 const inside=bounds.clone().expandByScalar(-.00001);
 let cuts=0;
 for(let i=0;i<idx.count;i+=3){
  if(idx.getX(i)>=prop[0])break;
  A.fromBufferAttribute(p,idx.getX(i));B.fromBufferAttribute(p,idx.getX(i+1));C.fromBufferAttribute(p,idx.getX(i+2));
  if(inside.intersectsTriangle(tri))cuts++
 }
 const pads=[front,back].map(([start,end],side)=>{
  let gap=Infinity;const point=new V();
  for(let i=0;i<idx.count;i+=3){
   const id=idx.getX(i);if(id<prop[0]||id>=prop[0]+8)continue;
   A.fromBufferAttribute(p,id);B.fromBufferAttribute(p,idx.getX(i+1));C.fromBufferAttribute(p,idx.getX(i+2));
   const z=side?bounds.min.z:bounds.max.z;
   if(A.z!==z||B.z!==z||C.z!==z)continue;
   for(let j=start;j<end;j++){
    v.fromBufferAttribute(p,j);
    const d=tri.closestPointToPoint(v,nearest).distanceTo(v);
    if(d<gap){gap=d;point.copy(v)}
   }
  }
  assert(gap<1e-7,String(gap));return {gap,point:point.toArray()}
 });
 return {pads,cuts}
}
function separation(a:Box3,b:Box3){
 return Math.max(a.min.x-b.max.x,b.min.x-a.max.x,a.min.y-b.max.y,b.min.y-a.max.y,a.min.z-b.max.z,b.min.z-a.max.z)
}

export function audit(role:Role,q:Quality){
 const lady=role==='lady',item=createBoxGuest(role,q),{root}=item;
 const other=createBoxGuest(role,q),parts=root.children[0].children as Part[],copies=other.root.children[0].children as Part[];
 const get=(id:string)=>root.getObjectByName(id) as Part;
 const hand=get('hold_hand'),head=get('portrait'),cloth=get('cloth'),torso=get('torso');
 const span=hand.userData.grip as Grip;
 const meshes=parts.map(m=>m.geometry);
 const v=new V(),w=new V();
 let triangles=0,normalError=0;
 for(const [i,m] of parts.entries()){
  assert(m.geometry!==copies[i].geometry&&m.material!==copies[i].material);
  assert(m.userData.evidence==='invented'&&!m.castShadow);
  triangles+=m.geometry.index!.count/3;
  for(const a of Object.values(m.geometry.attributes))assert(a.array.every(Number.isFinite));
  const n=m.geometry.attributes.normal;
  for(let j=0;j<n.count;j++)normalError=Math.max(normalError,Math.abs(v.fromBufferAttribute(n,j).length()-1))
 }
 assert(normalError<1e-5&&parts.length<=10&&triangles<=(q==='high'?12000:7000));
 const contact=touch(hand);
 const all=new Box3(),prop=new Box3(),current=new Box3(),gaps={head:1,torso:1,cloth:1};
 const boxes=[head,torso,cloth].map(m=>({m,b:new Box3()}));
 // The hem is much wider than the high waist. Bound whole triangles
 // in two bins, so neither the belt nor a long edge can escape the test.
 const highCloth=new Box3(),lowCloth=new Box3(),clothPoints=Array.from({length:cloth.geometry.attributes.position.count},()=>new V());
 const I=cloth.geometry.index!;
 const travel=[new Box3(),new Box3()],motions=[new Box3(),new Box3()];
 const anchors=[new V(),new V()],foot=get('feet'),p=foot.geometry.attributes.position;
 let radius=0,drift=0,boneError=0,poses=0;
 function apply(t:number,k:number){item.apply(t,k);root.updateMatrixWorld(true)}
 apply(0,0);const rest=state(copies);
 const soles:number[]=[];
 for(let i=0;i<p.count;i++)if(p.getY(i)===0){
  const sign=p.getX(i)<0?0:1;
  soles[sign]=i;anchors[sign].fromBufferAttribute(p,i).applyMatrix4(foot.matrixWorld)
 }
 assert(soles[0]>=0&&soles[1]>=0);
 const arms=['hold_','free_'].map(k=>[get(k+'upper'),get(k+'lower'),get(k+'hand')]);
 const readout=[];
 for(let i=0;i<=720;i++){
  const t=i/60;
  for(const a of [0,1,.5-.5*Math.cos(1.71*t)]){
   apply(t,a);poses++;
   current.makeEmpty();prop.makeEmpty();
   for(const m of parts){
    const pos=m.geometry.attributes.position;
    for(let j=0;j<pos.count;j++){
     v.fromBufferAttribute(pos,j).applyMatrix4(m.matrixWorld);
     if(m===cloth)clothPoints[j].copy(v);
     current.expandByPoint(v);radius=Math.max(radius,v.x*v.x+v.z*v.z);
     if(m===hand&&j>=span.prop[0]&&j<span.prop[1])prop.expandByPoint(v)
    }
   }
   all.union(current);
   for(const {m,b} of boxes){
    b.setFromObject(m,true);
    const key=m===head?'head':m===torso?'torso':'cloth';
    if(m===cloth&&lady){
     highCloth.makeEmpty();lowCloth.makeEmpty();
     for(let j=0;j<I.count;j+=3){
      const A=clothPoints[I.getX(j)],B=clothPoints[I.getX(j+1)],C=clothPoints[I.getX(j+2)];
      const bin=Math.max(A.y,B.y,C.y)>.86?highCloth:lowCloth;
      bin.expandByPoint(A).expandByPoint(B).expandByPoint(C)
     }
     gaps.cloth=Math.min(gaps.cloth,separation(prop,highCloth),separation(prop,lowCloth))
    }else gaps[key]=Math.min(gaps[key],separation(prop,b))
   }
   for(const [upper,lower,palm] of arms){
    boneError=Math.max(boneError,v.set(0,-.30,0).applyMatrix4(upper.matrixWorld).distanceTo(w.setFromMatrixPosition(lower.matrixWorld)),
     v.set(0,-.243,0).applyMatrix4(lower.matrixWorld).distanceTo(w.setFromMatrixPosition(palm.matrixWorld)))
   }
   for(let j=0;j<2;j++)drift=Math.max(drift,anchors[j].distanceTo(v.fromBufferAttribute(p,soles[j]).applyMatrix4(foot.matrixWorld)));
   if(a===0||a===1){
    travel[a].expandByPoint(v.fromBufferAttribute(hand.geometry.attributes.position,span.prop[1]-1).applyMatrix4(hand.matrixWorld));
    motions[a].expandByPoint(v.fromBufferAttribute(cloth.geometry.attributes.position,2).applyMatrix4(cloth.matrixWorld));
    if(i===0||i===720)readout.push({t,a,head:new V(0,0,1).transformDirection(head.matrixWorld),pointing:new V(0,0,1).transformDirection(arms[1][2].matrixWorld),prop:prop.clone()})
   }
  }
 }
 radius=Math.sqrt(radius);
 const z=lady?9.15:7.64,x=11.48;
 const gap=(xs:readonly number[],width:number,front:number)=>Math.min(...xs.map(centre=>Math.hypot(front-x,Math.max(0,Math.abs(z-centre)-width))-radius));
 const corridor={x,y:FLOOR_Y,z,wall:12.036-x-radius,sconce:gap(SCONCE_POSITIONS_Z,.195,11.82),pilaster:gap(EAST_PILASTERS_Z,.11,12.018)};
 assert(Math.min(gaps.head,gaps.torso,gaps.cloth,corridor.wall,corridor.pilaster,corridor.sconce)>0,JSON.stringify(gaps));
 assert(contact.cuts===0&&all.min.x>=-.34&&all.max.x<=.34&&all.min.z>=-.35&&all.max.z<=.35);
 const motion=motions.map(b=>b.getSize(v).length()),excursion=travel.map(b=>b.getSize(v).length());
 assert(motion.every(d=>d>.005));
 if(lady)assert(excursion[0]>.07&&excursion[1]<1e-8&&readout[1].head.x<-.9);
 else assert(readout[0].head.y<-.65&&readout[1].pointing.x>.72);
 assert(drift===0&&all.min.y===0&&boneError<1e-6);
 assert.equal(state(copies),rest);
 apply(2.31,.43);const first=state(parts);
 for(const [t,a] of [[12,1],[0,0],[7.54,.88],[2.31,.43],[2.31,.43]])apply(t,a);
 assert.equal(first,state(parts));
 for(const [i,m] of parts.entries())assert.equal(m.geometry,meshes[i]);
 other.dispose();
 root.position.set(11.48,FLOOR_Y,z);root.rotation.y=.863;root.visible=false;
 item.apply(1,.4);
 assert(!root.visible&&root.rotation.y===.863&&root.position.equals(new V(11.48,FLOOR_Y,z)));
 let releases=0;
 for(const resource of [...meshes,hand.material])resource.addEventListener('dispose',()=>releases++);
 item.dispose();item.dispose();item.apply(1,1);
 assert(releases===11&&root.children.length===0);
 return {q,role,poses,triangles,draws:meshes.length,all,radius,corridor,gaps,contact,drift,boneError,normalError,motion,excursion,readout,releases}
}
