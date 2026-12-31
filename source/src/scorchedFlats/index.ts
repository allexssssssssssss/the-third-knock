import { Group, Mesh, MeshStandardMaterial, Vector2, Vector3, Vector4, type BufferGeometry } from 'three';
import type { Quality } from '../contracts';
import { clothAtlas } from './cloth';
import { vertexHeader, vertexPatch, fragmentHeader, fragmentPatch } from './finish';

interface Burn {
  apply(damage: number, glow: number): void;
  dispose(): void;
}
const active = new WeakMap<Group, Burn>();
const empty: Burn = {apply(){}, dispose(){}};
const unit = (v: number) => Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;

type Canvas = Mesh<BufferGeometry, MeshStandardMaterial>;
function canvas(group: Group, side: 'back' | 'front') {
  const mesh = group.getObjectByName('store_flats_canvas_' + side);
  if (!(mesh instanceof Mesh && mesh.material instanceof MeshStandardMaterial) || mesh.geometry.index) return;
  return mesh as Canvas;
}

// Project both skins onto the painted rectangle. Their UVs cannot be shared:
// the linen stops inside the stiles, is offset in depth and sometimes reversed.
function measure(front: Canvas, back: Canvas) {
  const p = front.geometry.getAttribute('position'), q = back.geometry.getAttribute('position');
  if (p?.count !== 30 || !q || q.count < 30) return;
  const u: Vector4[] = [], v: Vector4[] = [];
  const o = new Vector3(), a = new Vector3(), b = new Vector3(), sample = new Vector3();
  for (let i = 0; i < 30; i += 6) {
    o.fromBufferAttribute(p,i);
    a.fromBufferAttribute(p,i+1).sub(o);
    b.fromBufferAttribute(p,i+2).sub(o).sub(a);
    if (a.lengthSq() < 1 || b.lengthSq() < 2 || Math.abs(a.dot(b)) > .0001) return;
    a.divideScalar(a.lengthSq());
    b.divideScalar(b.lengthSq());
    for (let j = i; j < i+6; ++j) {
      sample.fromBufferAttribute(q,j).sub(o);
      // Reject changed batch ordering rather than char a rolled drop.
      const x = Math.abs(sample.dot(a)-.5), y = Math.abs(sample.dot(b)-.5);
      if (x < .4 || x > .5 || y < .4 || y > .5) return;
    }
    u.push(new Vector4(a.x,a.y,a.z,-a.dot(o)));
    v.push(new Vector4(b.x,b.y,b.z,-b.dot(o)));
  }
  return {u, v};
}

/** The two quality tiers have the same cards and share the same burn design.
 *  No geometry, maps or parameters of the protection material bank are edited. */
export function createSceneryBurn(stockGroup: Group, _quality: Quality): Burn {
  const prior = active.get(stockGroup);
  if (prior) return prior;
  const front = canvas(stockGroup, 'front'), back = canvas(stockGroup, 'back');
  if (!front || !back) return empty;
  const basis = measure(front, back);
  if (!basis) return empty;

  const atlas = clothAtlas(), state = new Vector2();
  const uniforms = {
    uSpareCloth: {value: atlas}, uSpareBurn: {value: state},
    uSpareU: {value: basis.u}, uSpareV: {value: basis.v},
  };
  function bind(mesh: Canvas) {
    const source = mesh.material, layer = source.clone();
    // applySootToMaterials animates this same Color on the source material.
    layer.color = source.color;
    layer.emissive = source.emissive;
    layer.customProgramCacheKey = () => source.customProgramCacheKey() + '/ttk/spare-linen-2';
    layer.onBeforeCompile = function(shader, renderer) {
      source.onBeforeCompile.call(this, shader, renderer);
      const begin = '#include <begin_vertex>', shade = '#include <emissivemap_fragment>';
      if (!shader.vertexShader.includes(begin) || !shader.fragmentShader.includes(shade)) return;
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = vertexHeader + shader.vertexShader.replace(begin, begin + vertexPatch);
      shader.fragmentShader = fragmentHeader + shader.fragmentShader.replace(shade, shade + fragmentPatch);
    };
    mesh.material = layer;
    source.addEventListener('dispose', dispose);
    return () => {
      source.removeEventListener('dispose', dispose);
      if (mesh.material === layer) mesh.material = source;
      layer.dispose();
    };
  }
  const releaseFace = bind(front), releaseBack = bind(back);
  function dispose() {
    if (active.get(stockGroup) !== burn) return;
    active.delete(stockGroup);
    state.set(0,0);
    releaseFace();
    releaseBack();
    atlas.dispose();
  }
  const burn: Burn = {
    apply(damage, glow) {
      if (active.get(stockGroup) !== burn) return;
      const d = unit(damage);
      state.set(d, d > 0 ? unit(glow) : 0);
    },
    dispose,
  };
  active.set(stockGroup, burn);
  return burn;
}
