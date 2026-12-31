import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {EMPTY_VIEW, FPS, LAST_TICK, type View} from '../../src/contracts';
import {canStand,eyeY} from '../../src/director/walkFloor';
import {createDoorCraft} from '../../src/doorcraft';
import {Passages} from '../../src/finish/passages';
import {coordinates,portals,sconceInset,threshold,type Portal} from '../../src/finish/survey';

const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<.00001,`expected ${b}, measured ${a}`);
function scene(q:'high'|'low'){
 const s=new Passages(new T.Group(),q);
 s.apply(EMPTY_VIEW);s.root.updateMatrixWorld(true);
 const walls=s.root.getObjectByName('staircase_landings') as T.InstancedMesh<T.BoxGeometry,T.MeshBasicMaterial>;
 const lamps=s.root.getObjectByName('passage_lamps') as T.InstancedMesh;
 const profile=walls.geometry.getAttribute('stairData');
 const origin=walls.geometry.getAttribute('stairOrigin');
 return {s,walls,lamps,profile,origin}
}

function eye(p:Portal,u:number,v:number){
 const {x,z}=threshold(p,u,v);
 assert.ok(canStand('house',x,z),p.id+' '+[u,v]);
 return new T.Vector3(x,eyeY('house',x,z),z)
}

for(const q of ['high','low'] as const){
 test(q+' | five real portal meshes, all seven treads, upper/lower landing and gallery sightlines',()=>{
  const {s,walls,lamps,profile}=scene(q);
  try{
   assert.equal(portals.length,5);
   const ray=new T.Raycaster();
   const cast=(at:T.Vector3,dir:T.Vector3)=>{
    ray.set(at,dir);
    const hit=ray.intersectObject(walls,false)[0];
    assert.ok(hit&&hit.instanceId!==undefined);
    return {type:profile.getW(hit.instanceId),point:hit.point,d:hit.distance}
   };
   for(const [i,p] of portals.entries()){
    const forward=new T.Vector3(Math.sin(p.yaw),0,Math.cos(p.yaw));
    const down=new T.Vector3(0,-1,0);
    for(const u of [-.2,0,.2]){
     for(let j=0;j<7;j++){
      const at=eye(p,u,1.155+.323*j),h=p.floor+p.rise*(j+1)/7;
      close(at.y,h+1.62);
      const hit=cast(at,down);
      assert.equal(hit.type,5,p.id+' runner '+j);close(hit.point.y,h+.010)
     }
     // No flat ledge over the first two descending treads. Measure
     // both sides of their junction just inside the true outer edges.
     if(p.key==='rear'){
      const lip=cast(eye(p,u,.979),down);
      assert.equal(lip.type,7);close(lip.point.y,p.floor-.005);
      for(const v of [.981,1.286,1.335,1.509,1.608]){
       const pt=eye(p,u,v),step=cast(pt,down);
       assert.equal(step.type,5);close(step.point.y,pt.y-1.62+.010)
      }
     }
     const at=eye(p,u,3.589);
     close(at.y,p.floor+p.rise+1.62);
     const stone=cast(at,down);
     assert.equal(stone.type,7);close(stone.point.y,p.floor+p.rise-.0015);
     const end=cast(at,forward);
     assert.equal(end.type,6,p.id+' visible through the leaves');
     close(end.d,4.36-3.589)
    }
    const beyond=threshold(p,0,3.61);
    assert.ok(!canStand('house',beyond.x,beyond.z));
    for(const side of [-1,1]){
     // Actual, slanted timber must mask the edges of the projected opening.
     const at=eye(p,side*.34,3.58),leaf=cast(at,forward);
     assert.ok([2,3,9].includes(leaf.type)&&leaf.d>.29&&leaf.d<.78,p.id+' leaf '+side+' '+JSON.stringify(leaf));
     // The terminal reveals must continue all the way down to the lower landing.
     const {x,z}=threshold(p,0,3.79);
     const skirt=cast(new T.Vector3(x,p.floor+p.rise+.095,z),new T.Vector3(side*forward.z,0,-side*forward.x));
     assert.equal(skirt.type,1);close(skirt.d,p.w/2-.003);
     const m=new T.Matrix4();
     lamps.getMatrixAt(4*i+(side<0?1:2),m);
     const lamp=new T.Vector3().setFromMatrixPosition(m),local=coordinates(p,lamp.x,lamp.z);
     close(local.u,side*(p.w/2+.33));close(lamp.y,p.floor+1.784);close(local.v,-.33+sconceInset(p,side))
    }
   }
  }finally{s.dispose()}
 });

 test(q+' | entire walking strip, handrail returns and lamps remain clear of the finish',()=>{
  const {s,walls,profile,origin}=scene(q),craft=createDoorCraft(q);
  try{
   assert.equal(s.root.children.length,5);
   assert.equal(origin.count,walls.count);assert.equal(profile.count,walls.count);
   const n=(walls.count-204)*12;
   assert.ok(n>0&&n<=(q==='high'?3000:2000));
   let near=Infinity,first=Infinity,back=0,leaves=0;
   const trim=portals.map(()=>Infinity),cages=portals.map(()=>-Infinity);
   // Measure the old, separately modelled bronze cages, not the glowing
   // glass cores. The housings have different sizes at the two qualities.
   craft.root.traverse(o=>{
    if(!(o instanceof T.Mesh))return;
    const pos=o.geometry.getAttribute('position');
    for(const [j,p] of portals.entries()){
     const centre=p.w*.355*(p.x>0?1:-1);
     for(let k=0;k<pos.count;k++){
      if(Math.abs(pos.getY(k)-p.floor-p.rise-1.77)>.35)continue;
      const {u,v}=coordinates(p,pos.getX(k),pos.getZ(k));
      if(Math.abs(u-centre)<.32&&Math.abs(v-3.81)<.28)cages[j]=Math.max(cages[j]!,v)
     }
    }
   });
   for(let i=0;i<walls.count;i++){
    const p=portals.find(k=>Math.abs(origin.getX(i)-k.x)+Math.abs(origin.getZ(i)-k.z)<.00001)!;
    assert.ok(p);close(origin.getY(i),p.floor);close(origin.getW(i),p.yaw);
    close(profile.getX(i),p.w/2);close(profile.getY(i),p.rise);close(profile.getZ(i),p.x>0?1:-1);
    const type=profile.getW(i);
    if(![1,2,3,6,9].includes(type))continue;
    // Project every vertex of every added box into its door frame.
    // The AABB is conservative for the swung leaves. The walking strip
    // widens here to its largest width, even on the narrower first step.
    const m=new T.Matrix4(),box=new T.Box3();
    walls.getMatrixAt(i,m);
    const pos=walls.geometry.getAttribute('position');
    for(let j=0;j<pos.count;j++){
     const pt=new T.Vector3().fromBufferAttribute(pos,j).applyMatrix4(m);
     const {u,v}=coordinates(p,pt.x,pt.z);
     box.expandByPoint(new T.Vector3(u,pt.y-p.floor,v))
    }
    const {min,max}=box;
    if(min.z>3.72&&max.y-p.rise>1.42&&min.y-p.rise<2.1){
     const j=portals.indexOf(p);
     trim[j]=Math.min(trim[j]!,min.z)
    }
    if(type===9){leaves++;first=Math.min(first,min.z);back=Math.max(back,max.z)}
    if(min.y>Math.max(0,p.rise)+1.86||max.y<Math.min(0,p.rise)+.08)continue;
    const d=Math.hypot(Math.max(0,Math.max(min.x,-max.x)-(p.w/2-.36)),Math.max(0,min.z-3.59));
    near=Math.min(near,d);
    assert.ok(d>.245,p.id+' '+i+' '+d)
   }
   assert.equal(leaves,10);assert.ok(first>3.88&&back<4.36);
   const cageGap=Math.min(...trim.map((v,j)=>v-cages[j]!));
   assert.ok(trim.every(Number.isFinite)&&cages.every(Number.isFinite));
   assert.ok(cageGap>.006);
   if(process.env.STAIR_REPORT)console.log({q,boxes:walls.count,extraTris:n,near,first,back,cageGap})
  }finally{s.dispose();craft.dispose()}
 });

 test(q+' | deterministic finish, same geometry at dawn, after a seek and in rehearsal, one owned texture',()=>{
  const {s,walls}=scene(q);
  const mat=walls.material,shader={uniforms:{},vertexShader:T.ShaderLib.basic.vertexShader,fragmentShader:T.ShaderLib.basic.fragmentShader} as Parameters<T.Material['onBeforeCompile']>[0];
  mat.onBeforeCompile(shader,{} as T.WebGLRenderer);
  const state=shader.uniforms.stairState!.value as T.Vector4,grain=shader.uniforms.stairGrain!.value as T.DataTexture;
  let released=0;
  grain.addEventListener('dispose',()=>released++);
  try{
   const dusk:View={...EMPTY_VIEW,era:'night',fall:{...EMPTY_VIEW.fall,hall:1,roof:1},soot:{...EMPTY_VIEW.soot,hall:.83},device:{fit:.5,closure:.5,jammed:false}};
   const points=walls.instanceMatrix.array.slice();
   assert.equal(grain.image.width,q==='high'?128:64);assert.ok(grain.generateMipmaps);
   assert.deepEqual(state.toArray(),[0,0,1,1]);
   s.apply(EMPTY_VIEW,true);assert.deepEqual(state.toArray(),[0,0,.55,.43]);
   for(let j=0;j<2;j++){
    s.apply(dusk);assert.deepEqual(state.toArray(),[.83,0,0,1]);
    s.apply({...dusk,time:LAST_TICK/FPS});assert.deepEqual(state.toArray(),[.83,1,0,1]);
    s.apply({...EMPTY_VIEW,era:'timber'});assert.ok(!s.root.visible);
    s.apply(EMPTY_VIEW);assert.ok(s.root.visible);assert.deepEqual(state.toArray(),[0,0,1,1]);
    assert.deepEqual(walls.instanceMatrix.array,points)
   }
  }finally{s.dispose()}
  assert.equal(released,1);mat.dispose();assert.equal(released,1)
 })
}
