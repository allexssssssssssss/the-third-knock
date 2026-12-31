import {BufferGeometry,Float32BufferAttribute,Mesh,Color,type Group,type Material,type Object3D} from 'three';
import type {Quality} from '../contracts';
import {setBoxSurvey} from './boxThreshold';

// Same corners of the loge before and after the fire. The player can
// change layers without a footstep, even right at the arm of a seat.
export const boxSeats=[
 [8.52,4.35,Math.PI*.62],[8.58,6.32,Math.PI*.42]
] as const;
type P=readonly [number,number,number];
const floor=3.10;

function remnants(quality:Quality){
 const high=quality==='high',xyz:number[]=[],rgb:number[]=[],uv:number[]=[];
 const pigment=new Color();
 for(const [i,[x,z,angle]] of boxSeats.entries()){
  const c=Math.cos(angle),s=Math.sin(angle),sign=i===0?-1:1;
  const seat=(u:number,v:number)=>i===0?.201-.071*u+.538*v:.143-.108*u-.257*v;
  const vertex=([u,y,v]:P,colour:number,gain:number)=>{
   xyz.push(x+c*u+s*v,floor+y,z-s*u+c*v);
   pigment.setHex(colour).multiplyScalar(gain);
   rgb.push(pigment.r,pigment.g,pigment.b);uv.push(u,v)
  };
  function face(a:P,b:P,c:P,col:number,gain=1){
   vertex(a,col,gain);vertex(b,col,gain);vertex(c,col,gain)
  }
  function quad(a:P,b:P,c:P,d:P,col:number,gain=1){
   face(a,b,c,col,gain);face(c,d,a,col,gain)
  }
  // A frame following the slope of the crushed seat. The rear stile
  // ends in two split fibres, with the end grain catching the light.
  function post(u:number,v:number,top:number,broken=false){
   const w=.021,points=[[-w,-w],[w,-w],[w,w],[-w,w]];
   const crown:P[]=[],foot:P[]=[];
   points.forEach(([x,z],j)=>{
    foot.push([u+x,0,v+z]);
    crown.push([u+x,top+(broken?[.014,-.022,.006,-.012][j]:0),v+z])
   });
   for(let j=0;j<4;j++){
    const k=(j+1)%4,a=crown[j],b=crown[k];
    quad(foot[j],foot[k],b,a,0x342729,[1,.73,.86,.57][j]);
    if(broken){
     face(a,b,[u,top-.023,v],j%2?0x8b5736:0x503325);
     const mid:P=[u+.43*(a[0]+b[0]-2*u),top+(j===1?.024:-.026),v+.43*(a[2]+b[2]-2*v)];
     face(b,a,mid,0x60402d)
    }
   }
  }
  function timber(u0:number,u1:number,v0:number,v1:number,lo:number,hi:number,col:number){
   const ring=[[u0,v0],[u1,v0],[u1,v1],[u0,v1]];
   const at=(j:number,a:number):P=>{const [u,v]=ring[j%4];return [u,seat(u,v)+a,v]};
   for(let j=0;j<4;j++)quad(at(j,lo),at(j+1,lo),at(j+1,hi),at(j,hi),col,j%2?.69:.88);
   quad(at(0,hi),at(3,hi),at(2,hi),at(1,hi),col);
   quad(at(0,lo),at(1,lo),at(2,lo),at(3,lo),col,.45)
  }
  for(const side of [-1,1]){
   const u=.220*side;
   post(u,-.18,seat(u,-.18)-.006);
   post(u,.185,seat(u,.185)+(side===sign?(i?.114:.343):(i?.247:.164)),true);
   timber(u-.02,u+.02,-.199,.18,-.058,0,0x583721);
   timber(-.20,.20,side*.18-.018,side*.18+.018,-.056,0,0x483024)
  }
  // Torn rear sling. Only one back is still upright. On the other,
  // a short blackened stretcher connects the two sheared posts.
  if(!i){
   const n=high?16:9;
   const edge=(j:number,top:boolean):P=>{
    const t=j/n,u=.402*t-.201;
    const drop=.077+.203*(1-t)**2+.012*Math.cos(11*j)-.043*(t>.35&&t<.51?1:0);
    return [u,seat(u,.186)+(top?drop:.008),.185-.032*Math.sin(Math.PI*t)+(top?.007:0)]
   };
   for(let j=0;j<n;j++){
    const a=edge(j,false),b=edge(j+1,false),c=edge(j+1,true),d=edge(j,true);
    const lip=(p:P):P=>[p[0],p[1]-.014,p[2]+.014];
    quad(a,b,c,d,0x763731,.71+.24*Math.cos(j*4.3));
    quad(d,c,lip(c),lip(d),j%5===0?0xb28a53:0x482c20);
    quad(lip(d),lip(c),[b[0],b[1],b[2]+.014],[a[0],a[1],a[2]+.014],0x402922)
   }
  }else timber(-.203,.203,.166,.202,.067,.105,0x533b2d);

  // Upholstery sewn around a sunken centre. The torn diagonal seam,
  // dark weft and line of dull tacks are all in the seat's own frame.
  const m=high?14:8,n=high?10:6,mid=n/2;
  const pad=(a:number,b:number):P=>{
   const u=.218*a*(1-.077*b**6),v=.179*b*(1-.063*a**6)-.016;
   const seam=Math.abs(b+.43*sign*a-.12),crush=Math.max(0,1-seam*4.2);
   const curl=.004*Math.sin(13*a+6*b+3*i)+.003*Math.sin(19*b-5*a);
   const h=.074-.009*i+.011*(1-a*a)*(1-b*b)-.015*(a**6+b**6)+curl;
   const dent=(1-a*a)*(1-b*b)*(.028+.016*crush);
   return [u,seat(u,v)+h-dent,v]
  };
  // Pin the tessellation to the lips of one ragged diagonal tear. Give
  // each vertex a shared dye value across the adjacent facets.
  const hem=Array.from({length:m+1},(_,j)=>{
   const a=j*2/m-1;
   const split=.12-.42*sign*a+.054*Math.cos(5.6*j+i)+.067*Math.sin(4*a+i);
   const worn=Math.max(0,1-(a+.07*sign)**2*1.79);
   const gap=.009+.085*worn*(1+.42*Math.cos(3.93*j));
   return Array.from({length:n+1},(_,k)=>{
    const edge=split+Math.sign(k-mid)*gap;
    const b=k===mid?split:edge+(Math.sign(k-mid)-edge)*(Math.abs(k-mid)-1)/(mid-1);
    const p=pad(a,b);
    const wear=.22+.38*(1-.5*(a*sign+b))+.12*Math.sin(5*a-3*b)+.09*Math.sin(7*b+i);
    const seam=k===mid&&worn>0;
    const shade=seam?0x2b1b1a:k===mid+1&&j%4===1&&worn>.3?0xc18d50:
      Math.abs(k-mid)===1&&worn>.5?0x492d26:i?0x743a38:0x893831;
    const gain=Math.max(.21,wear)+.087*Math.sin(j*3.75+k*1.27);
    const fray=seam?-.014*worn:Math.abs(k-mid)===1?worn*(.003+.006*Math.cos(j*4.4)):0;
    return {p:[p[0],p[1]+fray,p[2]] as P,shade,gain}
   })
  });
  const row=(j:number,k:number)=>hem[j][k].p;
  const top=(j:number,k:number)=>{
   const item=hem[j][k];
   vertex(item.p,item.shade,item.gain)
  };
  const fold=(a:P,b:P,j:number)=>{
   const low=(p:P):P=>[p[0],seat(p[0],p[2])-.003,p[2]];
   const welt=(p:P):P=>[p[0]*1.019,p[1]-.008,p[2]*1.019];
   quad(low(a),low(b),welt(b),welt(a),0x532a21,.79+.22*Math.cos(j*2.1));
   quad(welt(a),welt(b),b,a,j%5!==3?0x8d603d:0x432822,.95)
  };
  for(let j=0;j<m;j++){
   fold(row(j,0),row(j+1,0),j);fold(row(j+1,n),row(j,n),j+2);
   for(let k=0;k<n;k++){
    top(j,k);top(j,k+1);top(j+1,k+1);
    top(j+1,k+1);top(j+1,k);top(j,k)
   }
  }
  for(let j=0;j<n;j++){
   fold(row(0,j+1),row(0,j),j);fold(row(m,j),row(m,j+1),j+2)
  }
  for(let j=2;j<m-1;j+=2){
   const a=row(j,mid-1),b=row(j,mid+1);
   // A couple of pale tow fibres bridge the missing pile.
   face(a,b,[a[0]+.003,a[1]+.003,a[2]+.002],j%3?0x967043:0xd0a974)
  }
  for(let j=1;j<n;j++){
   if(j===(i?2:3)||j===n-2)continue;
   const a=row(sign<0?0:m,j),x=a[0]*1.014,y=a[1]-.017,z=a[2];
   const at=(k:number):P=>[x,y+.006*Math.cos(k*Math.PI/3),z+.006*Math.sin(k*Math.PI/3)];
   for(let k=0;k<6;k++)face(at(k),at(k+1),[x+sign*.004,y,z],0xb18b57,k===2?1.28:.62)
  }
 }
 const g=new BufferGeometry();
 g.setAttribute('position',new Float32BufferAttribute(xyz,3));
 g.setAttribute('color',new Float32BufferAttribute(rgb,3));
 g.setAttribute('uv',new Float32BufferAttribute(uv,2));
 g.computeVertexNormals();g.computeBoundingSphere();g.computeBoundingBox();
 return g
}

