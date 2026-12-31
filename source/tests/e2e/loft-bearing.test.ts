import test from 'node:test';
import assert from 'node:assert/strict';
import {Mesh,Raycaster,Vector3} from 'three';
import {buildAttic} from '../../src/protection/attic';
import {createProtectionMaterials,disposeProtectionMaterials} from '../../src/protection/materials';
import {buildProscenium} from '../../src/theatre/proscenium';
import {createMaterialBank,disposeMaterials} from '../../src/theatre/materials';

for(const q of ['low','high'] as const)test(q+' loft sill bears on the actual portal head in both arrangements',()=>{
 const mats=createProtectionMaterials(q),loft=buildAttic(mats,q);
 const bank=createMaterialBank(q),portal=buildProscenium(bank,q);
 try{
  portal.group.updateMatrixWorld(true);
  const sill=loft.group.getObjectByName('attic_sill_masonry');
  assert.ok(sill instanceof Mesh);
  assert.equal(sill.geometry.groups.length,0);
  assert.ok(!Array.isArray(sill.material));
  assert.ok(sill.geometry.getAttribute('position').count/3<=48);
  const ray=new Raycaster();
  function face(mesh:Mesh,x:number,y:number,z:number,dy:number,dz:number){
   ray.set(new Vector3(x,y,z),new Vector3(0,dy,dz));
   const hit=ray.intersectObject(mesh,false)[0];
   assert.ok(hit,mesh.name+' missed at '+[x,y,z].join(','));
   return hit.point
  }
  function bed(gap:number){
   // Up to 3 mm of hidden seating at the two interfaces, no daylight.
   assert.ok(gap>=-.003&&gap<=1e-6,'clearance (mm) '+gap*1000)
  }
  const header=portal.stoneMesh;
  for(const partition of [false,true]){
   loft.apply(partition,0,false);loft.group.updateMatrixWorld(true);
   for(let i=-32;i<=32;i++){
    const x=i*.254;
    for(const y of [16.30,16.40,16.53]){
     // Independent probes from opposite sides. The nearest side on a
     // combined bounding box would miss a gap through the middle.
     const portalBack=face(header,x,y,-2,0,1).z;
     const rear=face(sill,x,y,1,0,-1).z;
     bed(portalBack-rear);
     assert.ok(Math.abs(face(sill,x,y,-2,0,1).z+1.14)<1e-6)
    }
    // Check a real horizontal bearing seat over the head, including
    // both edges of its narrow return, not just contact on a vertical face.
    // The upright bedding ends at -.623. The seat projects another 16 mm.
    for(const z of [-.622,-.615,-.608]){
     const top=face(header,x,17,z,-1,0).y;
     const seat=face(sill,x,16,z,1,0).y;
     bed(seat-top)
    }
    assert.ok(Math.abs(face(sill,x,16.64,-2,0,1).z+1.17)<1e-6)
   }
  }
  const initial=sill.geometry.getAttribute('position').array.slice();
  for(const f of [.1,.549,.551,1,0]){
   for(const partition of [true,false]){
    loft.apply(partition,f,f===1);loft.group.updateMatrixWorld(true);
    assert.ok(sill.visible);
    const z=face(sill,0,16.4,1,0,-1).z;
    bed(face(header,0,16.4,-2,0,1).z-z);
    assert.deepEqual(sill.geometry.getAttribute('position').array,initial)
   }
  }
 }finally{
  for(const g of [...loft.geometries,...portal.geometries])g.dispose();
  disposeProtectionMaterials(mats);disposeMaterials(bank)
 }
})
