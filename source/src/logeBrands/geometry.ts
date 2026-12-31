/**
 * P37 · Точные константы реальных кромок лож театра Salle Le Peletier и
 * процедурная замкнутая 3D-геометрия падающих обугленных щепок.
 *
 * Все координаты согласованы с:
 *   - src/theatre/auditorium.ts (TIERS)
 *   - src/theatre/geometry.ts (HALL_PLAN, horseshoeRightX)
 *   - src/theatre/heroBox.ts / src/finish/chisel.ts (hero_box, notch)
 *   - src/finish/survey.ts (portals, rows, seats)
 *   - src/finish/openings.ts (вырезы дверных проёмов на tier 0)
 *
 * Художественная реконструкция (evidence: 'invented').
 */
import { BufferAttribute, BufferGeometry } from 'three';
import type { Quality } from '../contracts/index';

export const HALL_BASE_HALF_W = 7.22;
export const HALL_CENTER_Z = 10.3;
export const HALL_REAR_RZ = 8.6;
export const FLANK_START_Z = 3.6;

/** Пять ярусов зала (снизу вверх: Baignoires, Tier 1..4). */
export const TIER_Y_FLOOR: readonly number[] = Object.freeze([-0.05, 3.10, 6.22, 9.32, 12.42]);
export const TIER_Y_RAIL: readonly number[] = Object.freeze([0.90, 4.05, 7.15, 10.25, 13.30]);
export const TIER_Y_SOFFIT: readonly number[] = Object.freeze([3.00, 6.08, 9.18, 12.28, 15.60]);
export const TIER_OFFSET: readonly number[] = Object.freeze([-0.10, 0.00, 0.18, 0.36, 0.52]);

/** Границы Z, исключающие закрытые простенки авансцены и задние лестничные проёмы. */
export const SAFE_Z_MIN = 3.74;
export const SAFE_Z_MAX = 15.18;

/** Исключённые зоны у проёмов west-pit / east-pit на ярусе 0 (z = 5.63, w = 1.48 ± наличники). */
export const PIT_PORTAL_Z_MIN = 4.50;
export const PIT_PORTAL_Z_MAX = 6.76;

/** Исключённая зона вокруг зарубки SITE.notch = [7.22, 4.05, 5.30] на ярусе 1 справа. */
export const HERO_NOTCH_Z = 5.30;
export const HERO_NOTCH_CLEAR_HALF_Z = 0.28;
export const HERO_BOX_Z_MIN = 3.6;
export const HERO_BOX_Z_MAX = 6.9;

/** Число треугольников на один инстанс для каждого уровня детализации. */
export const TRIS_PER_BRAND_HIGH = 14;
export const TRIS_PER_BRAND_LOW = 8;

/** Жёсткие потолки живых инстансов (high: 240×14=3360 ≤ 3500, low: 140×8=1120 ≤ 1200). */
export const MAX_INSTANCES_HIGH = 240;
export const MAX_INSTANCES_LOW = 140;

export interface ParapetEdgeSample {
  xLip: number;
  yRail: number;
  zLip: number;
  /** Единичная горизонтальная нормаль внутрь зрительного зала. */
  nx: number;
  nz: number;
  /** Единичная касательная вдоль кромки в сторону +Z. */
  tx: number;
  tz: number;
  /** Смещение от расчётной линии поручня к залу. */
  lipOffset: number;
}

/** Возвращает внутреннюю деревянную кромку поручня ложи для заданных (side, tier, z).
 *  side = 0 → отрицательный X (левый борт из зала, ближе к SITE.ignition),
 *  side = 1 → положительный X (правый борт). */
