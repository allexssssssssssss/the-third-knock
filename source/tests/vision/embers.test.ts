import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as T from 'three';
import type { Quality } from '../../src/contracts';
import { createBoxPassage, FLOOR_Y } from '../../src/boxpassage';
import { createCrossingPerson } from '../../src/crossingCast';
import { createFirstInvitation } from '../../src/firstInvitation';
import { Lens } from '../../src/director/camera';
import { createPassageAftermath } from '../../src/passageAftermath';
import { createForetasteAsh } from '../../src/vision/embers';
import { END_VISION, runnerX, runnerZ, visitPose } from '../../src/vision/path';

const v = (x=0,y=0,z=0) => new T.Vector3(x,y,z);
const free = new T.Box3(v(9.59,3.18,4.67),v(10.55,5.52,9.23));
const times = [...new Set([0,END_VISION,1.87,2.24,2.57,3.01,3.17,3.38,3.86,4.29,5.53,5.99,6.36,13.39,
  ...[1.87,2.57,3.01,4.29,5.53,6.36].map(c => c-1e-7),
  ...Array.from({length:Math.ceil(END_VISION*120)},(_,k)=>k/120)])].sort((a,b)=>a-b);

function checkAir(q: Quality) {
  const passage = createBoxPassage(q), ash = createPassageAftermath(q);
  const frame = new T.Box3(), tri = new T.Triangle();
  try {
    passage.apply({age:1,door:0,smoke:0,lamps:.5,soot:.33});
    ash.apply(1);
    for (const {root} of [passage,ash]) {
      root.updateMatrixWorld(true);
      root.traverseVisible(node=>{
        if (!(node instanceof T.Mesh) || !frame.setFromObject(node).intersectsBox(free)) return;
        const g = node.geometry as T.BufferGeometry, p = g.attributes.position, ix = g.index;
        const pt = (i: number,a: T.Vector3) => a.fromBufferAttribute(p,ix?ix.getX(i):i).applyMatrix4(node.matrixWorld);
        const end = Math.min(ix?.count ?? p.count, g.drawRange.start + g.drawRange.count);
        for (let i = g.drawRange.start; i < end; i+=3) {
          pt(i,tri.a); pt(i+1,tri.b); pt(i+2,tri.c);
          assert.ok(!free.intersectsTriangle(tri),node.name);
        }
      });
    }
  } finally { passage.dispose(); ash.dispose(); }
}

// Lower bound for the camera-space X of the whole invitation and right
// sleeve. The tilt in scene.ts has |x| <= .47, |y| <= .261, |z| <= .163
// (YXZ). Allow the full leftward breath even with no horizontal offset.
function leftLimit(q: Quality) {
  const card = createFirstInvitation(q);
  let edge = Infinity;
  try {
    for (const damage of [.72,1]) for (const pressure of [.26,.84]) {
      card.apply(damage,pressure);
      card.root.updateMatrixWorld(true);
      card.root.traverseVisible(node=>{
        if (!(node instanceof T.Mesh)) return;
        const p = node.geometry.attributes.position, pt = v();
        for (let i = 0; i < p.count; i++) {
          const {x,y,z} = pt.fromBufferAttribute(p,i).applyMatrix4(node.matrixWorld);
          edge = Math.min(edge,(x>0?.93:1.03)*x-.29*Math.abs(y)-.27*Math.abs(z)-.007);
        }
      });
    }
  } finally { card.dispose(); }
  return edge;
}

function gap(a: T.Box3, b: T.Box3) {
  const f = (k: 'x'|'y'|'z') => Math.max(0,a.min[k]-b.max[k],b.min[k]-a.max[k]);
  return Math.hypot(f('x'),f('y'),f('z'));
}

