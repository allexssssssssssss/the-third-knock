/**
 * P37 · Разреженные очаги на кромках лож, чтение BoxFronts.field (только R и
 * приглушённый G; B/A игнорируются) и детерминированная безсостоянческая баллистика
 * с тяжестью, сопротивлением воздуха, кувырком, холодным хвостом и мелкой пылью.
 *
 * Нулевые аллокации в горячем цикле `populateInstances`.
 */
import { LINE_CELLS, LINE_FAR, LINE_NEAR } from '../fireline/index';
import { TIER_COUNT } from '../tierheat/index';
import type { Quality } from '../contracts/index';
import {
  MAX_INSTANCES_HIGH,
  MAX_INSTANCES_LOW,
  isForbiddenEdgeZone,
  safeCeilingY,
  safeFloorY,
  sampleParapetEdge,
} from './geometry';

export const EXPECTED_FIELD_LENGTH = 2 * TIER_COUNT * LINE_CELLS * 4; // 1280
const STRIDE = LINE_CELLS * 4;
const GRAVITY = 9.81;
const INV_CELL_SPAN = LINE_CELLS / (LINE_FAR - LINE_NEAR);

/** Виды инстансов (передаются в шейдер в `aMeta.x`). */
export const KIND_BRAND = 0;
export const KIND_TAIL = 1;
export const KIND_DUST = 2;

export interface PocketSpec {
  readonly id: number;
  readonly side: 0 | 1;
  readonly tier: number;
  readonly z: number;
  readonly xLip: number;
  readonly yRail: number;
  readonly zLip: number;
  readonly nx: number;
  readonly nz: number;
  readonly tx: number;
  readonly tz: number;
  readonly cellU: number;
  /** Порог активации (ниже у сцены и слева — раньше вспыхивает). */
  readonly threshold: number;
  readonly burstPeriod: number;
  readonly burstDuty: number;
  readonly burstPhase: number;
  readonly seed: number;
}

export interface PocketDrive {
  active: boolean;
  drive: number;
  flameRatio: number;
  rEff: number;
  gEff: number;
}

