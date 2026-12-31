import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as T from 'three';
import { SITE } from '../../src/contracts';
import { GRAVITY_MPS2 } from '../../src/kinetics';
import { calamity, Lens } from '../../src/director/camera';
import { DomeChips } from '../../src/director/domeChips';
import { fallTime } from '../../src/director/score';
import { createMaterialBank, disposeMaterials } from '../../src/theatre/materials';
import { buildRoofAndLamp } from '../../src/theatre/roofAndLamp';

function surface(d: DomeChips) {
  assert.equal(d.root.children.length,1);
  const mesh = d.root.children[0];
  assert.ok(mesh instanceof T.Mesh);
  assert.ok(mesh.material instanceof T.MeshStandardMaterial);
  assert.equal(mesh.material.transparent,false);
  assert.equal(mesh.material.map,null);
  assert.equal(mesh.material.emissive.getHex(),0);
  return {g:mesh.geometry as T.BufferGeometry,mat:mesh.material};
}

// Recover release intervals from the public draw range, without consulting
// the authored trajectory table. Each interval adds one closed fragment.
function releases(d: DomeChips, g: T.BufferGeometry) {
  const out: {at:number;first:number;end:number}[] = [];
  let first=0, drawn=0;
  for (let ms=0;ms<=600;ms++) {
    const at=ms/1000;
    d.apply(at);
    const count=g.drawRange.count;
    if (count===drawn) continue;
    let end=first;
    for (let i=drawn;i<count;i++) end=Math.max(end,1+g.index!.getX(i));
    assert.ok(end>first && count>drawn);
    out.push({at,first,end});
    first=end;
    drawn=count;
  }
  assert.equal(drawn,g.index!.count);
  assert.equal(first,g.attributes.position.count);
  return out;
}

// Include the actual glass and globes on their sockets. A box around the
// whole lamp would overstate the outer radius at its corners.
function lampRadius(body:T.Group) {
  let r=0;
  const m=new T.Matrix4(), v=new T.Vector3();
  body.traverse(n=>{
    if (!(n instanceof T.Mesh)) return;
    const pos=n.geometry.attributes.position;
    const instanced=n instanceof T.InstancedMesh;
    for (let i=0;i<(instanced?n.count:1);i++) {
      if (instanced) n.getMatrixAt(i,m);
      m.premultiply(n.matrixWorld);
      for (let j=0;j<pos.count;j++) {
        v.fromBufferAttribute(pos,j).applyMatrix4(m);
        r=Math.max(r,Math.hypot(v.x-SITE.lamp[0],v.z-SITE.lamp[2]));
      }
      m.identity();
    }
  });
  return r;
}