export function sampleParapetEdge(side: 0 | 1, tier: number, zRaw: number): ParapetEdgeSample {
  const t = tier < 0 ? 0 : tier > 4 ? 4 : tier;
  const offset = TIER_OFFSET[t]!;
  const yRail = TIER_Y_RAIL[t]!;
  const sign = side === 0 ? -1 : 1;
  const z = Math.max(FLANK_START_Z, Math.min(SAFE_Z_MAX + 0.3, zRaw));

  let xBase: number;
  let nx: number;
  let nz: number;

  if (z <= HALL_CENTER_Z) {
    xBase = sign * (HALL_BASE_HALF_W + offset);
    nx = -sign;
    nz = 0;
  } else {
    const rx = HALL_BASE_HALF_W + offset;
    const rz = HALL_REAR_RZ + offset;
    const dz = z - HALL_CENTER_Z;
    const sinT = Math.max(0, Math.min(0.999, dz / rz));
    const cosT = Math.sqrt(Math.max(0, 1 - sinT * sinT));
    xBase = sign * rx * cosT;
    // Нормаль к эллипсу внутрь зала: -grad(x²/rx² + dz²/rz²)
    const gx = -xBase / (rx * rx);
    const gz = -dz / (rz * rz);
    const len = Math.hypot(gx, gz) || 1;
    nx = gx / len;
    nz = gz / len;
  }

  // Касательная, ориентированная в сторону возрастания Z.
  let tx = -nz;
  let tz = nx;
  if (tz < 0) {
    tx = -tx;
    tz = -tz;
  }

  // В hero_box (правый борт, ярус 1, z ∈ [3.6, 6.9]) резной поручень chisel.ts
  // выступает внутрь до x ≈ 7.132 (~0.088 м от 7.22), поэтому смещаем кромку дальше.
  const inHeroBox = side === 1 && t === 1 && z >= HERO_BOX_Z_MIN && z <= HERO_BOX_Z_MAX;
  const lipOffset = inHeroBox ? 0.095 : 0.045;

  return {
    xLip: xBase + nx * lipOffset,
    yRail,
    zLip: z + nz * lipOffset,
    nx,
    nz,
    tx,
    tz,
    lipOffset,
  };
}

/** Консервативная верхняя огибающая пола и мебели партера (согласована с src/finish/survey.ts).
 *  Настил: -1.0 .. -0.67 м, спинки скамей: до -0.057 (pit) и +0.10..+0.556 (amphitheatre). */
export function parterreSafeY(x: number, z: number): number {
  const ax = Math.abs(x);
  // Для боковых проходов и зоны под ложами (|x| > 6.35) мебели нет, пол на -1.0 м.
  if (ax > 6.35) return -0.60;
  // Задний амфитеатр при z > 15.35 (наши очаги <= 15.18, но падающая щепка может чуть сместиться по +Z).
  if (z > 15.35) {
    const rise = Math.min(1, (z - 15.35) / 2.52);
    const benchTop = -0.057 + rise * 0.62;
    return Math.max(0.14, benchTop + 0.16);
  }
  // Для основного партера (z ∈ [4.46, 15.35]) верх спинок от -0.239 до -0.057.
  const rowLift = z > 8.16 ? ((z - 8.16) / (15.35 - 8.16)) * 0.182 : 0;
  const benchTop = -0.239 + rowLift;
  return Math.max(0.08, benchTop + 0.18);
}

/** Безопасная нижняя отметка, выше которой щепка должна полностью погаснуть и исчезнуть.
 *  Учитывает зазор до поручня нижнего яруса, а для яруса 0 — до скамей и пола партера. */
export function safeFloorY(tier: number, x: number, z: number): number {
  if (tier >= 1) {
    return TIER_Y_RAIL[tier - 1]! + 0.24;
  }
  return parterreSafeY(x, z);
}

/** Безопасный потолок для мелкой конвективной пыли (строго ниже софита своего яруса и купола). */
export function safeCeilingY(tier: number): number {
  const t = tier < 0 ? 0 : tier > 4 ? 4 : tier;
  if (t === 4) return 15.10;
  return TIER_Y_SOFFIT[t]! - 0.34;
}

/** Проверка попадания (side, tier, z) в запрещённую зону (простенки, проёмы, зарубка). */
export function isForbiddenEdgeZone(side: 0 | 1, tier: number, z: number): boolean {
  if (z < SAFE_Z_MIN || z > SAFE_Z_MAX) return true;
  if (tier === 0 && z >= PIT_PORTAL_Z_MIN && z <= PIT_PORTAL_Z_MAX) return true;
  if (side === 1 && tier === 1 && Math.abs(z - HERO_NOTCH_Z) < HERO_NOTCH_CLEAR_HALF_Z) return true;
  return false;
}

interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

