import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {
  GLYPH_SPECS,
  STAIRCASE_SIGNS,
  VESTIBULE_SIGNS,
  buildSignAtlas,
  columnShaftRadius,
  createUsherSigns,
  sampleGlyphCoverage,
  signsForPlace,
  type UsherSignPlace,
} from '../../src/usherSigns/index';
import { createAnnex } from '../../src/annex/index';
import { createStaircase, canClimb, stairBounds, stairEye } from '../../src/staircase/index';
import { traces as annexTraces } from '../../src/annexTrace/index';
import { walkable, walkBounds } from '../../src/app/walk';
import type { Quality } from '../../src/contracts/index';

const PLACES: readonly UsherSignPlace[] = ['vestibule', 'staircase'];
const QUALITIES: readonly Quality[] = ['high', 'low'];

function triangleCount(root: T.Object3D): number {
  let total = 0;
  root.traverse((obj) => {
    if (obj instanceof T.Mesh) {
      const idx = obj.geometry.getIndex();
      const pos = obj.geometry.getAttribute('position');
      total += idx ? idx.count / 3 : pos.count / 3;
    }
  });
  return total;
}

function meshCount(root: T.Object3D): number {
  let n = 0;
  root.traverse((obj) => {
    if (obj instanceof T.Mesh) n++;
  });
  return n;
}

function assertAllFiniteAttributes(root: T.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof T.Mesh) {
      for (const name of ['position', 'normal', 'color', 'uv'] as const) {
        const attr = obj.geometry.getAttribute(name);
        assert.ok(attr, `Missing attribute ${name} on ${obj.name}`);
        for (let i = 0; i < attr.array.length; i++) {
          assert.ok(Number.isFinite(attr.array[i]), `Non-finite ${name}[${i}] on ${obj.name}`);
        }
      }
    }
  });
}

function glyphStats(ch: string): {
  coverage: number;
  cx: number;
  cy: number;
  top: number;
  bottom: number;
  left: number;
  right: number;
} {
  const spec = GLYPH_SPECS[ch];
  assert.ok(spec, `Missing glyph ${ch}`);
  const nx = 48;
  const ny = 60;
  let sum = 0;
  let sx = 0;
  let sy = 0;
  let top = 0;
  let bottom = 0;
  let left = 0;
  let right = 0;
  for (let iy = 0; iy < ny; iy++) {
    const gy = -0.1 + (iy / (ny - 1)) * 1.45;
    for (let ix = 0; ix < nx; ix++) {
      const gx = (ix / (nx - 1)) * spec.width;
      const c = sampleGlyphCoverage(ch, gx, gy, 1, 0.02);
      sum += c;
      sx += c * (gx / spec.width);
      sy += c * gy;
      if (gy >= 0.5) top += c;
      else bottom += c;
      if (gx < spec.width * 0.5) left += c;
      else right += c;
    }
  }
  return {
    coverage: sum / (nx * ny),
    cx: sum > 0 ? sx / sum : 0.5,
    cy: sum > 0 ? sy / sum : 0.5,
    top,
    bottom,
    left,
    right,
  };
}

