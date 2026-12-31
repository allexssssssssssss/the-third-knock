import assert from 'node:assert/strict';
import test from 'node:test';
import {Mesh,InstancedMesh} from 'three';
import {SITE} from '../../src/contracts';
import {createTheatre} from '../../src/theatre';
import {Yard} from '../../src/finish/yard';
import {racks,member,spacers,pileCentre} from '../../src/finish/racks';
import {daylight} from '../../src/app/experiment';
import {auditCredits,catalogue} from '../../src/director/provenance';

const near=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-6,a+' ≠ '+b);
test('every one of 48 salvaged beams has two bearings, including the rotated stacks',()=>{
 const all=spacers();
 assert.equal(racks.length,4);assert.equal(all.length,32);
 for(let r=0;r<4;r++)for(let k=0;k<12;k++){
  const [x,y,z]=pileCentre(r,k);
  const under=all.slice(r*8,r*8+8).filter(({pos,dims})=>Math.abs(pos[1]+dims[1]*.5-y+member[1]*.5)<1e-6);
  assert.equal(under.length,2);
  for(const {pos:[u,v,w],dims,yaw} of under){
   const dx=(x-u)*Math.cos(yaw)-(z-w)*Math.sin(yaw);
   const dz=(z-w)*Math.cos(yaw)+(x-u)*Math.sin(yaw);
   assert.ok(Math.abs(dx)+member[0]/2<=dims[0]/2);
   assert.ok(Math.abs(dz)+dims[2]/2<=member[2]/2);
   if(k<3)near(v-dims[1]*.5,SITE.floor);
   else near(v-dims[1]*.5,pileCentre(r,k-3)[1]+member[1]/2)
  }
 }
});
for(const q of ['high','low'] as const)test('yard positions, evidence, instancing and disposal · '+q,()=>{
 const theatre=createTheatre(q),root=theatre.root;
 const set=new Yard(root,q);
 catalogue(root);auditCredits(root);
 const stock=root.getObjectByName('dismantled_numbered_timbers') as Mesh;
 const wood=stock.geometry.getAttribute('yardMember');
 assert.equal(wood.count,stock.geometry.getAttribute('position').count);
 const numbers=root.getObjectByName('dismantled_numbers') as InstancedMesh;
 assert.ok(numbers.count>96);
 assert.equal(numbers.userData.evidence,'invented');
 const site=root.getObjectByName('dismantled_site')!;
 assert.ok(!site.visible);
 theatre.apply(daylight(true));assert.ok(site.visible);
 theatre.apply(daylight(false));assert.ok(!site.visible);
 set.dispose();assert.equal(root.getObjectByName('dismantled_furnishings'),undefined);
 theatre.dispose()
})
