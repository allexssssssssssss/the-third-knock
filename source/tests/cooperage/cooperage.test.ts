import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {buildCooperage} from '../../src/cooperage';
import {mergeColored} from '../../src/protection/geom';
import {buildWater} from '../../src/protection/water';
import {createProtectionMaterials,disposeProtectionMaterials} from '../../src/protection/materials';
import {postPoint,postStand} from '../../src/firePost';
import type {Quality} from '../../src/contracts';

const V=T.Vector3,X=.72,Z=.26,Y=[.32,.62,.98,1.28];
const v=()=>new V();
const ringRadius=(p:T.Vector3)=>Math.hypot(p.x-X,p.z-Z);
type Face={a:T.Vector3;b:T.Vector3;c:T.Vector3};
const points=(f:Face)=>[f.a,f.b,f.c];
function faces(g:T.BufferGeometry){
  const pos=g.attributes.position;
  const list:T.Triangle[]=[];
  for(let i=0;i<pos.count;i+=3)list.push(new T.Triangle(...[i,i+1,i+2].map(j=>v().fromBufferAttribute(pos,j))));
  return list;
}
function build(q:Quality){
  const w:T.BufferGeometry[]=[],i:T.BufferGeometry[]=[];
  buildCooperage(q,w,i);
  const W=mergeColored(w),I=mergeColored(i);
  return {W,I,wood:faces(W),iron:faces(I),dispose(){W.dispose();I.dispose()}};
}
const key=(p:T.Vector3)=>p.toArray().map(x=>Math.round(x*1e6)).join('/');
function components(ts:T.Triangle[]){
  const pool=new Map<string,T.Triangle[]>(),unseen=new Set(ts),out:T.Triangle[][]=[];
  for(const f of ts)for(const p of points(f)){
    const k=key(p);
    if(!pool.has(k))pool.set(k,[]);
    pool.get(k)!.push(f);
  }
  while(unseen.size){
    const stack=[unseen.values().next().value!],part:T.Triangle[]=[];
    while(stack.length){
      const f=stack.pop()!;
      if(!unseen.delete(f))continue;
      part.push(f);
      for(const p of points(f))for(const t of pool.get(key(p))!)if(unseen.has(t))stack.push(t);
    }
    out.push(part);
  }
  return out;
}
function rim(ts:T.Triangle[]){
  const edges=new Map<string,T.Vector3[]>();
  for(const t of ts){
    const p=points(t);
    for(let i=0;i<3;i++){
      const e=[p[i],p[(i+1)%3]],k=e.map(key).sort().join(';');
      if(edges.has(k))edges.delete(k);else edges.set(k,e);
    }
  }
  return [...edges.values()];
}
const hit=v();
function closest(p:T.Vector3,ts:T.Triangle[]){
  let d=Infinity;
  for(const t of ts)d=Math.min(d,t.closestPointToPoint(p,hit).distanceTo(p));
  return d;
}
function radial(ts:T.Triangle[],y:number){
  const slice=ts.filter(t=>points(t).some(p=>p.y<=y)&&points(t).some(p=>p.y>=y));
  const ray=new T.Ray();
  return (a:number,r=.6,sign=-1)=>{
    const x=Math.cos(a),z=Math.sin(a);
    ray.origin.set(X+r*x,y,Z+r*z);
    ray.direction.set(x*sign,0,z*sign);
    let d=Infinity;
    for(const t of slice)if(ray.intersectTriangle(t.a,t.b,t.c,true,hit))d=Math.min(d,hit.distanceTo(ray.origin));
    return d;
  };
}

