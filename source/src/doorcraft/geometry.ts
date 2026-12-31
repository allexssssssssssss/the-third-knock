/** A24 — Detailed 1850s French theatre exit carpentry, cast-bronze lantern housings,
 *  open door-leaf hardware, relief keystones, botanical ornament, and landing stair trim
 *  for all five Debret ground-floor portals (`src/doorcraft/geometry.ts`).
 *
 *  Strict non-intrusion invariant:
 *    - Clear opening `|u| < half - 0.078`, `h < top - 0.04`, `v in [-0.65, +3.60]` remains free.
 *    - Fanlight ellipse `(u/half)^2 + ((h-top)/arch)^2 < 1.02` remains free.
 *    - Existing lock/handle block at `t = len - 0.104, y = 0.97, b = -0.086` is framed, never duplicated.
 *    - Existing glowing glass cores (10 exterior + 5 interior) are enclosed in open cages with >80% clear glass. */
import type { BufferGeometry } from 'three';
import type { Quality } from '../contracts';
import { passageTop, portals, sconceInset, type Portal } from '../finish/survey';
import { CraftBuilder, leafPoint, portalDir, portalPoint, type SupportCheck } from './builder';

// Restrained mid-19th-century French opera house palette
const C_WALNUT = 0x3b1b15;
const C_WALNUT_DARK = 0x26100d;
const C_WALNUT_WARM = 0x4f261b;
const C_GILT = 0xdfb05b;
const C_GILT_RUB = 0xf2c976;
const C_GILT_DARK = 0x9c6e2d;
const C_BRONZE = 0x5c3e26;
const C_BRONZE_HI = 0x8b6238;
const C_STUCCO = 0xe7cfa0;
const C_STUCCO_SH = 0xcbb082;

export interface DoorCraftGeometries {
  readonly joinery: BufferGeometry;
  readonly gilt: BufferGeometry;
  readonly bronze: BufferGeometry;
  readonly stucco?: BufferGeometry;
  readonly supports: readonly SupportCheck[];
  readonly totalTriangles: number;
}

export function buildDoorCraftGeometries(q: Quality): DoorCraftGeometries {
  const high = q === 'high';
  const joinery = new CraftBuilder();
  const gilt = new CraftBuilder();
  const bronze = new CraftBuilder();
  const stucco = high ? new CraftBuilder() : joinery;
  const supports: SupportCheck[] = [];

  for (const door of portals) {
    buildPortal(door, high, joinery, gilt, bronze, stucco, supports);
  }

  const gJoin = joinery.build()!;
  const gGilt = gilt.build()!;
  const gBronze = bronze.build()!;
  const gStucco = high ? stucco.build()! : undefined;

  const totalTriangles =
    joinery.triangleCount +
    gilt.triangleCount +
    bronze.triangleCount +
    (high ? stucco.triangleCount : 0);

  return {
    joinery: gJoin,
    gilt: gGilt,
    bronze: gBronze,
    stucco: gStucco,
    supports,
    totalTriangles,
  };
}

