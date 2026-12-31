import {
  Box3, BufferGeometry, DynamicDrawUsage, Float32BufferAttribute, Group,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, Sphere
} from 'three';
import type { Quality } from '../contracts';
import { tagEvidence } from '../protection/geom';
import { tagPaper } from './paper';
import { tagStock } from './print';
import { tagCord } from './tie';

// Bake three end poses once. No allocations or normal rebuilding in the gesture.
function motion(geometry: BufferGeometry, pose: (pull: number, sent: boolean) => void) {
  const box = new Box3();
  function bake(t: number, sent: boolean) {
    pose(t, sent);
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    box.union(geometry.boundingBox!);
    return {
      xyz: geometry.getAttribute('position').array.slice(),
      normal: geometry.getAttribute('normal').array.slice(),
    };
  }
  const loose = bake(0, false), taut = bake(1, false), torn = bake(0, true);
  geometry.boundingBox = box;
  geometry.boundingSphere = box.getBoundingSphere(new Sphere());
  const position = geometry.getAttribute('position') as Float32BufferAttribute;
  const normal = geometry.getAttribute('normal') as Float32BufferAttribute;
  position.setUsage(DynamicDrawUsage);
  normal.setUsage(DynamicDrawUsage);
  return (t: number, sent: boolean) => {
    const xyz = position.array, n = normal.array;
    if (sent || t === 0 || t === 1) {
      const state = sent ? torn : t ? taut : loose;
      xyz.set(state.xyz);
      n.set(state.normal);
    } else {
      for (let i = 0; i < xyz.length; ++i) {
        xyz[i] = loose.xyz[i] + t * (taut.xyz[i] - loose.xyz[i]);
        n[i] = loose.normal[i] + t * (taut.normal[i] - loose.normal[i]);
      }
      geometry.normalizeNormals();
    }
    position.needsUpdate = normal.needsUpdate = true;
  };
}

// A narrow translucent penumbra, confined to the actual 76 mm face of the post.
function contact() {
  const geometry = new BufferGeometry();
  const index: number[] = [], color: number[] = [];
  const columns = [.7612, .768, .781, .794, .824, .8368];
  const weights = [0, .74, 1, .95, .63, 0];
  const rows = [-.02, .012, .04, .068, .09, .18, .272, .309];
  const count = columns.length;
  for (let j = 0; j < rows.length; ++j) {
    for (let i = 0; i < count; ++i) {
      color.push(.021, .011, .005, 0);
      if (!i || !j) continue;
      const a = (j - 1) * count + i - 1;
      index.push(a,a+1,a+count, a+count,a+1,a+count+1);
    }
  }
  const position = new Float32BufferAttribute(new Float32Array(count * rows.length * 3), 3);
  const c = new Float32BufferAttribute(color, 4);
  geometry.setIndex(index);
  geometry.setAttribute('position', position.setUsage(DynamicDrawUsage));
  geometry.setAttribute('color', c.setUsage(DynamicDrawUsage));
  geometry.boundingSphere = new Sphere();
  geometry.boundingSphere.center.set(.405, 1.37, .799);
  geometry.boundingSphere.radius = .226;
  const mesh = new Mesh(geometry, new MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false,
  }));
  mesh.name = 'dispatch_shadow';
  function pose(t: number, sent: boolean) {
    const pull = sent ? .55 : t;
    for (let j = 0; j < rows.length; ++j) {
      const d = rows[j];
      const strength = sent && d >= .09 ? 0 : j === 0 || j === rows.length - 1
        ? 0 : .39 - Math.max(0, d) * (.21 + pull * .72);
      for (let i = 0; i < count; ++i) {
        const k = j * count + i;
        position.setXYZ(k, .4054, 1.532 - .049 * pull - d, columns[i]);
        c.setW(k, strength * weights[i]);
      }
    }
    geometry.setDrawRange(0, sent ? 4 * (count - 1) * 6 : index.length);
    position.needsUpdate = c.needsUpdate = true;
  }
  return {mesh, pose};
}

/** Parent to store_rack_group. The grip is a point on the currently hanging free end. */
export function createDispatchTag(quality: Quality) {
  const root = new Group(), grip = new Object3D();
  root.name = 'dispatch_tag';
  grip.name = 'dispatch_grip';
  const cut = tagPaper(), cord = tagCord(), shade = contact();
  const map = tagStock(quality);
  const paper = new Mesh(cut.geometry, new MeshStandardMaterial({map, vertexColors: true, roughness: .97}));
  const tie = new Mesh(cord.geometry, new MeshStandardMaterial({vertexColors: true, roughness: 1}));
  paper.name = 'dispatch_paper';
  tie.name = 'dispatch_twine';
  root.add(paper, tie, shade.mesh, grip);
  tagEvidence(root, 'Invented dispatch gesture and printed tag echoing the painted scenery in the game');
  const movePaper = motion(cut.geometry, cut.pose), moveTie = motion(cord.geometry, cord.pose);
  let previous = -1, removed = false;
  function apply(pull: number, sent: boolean) {
    const t = !Number.isFinite(pull) || sent ? 0 : Math.max(0, Math.min(1, pull));
    const key = sent ? 2 : t;
    if (removed || previous === key) return;
    previous = key;
    movePaper(t, sent);
    moveTie(t, sent);
    cut.select(grip.position, sent);
    shade.pose(t, sent);
  }
  function dispose() {
    if (removed) return;
    removed = true;
    root.removeFromParent();
    for (const mesh of [paper, tie, shade.mesh]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    map.dispose();
  }
  apply(0, false);
  return {root, grip, apply, dispose};
}
