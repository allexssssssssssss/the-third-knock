import {BufferAttribute,BufferGeometry,Group,Mesh} from 'three';
import type {Quality} from '../contracts';

// applyMetricBoxUVs uses a 2.2 m tile. The masonry map repeats twice
// per tile, with ten mortar beds per repeat. Raise two courses per step.
const tile=2.2,bed=tile/20,first=Math.ceil(16.71/bed)*bed,steps=28;
const corners=[0,1,2,4];
type Stone={g:BufferGeometry,offset:number,low:number,high:number,step:number};
const level=(y:number)=>Math.ceil((y-first)/(2*bed)-.00001);

function masonry(base:BufferGeometry,crown:BufferGeometry,q:Quality){
 const stones:Stone[]=[];
 const pairs=q==='high'?25:17;
 // buildAttic merges non-indexed six-face boxes. The last runs of the
 // surviving wall are the paired grout + voussoirs, then 18 belt stones.
 const dressed=base.getAttribute('position').count-36*(pairs*2+18);
 for(const g of [base,crown]){
  const p=g.getAttribute('position');
  for(let i=0;i<p.count;){
   const dress=g===base&&i>=dressed;
   const end=i+(dress&&i<dressed+72*pairs?72:36);
   let lo=Infinity,hi=-Infinity,near=Infinity,far=-Infinity;
   for(let j=i;j<end;j++){
    const y=p.getY(j),z=p.getZ(j);
    lo=Math.min(lo,y);hi=Math.max(hi,y);near=Math.min(near,z);far=Math.max(far,z)
   }
   // A wedge and its recessed bed arrive together. The sloping coping,
   // raised crest and belt also keep all their original vertices and UVs.
   if(dress||(g===crown&&hi-lo<.40)){
    const step=level(hi);
    if(step<steps)for(let offset=i;offset<end;offset+=36)
     stones.push({g,offset,low:lo,high:hi,step})
   }else{
    // Keep the projecting piers one actual course ahead of the infill.
    const lead=far-near>.4?bed:0;
    for(let step=1;step<steps&&lo<hi;step++){
     const cut=first+step*2*bed+lead;
     if(cut<=lo+.00001)continue;
     const high=cut>=hi-.00001?hi:cut;
     stones.push({g,offset:i,low:lo,high,step});lo=high
    }
   }
   i=end
  }
 }
 stones.sort((a,b)=>a.step-b.step);
 const n=stones.length*24;
 const pos=new Float32Array(n*3),norm=new Float32Array(n*3),tint=new Float32Array(n*3);
 const uv=new Float32Array(n*2),indices=new Uint16Array(stones.length*36);
 const count=new Uint16Array(steps+1);
 let v=0,k=0;
 for(const {g,offset,low,high,step} of stones){
  const p=g.getAttribute('position'),normal=g.getAttribute('normal');
  const color=g.getAttribute('color'),tex=g.getAttribute('uv');
  // Each source face has triangles A B D, B C D. Keep its four corners,
  // including a full cap at every bed, so reversal never opens a course.
  for(let face=offset;face<offset+36;face+=6){
   indices[k++]=v;indices[k++]=v+1;indices[k++]=v+2;
   indices[k++]=v+1;indices[k++]=v+3;indices[k++]=v+2;
   for(const corner of corners){
    const j=face+corner,y=Math.max(low,Math.min(high,p.getY(j)));
    pos[v*3]=p.getX(j);pos[v*3+1]=y;pos[v*3+2]=p.getZ(j);
    norm[v*3]=normal.getX(j);norm[v*3+1]=normal.getY(j);norm[v*3+2]=normal.getZ(j);
    tint[v*3]=color.getX(j);tint[v*3+1]=color.getY(j);tint[v*3+2]=color.getZ(j);
    uv[v*2]=tex.getX(j);
    uv[v*2+1]=y!==p.getY(j)&&normal.getY(j)===0?y/tile:tex.getY(j);
    v++
   }
  }
  count[step]=k
 }
 const geo=new BufferGeometry();
 geo.setAttribute('position',new BufferAttribute(pos,3));
 geo.setAttribute('normal',new BufferAttribute(norm,3));
 geo.setAttribute('color',new BufferAttribute(tint,3));
 geo.setAttribute('uv',new BufferAttribute(uv,2));
 geo.setIndex(new BufferAttribute(indices,1));
 geo.computeBoundingBox();geo.computeBoundingSphere();
 return {geo,count}
}

/** Sibling of attic_wall_group. The shared sill belongs to protection_attic.
 *  Only the working masonry buffer is owned by this assembly. */
export function createLoftCourses(wallGroup:Group,quality:Quality){
 const root=new Group();
 root.name='loft_courses';root.userData.evidence='invented';
 function shell(name:string){
  const source=wallGroup.getObjectByName(name);
  if(!(source instanceof Mesh))throw new Error('Missing attic mesh '+name);
  const mesh=new Mesh(source.geometry,source.material);
  mesh.name='courses_'+name;mesh.userData.evidence='invented';
  mesh.castShadow=source.castShadow;mesh.receiveShadow=source.receiveShadow;
  return mesh
 }
 const base=shell('attic_wall_surviving'),crown=shell('attic_wall_breach_crown'),iron=shell('attic_wall_iron');
 const {geo,count}=masonry(base.geometry,crown.geometry,quality);
 const courses=new Mesh(geo,base.material);
 courses.name='courses_masonry';courses.userData.evidence='invented';
 courses.castShadow=true;courses.receiveShadow=true;
 root.add(courses,base,crown,iron);
 const belt=level(18.51);
 let disposed=false;
 function apply(progress:number){
  const step=progress>=1?steps:progress>0?Math.floor(progress*steps):0;
  if(disposed)return;
  root.visible=step>0;
  courses.visible=step>0&&step<steps;
  base.visible=crown.visible=step===steps;
  iron.visible=step>=belt; // the ties seat on the finished dressed belt
  geo.setDrawRange(0,count[step])
 }
 function dispose(){
  if(disposed)return;
  disposed=true;root.visible=false;root.removeFromParent();root.clear();geo.dispose()
 }
 apply(0);
 return {root,apply,dispose}
}