function buildPortal(
  door: Portal,
  high: boolean,
  wood: CraftBuilder,
  gilt: CraftBuilder,
  bronze: CraftBuilder,
  stucco: CraftBuilder,
  supports: SupportCheck[],
): void {
  const { w, rise, key } = door;
  const half = w * 0.5;
  const H = passageTop(door) - door.floor;
  const top = H - 0.38;
  const isRear = key === 'rear';
  const isStairs = key === 'stairs';

  // Helper to convert vertical height inside doorway to soot fraction [0..1]
  const hFrac = (h: number) => Math.max(0, Math.min(1, h / (H + 0.35)));

  // 1. Threshold brass nosing strip (clear of doorway rays; front -0.612 clears open_door_leaves#5 at -0.610)
  gilt.box(door, 0, 0.032, -0.594, w + 0.125, 0.014, 0.036, C_GILT_RUB, 0.02, 0.9, 0.14);
  if (high) gilt.box(door, 0, 0.015, -0.616, w + 0.12, 0.020, 0.010, C_GILT_DARK, 0.01, 0.65, 0.0);

  // 2. Stepped entablature, frieze and dentils (zero coplanar shared planes)
  wood.box(door, 0, H + 0.008, -0.289, w + 0.55, 0.046, 0.034, C_WALNUT, hFrac(H + 0.008), 0.72, 0.0);
  wood.box(door, 0, H + 0.072, -0.285, w + 0.54, 0.084, 0.024, C_WALNUT_DARK, hFrac(H + 0.072), 0.35, 0.0);
  gilt.box(door, 0, H + 0.032, -0.306, w + 0.56, 0.014, 0.020, C_GILT_RUB, hFrac(H + 0.032), 0.95, 0.08);
  if (high) gilt.box(door, 0, H + 0.116, -0.308, w + 0.60, 0.016, 0.022, C_GILT, hFrac(H + 0.116), 0.92, 0.06);

  // Dentil course beneath existing gold cornice lip (v = -0.37)
  if (high) {
    const dCount = isRear ? 13 : 11;
    const dSpan = w + 0.44;
    for (let i = 0; i < dCount; i++) {
      const u = -dSpan * 0.5 + (i / (dCount - 1)) * dSpan;
      gilt.box(door, u, H + 0.114, -0.335, 0.056, 0.034, 0.038, C_GILT_RUB, hFrac(H + 0.114), 0.96, 0.06);
    }
    // Frieze rosettes flanking keystone
    for (const side of [-1, 1] as const) {
      const nRos = isRear ? 2 : 1;
      for (let i = 0; i < nRos; i++) {
        const sideOffset = side * (half * 0.46 + i * 0.30);
        if (Math.abs(sideOffset) > half + 0.12) continue;
        gilt.lathe(
          portalPoint(door, sideOffset, H + 0.072, -0.297),
          portalDir(door, 0, 0, -1),
          [
            [0.0, 0.026],
            [0.014, 0.016],
          ],
          6,
          C_GILT_RUB,
          hFrac(H + 0.072),
          0.95,
          0.08,
        );
      }
    }
  } else {
    gilt.box(door, 0, H + 0.116, -0.336, w + 0.52, 0.024, 0.030, C_GILT, hFrac(H + 0.116), 0.9, 0.05);
  }

  // The reverse face is now solid panelled joinery. A straight mahogany
  // bead continues round the house side, clear of the keystone and jambs.
  for (const side of [-1, 1] as const) {
    const span = half - .181;
    wood.box(door, side * (.132 + span * .5), H - .048, -.160, span, .043, .026, C_WALNUT, hFrac(H - .048), .72, 0);
    if (high) gilt.box(door, side * (.132 + span * .5), H - .067, -.176, span, .009, .012, C_GILT_RUB, hFrac(H - .067), .92, .1);
  }

  // 3. Sculpted Relief Keystone (seated flush on existing keystone front v = -0.250; zero coplanar faces)
  stucco.box(door, 0, H - 0.085, -0.271, 0.222, 0.260, 0.046, C_STUCCO, hFrac(H - 0.085), 0.78, 0.0);
  if (high) stucco.box(door, 0, H - 0.008, -0.285, 0.252, 0.070, 0.048, C_STUCCO_SH, hFrac(H - 0.008), 0.85, 0.0);
  gilt.box(door, 0, H - 0.095, -0.301, 0.145, 0.215, 0.014, C_GILT_DARK, hFrac(H - 0.095), 0.88, 0.06);
  // Central 3-lobed fluted palmette / acanthus boss
  gilt.box(door, 0, H - 0.082, -0.315, 0.056, 0.175, 0.018, C_GILT_RUB, hFrac(H - 0.082), 0.98, 0.10);
  if (high) {
    for (const side of [-1, 1] as const) {
      gilt.box(door, side * 0.044, H - 0.058, -0.311, 0.032, 0.125, 0.014, C_GILT, hFrac(H - 0.058), 0.94, 0.08, 0, 0, -side * 0.20);
      // Scrolled side volutes tucked cleanly into cheeks
      gilt.lathe(
        portalPoint(door, side * 0.094, H - 0.018, -0.278),
        portalDir(door, side, 0, 0),
        [
          [0, 0.024],
          [0.018, 0.020],
        ],
        6,
        C_GILT,
        hFrac(H - 0.018),
        0.92,
        0.08,
      );
    }
  }
  supports.push({ portalId: door.id, kind: 'keystone', point: portalPoint(door, 0, H - 0.088, -0.250), target: 'rail' });

  // 4. Botanical Spandrel Ornament (strictly outside arch ellipse, framing ivory lintel)
  if (high) {
    for (const side of [-1, 1] as const) {
      // Corner rosette seated on upper pilaster header block outside arch
      const rosU = side * (half + 0.083);
      const rosH = H - 0.088;
      gilt.lathe(
        portalPoint(door, rosU, rosH, -0.206),
        portalDir(door, 0, 0, -1),
        [
          [0.0, 0.040],
          [0.020, 0.016],
        ],
        6,
        C_GILT_RUB,
        hFrac(rosH),
        0.95,
        0.08,
      );
      if (isRear || isStairs) {
        // Curved laurel/acanthus sprig seated flush against upper ivory lintel band
        const sPts = isRear ? 3 : 2;
        for (let i = 0; i < sPts; i++) {
          const frac = i / Math.max(1, sPts - 1);
          const lu = side * (half * (0.48 + 0.34 * frac));
          const lh = H - 0.018 + 0.012 * Math.sin(frac * Math.PI);
          gilt.box(
            door,
            lu,
            lh,
            -0.285,
            0.095,
            0.020,
            0.012,
            i % 2 === 0 ? C_GILT_RUB : C_GILT,
            hFrac(lh),
            0.92,
            0.06,
            0,
            0,
            side * (0.22 - 0.36 * frac),
          );
        }
      }
    }
  } else {
    for (const side of [-1, 1] as const) {
      gilt.box(door, side * (half + 0.083), H - 0.088, -0.224, 0.064, 0.064, 0.018, C_GILT_RUB, hFrac(H - 0.088), 0.92, 0.06, 0, 0, Math.PI / 4);
    }
  }

  // 5. Status Crown above existing gold cornice (h_base = H + 0.189)
  // Carefully kept below baignoires soffit y = 3.00 for vestibule (floor=-0.41, H=2.95 -> h <= 0.46)
  if (isRear) {
    // Broken segmental pediment + matte stucco tympanum + gilt cresting (max h = H + 0.375 -> y = 2.915 < 3.00)
    stucco.box(door, 0, H + 0.252, -0.220, w * 0.78, high ? 0.125 : 0.128, 0.195, C_STUCCO, 0.94, 0.55, 0.0);
    if (high) wood.box(door, 0, H + 0.204, -0.322, w * 0.92, 0.032, 0.060, C_WALNUT, 0.92, 0.72, 0.0);
    for (const side of [-1, 1] as const) {
      const a0 = portalPoint(door, side * (w * 0.48), H + 0.224, -0.338);
      const a1 = portalPoint(door, side * 0.20, H + 0.354, -0.338);
      wood.link(a0, a1, 0.048, 0.076, C_WALNUT_WARM, 0.97, 0.85, 0.0);
      if (high) {
        const g0 = portalPoint(door, side * (w * 0.48), H + 0.246, -0.356);
        const g1 = portalPoint(door, side * 0.20, H + 0.374, -0.356);
        gilt.link(g0, g1, 0.022, 0.024, C_GILT_RUB, 0.99, 0.96, 0.06);
      }
    }
    // Central finial urn sitting cleanly in pediment break (max h = H + 0.39 -> y = 2.93 < 3.00)
    gilt.lathe(
      portalPoint(door, 0, H + 0.295, -0.315),
      [0, 1, 0],
      [
        [0.0, 0.056],
        [0.048, 0.042],
        [0.095, 0.018],
      ],
      high ? 6 : 4,
      C_GILT_RUB,
      1.0,
      0.95,
      0.06,
    );
    supports.push({ portalId: door.id, kind: 'crown', point: portalPoint(door, 0, H + 0.189, -0.22), target: 'rail' });
  } else if (isStairs) {
    // Moulded attic tablet + corner acroteria
    wood.box(door, 0, H + 0.238, -0.275, w * 0.72, 0.102, 0.115, C_WALNUT, 0.95, 0.70, 0.0);
    if (high) stucco.box(door, 0, H + 0.238, -0.330, w * 0.56, 0.064, 0.020, C_STUCCO, 0.96, 0.65, 0.0);
    gilt.box(door, 0, H + 0.292, -0.305, w * 0.78, 0.022, 0.088, C_GILT_RUB, 0.98, 0.95, 0.06);
    if (high) {
      for (const side of [-1, 1] as const) {
        gilt.box(door, side * (w * 0.42), H + 0.222, -0.320, 0.065, 0.070, 0.062, C_GILT, 0.95, 0.90, 0.05);
      }
    }
    supports.push({ portalId: door.id, kind: 'crown', point: portalPoint(door, 0, H + 0.189, -0.275), target: 'rail' });
  } else {
    // Restrained stepped cornice fillet for pit side exits
    wood.box(door, 0, H + 0.205, -0.295, w + 0.58, 0.036, 0.085, C_WALNUT, 0.95, 0.75, 0.0);
    gilt.box(door, 0, H + 0.226, -0.322, w + 0.60, 0.016, 0.056, C_GILT_RUB, 0.98, 0.92, 0.06);
    supports.push({ portalId: door.id, kind: 'crown', point: portalPoint(door, 0, H + 0.189, -0.295), target: 'rail' });
  }

  // 6. Both Sides: Pilaster Relief, Inner Reveal, Open Door Leaf Hardware, Lantern Cages, Handrails & Dado
  const landingOffset = isRear ? 0.18 : door.x > 0 ? -0.24 : 0.24;
  const landingSide: -1 | 1 = landingOffset > 0 ? -1 : 1;

  for (const side of [-1, 1] as const) {
    const stem = half * side;

    // 6a. Outer dark-wood casing & slim inner panel border preserving existing ivory pilaster face!
    // Pilaster inset front is -0.213 (3 mm BEHIND passages.ts gold strip at -0.216, 5.5 mm proud of ivory at -0.2075)
    // Shorten outer casing height by 4 mm so top never coplanar-clashes with existing pilaster top at H
    wood.box(door, stem + side * 0.190, (H - 0.002) * 0.5, -0.214, 0.038, H - 0.004, 0.032, C_WALNUT, 0.5, 0.65, 0.0);
    if (high) wood.box(door, stem + side * 0.100, top * 0.5, -0.209, 0.044, top - 0.52, 0.008, C_WALNUT_DARK, 0.5, 0.40, 0.0);
    // Pilaster vertical side frame moulding
    if (high) gilt.box(door, stem + side * 0.172, top * 0.5, -0.222, 0.014, top - 0.35, 0.018, C_GILT, 0.5, 0.90, 0.06);
    // Pilaster necking collar & plinth cap
    if (high) gilt.box(door, stem + side * 0.083, 0.312, -0.238, 0.256, 0.024, 0.056, C_GILT_RUB, 0.14, 0.94, 0.08);
    gilt.box(door, stem + side * 0.083, top - 0.142, -0.256, 0.292, 0.028, 0.078, C_GILT_RUB, hFrac(top - 0.142), 0.95, 0.08);

    // Inner dark-wood reveal liner & warm rubbed-gold inner bead (innermost face |u| = half - 0.074)
    if (high) wood.box(door, stem - side * 0.071, top * 0.5, -0.020, 0.008, top - 0.01, 0.265, C_WALNUT, 0.48, 0.55, 0.04);
    gilt.box(door, stem - side * 0.064, top * 0.5, -0.156, 0.012, top - 0.02, 0.018, C_GILT_RUB, 0.48, 0.95, 0.18);

    // Sculpted console corbel under cornice above pilaster capital
    if (high) {
      wood.box(door, stem + side * 0.083, top + 0.12, -0.246, 0.145, 0.205, 0.115, C_WALNUT_WARM, hFrac(top + 0.12), 0.72, 0.0);
      gilt.box(door, stem + side * 0.083, top + 0.145, -0.305, 0.068, 0.145, 0.022, C_GILT_RUB, hFrac(top + 0.145), 0.95, 0.08);
    }

    // 6b. Exterior Auditorium Lantern Housing around existing glowing cube (stem+side*0.33, 1.784, -0.33)
    const lx = stem + side * 0.33;
    const ly = 1.784;
    const lz = -0.33 + sconceInset(door, side);
    buildExteriorLantern(door, side, lx, ly, lz, high, bronze, gilt, supports);

    // 6c. Interior First-Landing Lantern Housing around existing cube
    if (side === landingSide) {
      const iu = landingSide * half * 0.71;
      const ih = rise + 1.77;
      const iv = 3.81;
      buildInteriorLantern(door, landingSide, iu, ih, iv, high, bronze, gilt, supports);
    }

    // 6d. Open Door Leaf Hardware & Bolection Panels (frames existing handle block, NEVER duplicates!)
    const theta = side * (key === 'pit' ? 1.375 : 1.272);
    const len = half - 0.032;
    // 3 turned brass paumelle barrel hinges bridging jamb to inner stile
    const hingeYs = high ? [0.28, top * 0.5, top - 0.26] : [0.36, top - 0.32];
    for (const hy of hingeYs) {
      const hOrigin = leafPoint(door, side, theta, 0.008, hy, -0.066);
      if (high) {
        gilt.lathe(
          hOrigin,
          [0, 1, 0],
          [
            [-0.056, 0.011],
            [0.056, 0.013],
            [0.072, 0.004],
          ],
          6,
          C_GILT_RUB,
          hFrac(hy),
          0.96,
          0.38,
        );
      } else {
        gilt.leafBox(door, side, theta, 0.008, hy, -0.066, 0.024, 0.115, 0.024, C_GILT_RUB, hFrac(hy), 0.96, 0.38);
      }
      // Leaf hinge strap seated cleanly 1 mm proud of front stile (-0.063) -> zero coplanar edge overlap!
      gilt.leafBox(door, side, theta, 0.044, hy, -0.067, 0.064, 0.028, 0.006, C_GILT, hFrac(hy), 0.90, 0.08);
    }
    supports.push({ portalId: door.id, kind: 'hinge', point: leafPoint(door, side, theta, 0.046, top * 0.5, -0.063), target: 'rail' });

    // Shaped cast-brass escutcheon plate framing existing lock/handle block (t = len - 0.104, y = 0.97, b = -0.086)
    gilt.leafBox(door, side, theta, len - 0.104, 0.97, -0.068, 0.086, 0.255, 0.008, C_GILT_RUB, 0.40, 0.96, 0.14);
    if (high) gilt.leafBox(door, side, theta, len - 0.104, 0.97, -0.074, 0.068, 0.215, 0.004, C_GILT_DARK, 0.40, 0.80, 0.08);
    // Curved French brass lever grip attached to existing block at y = 0.97, returning inward along leaf face
    const leverA = leafPoint(door, side, theta, len - 0.104, 0.97, -0.132);
    const leverB = leafPoint(door, side, theta, len - 0.212, 0.966, -0.136);
    gilt.link(leverA, leverB, 0.018, 0.018, C_GILT_RUB, 0.40, 0.98, 0.16);
    if (high) {
      gilt.lathe(
        leverB,
        portalDir(door, -side * Math.cos(theta), 0, side * Math.sin(theta)),
        [
          [0, 0.011],
          [0.022, 0.006],
        ],
        5,
        C_GILT_RUB,
        0.40,
        0.98,
        0.16,
      );
    }
    supports.push({ portalId: door.id, kind: 'escutcheon', point: leafPoint(door, side, theta, len - 0.104, 0.97, -0.1335), target: 'rail' });

    // Open bolection walnut panel FRAME (hollow inside — preserves real dark mahogany core from passages.ts!)
    const pMid = len * 0.5;
    const pW = Math.max(0.14, len - 0.20);
    const panels: Array<[number, number]> = [
      [0.21, 0.74],
      [0.98, top - 0.20],
    ];
    for (const [y0, y1] of panels) {
      if (y1 - y0 < 0.22) continue;
      const yc = (y0 + y1) * 0.5;
      const ph = y1 - y0;
      const bw = 0.020;
      // Top & bottom bolection rails
      wood.leafBox(door, side, theta, pMid, y0 + bw * 0.5, -0.036, pW, bw, 0.018, C_WALNUT_WARM, hFrac(y0), 0.78, 0.0);
      wood.leafBox(door, side, theta, pMid, y1 - bw * 0.5, -0.036, pW, bw, 0.018, C_WALNUT_WARM, hFrac(y1), 0.78, 0.0);
      // Side bolection stiles
      if (high) {
        wood.leafBox(door, side, theta, pMid - pW * 0.5 + bw * 0.5, yc, -0.036, bw, ph - bw * 2, 0.018, C_WALNUT_WARM, hFrac(yc), 0.78, 0.0);
        wood.leafBox(door, side, theta, pMid + pW * 0.5 - bw * 0.5, yc, -0.036, bw, ph - bw * 2, 0.018, C_WALNUT_WARM, hFrac(yc), 0.78, 0.0);
        gilt.leafBox(door, side, theta, pMid, y0 + 0.022, -0.046, pW - 0.04, 0.008, 0.010, C_GILT, hFrac(y0), 0.92, 0.08);
        gilt.leafBox(door, side, theta, pMid, y1 - 0.022, -0.046, pW - 0.04, 0.008, 0.010, C_GILT, hFrac(y1), 0.92, 0.08);
      }
    }

    // Burnished brass kickplate along bottom rail & meeting-edge astragal bead
    gilt.leafBox(door, side, theta, len * 0.5, 0.105, -0.058, len - 0.08, 0.11, 0.008, C_GILT_DARK, 0.05, 0.85, 0.04);
    if (high) gilt.leafBox(door, side, theta, len - 0.004, top * 0.5, -0.028, 0.014, top - 0.045, 0.062, C_GILT, 0.45, 0.90, 0.10);

    // 6e. Leading Handrail Brackets & Turned End-Knobs + Dado Rail Cap inside tunnel
    const railU = stem - side * 0.089;
    const dadoU = stem - side * 0.035;
    const tunnelWallU = stem - side * 0.003;
    const vStart = 1.0;
    const vEnd = 3.24;
    const bFracs = high ? [0.10, 0.50, 0.90] : [0.20, 0.80];
    for (const f of bFracs) {
      const bv = vStart + (vEnd - vStart) * f;
      const bh = 0.976 + rise * f;
      const mountY = bh - 0.048;
      // Below h=1.11 the wainscoting face is dadoU; above h=1.11 anchor straight into the stone tunnel wall!
      const mountU = mountY <= 1.105 ? dadoU : tunnelWallU;
      const wallPt = portalPoint(door, mountU, mountY, bv);
      const railPt = portalPoint(door, railU, bh - 0.029, bv);
      bronze.link(wallPt, railPt, 0.016, 0.018, C_BRONZE_HI, hFrac(bh), 0.90, 0.42);
      if (high) {
        bronze.lathe(
          wallPt,
          portalDir(door, -side, 0, 0),
          [
            [0, 0.026],
            [0.010, 0.020],
          ],
          5,
          C_GILT,
          hFrac(bh),
          0.92,
          0.38,
        );
      }
      supports.push({ portalId: door.id, kind: 'handrail_bracket', point: wallPt, target: 'stone' });
    }
    // Turned brass handrail end-knobs bedded 6-8 mm inside handrail endpoints (vStart=1.0, vEnd=3.24)
    if (high) {
      for (const endV of [vStart, vEnd]) {
        const isStart = endV === vStart;
        const endH = 0.976 + rise * (isStart ? 0 : 1);
        gilt.lathe(
          portalPoint(door, railU, endH, endV),
          portalDir(door, 0, 0, isStart ? -1 : 1),
          [
            [-0.008, 0.024],
            [0.024, 0.026],
            [0.042, 0.012],
          ],
          6,
          C_GILT_RUB,
          hFrac(endH),
          0.96,
          0.54,
        );
      }
    } else {
      gilt.box(door, railU, 0.976, vStart + 0.004, 0.062, 0.062, 0.044, C_GILT_RUB, hFrac(0.976), 0.96, 0.54);
    }

    // Dado rail cap seated on wainscoting top (h = 1.11, inner face dadoU); shortened to avoid coplanar ends
    wood.box(door, stem - side * 0.022, 1.124, 1.85, 0.048, 0.034, 3.78, C_WALNUT_WARM, 0.42, 0.78, 0.30);
    if (high) gilt.box(door, stem - side * 0.043, 1.124, 1.85, 0.010, 0.016, 3.74, C_GILT, 0.42, 0.92, 0.46);
  }

  // 7. Bind the runner at the foot of each riser. The four rising
  // flights have six such corners between seven carpeted treads.
  // At the vestibule the first riser is the end of the entry paving.
  if (high) {
    for (let j = 0; j < (isRear ? 7 : 6); j++) {
      const h = rise * (j + 1) / 7;
      // Passage tread boxes overlap in plan by 27 mm (350 on 323).
      const riser = isRear ? (j === 0 ? 0.98 : 1.33 + (j - 1) * 0.323) : 0.98 + (j + 1) * 0.323;
      gilt.stairRod(door, h, riser, hFrac(h + 0.019));
    }
  }
}

