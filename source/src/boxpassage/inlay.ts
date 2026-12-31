/** A conjectural finish for the existing first-tier leaf. All dimensions here
 * are in the rotating leaf's frame. No extra meshes or moving parts. */
import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from 'three';
import { DOOR_LEAF_X0, DOOR_LEAF_X1 } from './collision';

type Corner = { p: Vector3; ink: number; u?: number; v?: number; n?: Vector3 };

class Faces {
  private xyz: number[] = [];
  private rgb: number[] = [];
  private uv: number[] = [];
  private normals: number[] = [];
  private color = new Color();

  tri(a: Corner, b: Corner, c: Corner): void {
    const normal = a.n ?? new Vector3().subVectors(b.p, a.p).cross(c.p.clone().sub(a.p)).normalize();
    for (const pt of [a, b, c]) {
      const { x, y, z } = pt.p;
      const n = pt.n ?? normal;
      const col = this.color.setHex(pt.ink);
      this.xyz.push(x, y, z);
      this.normals.push(n.x, n.y, n.z);
      this.uv.push(pt.u ?? 0, pt.v ?? 0);
      this.rgb.push(col.r, col.g, col.b);
    }
  }

  quad(a: Corner, b: Corner, c: Corner, d: Corner): void {
    this.tri(a, b, c);
    this.tri(a, c, d);
  }

  geometry(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.xyz, 3));
    g.setAttribute('color', new Float32BufferAttribute(this.rgb, 3));
    g.setAttribute('normal', new Float32BufferAttribute(this.normals, 3));
    g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
    return g;
  }
}

// Dress each straight member before batching. The long axis of the board
// follows v (including rails and the returns of the passage), never world up.
export function cutWalnut(part: BufferGeometry, index: number): void {
  part.computeBoundingBox();
  const dim = part.boundingBox!.getSize(new Vector3());
  const p = part.getAttribute('position');
  const uv = part.getAttribute('uv');
  const n = part.getAttribute('normal');
  const long = Math.max(dim.x, dim.z);
  const horizontal = long > 1.42 * dim.y;
  const alongZ = dim.z >= dim.x;
  // Rip narrow stiles from straight stock and reserve the cathedral figure
  // for the central leaf. Use a longer cut on the dado, away from the lock.
  const narrow = !horizontal && long <= 0.23;
  const origin = alongZ ? part.boundingBox!.min.z : part.boundingBox!.min.x;
  const offset = narrow ? 0.445 - origin / 0.46 + (index * 0.17) % 0.12 : (index * 0.3751) % 1;
  const length = long > 1.65 ? 2.14 : 1.23;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const flat = Math.abs(n.getY(i)) > 0.7;
    const across = Math.abs(n.getX(i)) > 0.7 ? z : x;
    let u = flat && alongZ ? x : across;
    let v = flat ? z : y;
    if (horizontal) {
      u = flat ? (alongZ ? x : z) : y;
      const end = Math.abs(alongZ ? n.getZ(i) : n.getX(i)) > 0.7;
      v = alongZ !== end ? z : x;
    }
    uv.setXY(i, u / 0.46 + offset, v / length + (index * 0.7124) % 1);
  }
}


// Shallow local cuts around both knuckles. Leave the full-width rebate
// between the hinges and leave the rear corner of each member untouched.
// The radius of a bearing does not change when the leaf turns about its axis.
export function knuckleRelief(
  timber: BufferGeometry, pivotZ: number, lower: number, upper: number, ink: number,
): BufferGeometry {
  timber.computeBoundingBox();
  const { min, max } = timber.boundingBox!;
  timber.dispose();
  const leaf = max.z < pivotZ;
  const faces = new Faces();
  function section(y: number, relieved: boolean): Corner[] {
    const pt = (x: number, z: number) => ({ p: new Vector3(x, y, z), ink });
    return [
      pt(min.x, min.z), pt(min.x, max.z),
      pt(max.x, relieved && leaf ? pivotZ - 0.0128 : max.z),
      pt(max.x, relieved && !leaf ? pivotZ + 0.0128 : min.z),
    ];
  }
  let base = section(min.y, false);
  faces.quad(base[3], base[2], base[1], base[0]);
  const reach = (y: number, cut: boolean) => {
    const next = section(y, cut);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      faces.quad(base[i], base[j], next[j], next[i]);
    }
    base = next;
  };
  for (const h of [lower, upper]) {
    reach(h - 0.084, false);
    reach(h - 0.074, true);
    reach(h + 0.074, true);
    reach(h + 0.084, false);
  }
  reach(max.y, false);
  faces.quad(base[0], base[1], base[2], base[3]);
  return faces.geometry();
}

