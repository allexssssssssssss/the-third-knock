import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {canClimb,stairBounds,stairEntries,stairEye,createStaircase} from '../../src/staircase/index';
const near=(u:number,v:number,eps=1e-7)=>assert.ok(Math.abs(u-v)<eps,u+' vs '+v);
const [a,b]=stairEntries;
const path=[[a.x,a.z],[-1.68,-3.86],[-1.35,-4.15],[1.35,-4.15],[1.68,-3.86],[b.x,b.z]];
test('entries, reverse walk and slope continuity',()=>{
  assert.equal(a.id,'lower');assert.equal(b.id,'upper');
  for(const p of [a,b]){
    assert.ok(canClimb(p.x,p.z)&&canClimb(p.x+Math.sin(p.yaw),p.z-Math.cos(p.yaw)));
    near(stairEye(p.x,p.z),p===a?1.61:8.01);
  }
  for(const sign of [-1,1]){
    const points=sign===1?path:path.slice().reverse();
    let last=stairEye(points[0][0],points[0][1]);
    for(let i=1;i<points.length;i++){
      const [x,z]=points[i-1],[u,v]=points[i],n=Math.ceil(Math.hypot(u-x,v-z)/.008);
      for(let j=1;j<=n;j++){
        const X=x+(u-x)*j/n,Z=z+(v-z)*j/n;
        assert.ok(canClimb(X,Z));
        const h=stairEye(X,Z);
        assert.ok((h-last)*sign>=-1e-10&&Math.abs(h-last)<.0047);last=h;
      }
    }
    near(last,sign===1?8.01:1.61);
  }
  for(const x of [-1.62,1.62])for(const z of [-2.85,2.85])
    near(stairEye(x,z-.001),stairEye(x,z+.001),.000004);
  for(const v of [NaN,Infinity,-Infinity,1e9,-1e9]){
    assert.ok(!canClimb(v,-4)&&!canClimb(1,v));
    assert.ok(Number.isFinite(stairEye(v,v)));
  }
});
test('dense grid connectivity, no lateral shortcuts or jumps at 45 mm',t=>{
  const [x0,z0,x1,z1]=stairBounds;
  const n=301,m=501,cells=new Uint8Array(n*m),queue=new Int32Array(n*m);
  let open=0,peak=0;
  for(let i=0;i<n;i++)for(let j=0;j<m;j++){
    const x=(i-150)*.025,z=(j-250)*.025,valid=canClimb(x,z);
    if(!valid)continue;
    cells[j*n+i]=1;open++;
    assert.ok(x>=x0+.2&&x<=x1-.2&&z>=z0+.2&&z<=z1-.2);
    if(z> -3.52)assert.ok(Math.abs(x)>.22);
    const y=stairEye(x,z);
    assert.ok(y>=1.609999&&y<=8.010001);
    for(let k=0;k<16;k++){
      const angle=k*Math.PI/8,X=x+.045*Math.cos(angle),Z=z+.045*Math.sin(angle);
      if(!canClimb(X,Z))continue;
      if(X*x<=0)assert.ok(Z< -3.55&&z< -3.55);
      peak=Math.max(peak,Math.abs(stairEye(X,Z)-y));
    }
  }
  let end=1;
  const at=(p:typeof a)=>Math.round(250+p.z*40)*n+Math.round(150+p.x*40);
  queue[0]=at(a);cells[queue[0]]=2;
  for(let i=0;i<end;i++)for(const d of [-1,1,-n,n]){
    const id=queue[i]+d;if(cells[id]!==1)continue;
    cells[id]=2;queue[end++]=id;
  }
  assert.equal(cells[at(b)],2);assert.equal(open,end);assert.ok(peak<.026);
  t.diagnostic(JSON.stringify({open,peak}));
});
for(const quality of ['high','low'] as const)test(quality+' / solids, clearance, budgets, repeat disposal',t=>{
  const model=createStaircase(quality),root=model.root;
  const meshes=root.children.filter((o):o is T.Mesh=>o instanceof T.Mesh);
  const geometry=new Set(meshes.map(m=>m.geometry));
  const materials=new Set(meshes.map(m=>m.material as T.Material));
  let count=0,released=0,expected=geometry.size+materials.size;
  const tick=()=>released++;
  for(const g of geometry)g.addEventListener('dispose',tick);
  for(const m of materials)m.addEventListener('dispose',tick);
  for(const m of meshes){
    assert.ok(m.name&&m.geometry.getAttribute('position').array.every(Number.isFinite));
    assert.ok(m.geometry.getAttribute('normal').array.every(Number.isFinite));
    count+=m.geometry.index!.count/3*(m instanceof T.InstancedMesh?m.count:1);
    if(m instanceof T.InstancedMesh){
      expected++;m.addEventListener('dispose',tick);
      assert.ok(m.instanceMatrix.array.every(Number.isFinite));
    }
  }
  assert.ok(meshes.length<=(quality==='high'?55:40)&&count<=(quality==='high'?220000:90000));
  assert.ok(root.children.some(c=>c instanceof T.PointLight));
  const floors=meshes.filter(m=>['inlaid_landings','limestone_nosings'].includes(m.name));
  const ray=new T.Raycaster();ray.far=2.1;
  let maxError=0;
  for(let i=-25;i<=25;i+=2)for(let j=-48;j<=49;j++){
    const x=i/10,z=j/10;
    if(!canClimb(x,z))continue;
    ray.set(new T.Vector3(x,stairEye(x,z),z),new T.Vector3(0,-1,0));
    const hit=ray.intersectObjects(floors,false)[0];
    assert.ok(hit,'no tread '+[x,z]);maxError=Math.max(maxError,Math.abs(hit.distance-1.61));
  }
  assert.ok(maxError<.152,String(maxError));
  // Project triangle vertices against the occupied body envelope in sixteen radial directions.
  const v=new T.Vector3(),mat=new T.Matrix4();
  let clearance=Infinity;
  for(const m of meshes){
    const p=m.geometry.getAttribute('position');
    for(let i=0;i<(m instanceof T.InstancedMesh?m.count:1);i++){
      if(m instanceof T.InstancedMesh)m.getMatrixAt(i,mat);else mat.identity();
      for(let j=0;j<p.count;j++){
        v.fromBufferAttribute(p,j).applyMatrix4(mat);
        for(let k=0;k<16;k++){
          const x=v.x+.20*Math.cos(k*Math.PI/8),z=v.z+.20*Math.sin(k*Math.PI/8);
          if(!canClimb(x,z))continue;
          const d=v.y-stairEye(x,z);
          if(d> -1.29&&d<.28)assert.fail('body intersects '+m.name+' '+v.toArray());
          clearance=Math.min(clearance,Math.abs(d));
        }
      }
    }
  }
  t.diagnostic(JSON.stringify({count,maxError,clearance}));
  const copy=createStaircase(quality);
  const second=copy.root.children.filter((o):o is T.Mesh=>o instanceof T.Mesh);
  assert.equal(second.length,meshes.length);
  for(const [i,m] of meshes.entries()){
    const g=m.geometry,h=second[i].geometry;assert.notEqual(g,h);
    for(const key of ['position','color','normal'])assert.deepEqual(g.getAttribute(key).array,h.getAttribute(key).array);
    assert.deepEqual(g.index!.array,h.index!.array);
    for(const p of stairEntries)stairEye(p.x,p.z);
    assert.equal((g.attributes.position as T.BufferAttribute).version,0);
  }
  model.dispose();model.dispose();assert.equal(root.children.length,0);assert.equal(released,expected);
  copy.dispose();
});
