import {Group,Mesh,ShaderMaterial,Triangle,Vector3} from 'three';
import assert from 'node:assert/strict';
import type {Quality} from '../../src/contracts';
import {Cast} from '../../src/director/actors';
import {Lens,returnToRail,storyCamera} from '../../src/director/camera';
import {createHeirloom} from '../../src/heirloom';
import {createGripContact} from '../../src/gripContact';
import {createLastTicket} from '../../src/lastTicket';

export function rig(q:Quality){
  const cast=new Cast(q),lens=new Lens();
  const heirloom=createHeirloom(cast.group,q),contact=createGripContact(cast.group,q);
  const phone=cast.hands[0].root.getObjectByName('prop_phone') as Group;
  const screen=phone.getObjectByName('phone_screen') as Mesh;
  const body=phone.getObjectByName('phone_body') as Mesh;
  let ticket:ReturnType<typeof createLastTicket>|undefined;
  function install(){
    assert(!ticket);
    ticket=createLastTicket(cast.group,q);
    return ticket;
  }
  function remove(){ticket?.dispose();ticket=undefined}
  function pose(t:number,act:'past'|'present'|null='present',bare=false){
    lens.set(act==='past'?storyCamera(t):returnToRail(t),1280,720);
    cast.apply(lens.camera,t,act);
    contact.apply(t);heirloom.apply(t);if(!bare)ticket?.apply(t,act==='present');
    cast.group.updateMatrixWorld(true);
  }
  return {cast,phone,screen,body,install,remove,pose,
    dispose(){remove();contact.dispose();heirloom.dispose();cast.dispose()}};
}

type P={x:number,z:number};
type Section={curve:P[],halfWidth:number,maxZ:number,minZ:number};
// Real cross-sections of the two meshes. In the straight zone the maximum
// x at each z level is constant. Positive x excludes the side key.
function section(meshes:Mesh[]):Section{
  const levels=new Map<number,number>();
  for(const m of meshes){
    const p=m.geometry.getAttribute('position');
    for(let i=0;i<p.count;i++){
      const x=1000*p.getX(i),z=1000*p.getZ(i);
      if(x>0)levels.set(z,Math.max(x,levels.get(z)??0));
    }
  }
  const right=Array.from(levels,([z,x])=>({x,z})).sort((a,b)=>a.z-b.z);
  const curve=[...right,...right.slice().reverse().map(({x,z})=>({x:-x,z}))];
  const halfWidth=Math.max(...right.map(p=>p.x)),minZ=right[0].z,maxZ=right.at(-1)!.z;
  return {curve,halfWidth,minZ,maxZ};
}

// Separating axes for the entire triangle against the measured polygon.
// A negative result measures actual overlap. For disjoint pieces compute
// exact edge distance as well, including contact on the middle of a chord.
function distance(a:P,b:P,c:P,curve:P[]){
  const tri=[a,b,c];
  let nearest=Infinity,separation=-Infinity;
  function project(p:P[],q:P[]){
    for(let j=0;j<p.length;j++){
      const u=p[j],v=p[(j+1)%p.length],x=v.x-u.x,z=v.z-u.z,l2=x*x+z*z;
      if(l2<1e-14)continue;
      let pMin=Infinity,pMax=-Infinity,qMin=Infinity,qMax=-Infinity;
      for(const r of p){
        const d=r.x*z-r.z*x;pMin=Math.min(pMin,d);pMax=Math.max(pMax,d);
      }
      for(const r of q){
        const d=r.x*z-r.z*x;qMin=Math.min(qMin,d);qMax=Math.max(qMax,d);
        const t=Math.max(0,Math.min(1,((r.x-u.x)*x+(r.z-u.z)*z)/l2));
        nearest=Math.min(nearest,(u.x+t*x-r.x)**2+(u.z+t*z-r.z)**2);
      }
      separation=Math.max(separation,Math.max(pMin-qMax,qMin-pMax)/Math.sqrt(l2));
    }
  }
  project(curve,tri);project(tri,curve);
  return separation<=0?separation:Math.sqrt(nearest);
}