function buildExteriorLantern(
  door: Portal,
  side: -1 | 1,
  u: number,
  h: number,
  v: number,
  high: boolean,
  bronze: CraftBuilder,
  gilt: CraftBuilder,
  supports: SupportCheck[],
): void {
  // Existing glass core: 0.112 x 0.265 x 0.126 -> half (0.056, 0.1325, 0.063)
  // Place 4 slender corner mullions strictly outside glass core (0.062 x 0.069) leaving >80% open glass!
  const mx = 0.062;
  const mz = 0.069;
  const barW = high ? 0.011 : 0.013;
  const botH = h - 0.140;
  const topH = h + 0.140;

  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      bronze.link(
        portalPoint(door, u + sx * mx, botH, v + sz * mz),
        portalPoint(door, u + sx * mx, topH, v + sz * mz),
        barW,
        barW,
        C_BRONZE_HI,
        0.70,
        0.92,
        0.34,
      );
    }
  }

  // Lower & upper perimeter gallery bands around glass core (butt-jointed -> zero coplanar corners!)
  if (high) {
    for (const [ry, bw, bh, cHex, edge] of [
      [botH, 0.018, 0.018, C_BRONZE, 0.85],
      [topH, 0.020, 0.018, C_BRONZE_HI, 0.90],
    ] as const) {
      bronze.box(door, u, ry, v - mz, mx * 2 - bw, bh, bw, cHex, 0.72, edge, 0.30);
      bronze.box(door, u, ry, v + mz, mx * 2 - bw, bh, bw, cHex, 0.72, edge, 0.30);
      bronze.box(door, u - mx, ry, v, bw, bh, mz * 2 + bw, cHex, 0.72, edge, 0.30);
      bronze.box(door, u + mx, ry, v, bw, bh, mz * 2 + bw, cHex, 0.72, edge, 0.30);
    }
    // Thin gold beading on upper & lower lantern rims
    gilt.box(door, u, botH - 0.010, v - mz - 0.004, mx * 2 + 0.020, 0.008, 0.008, C_GILT_RUB, 0.70, 0.96, 0.44);
    gilt.box(door, u, topH + 0.010, v - mz - 0.004, mx * 2 + 0.024, 0.008, 0.008, C_GILT_RUB, 0.75, 0.96, 0.44);
  } else {
    gilt.box(door, u, botH, v - mz, mx * 2 + 0.016, 0.018, 0.018, C_GILT_RUB, 0.72, 0.92, 0.40);
    gilt.box(door, u, topH, v - mz, mx * 2 + 0.016, 0.018, 0.018, C_GILT_RUB, 0.72, 0.92, 0.40);
  }

  // Full-height cast-bronze backplate (h in [1.425, 1.970]) anchored to real open_door_leaves pilaster
  // via transverse cross-brackets spanning u = stem + side * 0.165 .. u (zero floating lamps on vestibule/pit!)
  const stem = door.w * 0.5 * side;
  const uPilaster = stem + side * 0.165;
  const crossMidU = (uPilaster + u) * 0.5;
  const crossSpan = Math.abs(u - uPilaster) + 0.020;

  bronze.box(door, u, 1.6975, -0.095, 0.138, 0.545, 0.026, C_BRONZE, 0.68, 0.78, 0.0);
  // Mid main cross-bracket + upper tie arm on BOTH high & low (3rd lower tie on high)
  bronze.box(door, crossMidU, 1.605, -0.099, crossSpan, 0.052, 0.022, C_BRONZE_HI, 0.66, 0.88, 0.0);
  bronze.box(door, crossMidU, 1.948, -0.097, crossSpan, 0.030, 0.020, C_BRONZE_HI, 0.76, 0.88, 0.0);
  if (high) {
    bronze.box(door, crossMidU, 1.440, -0.097, crossSpan, 0.030, 0.020, C_BRONZE_HI, 0.62, 0.88, 0.0);
  }
  // Curved scroll stay supporting existing bracket console (top y=1.6395, back v=-0.085)
  bronze.link(
    portalPoint(door, u, 1.44, -0.105),
    portalPoint(door, u, 1.572, v - 0.015),
    0.028,
    0.032,
    C_BRONZE,
    0.64,
    0.88,
    0.0,
  );
  // Upper wall stay arm anchoring top cap to backplate (BOTH high & low!)
  bronze.link(
    portalPoint(door, u, 1.948, -0.100),
    portalPoint(door, u, 1.948, v + 0.074),
    0.022,
    0.024,
    C_BRONZE,
    0.76,
    0.88,
    0.0,
  );

  // Stepped French ventilator hood & turned brass finial above existing cap (top y = 1.9745)
  bronze.box(door, u, 1.9915, v, 0.124, 0.036, 0.128, C_BRONZE, 0.78, 0.85, 0.18);
  if (high) {
    bronze.box(door, u, 2.022, v, 0.082, 0.028, 0.086, C_BRONZE_HI, 0.80, 0.90, 0.22);
    gilt.lathe(
      portalPoint(door, u, 2.036, v),
      [0, 1, 0],
      [
        [0.0, 0.034],
        [0.044, 0.022],
        [0.088, 0.006],
      ],
      6,
      C_GILT_RUB,
      0.82,
      0.96,
      0.30,
    );
  } else {
    gilt.box(door, u, 2.032, v, 0.048, 0.056, 0.048, C_GILT_RUB, 0.82, 0.96, 0.30);
  }

  // Record grounding check on exact outer face of real open_door_leaves pilaster (u = stem + side * 0.177)
  supports.push({ portalId: door.id, kind: `ext_lantern_pilaster_${side}`, point: portalPoint(door, stem + side * 0.177, 1.605, -0.097), target: 'rail' });
  supports.push({ portalId: door.id, kind: `ext_lantern_console_${side}`, point: portalPoint(door, u, 1.605, -0.085), target: 'rail' });
}