for (const q of ['low','high'] as const) {
  test(q+' | opening chips rewind exactly, stay out of other scenes and release once',()=>{
    const d=new DomeChips(q), parent=new T.Group(), {g,mat}=surface(d);
    const p=g.attributes.position;
    const capture=(t:number)=>{
      d.apply(t);
      return {xyz:p.array.slice(),n:g.drawRange.count,on:d.root.visible};
    };
    let freed=0;
    g.addEventListener('dispose',()=>freed++);
    mat.addEventListener('dispose',()=>freed++);
    parent.add(d.root);
    assert.equal(d.root.visible,false);
    try {
      const empty=capture(-1);
      assert.equal(empty.n,0);
      const times=[0,.11999,.12,.173,.25,.41,.465,.6,1.13,1.5999,1.6,1.95,2.8];
      const samples=times.map(capture);
      assert.equal(samples[2].on,true);
      for (const t of [1.6,2.8,3,-1,0,.11999,NaN,Infinity]) assert.deepEqual(capture(t),empty);
      for (let i=times.length-1;i>=0;i--) assert.deepEqual(capture(times[i]),samples[i]);
      for (const story of [3.83,4.17,4.43]) {
        const u=fallTime(story), pose=capture(u);
        assert.ok(pose.on);
        capture(2.8); capture(-1); capture(.12);
        assert.deepEqual(capture(u),pose);
      }
      assert.equal(p,g.attributes.position);
      assert.ok(g.index!.count/3<=(q==='high'?1600:800));
    } finally { d.dispose(); d.dispose(); }
    assert.equal(freed,2);
    assert.equal(parent.children.length,0);
    d.apply(.4);
    assert.ok(!d.root.visible && !d.root.children.length);
  });

  test(q+' | the three streams leave the plaster outside the brass and clear the opening lens',()=>{
    const d=new DomeChips(q), {g}=surface(d), pieces=releases(d,g);
    const bank=createMaterialBank(q), roof=buildRoofAndLamp(bank,q);
    const p=g.attributes.position, point=(i:number)=>new T.Vector3().fromBufferAttribute(p,i);
    const center=(i:number)=>point(i).lerp(point(i+1),.5);
    const lens=new Lens(), up=new T.Vector3(0,1,0), ray=new T.Raycaster();
    const frescoes=['intact','left_breach','right_breach','rear_breach']
      .map(key=>roof.roofGroup.getObjectByName('dome_fresco_'+key)!);
    let minGap=Infinity,maxGap=0, minEye=Infinity, minRadius=Infinity;
    try {
      assert.equal(pieces.length,q==='high'?29:13);
      roof.roofGroup.updateMatrixWorld(true);
      roof.lampBody.updateMatrixWorld(true);
      const lamp=lampRadius(roof.lampBody);
      const sizes: number[]=[];
      for (const {at,first,end} of pieces) {
        d.apply(at);
        const pivot=center(first), axis=point(first+2).sub(pivot);
        const r=Math.hypot(pivot.x-SITE.rosette[0],pivot.z-SITE.rosette[2]);
        assert.ok(r>2.48 && r<2.7);
        // Cast vertically against the original full fresco on both LODs.
        const vertices: T.Vector3[]=[];
        for (let i=first;i<end;i++) {
          const v=point(i);
          vertices.push(v);
          ray.set(v.clone().setY(18),up);
          const hit=ray.intersectObjects(frescoes,false)[0];
          assert.ok(hit);
          minGap=Math.min(minGap,hit.point.y-v.y);
          if (i===first+1) maxGap=Math.max(maxGap,hit.point.y-v.y);
        }
        sizes.push(Math.max(...vertices.map(v=>v.distanceTo(pivot)))*2);
        d.apply(at+.19);
        const mid=center(first);
        d.apply(at+.38);
        const final=center(first), turned=point(first+2).sub(final);
        assert.ok(final.y<mid.y && mid.y<pivot.y);
        assert.ok(Math.abs(final.y-2*mid.y+pivot.y+GRAVITY_MPS2*.19**2)<.00001);
        assert.ok(Math.abs(turned.length()-axis.length())<.00001);
        assert.ok(turned.angleTo(axis)>.01);
      }
      assert.ok(minGap>0 && maxGap<.025);
      assert.ok(Math.min(...sizes)<.034 && Math.max(...sizes)>.16 && Math.max(...sizes)<.26);
      const tri=new T.Triangle();
      for (let i=0;i<g.index!.count;i+=3) {
        tri.set(point(g.index!.getX(i)),point(g.index!.getX(i+1)),point(g.index!.getX(i+2)));
        assert.ok(tri.getArea()>1e-8);
      }
      const boxes=pieces.map(()=>new T.Box3()), v=new T.Vector3();
      const previous=new Float32Array(p.count).fill(Infinity);
      for (let tick=60;tick<800;tick++) {
        const t=tick/500;
        d.apply(t);
        lens.set(calamity(t),1280,720);
        for (let k=0;k<pieces.length;k++) {
          const {at,first,end}=pieces[k];
          if (t<at) break;
          const b=boxes[k].makeEmpty();
          for (let i=first;i<end;i++) {
            v.fromBufferAttribute(p,i);
            assert.ok(v.y<previous[i] && v.y>5 && g.boundingSphere!.containsPoint(v));
            previous[i]=v.y;
            minRadius=Math.min(minRadius,Math.hypot(v.x-SITE.lamp[0],v.z-SITE.lamp[2]));
            b.expandByPoint(v);
          }
          minEye=Math.min(minEye,b.distanceToPoint(lens.camera.position));
          for (let j=0;j<k;j++) assert.ok(!b.intersectsBox(boxes[j]),[t,k,j].join('/'));
        }
      }
      assert.ok(lamp>2 && minRadius>lamp+.20 && minEye>5);
      for (const [w,h] of [[1280,720],[390,844],[720,720],[510,720]]) {
        for (const t of [.27,.75,1.1,1.59999]) {
          d.apply(t);
          lens.set(calamity(t),w,h);
          let visible=0;
          for (const {at,first,end} of pieces) {
            if (t<at) break;
            const b=new T.Box3();
            for (let i=first;i<end;i++) b.expandByPoint(point(i).project(lens.camera));
            if (b.min.x<=1 && b.max.x>=-1 && b.min.y<=1 && b.max.y>=-1) visible++;
          }
          if (t>1.59) assert.equal(visible,0);
          else assert.ok(visible>=3);
        }
      }
      console.log({q,pieces:pieces.length,tris:g.index!.count/3,minGap,maxGap,lamp,minRadius,minEye});
    } finally {
      d.dispose();
      for (const geometry of roof.geometries) geometry.dispose();
      roof.lampGroup.traverse(n=>{if(n instanceof T.InstancedMesh)n.dispose()});
      disposeMaterials(bank);
    }
  });
}