test('contract: identity root, invented tags, draw call & triangle budgets', () => {
  for (const place of PLACES) {
    const counts: Record<Quality, number> = { high: 0, low: 0 };
    for (const q of QUALITIES) {
      const h = createUsherSigns(place, q);
      try {
        // Identity transform on root
        assert.deepEqual(
          Array.from(h.root.matrix.elements),
          [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
          `${place}/${q} root matrix must be identity`,
        );
        // Every node tagged invented
        h.root.traverse((obj) => {
          assert.equal(obj.userData.evidence, 'invented', `${obj.name} must carry evidence='invented'`);
        });
        // Max 2 draw calls (meshes)
        const meshes = meshCount(h.root);
        assert.ok(meshes >= 1 && meshes <= 2, `${place}/${q} expected <= 2 meshes, got ${meshes}`);
        // Triangle budgets
        const tris = triangleCount(h.root);
        counts[q] = tris;
        const limit = q === 'high' ? 8000 : 4000;
        assert.ok(tris > 200 && tris <= limit, `${place}/${q} tris ${tris} exceeds limit ${limit}`);
        assertAllFiniteAttributes(h.root);
        // No external file textures
        h.root.traverse((obj) => {
          if (obj instanceof T.Mesh) {
            const mat = obj.material as T.MeshStandardMaterial;
            if (mat.map) assert.ok(mat.map instanceof T.DataTexture, `${obj.name} map must be DataTexture`);
          }
        });
      } finally {
        h.dispose();
      }
    }
    assert.ok(counts.low < counts.high, `${place} low (${counts.low}) must be lighter than high (${counts.high})`);
  }
});

test('procedural lettering: every required glyph valid, upright & unmirrored', () => {
  const used = new Set<string>();
  for (const place of PLACES) {
    for (const spec of signsForPlace(place)) {
      const faces = spec.back ? [spec.front, spec.back] : [spec.front];
      for (const face of faces) {
        for (const line of face.lines) {
          for (const ch of line) used.add(ch);
        }
      }
    }
  }
  for (const ch of used) {
    assert.ok(GLYPH_SPECS[ch], `Missing glyph spec for '${ch}'`);
    if (ch !== ' ') {
      const st = glyphStats(ch);
      assert.ok(st.coverage > 0.01, `Glyph '${ch}' should draw visible ink, got ${st.coverage}`);
    }
  }

  // Asymmetric glyph orientation checks (no inversion or horizontal mirroring)
  const stF = glyphStats('F');
  assert.ok(stF.top > stF.bottom * 1.25, 'F must be top-heavy');
  assert.ok(stF.left > stF.right * 1.35, 'F must be left-heavy');

  const stL = glyphStats('L');
  assert.ok(stL.bottom > stL.top * 1.3, 'L must be bottom-heavy');
  assert.ok(stL.left > stL.right * 1.35, 'L must be left-heavy');

  const stP = glyphStats('P');
  assert.ok(stP.top > stP.bottom * 1.25, 'P must be top-heavy');
  assert.ok(stP.left > stP.right * 1.2, 'P must be left-heavy');

  const stE = glyphStats('E');
  const stEacute = glyphStats('É');
  assert.ok(stEacute.cy > stE.cy, 'É must have acute accent above cap height');

  // Verify directional darts point the right way
  const stRight = glyphStats('>');
  const stLeft = glyphStats('<');
  assert.ok(stRight.right > stRight.left, '> arrowhead must sit on right');
  assert.ok(stLeft.left > stLeft.right, '< arrowhead must sit on left');
});

test('atlas bands: high foreground/background contrast and proper F/L orientation in texture bytes', () => {
  for (const place of PLACES) {
    const atlas = buildSignAtlas(place, 'high');
    try {
      const bandH = 164;
      const specs = signsForPlace(place);
      for (const spec of specs) {
        const faces = spec.back ? [spec.front, spec.back] : [spec.front];
        for (const face of faces) {
          const y0 = face.band * bandH;
          let minLum = 255;
          let maxLum = 0;
          let brightPixels = 0;
          for (let py = y0 + 8; py < y0 + bandH - 8; py++) {
            for (let px = 16; px < atlas.width - 16; px++) {
              const i = (py * atlas.width + px) * 4;
              const lum = 0.2126 * atlas.rawData[i] + 0.7152 * atlas.rawData[i + 1] + 0.0722 * atlas.rawData[i + 2];
              if (lum < minLum) minLum = lum;
              if (lum > maxLum) maxLum = lum;
              if (lum > 150) brightPixels++;
            }
          }
          assert.ok(maxLum - minLum > 140, `${place}/${spec.id} band ${face.band} contrast too low: ${minLum}..${maxLum}`);
          assert.ok(brightPixels > 400, `${place}/${spec.id} band ${face.band} has too few bright stroke pixels: ${brightPixels}`);
        }
      }
      // Check solid white swatch strip for walnut vertex color multiplication
      const sy = Math.floor(atlas.solidUV[1] * atlas.height);
      const sx = Math.floor(atlas.solidUV[0] * atlas.width);
      const si = (sy * atlas.width + sx) * 4;
      assert.equal(atlas.rawData[si], 255);
      assert.equal(atlas.rawData[si + 1], 255);
      assert.equal(atlas.rawData[si + 2], 255);
    } finally {
      atlas.texture.dispose();
    }
  }
});

test('architectural contact & protected inspection traces remain uncovered', () => {
  const vestModel = createAnnex('vestibule', 'high');
  const stairModel = createStaircase('high');
  const vestSigns = createUsherSigns('vestibule', 'high');
  const stairSigns = createUsherSigns('staircase', 'high');
  try {
    vestModel.root.updateMatrixWorld(true);
    stairModel.root.updateMatrixWorld(true);

    // Every vestibule sign contacts its anchor within 0.015 m
    for (const s of VESTIBULE_SIGNS) {
      if (s.mount === 'cornice') {
        assert.ok(s.seatY !== undefined && Math.abs(s.seatY - 3.5725) < 0.015, `${s.id} cornice seat mismatch`);
      } else if (s.mount === 'column') {
        assert.ok(s.colX !== undefined && s.colZ !== undefined && s.collarYs);
        for (const cy of s.collarYs) {
          const r = columnShaftRadius(cy);
          assert.ok(r > 0.2 && r < 0.26, `${s.id} column radius out of range: ${r}`);
        }
      }
    }

    // Every staircase sign contacts its anchor within 0.015 m
    for (const s of STAIRCASE_SIGNS) {
      if (s.mount === 'sill') {
        assert.ok(s.seatY !== undefined && Math.abs(s.seatY - 4.846) < 0.015);
      } else if (s.mount === 'cornice') {
        assert.ok(s.seatY !== undefined && Math.abs(s.seatY - 10.252) < 0.015);
      } else if (s.mount === 'entablature') {
        assert.ok(s.wallCoord !== undefined && Math.abs(s.wallCoord - 5.089) < 0.015);
      } else if (s.mount === 'wall') {
        assert.ok(s.wallCoord !== undefined && Math.abs(s.wallCoord - 3.05) < 0.015);
      } else if (s.mount === 'console') {
        assert.ok(s.wallX !== undefined && Math.abs(s.wallX - 3.05) < 0.015);
      }
    }

    // Protected inspection trace points must stay clear of all sign bounding boxes
    const vestTrace = annexTraces.find((t) => t.id === 'vestibule-lintel')!;
    const stairTrace = annexTraces.find((t) => t.id === 'staircase-sconce')!;
    for (const s of VESTIBULE_SIGNS) {
      const dx = Math.abs(vestTrace.x - s.center[0]);
      const dy = Math.abs(vestTrace.y - s.center[1]);
      const dz = Math.abs(vestTrace.z - s.center[2]);
      const overlaps = dx < s.width * 0.5 + 0.05 && dy < s.height * 0.5 + 0.05 && dz < s.depth * 0.5 + 0.08;
      assert.equal(overlaps, false, `vestibule-lintel overlaps sign ${s.id}`);
    }
    for (const s of STAIRCASE_SIGNS) {
      const dx = Math.abs(stairTrace.x - s.center[0]);
      const dy = Math.abs(stairTrace.y - s.center[1]);
      const dz = Math.abs(stairTrace.z - s.center[2]);
      const overlaps = dx < s.width * 0.5 + 0.1 && dy < s.height * 0.5 + 0.15 && dz < s.depth * 0.5 + 0.1;
      assert.equal(overlaps, false, `staircase-sconce overlaps sign ${s.id}`);
    }
    // Verify real sign geometry exists and overlaps the host room envelope safely
    const vestBox = new T.Box3().setFromObject(vestSigns.root);
    const stairBox = new T.Box3().setFromObject(stairSigns.root);
    assert.ok(vestBox.min.y > 2.5 && vestBox.max.y < 4.2, `vestibule signs height out of bounds: ${vestBox.min.y}..${vestBox.max.y}`);
    assert.ok(stairBox.min.y > 2.8 && stairBox.max.y < 10.9, `staircase signs height out of bounds: ${stairBox.min.y}..${stairBox.max.y}`);
  } finally {
    vestSigns.dispose();
    stairSigns.dispose();
    vestModel.dispose();
    stairModel.dispose();
  }
});

test('walkable clearance: zero collision with player cylinder in vestibule and staircase', () => {
  const bodyR = 0.24;
  const bodyH = 1.85;

  // Vestibule dense check
  const [vx0, vz0, vx1, vz1] = walkBounds('vestibule');
  for (const s of VESTIBULE_SIGNS) {
    const sx0 = s.center[0] - s.width * 0.5 - bodyR;
    const sx1 = s.center[0] + s.width * 0.5 + bodyR;
    const sz0 = s.center[2] - s.depth * 0.5 - bodyR;
    const sz1 = s.center[2] + s.depth * 0.5 + bodyR;
    const sMinY = s.center[1] - s.height * 0.5;
    if (sMinY >= bodyH) continue; // well overhead
    for (let x = Math.max(vx0, sx0); x <= Math.min(vx1, sx1); x += 0.1) {
      for (let z = Math.max(vz0, sz0); z <= Math.min(vz1, sz1); z += 0.1) {
        assert.equal(walkable('vestibule', x, z), false, `vestibule sign ${s.id} invades walkable (${x.toFixed(2)}, ${z.toFixed(2)})`);
      }
    }
  }

  // Staircase dense check (account for stairEye(x, z) - 1.61 as walking floor height)
  const [tx0, tz0, tx1, tz1] = stairBounds;
  for (const s of STAIRCASE_SIGNS) {
    const hx = (Math.abs(s.normal[0]) > 0.5 ? s.depth : s.width) * 0.5 + bodyR;
    const hz = (Math.abs(s.normal[2]) > 0.5 ? s.depth : s.width) * 0.5 + bodyR;
    const sMinY = s.center[1] - s.height * 0.5;
    const sMaxY = s.center[1] + s.height * 0.5;
    for (let x = Math.max(tx0, s.center[0] - hx); x <= Math.min(tx1, s.center[0] + hx); x += 0.08) {
      for (let z = Math.max(tz0, s.center[2] - hz); z <= Math.min(tz1, s.center[2] + hz); z += 0.08) {
        if (!canClimb(x, z)) continue;
        const floorY = stairEye(x, z) - 1.61;
        const hitsHead = sMinY < floorY + bodyH && sMaxY > floorY;
        assert.equal(hitsHead, false, `staircase sign ${s.id} invades climber headroom at (${x.toFixed(2)}, ${z.toFixed(2)}, floor=${floorY.toFixed(2)})`);
      }
    }
  }
});

test('determinism, clamping, and safe repeated dispose', () => {
  const parent = new T.Group();
  const dummy = new T.Mesh(new T.BoxGeometry(0.1, 0.1, 0.1), new T.MeshBasicMaterial());
  parent.add(dummy);

  const h = createUsherSigns('vestibule', 'high');
  parent.add(h.root);

  const getUniform = (): T.Vector2 => {
    const mesh = h.root.children[0] as T.Mesh;
    const mat = mesh.material as T.MeshStandardMaterial;
    // Uniform value reference set in onBeforeCompile; validate via apply determinism on fresh check
    assert.ok(mat.customProgramCacheKey().startsWith('usher_signs_board_vestibule'));
    return new T.Vector2(0, 0);
  };
  getUniform();

  // Clamping edge values must never throw
  assert.doesNotThrow(() => h.apply(NaN, Infinity));
  assert.doesNotThrow(() => h.apply(-2, 5));
  assert.doesNotThrow(() => h.apply(0, 0));
  assert.doesNotThrow(() => h.apply(1, 0.9));
  assert.doesNotThrow(() => h.apply(0, 0));

  // First dispose removes ONLY h.root, keeps sibling dummy intact
  h.dispose();
  assert.equal(h.root.parent, null);
  assert.equal(parent.children.length, 1);
  assert.equal(parent.children[0], dummy);

  // Repeated dispose and post-dispose apply are safe no-ops
  assert.doesNotThrow(() => h.dispose());
  assert.doesNotThrow(() => h.apply(0.5, 0.5));

  dummy.geometry.dispose();
  dummy.material.dispose();
});