/** Детерминированный целочисленный хэш → [0, 1). */
export function hash01(a: number, b = 0, c = 0): number {
  let h = Math.imul(a | 0, 374761393);
  h = (h + Math.imul(b | 0, 668265263)) | 0;
  h = (h + Math.imul(c | 0, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}

function clamp01(x: number): number {
  if (!Number.isFinite(x) || x <= 0) return 0;
  return x >= 1 ? 1 : x;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

/**
 * Единая композиция из 56 разреженных очагов для обоих уровней детализации:
 *   - ярусы 1..4: по 6 очагов на борт (в обход hero_notch справа на ярусе 1)
 *   - ярус 0:     по 4 очага на борт (полностью в обход west-pit / east-pit [4.50, 6.76])
 */
export function buildPockets(): readonly PocketSpec[] {
  const list: PocketSpec[] = [];
  const baseUpperZ = [4.15, 5.95, 7.65, 9.45, 11.75, 14.15];
  const baseGroundZ = [4.08, 7.55, 10.65, 13.75];
  let id = 0;

  for (let tier = 0; tier < TIER_COUNT; tier++) {
    const zs = tier === 0 ? baseGroundZ : baseUpperZ;
    for (const side of [0, 1] as const) {
      for (let idx = 0; idx < zs.length; idx++) {
        const s0 = hash01(tier * 31 + side * 17 + idx * 7, 101, 13);
        const s1 = hash01(tier * 43 + side * 23 + idx * 11, 211, 29);
        const s2 = hash01(tier * 59 + side * 29 + idx * 19, 307, 41);

        let z = zs[idx]! + (s0 - 0.5) * (tier === 0 ? 0.24 : 0.36);
        // Дополнительный безопасный отвод от hero_notch [7.22, 4.05, 5.30]
        if (side === 1 && tier === 1 && Math.abs(z - 5.30) < 0.36) {
          z = z < 5.30 ? 4.86 : 5.74;
        }
        // На ярусе 0 строго обходим вырезы проёмов west-pit / east-pit
        if (tier === 0 && z >= 4.48 && z <= 6.78) {
          z = z < 5.63 ? 4.12 : 7.30;
        }
        if (isForbiddenEdgeZone(side, tier, z)) continue;

        const edge = sampleParapetEdge(side, tier, z);
        const cellU = Math.max(0, Math.min(LINE_CELLS - 1, (z - LINE_NEAR) * INV_CELL_SPAN - 0.5));
        const zNorm = clamp01((z - 3.6) / (15.2 - 3.6));
        // С одной стороны (side = 0, ближе к очагу сцены X=-2.4) и ближе к сцене (малое z) — раньше.
        const threshold = 0.028 + 0.032 * zNorm + (side === 1 ? 0.018 : 0.0) + 0.012 * s1;
        const burstPeriod = 4.6 + s1 * 2.6;
        const burstDuty = 0.44 + s2 * 0.20;
        // Фаза сдвинута раньше для левого борта и передних лож.
        const burstPhase = (side === 0 ? 0.0 : 0.35) + zNorm * 0.65 + s0 * 1.9;

        list.push({
          id: id++,
          side,
          tier,
          z,
          xLip: edge.xLip,
          yRail: edge.yRail,
          zLip: edge.zLip,
          nx: edge.nx,
          nz: edge.nz,
          tx: edge.tx,
          tz: edge.tz,
          cellU,
          threshold,
          burstPeriod,
          burstDuty,
          burstPhase,
          seed: s0,
        });
      }
    }
  }
  return Object.freeze(list);
}

/** Читает только текущий кадр `BoxFronts.field` для конкретного очага.
 *  Используется локальный R; только для тлеющих поверхностей допустим приглушённый G.
 *  B и A полностью игнорируются. */
export function samplePocketDrive(
  field: Float32Array,
  pocket: PocketSpec,
  scale: number,
  upper: number,
  out: PocketDrive,
): PocketDrive {
  out.active = false;
  out.drive = 0;
  out.flameRatio = 0;
  out.rEff = 0;
  out.gEff = 0;

  if (!Number.isFinite(scale) || scale <= 0.001) return out;
  if (!(field instanceof Float32Array) || field.length < EXPECTED_FIELD_LENGTH) return out;

  const s = clamp01(scale);
  const uMask = pocket.tier >= 3 ? (Number.isFinite(upper) ? clamp01(upper) : 0) : 1;
  if (uMask <= 0.001) return out;

  const k0 = Math.floor(pocket.cellU);
  const k1 = k0 < LINE_CELLS - 1 ? k0 + 1 : k0;
  const f = pocket.cellU - k0;
  const rowOff = (pocket.side * TIER_COUNT + pocket.tier) * STRIDE;
  const i0 = rowOff + k0 * 4;
  const i1 = rowOff + k1 * 4;

  const r0 = field[i0]!;
  const r1 = field[i1]!;
  const g0 = field[i0 + 1]!;
  const g1 = field[i1 + 1]!;

  const r = Number.isFinite(r0) && Number.isFinite(r1) ? clamp01(r0 + (r1 - r0) * f) : 0;
  const g = Number.isFinite(g0) && Number.isFinite(g1) ? clamp01(g0 + (g1 - g0) * f) : 0;

  const rEff = r * s * uMask;
  // Приглушённый вклад тлеющих поверхностей из G (при R=0 и G>0.08 — редкие тусклые угли).
  const gEff = smoothstep(0.08, 0.55, g) * g * s * uMask * 0.30;
  const drive = rEff > gEff ? rEff : gEff;

  if (drive <= pocket.threshold) return out;

  out.active = true;
  out.drive = drive;
  out.rEff = rEff;
  out.gEff = gEff;
  out.flameRatio = rEff / Math.max(1e-5, rEff + gEff * 0.85);
  return out;
}

/** Оценка вертикальной позиции щепки с линейным сопротивлением воздуха. */
function ballisticsY(y0: number, vY0: number, drag: number, tau: number): number {
  const vTerm = GRAVITY / drag;
  return y0 - vTerm * tau + ((vY0 + vTerm) / drag) * (1 - Math.exp(-drag * tau));
}

function ballisticsVY(vY0: number, drag: number, tau: number): number {
  const vTerm = GRAVITY / drag;
  return -vTerm + (vY0 + vTerm) * Math.exp(-drag * tau);
}

/** Кватернион из углов Эйлера (ZYX) напрямую в `out[o..o+3]`, без аллокаций. */
function writeEulerQuat(
  out: Float32Array,
  o: number,
  ax: number,
  ay: number,
  az: number,
): void {
  const cx = Math.cos(ax * 0.5);
  const sx = Math.sin(ax * 0.5);
  const cy = Math.cos(ay * 0.5);
  const sy = Math.sin(ay * 0.5);
  const cz = Math.cos(az * 0.5);
  const sz = Math.sin(az * 0.5);
  out[o] = sx * cy * cz - cx * sy * sz;
  out[o + 1] = cx * sy * cz + sx * cy * sz;
  out[o + 2] = cx * cy * sz - sx * sy * cz;
  out[o + 3] = cx * cy * cz + sx * sy * sz;
}

/** Кватернион, выравнивающий локальную ось +X вдоль направления `(dx, dy, dz)`. */
function writeDirQuat(out: Float32Array, o: number, dx: number, dy: number, dz: number): void {
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-6) {
    out[o] = 0;
    out[o + 1] = 0;
    out[o + 2] = 0;
    out[o + 3] = 1;
    return;
  }
  const vx = dx / len;
  const vy = dy / len;
  const vz = dz / len;
  // Поворот вектора (1, 0, 0) в (vx, vy, vz)
  const dot = vx;
  if (dot < -0.9995) {
    out[o] = 0;
    out[o + 1] = 0;
    out[o + 2] = 1;
    out[o + 3] = 0;
    return;
  }
  const s = Math.sqrt((1 + dot) * 2);
  const invS = 1 / s;
  // cross((1,0,0), (vx,vy,vz)) = (0, -vz, vy)
  out[o] = 0;
  out[o + 1] = -vz * invS;
  out[o + 2] = vy * invS;
  out[o + 3] = s * 0.5;
}

export interface InstanceBuffers {
  readonly pos: Float32Array;
  readonly quat: Float32Array;
  readonly scale: Float32Array;
  readonly state: Float32Array;
  readonly meta: Float32Array;
  /** Отладочная/тестовая запись идентификатора очага и яруса (опциональна, 0 аллокаций). */
  readonly pocketIds?: Int16Array;
}

export interface PopulateStats {
  count: number;
  brands: number;
  tails: number;
  dust: number;
}

const SCRATCH_DRIVE: PocketDrive = { active: false, drive: 0, flameRatio: 0, rEff: 0, gEff: 0 };

/**
 * Заполняет переиспользуемые буферы инстансов исключительно по текущему кадру
 * `(field, seconds, scale, upper)`. Полностью детерминирована при любом направлении времени.
 *
 * Возвращает точное число живых инстансов (всегда ≤ MAX_INSTANCES_HIGH / LOW).
 */
export function populateInstances(
  quality: Quality,
  pockets: readonly PocketSpec[],
  field: Float32Array,
  seconds: number,
  scale: number,
  upper: number,
  buf: InstanceBuffers,
  statsOut?: PopulateStats,
): number {
  const high = quality === 'high';
  const maxInstances = high ? MAX_INSTANCES_HIGH : MAX_INSTANCES_LOW;
  const maxBrandsPerPocket = high ? 3 : 2;
  const time = Number.isFinite(seconds) ? seconds : 0;

  let count = 0;
  let brands = 0;
  let tails = 0;
  let dust = 0;

  if (!Number.isFinite(scale) || scale <= 0.001 || !(field instanceof Float32Array) || field.length < EXPECTED_FIELD_LENGTH) {
    if (statsOut) {
      statsOut.count = 0;
      statsOut.brands = 0;
      statsOut.tails = 0;
      statsOut.dust = 0;
    }
    return 0;
  }

  const pos = buf.pos;
  const quat = buf.quat;
  const scl = buf.scale;
  const st = buf.state;
  const meta = buf.meta;
  const pocketIds = buf.pocketIds;

  // Первый проход: считаем активные очаги и выбираем разреженные слоты единой композиции.
  for (let p = 0; p < pockets.length && count < maxInstances; p++) {
    const pk = pockets[p]!;
    const d = samplePocketDrive(field, pk, scale, upper, SCRATCH_DRIVE);
    if (!d.active) continue;

    // Разреженные всплески с паузами — зависят только от `seconds` (идентично при перемотке).
    const normDrive = clamp01((d.drive - pk.threshold) / Math.max(0.18, 0.58 - pk.threshold));
    const duty = Math.min(0.92, pk.burstDuty + normDrive * 0.24);
    const activeSlots = normDrive > 0.52 ? maxBrandsPerPocket : normDrive > 0.22 ? Math.min(2, maxBrandsPerPocket) : 1;

    // Сохраняем параметры ведущей щепки очага для привязки холодного хвоста.
    let leadActive = false;
    let leadTau = 0;
    let leadLife = 0;
    let leadY0 = 0;
    let leadVY0 = 0;
    let leadDrag = 0;
    let leadVIn = 0;
    let leadDragH = 0;
    let leadVTan = 0;
    let leadFlutterFreq = 0;
    let leadFlutterAmp = 0;
    let leadHeatBase = 0;
    let leadAlphaBase = 0;
    let leadSeed = 0;
    let leadYFloor = 0;

    for (let slot = 0; slot < activeSlots && count < maxInstances; slot++) {
      // На слабых тлеющих участках (R=0, только G) отключаем дополнительные слоты.
      if (d.flameRatio < 0.12 && slot > 0) continue;

      const cycleLen = 2.05 + hash01(pk.id, slot, 17) * 1.65;
      const phase0 = hash01(pk.id, slot, 31) * cycleLen;
      const rel = (time - phase0) / cycleLen;
      const cycleIdx = Math.floor(rel);
      const tau = (rel - cycleIdx) * cycleLen;

      // Окно паузы очага проверяется по моменту отрыва (tLaunch = time - tau).
      const tLaunch = time - tau;
      const bPhase = (tLaunch + pk.burstPhase) / pk.burstPeriod;
      const bFrac = bPhase - Math.floor(bPhase);
      if (bFrac > duty && !(slot === 0 && normDrive > 0.72)) continue;

      // На низком G рождаем только редкие циклы.
      const cycleRand = hash01(pk.id, slot, cycleIdx * 13 + 7);
      if (d.flameRatio < 0.12 && cycleRand > 0.48) continue;

      const r1 = hash01(pk.id, slot * 3 + 1, cycleIdx * 19 + 5);
      const r2 = hash01(pk.id, slot * 3 + 2, cycleIdx * 23 + 11);
      const r3 = hash01(pk.id, slot * 3 + 3, cycleIdx * 29 + 17);
      const r4 = hash01(pk.id, slot * 3 + 4, cycleIdx * 37 + 23);
      const r5 = hash01(pk.id, slot * 3 + 5, cycleIdx * 41 + 31);

      // Габариты выразительной тонкой щепки (длина X, толщина Y, ширина Z).
      // Достаточно крупные, чтобы тёмная корка и оранжевое ребро уверенно читались из зала.
      const length = 0.21 + r1 * 0.14;
      const thick = 0.020 + r2 * 0.014;
      const width = 0.072 + r3 * 0.048;
      const halfDiag = 0.5 * Math.hypot(length, thick, width) + 0.025;

      // Начальная точка — строго на внутренней деревянной кромке ложи с достаточным отступом внутрь зала,
      // чтобы вращающаяся щепка (halfDiag) никогда не задевала собственный парапет.
      const tanOffset = (r4 - 0.5) * 0.24;
      const startX0 = pk.xLip + pk.tx * tanOffset;
      const startZ0 = pk.zLip + pk.tz * tanOffset;
      const y0 = pk.yRail + 0.04 + r5 * 0.09;

      // Баллистика с тяжестью и сопротивлением воздуха.
      const drag = 2.65 + r2 * 1.40;
      const dragH = 1.65 + r3 * 0.90;
      // Преимущественно вниз: небольшой начальный толчок или сразу падение.
      const vY0 = -0.15 + r1 * 0.85;
      const vIn = 0.58 + r4 * 0.68; // уверенный отрыв внутрь зрительного зала
      const vTan = 0.06 + r5 * 0.18; // лёгкий снос тягой вдоль +Z от сцены
      const flutterFreq = 3.2 + r3 * 3.8;
      const flutterAmp = 0.028 + r4 * 0.026;
      const nominalLife = 1.35 + r5 * 1.05;

      // Консервативный расчёт безопасной высоты над нижним парапетом / партером.
      const endIn = halfDiag + 0.055 + (vIn / dragH) * (1 - Math.exp(-dragH * nominalLife));
      const endX = startX0 + pk.nx * endIn + pk.tx * (vTan * nominalLife);
      const endZ = startZ0 + pk.nz * endIn + pk.tz * (vTan * nominalLife);
      const yFloor = Math.max(
        safeFloorY(pk.tier, startX0 + pk.nx * (halfDiag + 0.06), startZ0 + pk.nz * (halfDiag + 0.06)),
        safeFloorY(pk.tier, endX, endZ),
      ) + halfDiag;

      let life = nominalLife;
      if (y0 <= yFloor) continue;
      if (ballisticsY(y0, vY0, drag, nominalLife) < yFloor) {
        // 10 итераций бисекции (0 аллокаций) для точного времени достижения безопасной отметки.
        let lo = 0.0;
        let hi = nominalLife;
        for (let iter = 0; iter < 10; iter++) {
          const mid = 0.5 * (lo + hi);
          if (ballisticsY(y0, vY0, drag, mid) >= yFloor) lo = mid;
          else hi = mid;
        }
        life = lo;
      }

      if (life < 0.25 || tau < 0 || tau >= life) continue;

      const ageNorm = tau / life;
      // Горизонтальный вылет строго ≥ halfDiag + 0.035 м внутрь зала — ни одна вершина не задевает свой парапет.
      const minInClear = halfDiag + 0.035;
      const decayH = 1 - Math.exp(-dragH * tau);
      const inDist = Math.max(
        minInClear,
        minInClear + 0.015 + (vIn / dragH) * decayH + flutterAmp * Math.sin(flutterFreq * tau + r1 * 6.28) * (1 - Math.exp(-2.2 * tau)),
      );
      const tanDrift = (vTan / 1.3) * (1 - Math.exp(-1.3 * tau));

      const wx = startX0 + pk.nx * inDist + pk.tx * tanDrift;
      const wy = Math.max(yFloor, ballisticsY(y0, vY0, drag, tau));
      const wz = startZ0 + pk.nz * inDist + pk.tz * tanDrift;

      // Энергичный 3D-кувырок в воздухе (угловые скорости 3.5..9.5 рад/с).
      const spinX = (r1 > 0.5 ? 1 : -1) * (3.6 + r2 * 4.8);
      const spinY = (r3 > 0.5 ? 1 : -1) * (2.4 + r4 * 4.1);
      const spinZ = (r5 > 0.5 ? 1 : -1) * (4.2 + r1 * 5.2);
      const ax = r1 * 6.283 + spinX * tau;
      const ay = r2 * 6.283 + spinY * tau;
      const az = r3 * 6.283 + spinZ * tau;

      // Появление у кромки, затем охлаждение и полное растворение до нижнего парапета/партера.
      const fadeIn = smoothstep(0.0, 0.05, ageNorm);
      const fadeOut = 1 - smoothstep(0.74, 1.0, ageNorm);
      const alpha = fadeIn * fadeOut;
      if (alpha <= 0.01) continue;

      const heatBase = (0.50 + 0.50 * d.flameRatio) * (0.64 + 0.36 * normDrive);
      const coolCurve = Math.pow(Math.max(0, 1 - ageNorm * 0.88), 1.25);
      const heat = heatBase * coolCurve;

      const i2 = count * 2;
      const i3 = count * 3;
      const i4 = count * 4;
      pos[i3] = wx;
      pos[i3 + 1] = wy;
      pos[i3 + 2] = wz;
      writeEulerQuat(quat, i4, ax, ay, az);
      scl[i3] = length;
      scl[i3 + 1] = thick;
      scl[i3 + 2] = width;
      st[i4] = heat;
      st[i4 + 1] = alpha;
      st[i4 + 2] = ageNorm;
      st[i4 + 3] = cycleRand;
      meta[i2] = KIND_BRAND;
      meta[i2 + 1] = 0.42 + 0.58 * normDrive;
      if (pocketIds) pocketIds[count] = pk.id;
      count++;
      brands++;

      if (slot === 0) {
        leadActive = true;
        leadTau = tau;
        leadLife = life;
        leadY0 = y0;
        leadVY0 = vY0;
        leadDrag = drag;
        leadVIn = vIn;
        leadDragH = dragH;
        leadVTan = vTan;
        leadFlutterFreq = flutterFreq;
        leadFlutterAmp = flutterAmp;
        leadHeatBase = heatBase;
        leadAlphaBase = alpha;
        leadSeed = cycleRand;
        leadYFloor = yFloor;
      }
    }

    // Холодный хвост за ведущей падающей щепкой очага (строго выше самой щепки).
    const wantTail = high || (pk.id & 1) === 0;
    if (wantTail && leadActive && count < maxInstances && leadTau > 0.085 && leadTau < leadLife * 0.86) {
      const tauTail = leadTau - 0.080;
      const ageNorm = leadTau / leadLife;
      const tailLen = 0.24 + 0.16 * (1 - ageNorm);
      const tailWidth = 0.042 + 0.024 * (1 - ageNorm);
      const tailHalfDiag = 0.5 * Math.hypot(tailLen, 0.016, tailWidth) + 0.025;
      const decayH = 1 - Math.exp(-leadDragH * tauTail);
      const inDist = Math.max(
        tailHalfDiag + 0.035,
        tailHalfDiag + 0.05 + (leadVIn / leadDragH) * decayH + leadFlutterAmp * Math.sin(leadFlutterFreq * tauTail + leadSeed * 6.28) * (1 - Math.exp(-2.2 * tauTail)),
      );
      const tanDrift = (leadVTan / 1.3) * (1 - Math.exp(-1.3 * tauTail));
      const txPos = pk.xLip + pk.nx * inDist + pk.tx * tanDrift;
      const tyPos = Math.max(leadYFloor + 0.04, ballisticsY(leadY0, leadVY0, leadDrag, tauTail));
      const tzPos = pk.zLip + pk.nz * inDist + pk.tz * tanDrift;

      // Ориентация вдоль мгновенного вектора скорости
      const vx = pk.nx * leadVIn * Math.exp(-leadDragH * tauTail) + pk.tx * leadVTan * Math.exp(-1.3 * tauTail);
      const vy = ballisticsVY(leadVY0, leadDrag, tauTail);
      const vz = pk.nz * leadVIn * Math.exp(-leadDragH * tauTail) + pk.tz * leadVTan * Math.exp(-1.3 * tauTail);

      const tailHeat = leadHeatBase * Math.max(0, 1 - ageNorm) * 0.28;
      const tailAlpha = leadAlphaBase * (1 - smoothstep(0.62, 0.86, ageNorm)) * 0.90;

      if (tailAlpha > 0.02) {
        const i2 = count * 2;
        const i3 = count * 3;
        const i4 = count * 4;
        pos[i3] = txPos;
        pos[i3 + 1] = tyPos;
        pos[i3 + 2] = tzPos;
        writeDirQuat(quat, i4, vx, vy, vz);
        scl[i3] = tailLen;
        scl[i3 + 1] = 0.016;
        scl[i3 + 2] = tailWidth;
        st[i4] = tailHeat;
        st[i4 + 1] = tailAlpha;
        st[i4 + 2] = ageNorm;
        st[i4 + 3] = leadSeed;
        meta[i2] = KIND_TAIL;
        meta[i2 + 1] = 0.30 + 0.55 * normDrive;
        if (pocketIds) pocketIds[count] = pk.id;
        count++;
        tails++;
      }
    }

    // Мелкая конвективная пыль: единый выбор очагов `pk.id % 4 === 1` на обоих качествах,
    // и на high дополнительно `pk.id % 4 === 3` (low ⊆ high).
    const wantDust = (pk.id & 3) === 1 || (high && (pk.id & 3) === 3);
    if (wantDust && d.flameRatio > 0.20 && count < maxInstances) {
      const dCycle = 1.45 + hash01(pk.id, 91, 3) * 0.95;
      const dPhase = hash01(pk.id, 97, 11) * dCycle;
      const dRel = (time - dPhase) / dCycle;
      const dIdx = Math.floor(dRel);
      const dTau = (dRel - dIdx) * dCycle;
      const dRand = hash01(pk.id, 103, dIdx * 17 + 1);
      const dLife = Math.min(0.85 + dRand * 0.45, (safeCeilingY(pk.tier) - (pk.yRail + 0.14)) / 0.85);
      if (dLife > 0.25 && dTau >= 0 && dTau < dLife) {
        const u = dTau / dLife;
        const vUp = 0.50 + dRand * 0.35;
        const dSize = 0.024 + dRand * 0.016;
        const inD = Math.max(0.11, 0.14 + u * 0.26 + 0.028 * Math.sin(u * 9.0 + dRand * 6.28));
        const yUp = Math.min(safeCeilingY(pk.tier), pk.yRail + 0.08 + vUp * dTau);
        const tanD = (dRand - 0.5) * 0.26 + 0.08 * Math.cos(u * 7.0 + dRand * 6.28);
        const dAlpha = smoothstep(0.0, 0.12, u) * (1 - smoothstep(0.55, 1.0, u));
        if (dAlpha > 0.02) {
          const i2 = count * 2;
          const i3 = count * 3;
          const i4 = count * 4;
          pos[i3] = pk.xLip + pk.nx * inD + pk.tx * tanD;
          pos[i3 + 1] = yUp;
          pos[i3 + 2] = pk.zLip + pk.nz * inD + pk.tz * tanD;
          writeEulerQuat(quat, i4, u * 4.5, dRand * 6.28 + u * 5.2, u * 3.8);
          scl[i3] = dSize * 1.3;
          scl[i3 + 1] = dSize * 0.65;
          scl[i3 + 2] = dSize;
          st[i4] = (0.48 + 0.52 * normDrive) * (1 - u * 0.82);
          st[i4 + 1] = dAlpha;
          st[i4 + 2] = u;
          st[i4 + 3] = dRand;
          meta[i2] = KIND_DUST;
          meta[i2 + 1] = 0.5 + 0.5 * normDrive;
          if (pocketIds) pocketIds[count] = pk.id;
          count++;
          dust++;
        }
      }
    }
  }

  if (statsOut) {
    statsOut.count = count;
    statsOut.brands = brands;
    statsOut.tails = tails;
    statsOut.dust = dust;
  }
  return count;
}

/** Применяет кватернион `q` и масштаб `(sx, sy, sz)` к локальной вершине `(lx, ly, lz)`. */
export function transformLocalVertex(
  lx: number,
  ly: number,
  lz: number,
  buf: InstanceBuffers,
  index: number,
  out: [number, number, number],
): [number, number, number] {
  const i3 = index * 3;
  const i4 = index * 4;
  const vx = lx * buf.scale[i3]!;
  const vy = ly * buf.scale[i3 + 1]!;
  const vz = lz * buf.scale[i3 + 2]!;
  const qx = buf.quat[i4]!;
  const qy = buf.quat[i4 + 1]!;
  const qz = buf.quat[i4 + 2]!;
  const qw = buf.quat[i4 + 3]!;
  // t = 2 * cross(q.xyz, v); v' = v + qw * t + cross(q.xyz, t)
  const tx = 2 * (qy * vz - qz * vy);
  const ty = 2 * (qz * vx - qx * vz);
  const tz = 2 * (qx * vy - qy * vx);
  out[0] = buf.pos[i3]! + vx + qw * tx + (qy * tz - qz * ty);
  out[1] = buf.pos[i3 + 1]! + vy + qw * ty + (qz * tx - qx * tz);
  out[2] = buf.pos[i3 + 2]! + vz + qw * tz + (qx * ty - qy * tx);
  return out;
}