function pushTri(
  pos: number[],
  nrm: number[],
  edge: number[],
  facet: number[],
  a: Vec3,
  b: Vec3,
  c: Vec3,
  ea: number,
  eb: number,
  ec: number,
  facetId: number,
  center: Vec3,
): void {
  const ux = b.x - a.x;
  const uy = b.y - a.y;
  const uz = b.z - a.z;
  const vx = c.x - a.x;
  const vy = c.y - a.y;
  const vz = c.z - a.z;
  let nx = uy * vz - uz * vy;
  let ny = uz * vx - ux * vz;
  let nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz) || 1;
  nx /= len;
  ny /= len;
  nz /= len;

  // Гарантируем наружную ориентацию нормали и порядка вершин относительно центра тяжести.
  const mx = (a.x + b.x + c.x) / 3 - center.x;
  const my = (a.y + b.y + c.y) / 3 - center.y;
  const mz = (a.z + b.z + c.z) / 3 - center.z;
  let p1 = a;
  let p2 = b;
  let p3 = c;
  let e1 = ea;
  let e2 = eb;
  let e3 = ec;
  if (nx * mx + ny * my + nz * mz < 0) {
    nx = -nx;
    ny = -ny;
    nz = -nz;
    p2 = c;
    p3 = b;
    e2 = ec;
    e3 = eb;
  }

  pos.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z);
  nrm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
  edge.push(e1, e2, e3);
  facet.push(facetId, facetId, facetId);
}

/**
 * Процедурная тонкая замкнутая 3D-геометрия щепки (локальные координаты в [-0.5, +0.5]).
 *   - `high`: 9-вершинный асимметричный клин (7? нет: 2×5 вершин - нет:
 *     пятиугольный клин с толстым обломанным торцом x=+0.5 и острым концом x=-0.5)
 *     → ровно **14** неиндексированных треугольников.
 *   - `low`: замкнутая треугольно-клиновидная щепка (6 вершин, 2×3?)
 *     → ровно **8** неиндексированных треугольников.
 *
 * Атрибуты:
 *   - `position` (vec3): локальные координаты в [-0.5, +0.5]
 *   - `normal`   (vec3): плоские единичные наружные нормали по граням
 *   - `aEdge`    (float): 1.0 на коротком обломанном ребре (x ≈ +0.5), 0.0 на корке/хвосте
 *   - `aFacet`   (float): уникальное число [0, 1] на грань для выразительного кувырка
 */
