/** Local wet cobblestone-jointed runoff trails, downspout dampness, contact AO & A11 boot shadows.
 *  Single draw-call transparent FrontSide Front-only mesh (`doublePasses = 0`). */
import {
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Group,
  Mesh,
  Vector3,
} from 'three';
import { WALL_X, CORNER_Z, DOOR_Z } from './facade';
import type { LanewayMaterials } from './materials';

const BASIS =
  'Invented local wet runoff, downspout trickle, contact AO and soft boot grounding shadows on existing cobblestone pavement';

interface PatchBuilder {
  pos: number[];
  uv: number[];
  kind: number[];
  idx: number[];
}

function addRibbon(pb: PatchBuilder, curve: CatmullRomCurve3, steps: number, halfWidth: number, kindVal: number, y = 0.0024): void {
  const up = new Vector3(0, 1, 0);
  const side = new Vector3();
  const base = pb.pos.length / 3;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const p = curve.getPoint(u);
    const t = curve.getTangent(u).normalize();
    side.crossVectors(t, up).normalize();
    const w = halfWidth * (0.78 + 0.34 * Math.sin(u * Math.PI * 3.1 + 0.4));
    pb.pos.push(p.x - side.x * w, y, p.z - side.z * w);
    pb.pos.push(p.x + side.x * w, y, p.z + side.z * w);
    pb.uv.push(u, 0, u, 1);
    pb.kind.push(kindVal, kindVal);
    if (i < steps) {
      const a = base + i * 2;
      pb.idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
}

function addQuad(
  pb: PatchBuilder,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  kindVal: number,
  y = 0.0026,
): void {
  const base = pb.pos.length / 3;
  // Counter-clockwise winding viewed from +Y -> front normal points strictly +Y
  pb.pos.push(x0, y, z0, x0, y, z1, x1, y, z1, x1, y, z0);
  pb.uv.push(0, 0, 0, 1, 1, 1, 1, 0);
  pb.kind.push(kindVal, kindVal, kindVal, kindVal);
  pb.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

export interface WetPavingBuild {
  group: Group;
  geometry: BufferGeometry;
}

export function buildWetPaving(mats: LanewayMaterials): WetPavingBuild {
  const pb: PatchBuilder = { pos: [], uv: [], kind: [], idx: [] };

  // 1. Broken wet runoff ribbon following A11 ground hose & nozzle base (`kind = 0`, gated by attack/water)
  const hoseRunoff = new CatmullRomCurve3([
    new Vector3(-22.75, 0, -12.60),
    new Vector3(-23.25, 0, -12.22),
    new Vector3(-23.95, 0, -11.65),
    new Vector3(-24.85, 0, -10.78),
    new Vector3(-26.35, 0, -9.85),
    new Vector3(-28.30, 0, -9.12),
    new Vector3(-30.90, 0, -8.52),
  ]);
  addRibbon(pb, hoseRunoff, 28, 0.56, 0, 0.0022);

  // Secondary splash runoff pooling softly near jets[2] nozzle base
  const nozzleSplash = new CatmullRomCurve3([
    new Vector3(-22.45, 0, -12.88),
    new Vector3(-23.08, 0, -12.35),
    new Vector3(-23.62, 0, -12.65),
  ]);
  addRibbon(pb, nozzleSplash, 10, 0.44, 0, 0.0024);

  // 2. Subtle permanent damp trickle from downspout splash-block along the granite plinth (`kind = 1`)
  const gutterTrickle = new CatmullRomCurve3([
    new Vector3(WALL_X + 0.52, 0, -14.78),
    new Vector3(WALL_X + 0.68, 0, -16.85),
    new Vector3(WALL_X + 0.62, 0, -19.80),
    new Vector3(WALL_X + 0.72, 0, -23.60),
  ]);
  addRibbon(pb, gutterTrickle, 18, 0.58, 1, 0.0020);

  // 3. Permanent contact AO darkening strip hugging the granite plinth & doorway threshold (`kind = 2`, uv.x=0 at wall)
  addQuad(pb, WALL_X + 0.06, -45.0, WALL_X + 0.68, CORNER_Z + 0.04, 2, 0.0028);
  addQuad(pb, WALL_X + 0.25, DOOR_Z - 1.48, WALL_X + 0.85, DOOR_Z + 1.48, 2, 0.0030);

  // 4. Soft radial contact shadows under the four A11 ground firefighter boots (`kind = 3`, gated by attack > 0.32)
  for (const [bx, bz, rx, rz] of [
    [-23.16, -12.66, 0.34, 0.26],
    [-23.62, -12.14, 0.34, 0.26],
    [-23.92, -12.34, 0.34, 0.26],
    [-24.30, -11.88, 0.34, 0.26],
  ]) {
    addQuad(pb, bx - rx, bz - rz, bx + rx, bz + rz, 3, 0.0032);
  }

  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(pb.pos), 3));
  geo.setAttribute('patchUv', new BufferAttribute(new Float32Array(pb.uv), 2));
  geo.setAttribute('patchKind', new BufferAttribute(new Float32Array(pb.kind), 1));
  geo.setIndex(pb.idx);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();

  const mesh = new Mesh(geo, mats.wetRunoffMat);
  mesh.name = 'laneway_wet_runoff';
  mesh.renderOrder = -1;

  const group = new Group();
  group.name = 'laneway_wet_paving';
  group.add(mesh);
  group.traverse((o) => {
    o.userData.evidence = 'invented';
    o.userData.basis = BASIS;
  });

  return { group, geometry: geo };
}
