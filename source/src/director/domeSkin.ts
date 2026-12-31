import * as T from 'three';
import type {Quality} from '../contracts';
import {variation} from '../street/kit';
import {count,domeAngle,domePoint,Leaf,cz,rx,rz} from './domeMotion';
import {splitTimber} from './roofLine';
import {PlasterBreak} from './plasterBreak';
import {aperture} from './aperture';
import {identify} from '../finish/assembly';
import {brokenCell,plasterFinish} from './domeEdge';
import {ease} from './math';

type Patch={leaf:Leaf;chunk?:PlasterBreak;start:number;end:number};
type Strake={leaf:Leaf;base:T.Matrix4};
// Share coordinates at every fracture boundary. An irregular angular and
// radial edge keeps the remaining cornice from reading as a circular hole.
function point(i:number,band:number,layer:number,u:number){
 const h=(i+u)%count;
 const r=(b:number)=>b===0?0:b===1?.29+.145*variation(h*911+22):b===2?.687+.227*variation(h*503+11):1;
 const low=r(band),high=r(band+1);
 const f=low+(high-low)*layer;
 const a=domeAngle(h)+.037*Math.sin(Math.PI*f)*Math.sin(12*h+f*3.1);
 return domePoint(a,f)
}
function strake(leaf:Leaf,start:T.Vector3,end:T.Vector3,w:number,h:number){
 const x=new T.Vector3().subVectors(end,start),centre=new T.Vector3().lerpVectors(start,end,.5);
 const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(1,0,0),x.clone().normalize());
 return {leaf,base:new T.Matrix4().compose(centre,q,new T.Vector3(x.length(),h,w))}
}

/** Single dynamic draw for the surviving painting and a second for its
 * plaster core. Backing, laths and broken edges all ride their own leaf. */