function separation(m:Mesh,v:Vector3[],s:Section){
  const index=m.geometry.index?.array;
  let d=Infinity;
  for(let i=0;i<(index?.length??v.length);i+=3){
    const a=v[index?.[i]??i],b=v[index?.[i+1]??i+1],c=v[index?.[i+2]??i+2];
    const limit=Math.max(0,d);
    if(Math.min(a.x,b.x,c.x)>s.halfWidth+limit||Math.max(a.x,b.x,c.x)<-s.halfWidth-limit||
      Math.min(a.z,b.z,c.z)>s.maxZ+limit||Math.max(a.z,b.z,c.z)<s.minZ-limit)continue;
    d=Math.min(d,distance(a,b,c,s.curve));
  }
  return d;
}
function local(m:Mesh,phone:Group){
  const p=m.geometry.getAttribute('position'),matrix=phone.matrixWorld.clone().invert().multiply(m.matrixWorld);
  return Array.from({length:p.count},(_,i)=>new Vector3().fromBufferAttribute(p,i).applyMatrix4(matrix).multiplyScalar(1000));
}
// Both meshes live under the same wrist. Track the distance from each
// vertex of the plate to its bed, including the free edge.
function nailDepth(skin:Mesh,nail:Mesh){
  const tri=new Triangle(),p=new Vector3(),nearest=new Vector3();
  const g=skin.geometry,idx=g.index!.array,pos=g.getAttribute('position');
  const plate=nail.geometry.getAttribute('position');
  return Array.from({length:plate.count},(_,i)=>{
    p.fromBufferAttribute(plate,i);
    let d=Infinity;
    for(let k=0;k<idx.length;k+=3){
      tri.setFromAttributeAndIndices(pos,idx[k],idx[k+1],idx[k+2]);
      d=Math.min(d,tri.closestPointToPoint(p,nearest).distanceToSquared(p));
    }
    return Math.sqrt(d)*1000;
  });
}
export function measure(q:Quality,steps=193){
  const r=rig(q),{body,screen,phone}=r;
  const fingers=['index','middle','ring','little','thumb'];
  const contact=fingers.map(name=>({name,originalMin:Infinity,min:Infinity,max:-Infinity}));
  const meshes=fingers.map(name=>phone.parent!.getObjectByName('finger_'+name+'_skin') as Mesh);
  let minFaceDot=1,maxNailShift=0;
  let glassAtPress=Infinity,largestStep=0,buttonSeparation=Infinity,closestNail=Infinity;
  try{
    r.pose(0);
    const original=[section([body]),section([screen])];
    const originalTriangles=[body,screen].reduce((n,m)=>n+(m.geometry.index?.count??m.geometry.getAttribute('position').count)/3,0);
    for(const [i,m] of meshes.entries()){
      const v=local(m,phone);
      contact[i].originalMin=Math.min(...original.map(s=>separation(m,v,s)));
    }
    const a=r.install();a.apply(0,true);
    const actual=section([body,screen]);
    const key=local(body,phone).filter(v=>Math.abs(v.y)<66&&v.x<0);
    assert(key.length);
    const keyTop=Math.max(...key.map(v=>v.y)),keyBottom=Math.min(...key.map(v=>v.y));
    const keyLeft=Math.min(...key.map(v=>v.x)),keyRight=Math.max(...key.map(v=>v.x));
    const totalTriangles=[body,screen].reduce((n,m)=>n+m.geometry.index!.count/3,0);
    let last:Vector3[]|undefined;
    const fixed=meshes.slice(0,-1).map(m=>m.geometry.getAttribute('position').array.slice());
    for(let i=0;i<=steps;i++){
      const t=1.92999*i/steps;
      r.pose(t,'present',true);
      const patches=i===0?[...meshes]:[meshes[4]];
      patches.push(phone.parent!.getObjectByName('nail_thumb') as Mesh);
      const base=patches.map(m=>m.geometry.getAttribute('position').clone());
      const nail=patches.at(-1)!;
      const before=t>.17&&t<.69&&i%Math.max(1,Math.round(steps/24))===0?nailDepth(meshes[4],nail):undefined;
      a.apply(t,true);
      if(before){
        const after=nailDepth(meshes[4],nail);
        after.forEach((v,j)=>{maxNailShift=Math.max(maxNailShift,Math.abs(v-before[j]))});
      }
      const n0=new Vector3(),n1=new Vector3(),face=new Triangle();
      for(const [j,m] of patches.entries()){
        const idx=m.geometry.index!.array,pos=m.geometry.getAttribute('position');
        for(let k=0;k<idx.length;k+=3){
          const x=idx[k],y=idx[k+1],z=idx[k+2];
          face.setFromAttributeAndIndices(base[j],x,y,z).getNormal(n0);
          face.setFromAttributeAndIndices(pos,x,y,z).getNormal(n1);
          minFaceDot=Math.min(minFaceDot,n0.dot(n1));
        }
      }
      const uniforms=(screen.material as ShaderMaterial).uniforms;
      if(t<.39)assert.equal(uniforms.power.value,1);
      if(t>=.65)assert.equal(uniforms.power.value,0);
      assert(uniforms.pads.value.every((p:Vector3)=>Number.isFinite(p.x+p.y)&&Math.abs(p.x)>20));
      for(const [digit,m] of meshes.entries()){
        if(i>0&&digit!==4){
          assert.deepEqual(m.geometry.getAttribute('position').array,fixed[digit]);continue;
        }
        const v=local(m,phone);
        // No skin extends into the curved ends, and the key has a separate
        // y interval (or x interval for the opposed thumb).
        assert(v.every(p=>Math.abs(p.y)<64));
        buttonSeparation=Math.min(buttonSeparation,Math.max(
          Math.min(...v.map(p=>p.y))-keyTop,keyBottom-Math.max(...v.map(p=>p.y)),
          Math.min(...v.map(p=>p.x))-keyRight,keyLeft-Math.max(...v.map(p=>p.x))));
        const d=separation(m,v,actual);
        const result=contact[digit];
        result.min=Math.min(result.min,d);result.max=Math.max(result.max,d);
        if(digit===4){
          if(Math.abs(t-.39)<1/steps){
            for(const p of v)if(p.x<33&&p.z>=0)glassAtPress=Math.min(glassAtPress,p.z-actual.maxZ);
          }
          if(last)for(let k=0;k<v.length;k++)largestStep=Math.max(largestStep,v[k].distanceTo(last[k]));
          last=v;
        }
      }
      for(const name of fingers){
        if(i>0&&name!=='thumb')continue;
        const nail=phone.parent!.getObjectByName('nail_'+name) as Mesh;
        closestNail=Math.min(closestNail,separation(nail,local(nail,phone),actual));
      }
    }
    return {q,frames:steps+1,units:'mm',contact,minFaceDot,maxNailShift,largestStep,glassAtPress,buttonSeparation,closestNail,
      originalTriangles,totalTriangles,extraTriangles:totalTriangles-originalTriangles};
  }finally{r.dispose()}
}
