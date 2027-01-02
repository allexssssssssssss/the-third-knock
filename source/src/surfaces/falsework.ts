import * as T from 'three';
import {bindScan} from './scans';
import {Casts} from './casts';
import {plane,headX,headY} from '../yardLift/rig';

type P=[number,number,number];
type Strut=[T.Matrix4,T.Color];

// Temporary carpenter's staging. It has to stand above the advancing
// building course to allow the high pulley to lift the next timber.
export class Falsework{
 readonly root=new T.Group();
 private batch:T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>[]=[];
 private block=new Casts('pulley',[[headX,headY+.115,plane+.076,.656,-.39,.023,.047]]);
 constructor(high:boolean){
  const root=this.root;root.name='building_temporary_frames';root.visible=false;
  const planks:Strut[]=[],hemp:Strut[]=[],straps:Strut[]=[];
  const v=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3(),s=new T.Vector3(),q=new T.Quaternion();
  const yAxis=new T.Vector3(0,1,0);
  let seed=867909;
  const toss=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
  const member=(from:P,to:P,w:number,h=w,shade=1,bin=planks)=>{
   v.subVectors(b.set(...to),a.set(...from));
   s.set(w,v.length(),h);q.setFromUnitVectors(yAxis,v.normalize());
   const c=bin===straps?new T.Color(0x4b382b):new T.Color(0xe6d5c7);
   bin.push([new T.Matrix4().compose(a.lerp(b,.5),q,s),c.multiplyScalar(shade*(.74+.39*toss()))])
  };
  const band=(p:P,l:P,w:number)=>member(p,l,w,w,1,straps);
  const rope=(p:P,l:P,w:number)=>member(p,l,w,w,.84,hemp);
  for(const sign of [-1,1]){
   const x=6.1*sign,far=x+sign*1.25;
   for(let i=0;i<=6;i++){
    const z=.82+3.11*i,top=14.05+.61*toss();
    for(const u of [x,far]){
     member([u,-1,z],[u,top,z+.023*toss()],.21,.205,.72);
     for(let n=0;n<4;n++){
      const y=2.37+3.29*n;
      if(i<6){
       member([u,y-.28,z-.16],[u,y-.28,z+3.25],.186,.226,.79);
       const start=(i+n)%2===0?y-.1:y-3.21;
       member([u+.135*sign,start,z],[u+.135*sign,2*y-start-3.31,z+3.11],.116,.124,.86);
      }
      if(u===x){
       member([u-sign*.25,y-.115,z],[far+sign*.23,y-.115,z],.147,.19,.82);
       if(high){
        band([u-sign*.131,y-.265,z],[u+sign*.16,y-.265,z],.063);
        for(let j=0;j<3;j++)rope([u-.135,y-.16-j*.042,z+.128],[u+.135,y-.174-j*.042,z+.128],.034);
       }
      }
     }
    }
    if(i>=6)continue;
    for(let j=0;j<4;j++){
     const u=x+sign*(.182+.274*j);
     for(let n=0;n<4;n++){
      const y=2.37+3.29*n;
      if(n===3&&i<2&&j>1)continue;
      member([u,y+.015,z+.068],[u,y+.014+.027*toss(),z+3.05],.24,.088,1.03);
     }
    }
    member([x,12.99,z-.06],[x,12.99,z+3.17],.09,.101,.64);
    if(i!==3&&i!==4)continue;
    const l=x-sign*.738;
    for(const u of [-.26,.26])
     member([l,.01,z+u],[x-sign*.15,6.85,z+u],.105,.079,1.24);
    for(let t=0;t<21;t++){
     const y=.24+t*.316,u=l+sign*.588*y/6.85;
     member([u,y,z-.285],[u,y+.008,z+.285],.063,.072,1.32);
    }
   }
   // Tall rough-board cladding around the open auditorium.
   for(let i=0;i<54;i++){
    const z=.05+i*.369,u=8.23*sign;
    if(i%11===1)continue;
    member([u,1,z],[u,17.22+toss()*.41,z],.067,.36,.41);
   }
   for(let i=0;i<9;i++){
    const z=i*2.45;
    member([8.42*sign,14.58,z],[0,17.5,z],.26,.22,.54);
    member([8.22*sign,9.22,z],[3.85*sign,16.1,z],.15,.163,.63);
   }
   for(let j=0;j<19;j++){
    const x=(.23+j*.44)*sign,y=17.59-Math.abs(x)*.348;
    member([x,y,sign===1&&j<14?4.9:-.6],[x,y,20],.436,.069,.46);
   }
  }
  // The joiners have boarded up the portal except for the light opening.
  for(let i=0;i<50;i++){
   const x=-9.91+.405*i,window=x>1.39&&x<6.8;
   member([x,-1,-.21],[x,window?10.3:17.8,-.21],.402,.098,window?.64:.52);
   if(window)member([x,14.72,-.21],[x,17.8,-.21],.402,.098,.58);
  }
  for(const y of [1.1,5.3,9.88,14.91])member([-10,y,-.12],[10,y,-.12],.239,.162,.64);
  for(const x of [-8,-5,-1.9,1.29,6.8,9.33])
   member([x,-1,.17],[x,17,.17],.25,.225,.6);
  for(let i=0;i<5;i++)member([1.32+1.335*i,10.26,-.1],[1.32+1.335*i,14.77,-.1],.115,.13,.67);
  for(const y of [10.28,12.28,14.72])member([1.27,y,-.044],[6.87,y,-.044],.155,.137,.78);
  member([-8.13,10,.35],[-1.9,14.52,.35],.247,.18,.6);
  member([-1.9,9.97,.35],[1.28,5.33,.35],.198,.153,.68);
  // Rough-sawn stock lies on sleepers, not directly on the damp floor.
  for(const [x,z,len,amount] of [[-3.61,3.91,3.43,5],[3.93,8.48,4.79,3],[-.4,1.16,1.78,4],[-3.7,14.61,3.82,2]]){
   for(const e of [.21,.8])member([x-.6,-.918,z+len*e],[x+.66,-.918,z+len*e],.159,.161,.92);
   for(let n=0;n<amount;n++)for(let j=0;j<4;j++){
    const X=x-.363+j*.251,h=-.795+n*.103,end=z+toss()*.158;
    member([X,h,end],[X+toss()*.053,h,end+len],.236,.092,1.45)
   }
  }
  for(let i=0;i<7;i++){
   const x=(i%2===0?-1:1)*(2+toss()*3);
   const z=3.8+toss()*9.1;
   member([x,-.962,z],[x+1.14*toss()-.57,-.962,z+toss()*1.67+.3],.146,.067,1.31);
  }
  for(let i=0;i<3;i++){
   const x=-4.69+.83*i,end=10.98+i*.85;
   rope([x,15.94,9.89],[x,7.62+i*.36,end],.031);
   rope([x,.37+7.25+i*.36,end],[-5.78,5,8.98],.026);
  }
  const bevel=()=>{
   const a=.458,b=.5;
   const profile=[[-a,-b],[a,-b],[b,-a],[b,a],[a,b],[-a,b],[-b,a],[-b,-a]];
   const pos:number[]=[],idx:number[]=[];
   for(let i=0;i<8;i++){
    const k=pos.length/3,first=profile[i],next=profile[(i+1)%8];
    for(const [x,z] of [first,next])pos.push(x,-.5,z,x,.5,z);
    idx.push(k,k+1,k+2,k+2,k+1,k+3);
   }
   for(const y of [-.5,.5]){
    const k=pos.length/3;
    for(const [x,z] of profile)pos.push(x,y,z);
    for(let i=1;i<7;i++)idx.push(k,k+(y>0?i+1:i),k+(y>0?i:i+1));
   }
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
   g.setIndex(idx);g.computeVertexNormals();return g
  };
  const assemble=(list:Strut[],kind:'oak'|'cord'|'hardware')=>{
   const mat=new T.MeshStandardMaterial({roughness:kind==='hardware'?.51:.84,metalness:kind==='hardware'?.48:0});
   if(kind!=='hardware')mat.map=bindScan(mat,kind).value;
   mat.onBeforeCompile=s=>{
    s.vertexShader=s.vertexShader.replace('#include <uv_vertex>',`
     #include <uv_vertex>
     #ifdef USE_MAP
     vec3 dims=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
     vec3 wood=position*dims;
     vec2 phase=fract(instanceMatrix[3].xz*.477+instanceMatrix[3].y*.198);
     vMapUv=phase+vec2(wood.y,wood.x+wood.z)*${kind==='cord'?'vec2(2.02,7.8)':'vec2(.44,1.62)'};
     if(abs(normal.y)>.94)vMapUv=phase+wood.xz*1.35;
     #endif
    `);
    s.fragmentShader=s.fragmentShader.replace('#include <clipping_planes_fragment>','');
   };
   mat.customProgramCacheKey=()=>kind+'_carpentry_v2';
   const mesh=new T.InstancedMesh(kind==='oak'?(high?bevel():new T.BoxGeometry()):new T.CylinderGeometry(.5,.5,1,7),mat,list.length);
   list.forEach(([matrix,c],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,c)});
   mesh.name='temporary_'+kind;mesh.userData={evidence:'invented',basis:'1821-carpentry'};
   mesh.castShadow=mesh.receiveShadow=true;mesh.computeBoundingSphere();
   this.batch.push(mesh);root.add(mesh)
  };
  assemble(planks,'oak');assemble(hemp,'cord');assemble(straps,'hardware');
  // A tarred oak block rides above the existing moving sheave.
  const block=this.block.node,shade=block.material.onBeforeCompile.bind(block.material);
  block.material.onBeforeCompile=(s,r)=>{shade(s,r);s.fragmentShader=s.fragmentShader.replace('#include <clipping_planes_fragment>','')};
  block.material.customProgramCacheKey=()=> 'oak_carved_pulley';
  block.material.metalness=.11;block.material.roughness=.69;
  block.castShadow=block.receiveShadow=true;root.add(block);
  this.block.update(.21,0,0)
 }
 dispose(){
  for(const m of this.batch){m.geometry.dispose();m.material.dispose();m.dispose()}
  this.block.dispose();this.root.removeFromParent()
 }
}
