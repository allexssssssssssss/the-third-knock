import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createTheatre} from '../../src/theatre';
import {historyView} from '../../src/director/score';
import {createYardLift} from '../../src/yardLift';
import {cord,eyeY,fallX,headX,headY,pitch,plane,winchX,winchY} from '../../src/yardLift/rig';

const V=T.Vector3;
type Mesh=T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
const mesh=(o:T.Object3D,n:string)=>o.getObjectByName(n) as Mesh;
function clearance(a:T.Box3,b:T.Box3){
  const d=(k:'x'|'y'|'z')=>Math.max(0,a.min[k]-b.max[k],b.min[k]-a.max[k]);
  return Math.hypot(d('x'),d('y'),d('z'));
}
function seating(first:Mesh,second:Mesh,point:T.Vector3,d:T.Vector3){
  const hit=(obj:Mesh,s:number)=>{
    const ray=new T.Raycaster(point.clone().addScaledVector(d,-s*.001),d.clone().multiplyScalar(s),0,.002);
    const nearest=ray.intersectObject(obj,false)[0];
    assert(nearest,obj.name+' misses its bearing');
    return nearest.point;
  };
  return hit(first,-1).distanceTo(hit(second,1));
}
for(const q of ['high','low'] as const){
  test(q+' | standing mast bears on the stage-side tower, the fall stays on the wheel',t=>{
    const theatre=createTheatre(q),lift=createYardLift(q),root=lift.root;
    try {
      theatre.apply(historyView(31));
      theatre.root.add(root);
      lift.apply(31);theatre.root.updateMatrixWorld(true);
      const tower=mesh(theatre.root,'era_timber_scaffolding');
      const floor=mesh(theatre.root,'auditorium_parterre_floor');
      assert(tower.visible&&floor.visible);
      const mast=mesh(root,'yard_mast'),drum=mesh(root,'yard_windlass');
      const load=mesh(root,'yard_load'),line=mesh(root,'yard_fall');
      const gaps=[];
      for(const z of [-.135,.135])for(const x of [-3.705,-3.295])
        gaps.push(seating(mast,floor,new V(x,-1,plane+z),new V(0,-1,0)));
      for(const [x,y,z] of [[-3.5,3.20,12.05],[-3.5,2.96,12.11],[-5.2,3.01,12.11]])
        gaps.push(seating(mast,tower,new V(x,y,z),new V(0,0,1)));
      const seatGap=Math.max(...gaps);
      assert(seatGap<2e-6);
      const hub=new V(headX,headY,plane);
      let wheelGap=0;
      const departure=Math.atan2(headX-winchX,winchY-headY);
      for(let k=0;k<37;k++){
        const a=departure*(k+.5)/37;
        const hits=new T.Raycaster(hub,new V(Math.cos(a),Math.sin(a),0),pitch-cord-.01,pitch-cord+.01)
          .intersectObject(mast,false);
        assert(hits.length>=2,'Inner rope and groove must both be present');
        wheelGap=Math.max(wheelGap,hits.at(-1)!.distance-hits[0].distance);
      }
      assert(wheelGap<1e-6);
      // The seven actual tower blocks, not one large encompassing box.
      const p=tower.geometry.getAttribute('position'),points=new V(),boxes:T.Box3[]=[];
      const index=tower.geometry.index;
      for(let k=0;k<7;k++){
        const b=new T.Box3();
        for(let i=36*k;i<36*k+36;i++)
          b.expandByPoint(points.fromBufferAttribute(p,index?index.getX(i):i).applyMatrix4(tower.matrixWorld));
        boxes.push(b);
      }
      const normal=new V(Math.cos(departure),Math.sin(departure),0);
      const boards=load.geometry.getAttribute('position'),v=new V();
      const angle=drum.rotation.z,y=load.position.y,span=new T.Box3();
      let last=-Infinity,loadMargin=Infinity,crankMargin=Infinity,ropeMargin=Infinity;
      for(let i=0;i<=150;i++){
        lift.apply(29.82+i*.02);root.updateMatrixWorld(true);
        assert(root.visible);
        const h=load.position.y;
        assert(h>=last&&line.scale.y>0);
        assert(Math.abs(line.position.y-(h+eyeY))<1e-8);
        assert(Math.abs(line.position.y+line.scale.y-headY)<1e-8);
        assert(Math.abs(line.position.x-(headX+pitch))<1e-8&&line.position.x===fallX);
        assert(Math.abs((drum.rotation.z-angle)*pitch-(h-y))<1e-8);
        last=h;
        span.makeEmpty();
        for(let k=0;k<boards.count;k++){
          v.fromBufferAttribute(boards,k).applyMatrix4(load.matrixWorld);span.expandByPoint(v);
          ropeMargin=Math.min(ropeMargin,pitch-cord-v.sub(hub).dot(normal));
        }
        for(const b of boxes)loadMargin=Math.min(loadMargin,clearance(span,b));
        span.setFromObject(drum,true);
        for(const b of boxes)crankMargin=Math.min(crankMargin,clearance(span,b));
      }
      assert(last-y>1&&Math.abs(last-boxes[5].max.y)<.001);
      assert(loadMargin>.05&&crankMargin>.025&&ropeMargin>.03);
      t.diagnostic(JSON.stringify({q,seatGap,wheelGap,loadMargin,crankMargin,ropeMargin}));
    }finally{lift.dispose();theatre.dispose()}
  });

  test(q+' | single local finish, absolute seeks, no folded triangles or leaked resources',t=>{
    const lift=createYardLift(q),root=lift.root,scene=new T.Scene();scene.add(root);
    const parts=root.children as Mesh[],material=parts[0].material,geometries=parts.map(p=>p.geometry);
    assert(!root.visible&&parts.length<=4&&parts.every(p=>p.material===material&&!p.castShadow));
    const triangleCount=geometries.reduce((n,g)=>n+g.index!.count/3,0);
    const bytes=geometries.reduce((s,g)=>s+g.index!.array.byteLength+
      Object.values(g.attributes).reduce((n,a)=>n+a.array.byteLength,0),0);
    assert(triangleCount<=(q==='high'?3200:1800));
    const a=new V(),b=new V(),c=new V(),normal=new V();
    for(const g of geometries){
      const p=g.getAttribute('position'),n=g.getAttribute('normal'),idx=g.index!;
      for(const attr of Object.values(g.attributes))assert(attr.array.every(Number.isFinite));
      for(let i=0;i<idx.count;i+=3){
        a.fromBufferAttribute(p,idx.getX(i));
        b.fromBufferAttribute(p,idx.getX(i+1));
        c.fromBufferAttribute(p,idx.getX(i+2));
        normal.fromBufferAttribute(n,idx.getX(i));
        assert(b.sub(a).cross(c.sub(a)).normalize().dot(normal)>.99);
      }
    }
    const take=(time:number)=>{
      lift.apply(time);root.updateMatrixWorld(true);
      return parts.map((m,i)=>{assert.equal(m.geometry,geometries[i]);return m.matrixWorld.toArray()});
    };
    const before=take(30.31),middle=take(31.41),end=take(32.41);
    assert.notDeepEqual(middle,end);
    for(const t of [-1,29.81,35,121,NaN]){take(t);assert(!root.visible)}
    assert.deepEqual(take(32.41),end);assert.deepEqual(take(31.41),middle);assert.deepEqual(take(30.31),before);
    let freed=0;
    for(const r of [...geometries,material,material.map!])r.addEventListener('dispose',()=>freed++);
    lift.dispose();lift.dispose();lift.apply(31);
    assert(!root.visible&&!root.parent&&root.children.length===0);
    assert.equal(freed,geometries.length+2);
    t.diagnostic(JSON.stringify({q,triangleCount,bytes}));
  });
}