// Paired, mitred fielding. Distance from the stile, half-thickness, cut colour.
// The narrow warm-olive fillet lies between a round and the bottom of the quirk.
const profile = [
  [0, 18, 0x402618], [2.4, 18, 0x583727], [5, 19.5, 0x83593b],
  [8, 19.9, 0x916447], [11, 18.8, 0x794a2c], [14, 14.5, 0x47271b],
  [16, 14.5, 0x503122], [17, 15.6, 0xa29453], [19, 15.6, 0xb6a467],
  [20.5, 14.5, 0x654634], [22, 8, 0x3b241a], [29, 8, 0x553522],
  [34, 9, 0x765038], [56, 15, 0x886143], [58, 15.5, 0x946747],
] as const;

export function fieldedPanel(y0: number, y1: number, zc: number, width: number): BufferGeometry {
  const faces = new Faces();
  const center = (DOOR_LEAF_X0 + DOOR_LEAF_X1) / 2;
  const z0 = zc - width / 2, z1 = zc + width / 2;
  for (const side of [1, -1]) {
    const ring = ([d, h, ink]: readonly number[]) => {
      const k = d / 1000, x = center + side * h / 1000;
      const at = (y: number, z: number) => ({ p: new Vector3(x, y, z), ink });
      return [at(y0 + k, z0 + k), at(y1 - k, z0 + k), at(y1 - k, z1 - k), at(y0 + k, z1 - k)];
    };
    const quad = (a: Corner, b: Corner, c: Corner, d: Corner) => {
      if (side > 0) faces.quad(a, b, c, d);
      else faces.quad(d, c, b, a);
    };
    let outer = ring(profile[0]);
    for (let i = 1; i < profile.length; i++) {
      const inner = ring(profile[i]);
      for (let j = 0; j < 4; j++) {
        const next = (j + 1) % 4;
        const uv = (p: Corner) => ({
          ...p, u: (j % 2 ? p.p.y : p.p.z) / 0.43,
          v: (j % 2 ? p.p.z : p.p.y) / 1.25 + j * 0.32,
        });
        quad(uv(outer[j]), uv(outer[next]), uv(inner[next]), uv(inner[j]));
      }
      outer = inner;
    }
    // Two neighbouring cuts opened like a book. Offset the lower field and
    // keep a little mismatch between the halves where the veneer was dressed.
    const front = (y: number, z: number, right: boolean): Corner => ({
      p: new Vector3(outer[0].p.x, y, z), ink: right ? 0x956c4a : 0x926848,
      u: Math.abs(z - zc) / 0.48 + (right ? 0.297 : 0.304) + (y0 < 4 ? 0.145 : 0),
      v: (y - y0) / 1.12 + (right ? 0.019 : 0.024) + (side < 0 ? 0.21 : 0),
    });
    const a = outer[0].p, b = outer[2].p;
    for (const right of [false, true]) {
      const lo = right ? zc : a.z, hi = right ? b.z : zc;
      quad(front(a.y, lo, right), front(b.y, lo, right), front(b.y, hi, right), front(a.y, hi, right));
    }
  }
  // Internal edge faces are the sides of the stiles and rails.
  return faces.geometry();
}

// Curved backplate, in millimetres above and below the spindle. Its upper
// shield carries the same three studs as the lintel, with room for screw heads.
const plate = [
  [-95, 6], [-93, 12], [-87, 17], [-76, 17], [-65, 13], [-57, 12],
  [-54, 16], [-34, 17], [-22, 20], [-17, 24], [-8, 27], [8, 27], [17, 24],
  [22, 20], [34, 17], [53, 16], [56, 12], [64, 13], [76, 17],
  [86, 16], [96, 11], [102, 12], [110, 25], [119, 34], [134, 35],
  [141, 31], [151, 17], [169, 15], [178, 9], [182, 4],
] as const;