type Props={broken:Mesh;timber:Mesh;dress:Group;repair:Mesh;material:Material;q:Quality;mesh?:Mesh};
const seats=new WeakMap<Object3D,Props>();
const shown=new WeakMap<Group,Mesh>();

export function registerBoxWreck(loge:Group,props:Props){seats.set(loge,props)}

/** After FirstTier.show. No work or geometry outside a visit. One local
 * batch shares the original colour material and the remnant's lifetime. */
export function setBoxWreck(root:Group,survey:boolean){
 setBoxSurvey(root,survey);
 const previous=shown.get(root);
 if(previous)previous.visible=false;
 if(!survey)return;
 const loge=root.getObjectByName('hero_box'),p=loge&&seats.get(loge);
 if(!p||!p.broken.visible||p.dress.visible||p.timber.visible||p.repair.visible)return;
 if(!p.mesh){
  const mesh=p.mesh=new Mesh(remnants(p.q),p.material);
  mesh.name='hero_box_ruin_seats';mesh.receiveShadow=true;
  mesh.userData={evidence:'invented',basis:'Staged damage within the original chair footprints'};
  p.broken.add(mesh);
  const owner=p.broken.geometry;
  const release=()=>{
   owner.removeEventListener('dispose',release);
   shown.delete(root);seats.delete(loge);mesh.removeFromParent();mesh.geometry.dispose()
  };
  owner.addEventListener('dispose',release)
 }
 p.mesh.visible=true;shown.set(root,p.mesh)
}
