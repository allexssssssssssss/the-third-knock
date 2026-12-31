import test from 'node:test';
import assert from 'node:assert/strict';
import {Mesh, Vector3} from 'three';
import {buildStore} from '../../src/protection/store';
import {stageFloorY} from '../../src/protection/geom';
import {createProtectionMaterials,disposeProtectionMaterials} from '../../src/protection/materials';

for(const quality of ['low','high'] as const){
 test(quality+' / five slotted flats, roll ends outside the frame, and a common hinge on the actual raked stage',()=>{
  const mats=createProtectionMaterials(quality),s=buildStore(mats,quality);
  try{
   const cloth=s.stockGroup.getObjectByName('store_flats_canvas_back') as Mesh;
   const painting=s.stockGroup.getObjectByName('store_flats_canvas_front') as Mesh;
   const picture=painting.geometry.getAttribute('position'),uv=painting.geometry.getAttribute('uv');
   assert.equal(picture.count,30);
   const seen=new Vector3().fromBufferAttribute(painting.geometry.getAttribute('normal'),0);
   assert.ok(seen.x>.98);
   assert.ok(uv.getX(0)<.07&&uv.getX(1)>.95,'whole painted arch must fit the lead canvas');
   // The moon is centred at u=.405 with radius .075 in paintArch.
   // None of the four side wings should carry a second copy of the disc.
   for(let k=1;k<5;k++){
    const u=Array.from({length:6},(_,j)=>uv.getX(k*6+j));
    assert.ok(Math.max(...u)<.32||Math.min(...u)>.49);
    assert.ok(Math.min(...u)>0&&Math.max(...u)<1)
   }
   for(let n=0;n<5;n++)for(let j=0;j<6;j++){
    const x=picture.getX(6*n+j),y=picture.getY(6*n+j);
    const slot=.24-n*.24;
    assert.ok(Math.abs(x-slot)<.1,'paint strays out of slot');
    assert.ok(y>.073,'bottom through sleeper');
    if(n===0)assert.ok(x<.33,'paint touches roll cradle')
   }
   const woven=cloth.geometry.getAttribute('position');
   let windings=0,min=Infinity;
   for(let j=0;j<woven.count;j++){
    const x=woven.getX(j),y=woven.getY(j),z=woven.getZ(j);
    if(x<.41||z<-.71||y>.35)continue;
    min=Math.min(x,min);windings++
   }
   assert.ok(windings>550&&min>.48);
   assert.equal(cloth.material,mats.linenBack);
   const p=new Vector3();
   let shape='';
   for(let k=0;k<=60;k++){
    const f=k/60;
    s.apply(true,f,false);s.group.updateMatrixWorld(true);
    assert.deepEqual(s.rackGroup.matrix.elements,s.stockGroup.matrix.elements);
    if(k===0)shape=JSON.stringify(s.stockGroup.matrixWorld);
    let base=Infinity;
    s.group.traverse(o=>{
     if(!(o instanceof Mesh))return;
     const points=o.geometry.getAttribute('position');
     for(let i=0;i<points.count;i++){
      p.fromBufferAttribute(points,i).applyMatrix4(o.matrixWorld);
      base=Math.min(base,p.y-stageFloorY(p.z))
     }
    });
    assert.ok(Math.abs(base)<2e-6,'foot clearance '+base+' at '+k)
   }
   s.apply(false,.78,false);
   assert.ok(s.rackGroup.visible&&!s.stockGroup.visible);
   s.apply(true,0,false);s.group.updateMatrixWorld(true);
   assert.equal(JSON.stringify(s.stockGroup.matrixWorld),shape)
  }finally{for(const g of s.geometries)g.dispose();disposeProtectionMaterials(mats)}
 })
}
