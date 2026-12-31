import test from 'node:test';
import assert from 'node:assert/strict';
import {Mesh,MeshBasicMaterial,Raycaster,Vector3} from 'three';
import {SITE} from '../../src/contracts';
import {chisel} from '../../src/finish/chisel';

for(const level of ['low','high'] as const)test('real chisel cut, solid shoulders and continuous rail · '+level,()=>{
 const [x,y,z]=SITE.notch;
 const {plank,groove}=chisel(z-1.25,z+1.25,level);
 const mat=new MeshBasicMaterial(),body=new Mesh(plank,mat),cut=new Mesh(groove,mat);
 const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.25);
 function surface(dx:number,dz:number){
  ray.ray.origin.set(x+dx,y+.1,z+dz);
  const hits=ray.intersectObjects([body,cut],false);
  assert.ok(hits.length>0,'open seam at '+[dx,dz]);
  return hits[0]
 }
 const centre=surface(0,0);
 assert.equal(centre.object,cut);
 const top=surface(0,.018);
 assert.equal(top.object,body);assert.ok(Math.abs(top.point.y-y-.002)<.000005);
 const depth=top.point.y-centre.point.y;
 assert.ok(depth>.0078&&depth<.0097,'depth '+depth);
 for(const dx of [-.054,-.025,-.008,.013,.031,.045]){
  let previous=surface(dx,-.04).point.y;
  for(let j=-79;j<81;j++){
   const s=surface(dx,j*.0005);
   assert.ok(Math.abs(previous-s.point.y)<.002,'missing wood');
   previous=s.point.y
  }
 }
 for(const g of [plank,groove])g.dispose();
 mat.dispose()
})