export function leverAndPlate(y: number, z: number, high: boolean): BufferGeometry {
  const faces = new Faces();
  const at = (x: number, up: number, along: number) => new Vector3(x * .001, y + up * .001, z + along * .001);
  const border = (x: number, inset: number, ink: number) => {
    const edge = (s: number) => plate.map(([h, w]) => ({
      p: at(x, h * (1 - inset * 0.006), s * (w - inset)), ink,
    }));
    const l = edge(-1), r = edge(1);
    return { l, r, loop: l.concat([...r].reverse()) };
  };
  let surface = border(DOOR_LEAF_X1 * 1000, 0, 0x543723);
  for (let i = 1; i < plate.length; i++) {
    faces.quad(surface.r[i - 1], surface.r[i], surface.l[i], surface.l[i - 1]);
  }
  for (const [x, inset, ink] of [[2.4, 0, 0x8c5b2f], [4.8, 1.55, 0xe6c47f],
    [5.0, 2.4, 0xc08f4f], [4, 3.5, 0x956536]]) {
    const next = border(x, inset, ink);
    for (let i = 0; i < surface.loop.length; i++) {
      const k = (i + 1) % surface.loop.length;
      faces.quad(surface.loop[i], surface.loop[k], next.loop[k], next.loop[i]);
    }
    surface = next;
  }
  for (let i = 1; i < plate.length; i++) {
    faces.quad(surface.l[i - 1], surface.l[i], surface.r[i], surface.r[i - 1]);
  }

  // Turning in two axes with a forged quarter bend. Follow the tangent round
  // the elbow so the inner neck never folds. Creases along the ring profile
  // stay sharp, normals around a ring are smooth. Flat caps use a triangle fan.
  type Ring = { p: Vector3; ink: number }[];
  const ring = (n: number, x: number, up: number, along: number, ry: number, r: number,
    ink: number, angle = 0): Ring => {
    const ca = Math.cos(angle), sa = Math.sin(angle);
    return Array.from({ length: n }, (_, i) => {
      const a = 2 * Math.PI * i / n, side = r * Math.sin(a);
      return { p: at(x - side * sa, up + ry * Math.cos(a), along + side * ca), ink };
    });
  };
  function turn(cuts: Ring[]) {
    const n = cuts[0].length;
    for (let k = 1; k < cuts.length; k++) {
      const lo = cuts[k - 1], hi = cuts[k];
      const normals = lo.map((p, i) =>
        lo[(i + 1) % n].p.clone().sub(lo[(i + n - 1) % n].p)
          .cross(hi[i].p.clone().sub(p.p)).normalize());
      const pt = (r: Ring, i: number) => ({ ...r[i], n: normals[i] });
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        faces.quad(pt(lo, i), pt(lo, j), pt(hi, j), pt(hi, i));
      }
    }
    const end = cuts[cuts.length - 1];
    for (let j = 1; j < n - 1; j++) faces.tri(end[0], end[j], end[j + 1]);
  }

  const fine = high ? 12 : 8;
  const stud = (h: number, a: number, scale: number, iron: boolean) => {
    const colors = iron ? [0x482e1e, 0x896446, 0x40332a, 0x574637] : [0x613515, 0xe7c68b, 0x9a6c39, 0xe9c985];
    const steps = iron ? 8 : fine;
    turn([[4, 11], [6, 10], [7, 6.8], [10, 4.2]].map(([x, r], i) =>
      ring(steps, 4 + (x - 4) * scale, h, a, r * scale, r * scale, colors[i])));
  };
  stud(161, 0, 1, false);
  stud(126, -18, 1, false);
  stud(126, 18, 1, false);
  stud(73, 0, .52, true);
  stud(-77, 0, .52, true);

  const stem = [[4, 20.5, 0x61361c], [5.4, 20.5, 0x88552c], [8, 18, 0xe7c988],
    [8, 15.5, 0x77532e], [10, 14, 0xdbb878], [12, 10.5, 0x9d723f],
    [15.5, 10.5, 0xe2bb78], [17, 8.3, 0x8e5f30], [24, 7.3, 0xc29351]]
    .map(([x, r, ink]) => ring(fine, x, 0, 0, r, r, ink));
  const bends = high ? 5 : 3;
  for (let j = 1; j <= bends; j++) {
    const a = 0.5 * Math.PI * j / bends;
    stem.push(ring(fine, 24 + 16 * Math.sin(a), 0, 16 * (1 - Math.cos(a)), 7.3, 7.3, 0xcaa366, a));
  }
  // The player's sight line at y=4.10, z=4.957 lands exactly on the high
  // point at 40+7.5 mm from the pivot plane for both tessellations.
  for (const [s, h, ry, r, ink] of [
    [18, 0, 9, 7.5, 0xe7c482], [21, 0, 9, 7.5, 0xe0b467], [23, 0, 6, 5.4, 0x704626],
    [27, 0, 6, 5.4, 0xab8041], [31, 0, 7, 6.3, 0xd4b375], [42, 0, 9, 7.5, 0xe1c68c],
    [58, 0, 11, 7.5, 0xdac084], [68, 1, 10, 7.2, 0xc79f5b], [73, 2, 8, 6.5, 0x92622d],
    [75, 2, 9, 7.4, 0xe5c282], [78, 2, 9, 7.4, 0xe2c283], [80, 2, 6, 5.5, 0x77512c],
    [83, 2.5, 7, 6.5, 0xb9955b], [86, 3, 6, 6, 0xe4c887], [89, 3, 3, 3, 0xa37840],
  ]) stem.push(ring(fine, 40, h, s, ry, r, ink, Math.PI / 2));
  turn(stem);
  return faces.geometry();
}