for (const q of ['high','low'] as const) {
  test(q+' | fragments fit the real closed doorway, miss the runner and camera, and rewind',()=>{
    checkAir(q);
    const ash = createForetasteAsh(q), runner = createCrossingPerson('runner',q);
    const hand = leftLimit(q);
    const lens = new Lens(), body = new T.Box3(), parent = new T.Group();
    const mesh = ash.root.children[0] as T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>;
    const g = mesh.geometry, p = g.attributes.position, color = g.attributes.color, ix = g.index!;
    const n = p.count / 10, boxes = Array.from({length:10},()=>new T.Box3());
    const previous = boxes.map(()=>v());
    const sample = () => ({pos:p.array.slice(),rgb:color.array.slice(),draw:g.drawRange.count,visible:ash.root.visible});
    const frames = new Map<number,ReturnType<typeof sample>>();
    const eye = v(), point = v(), center = v();
    let cameraGap = Infinity, bodyGap = Infinity, ticketGap = Infinity, between = Infinity;
    let fastest = 0, coldest = 0, entered = 0, emitted = 0;
    let released = 0;
    parent.add(ash.root);
    g.addEventListener('dispose',()=>released++);
    mesh.material.addEventListener('dispose',()=>released++);
    runner.root.position.set(runnerX,FLOOR_Y+.0065,runnerZ);
    runner.root.rotation.y = Math.PI;
    try {
      assert.equal(ash.root.children.length,1);
      assert.equal(mesh.material.transparent,false);
      assert.equal(mesh.material.depthTest,true);
      assert.equal(mesh.material.depthWrite,true);
      assert.equal(mesh.material.map,null);
      assert.equal(ash.root.visible,false);
      let last = -1;
      for (const t of times) {
        const pose = visitPose(t);
        ash.apply(pose);
        const cold = pose.moment === 'ashes', warning = pose.moment === 'warning';
        assert.equal(ash.root.visible,cold||warning);
        if (!ash.root.visible) {
          assert.equal(g.drawRange.count,0);
          last = -1;
          continue;
        }
        frames.set(t,sample());
        assert.equal(pose.guestVisible,false);
        assert.equal(pose.runnerVisible,warning);
        assert.equal(pose.door,0);
        if (warning) {
          runner.apply(pose.runnerTime,pose.actorLook);
          runner.root.updateMatrixWorld(true);
          body.setFromObject(runner.root);
        }
        lens.set(pose.shot,1280,720);
        eye.copy(lens.camera.position);
        const pieces = g.drawRange.count * 10 / ix.count;
        assert.equal(pieces,cold ? 4 : t < 2.57 ? 8 : 10);
        for (let i = 0; i < pieces; i++) {
          const b = boxes[i].makeEmpty();
          for (let j = i*n; j < (i+1)*n; j++) {
            point.fromBufferAttribute(p,j);
            assert.ok(free.containsPoint(point));
            assert.ok(g.boundingSphere!.containsPoint(point));
            b.expandByPoint(point);
            point.applyMatrix4(lens.camera.matrixWorldInverse);
            ticketGap = Math.min(ticketGap,hand-point.x);
            if (cold) {
              assert.ok(color.getX(j) < .20 && color.getZ(j) > .8*color.getX(j));
            } else if (color.getX(j) > .6) emitted++;
          }
          cameraGap = Math.min(cameraGap,b.distanceToPoint(eye));
          if (warning) bodyGap = Math.min(bodyGap,gap(b,body));
          for (let j = 0; j < i; j++) between = Math.min(between,gap(b,boxes[j]));
          b.getCenter(center);
          if (last >= 0 && t-last > 1e-5) {
            const delta = center.distanceTo(previous[i])/(t-last);
            if (cold) {
              coldest = Math.max(coldest,delta);
              assert.ok(center.y < previous[i].y);
            } else fastest = Math.max(fastest,delta);
          }
          previous[i].copy(center);
        }
        entered++;
        last = t;
      }
      assert.ok(entered > 330 && emitted > 0);
      assert.ok(fastest > .85 && fastest < 2.5 && coldest < .55);
      assert.ok(bodyGap > .33 && cameraGap > .76 && ticketGap > .01 && between > .04);
      for (const t of [...times].reverse()) {
        ash.apply(visitPose(t,true));
        if (ash.root.visible) assert.deepEqual(sample(),frames.get(t));
        else assert.ok(!frames.has(t));
      }
      console.log(JSON.stringify({q,entered,bodyGap,cameraGap,ticketGap,between,fastest,coldest}));
    } finally {
      runner.dispose(); ash.dispose(); ash.dispose();
    }
    assert.equal(released,2);
    assert.equal(parent.children.length,0);
    ash.apply(visitPose(2.24));
    assert.equal(ash.root.visible,false);
    assert.equal(ash.root.children.length,0);
  });

  test(q+' | finite folded surfaces and projected hot edges, wide and portrait',()=>{
    const model = createForetasteAsh(q);
    const mesh = model.root.children[0] as T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>;
    const g = mesh.geometry, p = g.attributes.position, color = g.attributes.color, ix = g.index!;
    const n = p.count/10, lens = new Lens();
    const point = v(), tri = new T.Triangle(), box = new T.Box3();
    const power: number[] = [];
    try {
      for (const t of [2.24,3.17,3.38,3.86,5.99]) {
        const pose = visitPose(t);
        model.apply(pose);
        const count = g.drawRange.count;
        assert.ok(count/3 <= (q==='high'?360:240));
        let first = 0;
        for (let i=0;i<n;i++) first = Math.max(first,color.getX(i));
        power.push(first);
        for (let i=0;i<count;i+=3) {
          tri.a.fromBufferAttribute(p,ix.getX(i));
          tri.b.fromBufferAttribute(p,ix.getX(i+1));
          tri.c.fromBufferAttribute(p,ix.getX(i+2));
          assert.ok(tri.getArea() > 1e-10);
        }
        for (const [w,h] of [[1280,720],[390,844]]) {
          lens.set(pose.shot,w,h);
          let visible = 0, warm = 0, largest = 0;
          for (let i=0;i<count * 10 / ix.count;i++) {
            box.makeEmpty();
            let peak = 0;
            for (let j=i*n;j<(i+1)*n;j++) {
              point.fromBufferAttribute(p,j).project(lens.camera);
              box.expandByPoint(point);
              peak = Math.max(peak,color.getX(j));
            }
            box.getCenter(point);
            if (Math.abs(point.x) >= 1 || Math.abs(point.y) >= 1) continue;
            const size = Math.max((box.max.x-box.min.x)*w/2,(box.max.y-box.min.y)*h/2);
            largest = Math.max(largest,size);
            if (size > 1.5) visible++;
            if (size > 3 && peak > .65) warm++;
          }
          assert.ok(visible >= 2 && largest < 44, [t,w,visible,largest].join(' '));
          if (pose.moment === 'ashes') assert.equal(warm,0);
          else assert.ok(warm >= 1 && warm <= 5,[t,w,warm].join(' '));
          if (w===1280) console.log(q,t,'visible / glowing / longest in px',visible,warm,largest.toFixed(1));
        }
      }
      assert.ok(power[0] > power[1] && power[1] > power[2] && power[2] > power[3]);
    } finally { model.dispose(); }
  });
}
