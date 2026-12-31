import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Mesh,Raycaster,Vector3} from 'three';
import {canStand,eyeY} from '../../src/director/walkFloor';
import {buildStore,STORE_ANCHOR} from '../../src/protection/store';
import {createProtectionMaterials,disposeProtectionMaterials} from '../../src/protection/materials';
import {rackAnchor,rackPoint,rackRadius,rackSight,rackStand,rackTilt} from '../../src/rackTrace/pose';

test('Rack and eye retain their original world coordinates',()=>{
 assert.deepEqual(rackAnchor,{x:-7.65,z:-1.96});
 assert.deepEqual(rackAnchor,STORE_ANCHOR);
 assert.deepEqual(rackStand,{x:-4.45,z:-2.67});
 assert.deepEqual(rackSight,{x:-7.35,y:1.54,z:-1.95});
 assert.equal(rackRadius,3.10);
 assert.ok(canStand('backstage',rackStand.x,rackStand.z));
 assert.ok(Math.abs(eyeY('backstage',rackStand.x,rackStand.z)-1.73125)<1e-12)
});

test('Original store hinge including its damped recoil, bit for bit',()=>{
 // Freeze the original evaluation order independently of the shared helper.
 for(const f of [0,.83,.83-Number.EPSILON,.83+Number.EPSILON,.9,1,
   ...Array.from({length:1001},(_,i)=>i/1000)]){
  const u=Math.min(f/.83,1),b=Math.max(0,(f-.83)/.17);
  assert.equal(rackTilt(f),.49*u*u*(2-u)-.037*Math.sin(b*Math.PI)*(1-b))
 }
 assert.ok(rackTilt(.83)>rackTilt(.89)&&rackTilt(.89)<rackTilt(1));
 for(const f of [NaN,-Infinity,Infinity,-1,-0])assert.equal(rackTilt(f),0);
 assert.equal(rackTilt(2),rackTilt(1))
});

// Derive test points from the actual float32 vertices of the assembled meshes.
// Interpolate in world space so the model and the calculation cannot share
// an incorrect sign on the rake or a misplaced pivot.
function fromVertices(mesh:Mesh,depot:boolean){
 const position=mesh.geometry.getAttribute('position');
 const at=(i:number)=>new Vector3().fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld);
 if(!depot)return at(0).lerp(at(2),.5); // diagonal of the first painted quad
 function corner(y:number,z:number){
  for(let i=0;i<position.count;i++){
   if(Math.abs(position.getX(i)-.405)<1e-6&&Math.abs(position.getY(i)-y)<1e-6&&
      Math.abs(position.getZ(i)-z)<1e-6)return at(i)
  }
  assert.fail('Missing corner of the upstage post')
 }
 const edge=(y:number)=>corner(y,-.837).lerp(corner(y,-.761),.5);
 return edge(0).lerp(edge(2.765),1.42/2.765)
}

for(const quality of ['high','low'] as const)test(quality+' rack targets lie on the first visible face, in either time direction',()=>{
 const mats=createProtectionMaterials(quality),store=buildStore(mats,quality);
 const {x,z}=rackStand,eye=new Vector3(x,eyeY('backstage',x,z),z);
 const ray=new Raycaster();
 try{
  for(const depot of [false,true]){
   const name=depot?'store_rack_timber':'store_flats_canvas_front';
   const mesh=store.group.getObjectByName(name);
   assert.ok(mesh instanceof Mesh);
   const check=(fall:number,ruin=false)=>{
    store.apply(!depot,fall,ruin);
    store.group.updateMatrixWorld(true);
    const f=ruin?1:fall,goal=rackPoint(depot,f);
    const target=new Vector3(goal.x,goal.y,goal.z);
    const expected=fromVertices(mesh,depot);
    const desc=quality+' depot='+depot+' fall='+fall+' ruin='+ruin;
    assert.ok(target.distanceTo(expected)<2e-7,desc);
    assert.ok(Math.hypot(target.x-x,target.z-z)<rackRadius,desc);
    const visible:Mesh[]=[];
    store.group.traverseVisible(o=>{if(o instanceof Mesh)visible.push(o)});
    ray.set(eye,target.clone().sub(eye).normalize());
    const hit=ray.intersectObjects(visible,false)[0];
    assert.ok(hit&&hit.object.name===name,desc);
    assert.ok(hit.point.distanceTo(target)<2e-7,desc);
    return goal
   };
   const start=check(0),recoil=check(.83);
   for(const f of [.0802234,.4242117,.829999,.830001,.8428537,.8719093,.89,.9430708])check(f);
   const stop=check(1);
   assert.deepEqual(check(.2,true),stop);
   assert.deepEqual(check(.83),recoil);
   assert.deepEqual(check(0),start)
  }
 }finally{
  for(const g of store.geometries)g.dispose();
  disposeProtectionMaterials(mats)
 }
})
