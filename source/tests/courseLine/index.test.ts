import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,BufferAttribute,Group,Mesh,Raycaster,Vector3} from 'three';
import {createCourseLine} from '../../src/courseLine';
import {buildAttic} from '../../src/protection/attic';
import {createProtectionMaterials,disposeProtectionMaterials} from '../../src/protection/materials';
import {createMaterialBank,disposeMaterials} from '../../src/theatre/materials';
import {buildStage} from '../../src/theatre/stage';

const near=(a:number,b:number)=>assert.ok(Math.abs(a-b)<.000002,a+' expected '+b);
function mesh(root:Group,name:string){
 const o=root.getObjectByName(name);
 assert.ok(o instanceof Mesh,name);
 return o
}
function triangles(m:Mesh){
 const g=m.geometry,p=g.getAttribute('position'),ix=g.index;
 const v=(i:number)=>new Vector3().fromBufferAttribute(p,ix?ix.getX(i):i).applyMatrix4(m.matrixWorld);
 const boxes:Box3[]=[];
 for(let i=0;i<(ix?.count??p.count);i+=3)boxes.push(new Box3().setFromPoints([v(i),v(i+1),v(i+2)]));
 return boxes
}

for(const q of ['low','high'] as const){
 test(q+' bracket seats on both real stone faces and bears against the exposed stage beam',()=>{
  const line=createCourseLine(q),mats=createProtectionMaterials(q),loft=buildAttic(mats,q);
  const bank=createMaterialBank(q),stage=buildStage(bank,q);
  try{
   for(const group of [loft.group,stage.group,line.root])group.updateMatrixWorld(true);
   const still=mesh(line.root,'course_line_guides');
   const sill=mesh(loft.group,'attic_sill_masonry'),beam=mesh(stage.group,'stage_fly_grid');
   function z(o:Mesh,x:number,y:number,from:number,sign:number){
    const hit=new Raycaster(new Vector3(x,y,from),new Vector3(0,0,sign)).intersectObject(o,false)[0];
    assert.ok(hit,'missed '+o.name);return hit.point.z
   }
   for(const x of [-3.16,3.16]){
    for(const y of [16.42,16.64])near(z(still,x,y,-.9,-1)-z(sill,x,y,-2,1),.001);
    near(z(still,x,19.3,-1.5,-1)-z(beam,x,19.3,-1.75,1),.001)
   }
   // Sweeping the entire triangle box is stricter than sampling the moving
   // shoe. There must be clearance even at the return edge of each rail.
   const fixed=triangles(still),fly=triangles(beam);
   let total=0;
   for(const name of ['slides_and_pull','waxed_cord','linen']){
    const parts=triangles(mesh(line.root,'course_line_'+name));
    total+=parts.length;
    for(const b of parts){
     b.max.y+=5.55;b.expandByScalar(.00085);
     assert.ok(!fixed.some(f=>f.intersectsBox(b)),name+' touches a rail');
     assert.ok(!fly.some(f=>f.intersectsBox(b)),name+' enters the stage beam')
    }
   }
   assert.ok(total+fixed.length<=(q==='high'?2900:1700))
  }finally{
   line.dispose();
   for(const g of [...loft.geometries,...stage.geometries])g.dispose();
   disposeProtectionMaterials(mats);disposeMaterials(bank)
  }
 });

 test(q+' taut line, folded linen and brass pull are aligned throughout the stroke',()=>{
  const c=createCourseLine(q),eye=new Vector3(-.90,16.46,-6.28),ray=new Raycaster();
  try{
   const tab=mesh(c.root,'course_line_linen'),cord=mesh(c.root,'course_line_waxed_cord');
   const pull=mesh(c.root,'course_line_slides_and_pull');
   for(const p of [0,.001,1/3,.52,.85,1,.52,.01,0]){
    c.apply(p);c.root.updateMatrixWorld(true);
    const anchor=c.grip.getWorldPosition(new Vector3());
    near(anchor.x,0);near(anchor.y,16.90+5.55*p);near(anchor.z,-1.846);
    // The centre of the brass ring falls on the linen from the chosen eye.
    ray.set(eye,anchor.clone().sub(eye).normalize());
    assert.equal(ray.intersectObject(c.root,true)[0]?.object.name,tab.name);
    const b=new Box3().setFromObject(tab);
    assert.ok(b.min.x>=-.095&&b.max.x<=.095&&b.min.y>=anchor.y-.11&&b.max.y<=anchor.y+.105);
    for(const x of [-.052,.052]){
     ray.set(new Vector3(x,anchor.y,-2),new Vector3(0,0,1));
     assert.ok(ray.intersectObject(pull,false).length>0,'missing edge of ring')
    }
    for(let i=-20;i<=20;i++){
     const x=i*3.16/20,y=anchor.y+.073+.017*(x/3.192)**2;
     ray.set(new Vector3(x,y,-2),new Vector3(0,0,1));
     const hit=ray.intersectObject(cord,false)[0];
     assert.ok(hit&&Math.abs(hit.point.z+1.824)<.012,'broken string at '+x)
    }
   }
  }finally{c.dispose()}
 });

 test(q+' four fixed buffers, absolute rewind, external visibility and one disposal',()=>{
  const c=createCourseLine(q),parent=new Group(),parts:Mesh[]=[];
  parent.add(c.root);
  let released=0;
  c.root.traverseVisible(o=>{
   assert.equal(o.userData.evidence,'invented');
   if(o instanceof Mesh){
    assert.ok(!Array.isArray(o.material));
    parts.push(o);
    for(const asset of [o.geometry,o.material])asset.addEventListener('dispose',()=>released++)
   }
  });
  assert.equal(parts.length,4);
  function pose(p:number){
   c.apply(p);parent.updateMatrixWorld(true);
   return parts.map(m=>{
    const p=m.geometry.getAttribute('position');
    assert.ok(p instanceof BufferAttribute);
    return [...m.matrixWorld.elements,p.version]
   })
  }
  const a=pose(.283);
  assert.notDeepEqual(a,pose(1));assert.deepEqual(a,pose(.283));
  assert.deepEqual(pose(-1),pose(0));assert.deepEqual(pose(1.2),pose(1));
  c.root.visible=false;pose(.88);assert.equal(c.root.visible,false);
  c.dispose();c.dispose();c.apply(.5);
  assert.equal(c.root.parent,null);assert.equal(c.root.children.length,0);
  assert.equal(released,8)
 })
}