export function createBrandGeometry(quality: Quality): BufferGeometry {
  const pos: number[] = [];
  const nrm: number[] = [];
  const edge: number[] = [];
  const facet: number[] = [];

  if (quality === 'high') {
    // Пятиугольный клин (14 треугольников):
    // 0: острый холодный конец (сведён в общую вершину tip),
    // 2-3: короткий толстый обломанный торец с ярким оранжевым ребром (aEdge = 1.0).
    const center: Vec3 = { x: 0.05, y: 0.0, z: 0.0 };
    const tip: Vec3 = { x: -0.50, y: 0.0, z: -0.05 };
    const t: Vec3[] = [
      tip,
      { x: -0.06, y: 0.38, z: 0.48 },
      { x: 0.47, y: 0.50, z: 0.34 },
      { x: 0.50, y: 0.45, z: -0.28 },
      { x: -0.14, y: 0.30, z: -0.50 },
    ];
    const b: Vec3[] = [
      tip,
      { x: -0.06, y: -0.34, z: 0.44 },
      { x: 0.44, y: -0.48, z: 0.29 },
      { x: 0.48, y: -0.50, z: -0.31 },
      { x: -0.14, y: -0.32, z: -0.46 },
    ];

    // Верх (3 треуг.) — корка с лёгким прогревом только у плеча скола
    pushTri(pos, nrm, edge, facet, t[0]!, t[1]!, t[2]!, 0.0, 0.02, 0.36, 0.07, center);
    pushTri(pos, nrm, edge, facet, t[0]!, t[2]!, t[3]!, 0.0, 0.42, 0.40, 0.21, center);
    pushTri(pos, nrm, edge, facet, t[0]!, t[3]!, t[4]!, 0.0, 0.36, 0.02, 0.35, center);

    // Низ (3 треуг.) — тёмная корка
    pushTri(pos, nrm, edge, facet, b[0]!, b[2]!, b[1]!, 0.0, 0.34, 0.02, 0.51, center);
    pushTri(pos, nrm, edge, facet, b[0]!, b[3]!, b[2]!, 0.0, 0.38, 0.36, 0.63, center);
    pushTri(pos, nrm, edge, facet, b[0]!, b[4]!, b[3]!, 0.0, 0.02, 0.34, 0.77, center);

    // Боковая грань 0-1 (1 треуг.)
    pushTri(pos, nrm, edge, facet, t[0]!, b[1]!, t[1]!, 0.0, 0.02, 0.02, 0.14, center);
    // Боковая грань 1-2 (2 треуг.) — переход к торцу скола
    pushTri(pos, nrm, edge, facet, t[1]!, b[1]!, b[2]!, 0.04, 0.04, 0.62, 0.44, center);
    pushTri(pos, nrm, edge, facet, t[1]!, b[2]!, t[2]!, 0.04, 0.62, 0.68, 0.48, center);
    // Короткий обломанный торец 2-3 (2 треуг.) — ЯРКОЕ ОРАНЖЕВОЕ РЕБРО
    pushTri(pos, nrm, edge, facet, t[2]!, b[2]!, b[3]!, 1.0, 0.94, 0.96, 0.92, center);
    pushTri(pos, nrm, edge, facet, t[2]!, b[3]!, t[3]!, 1.0, 0.96, 1.0, 0.98, center);
    // Боковая грань 3-4 (2 треуг.) — переход от торца скола
    pushTri(pos, nrm, edge, facet, t[3]!, b[3]!, b[4]!, 0.66, 0.60, 0.03, 0.28, center);
    pushTri(pos, nrm, edge, facet, t[3]!, b[4]!, t[4]!, 0.66, 0.03, 0.03, 0.32, center);
    // Боковая грань 4-0 (1 треуг.)
    pushTri(pos, nrm, edge, facet, t[4]!, b[4]!, t[0]!, 0.02, 0.02, 0.0, 0.71, center);
  } else {
    // Low: замкнутая 6-вершинная клиновидная 3D-щепка (ровно 8 треугольников):
    // остриё (-0.5, 0, 0) + толстый обломанный торец (прямоугольник у x ≈ +0.5).
    // 4 боковые стороны до острия (4) + 2 треугольника торца скола (2) = 6,
    // добавим промежуточное ребро на верхней и нижней стороне = 2+2+4? Лучше:
    // треугольная призма с 6 вершинами:
    // верхняя грань (1), нижняя грань (1), 3 боковые стороны × 2 (6) = 8 треугольников!
    const t0: Vec3 = { x: -0.50, y: 0.14, z: -0.05 };
    const t1: Vec3 = { x: 0.48, y: 0.50, z: 0.46 };
    const t2: Vec3 = { x: 0.50, y: 0.44, z: -0.46 };
    const b0: Vec3 = { x: -0.50, y: -0.14, z: -0.05 };
    const b1: Vec3 = { x: 0.46, y: -0.48, z: 0.42 };
    const b2: Vec3 = { x: 0.48, y: -0.50, z: -0.50 };
    const center: Vec3 = { x: 0.16, y: 0.0, z: -0.02 };

    // 2 широкие грани корки
    pushTri(pos, nrm, edge, facet, t0, t1, t2, 0.0, 0.36, 0.36, 0.15, center);
    pushTri(pos, nrm, edge, facet, b0, b2, b1, 0.0, 0.36, 0.36, 0.62, center);
    // Сторона 0-1 (2 треуг.)
    pushTri(pos, nrm, edge, facet, t0, b0, b1, 0.0, 0.0, 0.55, 0.28, center);
    pushTri(pos, nrm, edge, facet, t0, b1, t1, 0.0, 0.55, 0.58, 0.34, center);
    // Короткий обломанный торец 1-2 (2 треуг.) — ЯРКОЕ ОРАНЖЕВОЕ РЕБРО
    pushTri(pos, nrm, edge, facet, t1, b1, b2, 1.0, 0.94, 0.96, 0.91, center);
    pushTri(pos, nrm, edge, facet, t1, b2, t2, 1.0, 0.96, 1.0, 0.97, center);
    // Сторона 2-0 (2 треуг.)
    pushTri(pos, nrm, edge, facet, t2, b2, b0, 0.56, 0.52, 0.0, 0.47, center);
    pushTri(pos, nrm, edge, facet, t2, b0, t0, 0.56, 0.0, 0.0, 0.53, center);
  }

  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('normal', new BufferAttribute(new Float32Array(nrm), 3));
  geo.setAttribute('aEdge', new BufferAttribute(new Float32Array(edge), 1));
  geo.setAttribute('aFacet', new BufferAttribute(new Float32Array(facet), 1));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}
