import test from 'node:test';
import assert from 'node:assert/strict';
import {Mesh,Raycaster,Vector3} from 'three';
import {ATTIC_Z,buildAttic} from '../../src/protection/attic';
import {createProtectionMaterials,disposeProtectionMaterials} from '../../src/protection/materials';

for(const q of ['low','high'] as const)test(q+' the relief is bedded on both sides, including the shoulders and every joint',()=>{
 const mats=createProtectionMaterials(q),attic=buildAttic(mats,q);
 try{
  const wall=attic.survivingWall,iron=attic.wallGroup.getObjectByName('attic_wall_iron') as Mesh;
  attic.apply(true,0,false);attic.group.updateMatrixWorld(true);
  const ray=new Raycaster();
  function surface(object:Mesh,side:number,x:number,y:number){
   ray.set(new Vector3(x,y,ATTIC_Z+side*2),new Vector3(0,0,-side));
   const hit=ray.intersectObject(object,false)[0];
   return hit?side*(hit.point.z-ATTIC_Z):0
  }
  for(const side of [-1,1]){
   for(let i=0;i<=360;i++){
    const angle=.002+i/360*(Math.PI-.004);
    const d=surface(wall,side,3.05*Math.cos(angle),16.71+1.39*Math.sin(angle));
    assert.ok(d>=.1989&&d<=.236,'broken joint '+i+' at '+d);
   }
   for(const x of [-7.6,-2.4,0,2.4,7.6]){
    assert.ok(Math.abs(surface(wall,side,x,18.42)-.26)<1e-5);
    assert.ok(Math.abs(surface(iron,side,x,18.42)-.315)<1e-5);
    assert.ok(Math.abs(surface(iron,side,x+.055,18.42)-.278)<1e-5);
    for(const y of [18.32,18.52])assert.equal(surface(iron,side,x,y),0)
   }
   for(const [x,y] of [[-.4,17.82],[1,17.43],[0,17.23],[.04,18.62]]){
    assert.ok(Math.abs(surface(wall,side,x,y)-.18)<1e-5,JSON.stringify({side,x,y,d:surface(wall,side,x,y)}));
    assert.equal(surface(iron,side,x,y),0)
   }
  }
  const fixed=Array.from(wall.geometry.getAttribute('position').array);
  for(const fall of [.25,.549,.55,1,0]){
   attic.apply(true,fall,false);
   assert.equal(attic.breachCrown.visible,fall<.55);
   assert.deepEqual(Array.from(wall.geometry.getAttribute('position').array),fixed)
  }
  attic.apply(false,0,false);
  assert.ok(!attic.wallGroup.visible&&attic.openGroup.visible);
  attic.apply(true,0,true);assert.ok(!attic.breachCrown.visible&&attic.wallGroup.visible)
 }finally{
  attic.geometries.forEach(g=>g.dispose());disposeProtectionMaterials(mats)
 }
});