export class DomeSkin{
 readonly root=new T.Group();
 readonly leaves:Leaf[]=[];
 private spans:Patch[]=[];
 private wood:Strake[]=[];
 private g=new T.BufferGeometry();
 private source:Float32Array;
 private normals:Float32Array;
 private recess:Int16Array;
 private clock={value:0};
 private plaster=new T.MeshStandardMaterial({vertexColors:true,roughness:.94,side:T.DoubleSide});
 private boards:T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>;
 private scratch=new T.Matrix4();
 private image:T.MeshStandardMaterial;
 private base:T.MeshStandardMaterial;
 private last=-1;
 constructor(q:Quality,painting:T.Material){
  this.base=painting as T.MeshStandardMaterial;
  this.image=this.base.clone();this.image.vertexColors=true;
  this.plaster.flatShading=true;
  plasterFinish(this.image,true,this.clock);plasterFinish(this.plaster,false,this.clock);
  const xyz:number[]=[],uv:number[]=[],rgb:number[]=[],front:number[]=[],back:number[]=[];
  const keys:number[]=[],recess:number[]=[],anchors=new Map<number,T.Vector3>();
  let release=0;
  const put=(p:T.Vector3,tone:number,profile=1,d?:T.Vector3,normal?:T.Vector3)=>{
   xyz.push(p.x,p.y,p.z);uv.push(.5+.48*p.x/rx,.5+.48*(p.z-cz)/rz);rgb.push(tone,tone*.812,tone*.58);
   keys.push(Math.round(release*65535/8),Math.round(profile*65535));
   if(d)recess.push(Math.round(32767*d.x),Math.round(32767*d.y),Math.round(32767*d.z));
   else recess.push(0,0,0);
   if(normal)anchors.set(xyz.length/3-1,normal);
   return xyz.length/3-1
  };
  const face=(a:T.Vector3,b:T.Vector3,c:T.Vector3,d:T.Vector3,list:number[],tone:number,h?:number[])=>{
   const ia=put(a,tone,h?.[0]),ib=put(b,tone,h?.[1]),ic=put(c,tone,h?.[2]),id=put(d,tone,h?.[3]);
   list.push(ia,ib,ic,ia,ic,id)
  };
  const high=q==='high',steps=high?4:2;
  for(let i=0;i<count;i++)for(let band=0;band<3;band++){
   const n=band===2?4:high?3:2;
   const pts:T.Vector3[][]=[],backs:T.Vector3[][]=[],hull:T.Vector3[]=[];
   const tone=.036+.083*variation(i*47+band);
   const brittle=band<2&&([3,4,16,17,18,19,22].includes(i)||band===0&&[2,5,6,13,14].includes(i));
   for(let r=0;r<=n;r++){
    const f:T.Vector3[]=[],g:T.Vector3[]=[];
    for(let j=0;j<=steps;j++){
     const a=point(i,band,band===2?1-(1-r/n)**2:r/n,j/steps);
     const b=a.clone();b.y+=.071+.025*variation(1843*r+j+287*i);
     f.push(a);g.push(b);hull.push(a,b)
    }
    pts.push(f);backs.push(g)
   }
   const mid=steps/2;
   const p=pts[n][mid],centre=new T.Vector3().lerpVectors(pts[0][mid],p,.5);
   const leaf=new Leaf(i,band,p,centre,hull);
   release=leaf.delay;
   // The near sectors of this course pass close enough for the two
   // radial splits to be seen in profile from the boxes.
   const close=band===1&&centre.z>cz+6.15;
   this.leaves.push(leaf);
   const first=xyz.length/3;
   for(let r=0;r<n;r++)for(let j=0;j<steps;j++){
    const start=xyz.length/3;
    const a=pts[r],b=pts[r+1],c=backs[r],d=backs[r+1];
    const key=1000*i+band*100+r*10+j;
    const ash=.19+.42*variation(key+1993);
    const legible=!brittle&&[1,9,12,15].includes(i);
    const left=close&&j===0,right=close&&j===steps-1,outer=band===1&&r===n-1;
    const pigment=legible?.97:ash,bed=tone*(.26+.34*ash);
    if(left||outer||right){
     // Unsupported projecting ends on the two long, unfragmented
     // panels. Only their free tips shed plaster, never a hinge.
     const tip=outer&&!brittle&&(left||right)?b[left?j:j+1]:undefined;
     const loss=tip?(.22+.106*variation(173*i+31)+(right?.091:0))*
      ease(.865,.905,Math.hypot(tip.x/rx,(tip.z-cz)/rz)):0;
     brokenCell(front,back,put,high,key,[a[j],b[j],b[j+1],a[j+1]],[c[j],d[j],d[j+1],c[j+1]],
      pigment,bed,tone,left,outer,right,loss)
    }else{
     face(a[j],b[j],b[j+1],a[j+1],front,pigment);
     face(c[j],c[j+1],d[j+1],d[j],back,bed)
    }
    if(brittle||r===0)face(c[j],a[j],a[j+1],c[j+1],back,tone,[1,0,0,1]);
    if(!outer&&(brittle||r===n-1))face(d[j],d[j+1],b[j+1],b[j],back,tone,[1,1,0,0]);
    if(!left&&(brittle||j===0))face(a[j],c[j],d[j],b[j],back,tone,[0,1,1,0]);
    if(!right&&(brittle||j===steps-1))face(a[j+1],b[j+1],d[j+1],c[j+1],back,tone,[0,0,1,1]);
    if(brittle){
     const chunk=new PlasterBreak(leaf,key,[a[j],b[j],b[j+1],a[j+1],c[j],d[j],d[j+1],c[j+1]]);
     this.spans.push({leaf,start,end:xyz.length/3,chunk})
    }
   }
   if(!brittle)this.spans.push({leaf,start:first,end:xyz.length/3});
   const offset=new T.Vector3(0,.121,0);
   for(let r=0;r<n;r++){
    const a=pts[r],b=pts[r+1];
    this.wood.push(strake(leaf,a[mid].clone().add(offset),b[mid].clone().add(offset),.114,.123));
    if(high||r%2===0)this.wood.push(strake(leaf,a[0].clone().add(offset),a[steps].clone().add(offset),.055,.059))
   }
   if(band===2){
    const a=domeAngle(i+.5);
    // The tips of laths that used to bridge the next plaster key.
    for(let k=0;k<(high?6:3);k++){
     const seed=variation(i*67+k*389),w=.18+seed*1.35;
     const s=pts[0][k%steps].clone().add(offset);
     const e=s.clone().add(new T.Vector3(-Math.cos(a)*w,.23*w,-Math.sin(a)*w));
     this.wood.push(strake(leaf,s,e,.046+.059*seed,.047))
    }
   }
  }
  const g=this.g;
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3).setUsage(T.DynamicDrawUsage));
  g.setAttribute('normal',new T.Float32BufferAttribute(new Float32Array(xyz.length),3).setUsage(T.DynamicDrawUsage));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.setAttribute('domeKey',new T.Uint16BufferAttribute(keys,2,true));
  this.recess=new Int16Array(recess);
  g.setIndex(front.concat(back));g.addGroup(0,front.length,0);g.addGroup(front.length,back.length,1);
  g.computeVertexNormals();
  const normal=g.getAttribute('normal');
  for(const [i,n] of anchors){n.normalize();normal.setXYZ(i,n.x,n.y,n.z)}
  this.source=new Float32Array(xyz);this.normals=new Float32Array(g.getAttribute('normal').array);
  const skin=new T.Mesh(g,[this.image,this.plaster]);
  skin.name='plafond_fallen_plaster';skin.frustumCulled=false;skin.receiveShadow=true;
  const boards=this.boards=new T.InstancedMesh(splitTimber(),new T.MeshStandardMaterial({
    vertexColors:true,roughness:.89,color:0x49352b}),this.wood.length);
  boards.instanceMatrix.setUsage(T.DynamicDrawUsage);
  boards.name='plafond_split_laths';boards.frustumCulled=false;
  this.root.name='plafond_fragments';this.root.add(skin,boards);
  identify(this.root,'Painted ceiling and plaster keys. Pattern of damage, supports and landing positions are staged.')
 }
 transmission(rafters:T.Mesh){
  this.apply(7);
  return aperture(this.g,this.boards,rafters)
 }
 apply(t:number){
  const time=Math.min(7,t);
  this.image.color.copy(this.base.color).lerp(this.restore,.53*Math.min(1,time/3.45));
  if(this.last===time)return;
  this.last=this.clock.value=time;
  const p=this.g.getAttribute('position'),n=this.g.getAttribute('normal');
  const x=this.source,y=this.normals,r=this.recess;
  const pos=p.array,norm=n.array;
  for(const leaf of this.leaves)leaf.at(time);
  for(const {leaf,start,end,chunk} of this.spans){
   const m=(chunk?.at(time)??leaf.matrix).elements;
   const loss=ease(.017,.294,time-leaf.delay)/32767;
   for(let k=start*3;k<end*3;k+=3){
    const ax=x[k]+r[k]*loss,ay=x[k+1]+r[k+1]*loss,az=x[k+2]+r[k+2]*loss;
    for(let j=0;j<3;j++){
     pos[k+j]=m[j]*ax+m[j+4]*ay+m[j+8]*az+m[j+12];
     norm[k+j]=m[j]*y[k]+m[j+4]*y[k+1]+m[j+8]*y[k+2]
    }
   }
  }
  p.needsUpdate=n.needsUpdate=true;
  for(let i=0;i<this.wood.length;i++){
   const {base,leaf}=this.wood[i];
   this.boards.setMatrixAt(i,this.scratch.multiplyMatrices(leaf.matrix,base))
  }
  this.boards.instanceMatrix.needsUpdate=true
 }
 private restore=new T.Color(0x928477);
 dispose(){
  this.image.dispose();this.boards.dispose();this.boards.geometry.dispose();this.boards.material.dispose();
  this.plaster.dispose();this.g.dispose();this.root.removeFromParent();this.root.clear()
 }
}