function buildInteriorLantern(
  door: Portal,
  side: -1 | 1,
  u: number,
  h: number,
  v: number,
  high: boolean,
  bronze: CraftBuilder,
  gilt: CraftBuilder,
  supports: SupportCheck[],
): void {
  // Existing landing lamp cube: 0.098 x 0.233 x 0.10 -> half (0.049, 0.1165, 0.050)
  // Real inner stone wall face is at uWall = side * (half - 0.003)
  const uWall = side * (door.w * 0.5 - 0.003);
  const mx = 0.055;
  const mz = 0.056;
  const botH = h - 0.123;
  const topH = h + 0.123;

  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      bronze.link(
        portalPoint(door, u + sx * mx, botH, v + sz * mz),
        portalPoint(door, u + sx * mx, topH, v + sz * mz),
        0.010,
        0.010,
        C_BRONZE_HI,
        0.72,
        0.92,
        0.40,
      );
    }
  }
  if (high) {
    for (const ry of [botH, topH]) {
      bronze.box(door, u, ry, v - mz, mx * 2 - 0.014, 0.016, 0.014, C_BRONZE, 0.72, 0.88, 0.36);
      bronze.box(door, u, ry, v + mz, mx * 2 - 0.014, 0.016, 0.014, C_BRONZE, 0.72, 0.88, 0.36);
      bronze.box(door, u - mx, ry, v, 0.014, 0.016, mz * 2 + 0.014, C_BRONZE, 0.72, 0.88, 0.36);
      bronze.box(door, u + mx, ry, v, 0.014, 0.016, mz * 2 + 0.014, C_BRONZE, 0.72, 0.88, 0.36);
    }
  } else {
    // Solid lower perimeter collar tying all 4 mullions on low quality (fixes 3.47 mm loose mullions!)
    bronze.box(door, u, botH, v, mx * 2 + 0.014, 0.018, mz * 2 + 0.016, C_BRONZE, 0.72, 0.88, 0.30);
  }
  // Hood & small finial (widened on low so all 4 mullions seat cleanly inside!)
  bronze.box(door, u, topH + 0.020, v, high ? 0.104 : 0.128, 0.028, high ? 0.106 : 0.130, C_BRONZE, 0.76, 0.85, 0.24);
  if (high) {
    gilt.lathe(
      portalPoint(door, u, topH + 0.034, v),
      [0, 1, 0],
      [
        [0, 0.026],
        [0.052, 0.006],
      ],
      6,
      C_GILT_RUB,
      0.78,
      0.96,
      0.34,
    );
  }

  // Wall backplate & bracket arm + diagonal brace anchored straight into the real stone tunnel wall
  bronze.box(door, uWall, h, v, 0.020, 0.26, 0.11, C_BRONZE, 0.72, 0.75, 0.18);
  bronze.link(portalPoint(door, uWall, botH - 0.005, v), portalPoint(door, u, botH - 0.005, v), 0.020, 0.020, C_BRONZE_HI, 0.70, 0.90, 0.32);
  bronze.link(portalPoint(door, uWall, topH + 0.004, v), portalPoint(door, u, topH + 0.004, v), 0.016, 0.016, C_BRONZE_HI, 0.74, 0.90, 0.30);
  if (high) {
    bronze.link(portalPoint(door, uWall, botH - 0.095, v), portalPoint(door, u, botH - 0.005, v), 0.016, 0.016, C_BRONZE_HI, 0.68, 0.88, 0.28);
  }

  supports.push({ portalId: door.id, kind: 'int_lantern_wall', point: portalPoint(door, uWall, h, v), target: 'stone' });
}
