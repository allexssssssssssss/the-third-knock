import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,InstancedMesh,Matrix4,Mesh,Vector3} from 'three';
import {OBB} from 'three/addons/math/OBB.js';
import {EMPTY_VIEW} from '../../src/contracts';
import {SectionHouse} from '../../src/finish/sectionHouse';
import {buildAttic} from '../../src/protection/attic';
import {createProtectionMaterials,disposeProtectionMaterials} from '../../src/protection/materials';

const unit=new Box3(new Vector3(-.5,-.5,-.5),new Vector3(.5,.5,.5));
const close=(a:number,b:number)=>Math.abs(a-b)<2e-5;
function pieces(m:InstancedMesh){
 return Array.from({length:m.count},(_,i)=>{
  const mat=new Matrix4();
  m.getMatrixAt(i,mat);
  // Narrow the contact test slightly so merely coincident faces cannot pass.
  const obb=new OBB(new Vector3(),new Vector3(.499995,.499995,.499995)).applyMatrix4(mat);
  return {i,mat,obb,p:obb.center,box:unit.clone().applyMatrix4(mat)}
 })
}
type Piece=ReturnType<typeof pieces>[number];
function joint(a:Piece,b:Piece){
 assert.ok(a.obb.intersectsOBB(b.obb),'open joint between instances '+a.i+' and '+b.i)
}

for(const q of ['low','high'] as const){
 test(q+' loft laths, landings and turned handrails are tied to the second bent',()=>{
  const h=new SectionHouse(q);
  try{
   const m=h.root.getObjectByName('scene_loft_walkways');
   assert.ok(m instanceof InstancedMesh);
   const list=pieces(m);
   function at(x:number,y:number,z:number){
    const part=list.find(({p})=>close(p.x,x)&&close(p.y,y)&&close(p.z,z));
    assert.ok(part,'missing member at '+[x,y,z].join(','));
    return part
   }
   const bearer=at(0,21.82,-2.63),bent=at(0,21.82,-3.04);
   const toe=at(0,22.185,-2.61),rail=at(0,22.89,-2.61);
   const laths=list.filter(({p})=>close(p.y,22.05));
   assert.equal(laths.length,q==='high'?90:45);
   for(const lath of laths){
    assert.ok(close(lath.box.min.z,-23.78)&&close(lath.box.max.z,-2.52));
    joint(lath,bearer);joint(lath,bent);joint(lath,toe)
   }
   for(const x of [-9.2,-3.12,3.12,9.2]){
    const tie=at(x,21.85,-2.8225);
    joint(tie,bearer);joint(tie,bent)
   }
   for(let i=-5;i<=5;i++){
    const post=at(i*1.84,22.546,-2.61);
    joint(post,toe);joint(post,rail)
   }
   for(const s of [-1,1]){
    assert.ok(close(at(s*8.86,12.14,-12).box.max.z,-.3));
    const column=at(s*9.62,11.58,-3.04);
    for(const y of [15.53,18.95]){
     const deck=at(s*8.86,y,-13.11),beam=at(s*8.87,y-.142,-3.04);
     const brace=at(s*9.111,y-.4225,-3.04);
     assert.ok(close(deck.box.min.z,-23.7)&&close(deck.box.max.z,-2.52));
     joint(deck,beam);joint(beam,column);joint(beam,brace);joint(brace,column);
     const long=at(s*8.23,y+.84,-13.17),end=at(s*8.86,y+.84,-2.61);
     const turn=at(s*9.49,y+.84,-2.79);
     joint(long,end);joint(end,turn);joint(turn,column);
     const posts=list.filter(({p})=>close(p.x,s*8.23)&&close(p.y,y+.4415));
     assert.equal(posts.length,12);
     for(const post of posts){joint(post,deck);joint(post,long)}
     for(const x of [8.23,9.48]){
      const post=at(s*x,y+.4415,-2.61);
      joint(post,deck);joint(post,end);
      joint(post,at(s*8.855,y+.45,-2.61));joint(post,at(s*8.855,y+.138,-2.61))
     }
    }
   }
  }finally{h.dispose()}
 });

 test(q+' both portal arrangements clear the loft as the stage tips and rewinds',()=>{
  const h=new SectionHouse(q),mats=createProtectionMaterials(q),loft=buildAttic(mats,q);
  try{
   const m=h.root.getObjectByName('scene_loft_walkways');
   assert.ok(m instanceof InstancedMesh);
   assert.ok(!Array.isArray(m.material));
   const parts=pieces(m),original=m.instanceMatrix.array.slice();
   function pose(stage:number){
    h.apply({...EMPTY_VIEW,fall:{...EMPTY_VIEW.fall,stage}});
    h.root.updateMatrixWorld(true);
    let draws=0;
    h.root.traverseVisible(o=>{if(o===m)draws++});
    assert.equal(draws,stage<.68?1:0)
   }
   pose(0);
   const start=m.matrixWorld.clone();
   // The whole visible run of the tower before the roof itself starts to fall.
   for(const wall of [false,true,false]){
    loft.apply(wall,0,false);loft.group.updateMatrixWorld(true);
    const faces:Box3[]=[];
    loft.group.traverseVisible(o=>{
     if(!(o instanceof Mesh))return;
     const g=o.geometry,p=g.getAttribute('position'),idx=g.index;
     const at=(i:number)=>new Vector3().fromBufferAttribute(p,idx?idx.getX(i):i).applyMatrix4(o.matrixWorld);
     for(let i=0;i<(idx?.count??p.count);i+=3)
      faces.push(new Box3().setFromPoints([at(i),at(i+1),at(i+2)]))
    });
    assert.ok(faces.length>0);
    const limits=new Box3();
    for(const face of faces)limits.union(face);
    for(const f of [0,.08,.33,.55,.679999,.68,1,.23,0]){
     pose(f);
     if(f>=.68)continue;
     for(const part of parts){
      const box=unit.clone().applyMatrix4(part.mat.clone().premultiply(m.matrixWorld));
      if(!limits.intersectsBox(box))continue;
      assert.ok(!faces.some(face=>face.intersectsBox(box)),'portal intrusion '+[part.i,f,wall].join(','))
     }
    }
    assert.deepEqual(m.matrixWorld.elements,start.elements);
    assert.deepEqual(m.instanceMatrix.array,original)
   }
  }finally{
   h.dispose();
   for(const g of loft.geometries)g.dispose();
   disposeProtectionMaterials(mats)
  }
 });
}