for(const q of ['high','low'] as const){
  const n=q==='high'?20:12;
  test(q+' | complete iron ahead of oak at four heights and closed radial joints',()=>{
    const s=build(q);
    try{
      const before=q==='high'?1200:288;
      assert.ok(s.wood.length+s.iron.length-before<=(q==='high'?1800:850));
      for(const y of Y){
        const wood=radial(s.wood,y),iron=radial(s.iron,y);
        for(let i=0;i<1440;i++){
          const a=Math.PI*i/720,d=wood(a),m=iron(a);
          assert.ok(d<.05&&m>0&&d-m>.005,y+' '+i+' '+d+' '+m);
        }
      }
      const section=radial(s.wood,.74);
      for(let j=0;j<n;j++){
        const a=2*Math.PI*j/n;
        assert.ok(Math.abs(.60-section(a)-.5625)<.000001);
        assert.ok(Math.abs(section(a,0,1)-.5075)<.000001);
        // The chamfer catches light at the seam but leaves no daylight.
        const d=section(a+Math.PI/n);
        assert.ok(d>.60-.5625/Math.cos(Math.PI/n)&&d<.05);
      }
      const bb=new T.Box3().setFromBufferAttribute(s.W.getAttribute('position') as T.BufferAttribute);
      assert.ok(Math.abs(bb.min.y-.1)<1e-6&&Math.abs(bb.max.y-1.34)<1e-6);
      assert.ok(closest(new V(X,.16,Z),s.wood)<1e-6);
      const ray=new T.Ray(new V(.02,.26,.14),new V(1,0,0));
      for(const t of [...s.wood,...s.iron]){
        if(ray.intersectTriangle(t.a,t.b,t.c,false,hit))assert.ok(hit.x>X,'solid wood or iron blocks the outlet');
      }
    }finally{s.dispose()}
  });

  test(q+' | one connected strip per hoop and every pin footprint bears on metal',()=>{
    const s=build(q);
    try{
      const pieces=components(s.iron),bounds=(ts:T.Triangle[])=>new T.Box3().setFromPoints(ts.flatMap(points));
      const bands=pieces.filter(t=>bounds(t).getSize(v()).x>1),pins=pieces.filter(t=>!bands.includes(t));
      assert.equal(bands.length,4);assert.equal(pins.length,q==='high'?24:0);
      for(const y of Y){
        const band=bands.find(t=>Math.abs(bounds(t).getCenter(v()).y-y)<1e-6)!;
        assert.ok(band);
        assert.ok(Math.abs(bounds(band).getSize(v()).y-.044)<1e-6);
        for(const pin of pins.filter(t=>Math.abs(bounds(t).getCenter(v()).y-y)<.02)){
          const foot=rim(pin);
          assert.ok(foot.length>=6);
          for(const [a,b] of foot)for(const p of [a,b,a.clone().lerp(b,.5)])assert.ok(closest(p,band)<1e-6);
          const tip=Math.max(...pin.flatMap(points).map(ringRadius));
          assert.ok(Math.abs(tip-.587)<1e-6);
        }
      }
    }finally{s.dispose()}
  });

  test(q+' | vertical grain and nondegenerate outward-lit faces survive mergeColored',()=>{
    const s=build(q),again=build(q);
    try{
      for(const [g,h] of [[s.W,again.W],[s.I,again.I]]){
        for(const [name,a] of Object.entries(g.attributes)){
          assert.deepEqual(a.array,h.attributes[name].array);
          assert.equal(a.count,g.attributes.position.count);
          assert.ok(a.array.every(Number.isFinite));
        }
        const {normal,uv}=g.attributes;
        let walls=0;
        for(const [idx,t] of faces(g).entries()){
          const aim=t.getNormal(v()),p=t.getMidpoint(v());
          assert.ok(t.getArea()>1e-10);
          for(let j=0;j<3;j++)assert.ok(aim.dot(v().fromBufferAttribute(normal,3*idx+j))>.99999);
          if(g!==s.W||Math.abs(aim.y)>.00001)continue;
          const verts=points(t),a=verts.findIndex((p,i)=>{
            const b=verts[(i+1)%3];return p.x===b.x&&p.z===b.z;
          });
          assert.notEqual(a,-1);
          const b=(a+1)%3,i=idx*3+a,j=idx*3+b;
          assert.equal(uv.getX(i),uv.getX(j));
          assert.ok(Math.abs((uv.getY(j)-uv.getY(i))/(verts[b].y-verts[a].y)-.57)<1e-5);
          const outward=(p.x-X)*aim.x+(p.z-Z)*aim.z;
          if(Math.abs(outward-.5625)<.00001)walls++;
        }
        if(g===s.W)assert.ok(walls>=n);
      }
    }finally{again.dispose();s.dispose()}
  });

  test(q+' | actual service water, raked witness point and return after ruin',()=>{
    const m=createProtectionMaterials(q),a=buildWater(m,q),r=a.group;
    const disk=a.waterSurface,cast=new T.Raycaster(),eye=new V(postStand.x,1.77,postStand.z);
    const first=()=>{
      a.apply(true,.365,.67,1,.28,false);r.updateMatrixWorld(true);
      return [...disk.matrixWorld.elements,...a.pumpRocker.matrixWorld.elements];
    };
    try{
      const cached=first();
      for(const f of [0,.28,.7,1]){
        for(const reserve of [1e-9,.15,.57,1]){
          a.apply(true,f+.23,reserve,1,f,false);r.updateMatrixWorld(true);
          assert.ok(disk.visible);
          const p=disk.geometry.attributes.position;
          for(let i=0;i<p.count;i++){
            const vertex=v().fromBufferAttribute(p,i).applyMatrix4(disk.matrix);
            assert.ok(ringRadius(vertex)<.5075-.002&&vertex.y>.165&&vertex.y<1.29);
          }
        }
        const p=postPoint(true,f),mark=new V(p.x,p.y,p.z);
        cast.set(eye,v().subVectors(mark,eye).normalize());
        const seen=cast.intersectObject(a.pumpGroup,true).find(h=>h.object.visible)!;
        assert.equal(seen.object.name,q==='high'?'water_tank_wood':'water_base_wood');
        assert.ok(mark.distanceTo(seen.point)<2e-6);
      }
      a.apply(true,8,1,1,1,true);assert.ok(!disk.visible);
      assert.deepEqual(first(),cached);
      assert.ok(m.oak.vertexColors&&m.oak.map&&m.iron.vertexColors&&m.mixedMetal.vertexColors);
    }finally{for(const g of a.geometries)g.dispose();disposeProtectionMaterials(m)}
  });
}
