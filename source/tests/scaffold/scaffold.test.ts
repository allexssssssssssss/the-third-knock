import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createScaffold} from '../../src/scaffold';
import {createStreet} from '../../src/street';

const still={hall:0,stage:0,roof:0};
const view=(build:number)=>({time:0,build,attack:0,age:0,day:1,lamps:0,
 heat:still,smoke:still,fall:still,soot:still,foyer:{heat:0,fall:0,soot:0}});
const V=T.Vector3;
for(const q of ['high','low'] as const){
 test('Scaffold '+q+' — absolute assembly, budget including sun pass and release',()=>{
  const parent=new T.Group(),model=createScaffold(parent,q),mesh=parent.children[0] as T.Mesh<T.BufferGeometry,T.Material>;
  assert.equal(parent.children.length,1);assert.equal(mesh.visible,false);
  const g=mesh.geometry,ix=g.index!,pos=g.attributes.position;
  assert.ok(mesh.castShadow&&mesh.receiveShadow);
  for(const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite));
  const when=(value:number)=>{
   model.update(true,value);const count=g.drawRange.count;
   assert.equal(mesh.visible,count>0);
   return count
  };
  let maximum=0;
  const samples=new Map<number,number[]>();
  for(let n=0;n<=400;n++){
   const count=when(n/400);
   maximum=Math.max(maximum,count*2/3);
   if(n%20===0){
    const sample=Array.from(ix.array.slice(0,count));
    assert.ok(sample.every(i=>i<pos.count));
    samples.set(n,sample)
   }
  }
  assert.ok(maximum>0&&maximum<=(q==='high'?22000:11000));
  for(let n=400;n>=0;n-=20){
   const count=when(n/400);
   assert.deepEqual(Array.from(ix.array.slice(0,count)),samples.get(n))
  }
  assert.ok(when(.5902)>0);
  const version=ix.version;
  when(.5903);assert.equal(version,ix.version);
  model.update(false,.59);assert.equal(g.drawRange.count,0);
  for(const t of [-1,.1999,.905,1,Infinity,NaN])assert.equal(when(t),0);
  assert.ok(when(.59)>0);
  let releases=0;
  g.addEventListener('dispose',()=>releases++);mesh.material.addEventListener('dispose',()=>releases++);
  model.dispose();model.dispose();model.update(true,.59);
  assert.equal(releases,2);assert.equal(parent.children.length,0)
 });
 test('Scaffold '+q+' — opposing rays on actual street courses and clear roof sequence',()=>{
  const street=createStreet(q),access=createScaffold(street.root,q);
  const mesh=street.root.getObjectByName('site_access')!;
  const cast=(name:string,eye:T.Vector3,way:T.Vector3,far:number)=>{
   const object=street.root.getObjectByName(name)!;
   assert.ok(object.visible,name);
   const hit=new T.Raycaster(eye,way,0,far).intersectObject(object,false)[0];
   assert.ok(hit,name+' '+eye.toArray());return hit.point
  };
  const set=(p:number)=>{street.apply(view(p));access.update(true,p);street.root.updateMatrixWorld(true)};
  const bearing=(x:number,y:number,z:number,name:string)=>{
   const a=cast(name,new V(x,y+.12,z),new V(0,-1,0),.21);
   const b=cast(mesh.name,new V(x,y-.12,z),new V(0,1,0),.21);
   assert.ok(Math.abs(a.y-b.y)<.00001);
   assert.ok(Math.abs(a.y-y)<.00001)
  };
  try{
   set(.59);
   for(const z of [-23.63,-20.39,-17.15,-13.91,-10.67])for(const x of [-15.06,-16.32])
    bearing(x,.104,z,'curb_and_forecourt');
   for(const x of [-4.6,-1.36])for(const z of [-5.68,-3.2])bearing(x,6.42,z,'vestibule_stairs');
   for(const x of [-10.4,-5.2,0,5.2]){
    bearing(x,18.0285,-6.838,'attic');
    const head=cast('attic',new V(x,19.5,-6.838),new V(0,1,0),.26);
    const stop=cast(mesh.name,new V(x,19.85,-6.838),new V(0,-1,0),.26);
    assert.ok(Math.abs(head.y-stop.y)<.00001);
    const foot=cast('hall_shell',new V(x,15.683,-6.35),new V(0,0,-1),.35);
    const shoe=cast(mesh.name,new V(x,15.683,-6.8),new V(0,0,1),.35);
    assert.ok(Math.abs(foot.z-shoe.z)<.00001)
   }
   for(const z of [-23.63,-13.91])for(const level of [1,3,4,6]){
    const y=.104+level*3.11-.243;
    const wall=cast('hall_shell',new V(-14.86,y,z),new V(1,0,0),.36);
    const pad=cast(mesh.name,new V(-14.35,y,z),new V(-1,0,0),.36);
    assert.ok(pad.x>=wall.x&&pad.x-wall.x<.006)
   }
   const g=(mesh as T.Mesh).geometry,ix=g.index!,p=g.attributes.position;
   const includes=(region:(x:number,y:number,z:number)=>boolean)=>{
    for(let i=0;i<g.drawRange.count;i++){
     const n=ix.getX(i);if(region(p.getX(n),p.getY(n),p.getZ(n)))return true
    }
    return false
   };
   const tower=(x:number,y:number,z:number)=>x>-12&&z>-6&&y<14;
   const platform=(x:number)=>x>-12;
   assert.ok(includes(tower));
   set(.6471);assert.ok(!includes(tower)&&includes(platform));
   set(.7621);assert.ok(!includes(platform)&&mesh.visible);
   assert.ok(street.root.getObjectByName('five_attic_lights')!.visible);
   set(1);assert.equal(mesh.visible,false)
  }finally{access.dispose();street.dispose()}
 })
}
