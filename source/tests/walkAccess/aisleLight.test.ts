import * as T from 'three';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createTheatre} from '../../src/theatre';
import {EMPTY_VIEW,SITE} from '../../src/contracts';
import {Passages} from '../../src/finish/passages';
import {Parterre} from '../../src/finish/parterre';
import {footShadows,pitPane,spill} from '../../src/finish/aisleLight';
import {coordinates,portals,threshold,type Portal} from '../../src/finish/survey';
import {canStand,eyeY} from '../../src/director/walkFloor';

const near=(a:number,b:number,eps=.00001)=>assert.ok(Math.abs(a-b)<eps,'measured '+a+' vs '+b);
const pit=portals.filter(p=>p.key==='pit');
const compile=(m:T.Material,base:T.ShaderLibShader)=>{
 const source={uniforms:{...base.uniforms},vertexShader:base.vertexShader,fragmentShader:base.fragmentShader} as Parameters<T.Material['onBeforeCompile']>[0];
 m.onBeforeCompile(source,{} as T.WebGLRenderer);return source
};

for(const q of ['high','low'] as const){
 test(q+' / both aisle lamps, floor, solid sill and stairs meet at their surveyed elevations',()=>{
  const theatre=createTheatre(q),doors=new Passages(theatre.root,q);
  try{
   theatre.apply(EMPTY_VIEW);doors.apply(EMPTY_VIEW);
   doors.root.updateMatrixWorld(true);theatre.root.updateMatrixWorld(true);
   const trim=doors.root.getObjectByName('open_door_leaves') as T.Mesh;
   const light=doors.root.getObjectByName('threshold_light') as T.Mesh;
   const floor=theatre.root.getObjectByName('auditorium_parterre_floor') as T.Mesh;
   const glass=doors.root.getObjectByName('passage_lamps') as T.InstancedMesh;
   const stairs=doors.root.getObjectByName('staircase_landings') as T.InstancedMesh;
   assert.equal(doors.root.children.length,5);
   const pos=trim.geometry.getAttribute('position'),tag=trim.geometry.getAttribute('gripStation');
   let marked=0;
   for(let i=0;i<pos.count;i++){
    if(tag.getX(i)!==-1.25)continue;
    const p=pit.find(k=>k.x*pos.getX(i)>0)!;
    const {u,v}=coordinates(p,pos.getX(i),pos.getZ(i));
    near(Math.abs(u),.8);near(Math.abs(v+.16),.45);near(Math.abs(pos.getY(i)-p.floor-.004),.0275);
    marked++
   }
   assert.equal(marked,48);
   const grid=light.geometry.getAttribute('position');
   assert.equal(grid.count,4*49);assert.equal(light.geometry.index!.count,4*6*6*6);
   // Other stair washes retain the same locations. The rising and descending
   // flights, their baked surfaces and their occluders are separate meshes.
   for(const [k,p] of portals.filter(p=>p.key!=='rear').entries()){
    for(let i=0;i<=6;i++)for(let j=0;j<=6;j++){
     const n=49*k+7*i+j,a=i/6,b=j/3-1;
     const {u,v}=coordinates(p,grid.getX(n),grid.getZ(n));
     if(p.key==='pit'){
      near(grid.getY(n),p.floor+spill.lift);near(u,b*spill.width);
      near(v,spill.lip+(spill.end-spill.lip)*a)
     }else{
      near(grid.getY(n),p.floor+.014-.075*a);
      near(u,b*.5*p.w*(1+.7*a));near(v,-.4-1.48*a)
     }
    }
   }
   for(const p of pit){
    const point=(u:number,v:number)=>{
     const {x,z}=threshold(p,u,v);
     return new T.Vector3(x,p.floor+1,z)
    };
    for(const side of [-1,1]){
     const lamp=pitPane(p,side),m=new T.Matrix4(),w=point(lamp.x,lamp.y);
     w.y=p.floor+1.784;
     let best=Infinity;
     for(let i=0;i<glass.count;i++){
      glass.getMatrixAt(i,m);
      best=Math.min(best,w.distanceTo(new T.Vector3().setFromMatrixPosition(m)))
     }
     near(best,0)
    }
    for(const u of [-.20,0,.20])for(const v of [-.945,-.85,-.73,-.63,-.59,-.29,.125,.30,.79,.963,1.123]){
     const w=point(u,v),ray=new T.Raycaster(w,new T.Vector3(0,-1,0),0,1.5);
     // The two samples beside the legs are inside the physical
     // body clearance. They receive light but remain unavailable.
     assert.equal(canStand('house',w.x,w.z),v>=-.73);
     assert.ok(eyeY('house',w.x,w.z)>p.floor+1.55);
     const wood=ray.intersectObject(floor,false)[0];
     near(wood.point.y,SITE.floor);
     near(wood.uv!.x,.5+w.x/18.6);near(wood.uv!.y,.5-(w.z-10.6)/21.8);
     const wash=ray.intersectObject(light,false)[0];
     const top=ray.intersectObjects([stairs,trim,floor],false)[0];
     if(v>=1){assert.equal(top.object,stairs);assert.equal(wash,undefined)}
     else{
      near(wash.point.y,p.floor+spill.lift);
      if(v>=-.61&&v<=.29){assert.equal(top.object,trim);near(top.point.y,p.floor+.0315)}
      else{assert.equal(top.object,floor);assert.ok(wash.distance<top.distance)}
     }
    }
   }
  }finally{doors.dispose();theatre.dispose()}
 });

 test(q+' / projected feet start and end on actual terminal meshes, mirrored for the other wing',()=>{
  const t=createTheatre(q),benches=new Parterre(t.root,q);
  try{
   benches.apply(EMPTY_VIEW);benches.root.updateMatrixWorld(true);
   const beams=(p:Portal)=>{
    const actual:{bottom:T.Vector3,top:T.Vector3}[]=[];
    const m=new T.Matrix4();
    for(const name of ['numbered_stalls','continuous_benches']){
     const leg=p.x<0?'joinery':'terminal';
     const mesh=benches.root.getObjectByName(name+'_'+leg) as T.InstancedMesh;
     const pos=mesh.geometry.getAttribute('position');
     // Every standard is swept between two rectangular sections. Read
     // the centre line back from the cap vertices; no station constants.
     const bottom=new Map<string,{a:T.Vector3,b:T.Vector3}>();
     for(let i=0;i<pos.count-7;i++){
      if(Math.abs(pos.getY(i))>1e-5)continue;
      let ok=true;
      const a=new T.Vector3(),b=new T.Vector3();
      for(let k=0;k<4;k++){
       if(Math.abs(pos.getY(i+k))>.00001||pos.getY(i+k+4)<.35)ok=false;
       a.add(new T.Vector3().fromBufferAttribute(pos,i+k));
       b.add(new T.Vector3().fromBufferAttribute(pos,i+k+4))
      }
      if(!ok)continue;
      a.multiplyScalar(.25);b.multiplyScalar(.25);
      if(Math.abs(a.x-.5*Math.sign(p.x))>.0001)continue;
      bottom.set(a.toArray().map(v=>v.toFixed(3)).join(','),{a,b})
     }
     assert.equal(bottom.size,2);
     for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,m);
      const origin=new T.Vector3().setFromMatrixPosition(m);
      if(Math.abs(origin.y-SITE.floor)>.00001||origin.x*p.x<=0)continue;
      for(const {a,b} of bottom.values()){
       const lower=a.clone().applyMatrix4(m);
       const {v}=coordinates(p,lower.x,lower.z);
       if(v< -1.2)continue;
       actual.push({bottom:lower,top:b.clone().applyMatrix4(m)})
      }
     }
    }
    return actual
   };
   for(const p of pit){
    const physical=beams(p);
    assert.equal(physical.length,14);
    for(const sign of [-1,1]){
     const shadows=footShadows(p,sign),lamp=pitPane(p,sign);
     assert.equal(shadows.length,physical.length);
     for(const {bottom,top} of physical){
      const base=coordinates(p,bottom.x,bottom.z);
      const head=coordinates(p,top.x,top.z);
      const ray=shadows.find(s=>Math.hypot(s.x-base.u,s.y-base.v)<.00001);
      assert.ok(ray);
      const h=(top.y-p.floor)/1.784;
      near(ray.z*(1-h)+lamp.x*h,head.u);
      near(ray.w*(1-h)+lamp.y*h,head.v);
     }
    }
   }
  }finally{benches.dispose();t.dispose()}
 });

 test(q+' / the board and the reflected field share one reversible intensity; no new GPU map',()=>{
  const house=new T.Group(),m=new T.MeshStandardMaterial(),timber=m.map=new T.Texture();
  const floor=new T.Mesh(new T.BoxGeometry(),m);
  floor.name='auditorium_parterre_floor';house.add(floor);
  const doors=new Passages(house,q);
  let disposed=0;timber.addEventListener('dispose',()=>disposed++);
  try{
   const trim=doors.root.getObjectByName('open_door_leaves') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
   const wash=doors.root.getObjectByName('threshold_light') as T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>;
   const solid=compile(trim.material,T.ShaderLib.standard),plane=compile(wash.material,T.ShaderLib.basic);
   const level=plane.uniforms.aisleGain;
   assert.equal(level,solid.uniforms.aisleGain);
   assert.equal(plane.uniforms.pitBoards.value,timber);
   assert.equal(plane.uniforms.seatRays.value.length,28);
   assert.match(plane.fragmentShader,/onBoards/);assert.match(solid.fragmentShader,/treadBoard/);
   assert.match(solid.fragmentShader,/nearSocket/);
   assert.equal(wash.material.depthWrite,false);
   assert.equal(wash.material.blending,T.AdditiveBlending);
   doors.apply(EMPTY_VIEW);assert.equal(level.value,1);
   const stamps=trim.geometry.getAttribute('gripStation').array.slice();
   const intensity=(hall:number,coat:number)=>{
    doors.apply({...EMPTY_VIEW,era:'night',fall:{...EMPTY_VIEW.fall,hall},soot:{...EMPTY_VIEW.soot,hall:coat}});
    return level.value as number
   };
   let prior=1;
   for(let j=0;j<=90;j++){
    const gain=intensity(j/90,j/90);
    assert.ok(gain>=0&&gain<=prior);prior=gain;
    if(j/90>=.18)assert.equal(gain,0)
   }
   const middle=intensity(.085,.36);
   doors.apply({...EMPTY_VIEW,era:'ruin'});assert.equal(level.value,0);
   doors.apply({...EMPTY_VIEW,era:'timber'});assert.equal(level.value,0);assert.equal(doors.root.visible,false);
   assert.equal(intensity(.085,.36),middle);
   doors.apply(EMPTY_VIEW);assert.equal(level.value,1);
   assert.deepEqual(trim.geometry.getAttribute('gripStation').array,stamps)
  }finally{
   doors.dispose();assert.equal(disposed,0);timber.dispose();m.dispose();floor.geometry.dispose()
  }
 });
}
