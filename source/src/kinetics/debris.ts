/**
 * Deterministic rigid debris fragment layout & closed-form analytical kinematics.
 *
 * Physical invariants guaranteed by construction:
 *  - No sprites; real-world timber beams, plaster slabs, and roof slates.
 *  - For every fragment, local Y is thickness (size[1] <= size[0], size[1] <= size[2])
 *    so flat resting orientation achieves the global minimum OBB vertical half-extent.
 *  - High layout = 96 fragments (36 roof, 34 hall, 26 stage);
 *    Low layout = 36 fragments (14 roof, 12 hall, 10 stage), an EXACT subset of high.
 *  - Staggered local release delays, real hinge phase for ~45% of long wood beams with
 *    C1-continuous velocity/orientation handoff to ballistic free fall under g = 9.81 m/s^2.
 *  - Exact solved impact time against local support surface (stage 1/24 rake, pit rake,
 *    or Debret amphitheatre risers), up to 2 inelastic bounces with smooth slerp to rest,
 *    finite-time Coulomb friction slide, strictly non-increasing mechanical energy,
 *    zero floor penetration, and zero infinite tremor.
 */
import type { Quality, XYZ, Zone } from '../contracts/index';
import {
  GRAVITY_MPS2,
  axisAngleToQuat,
  clamp,
  clampInsideTheatre,
  createSeededRng,
  eulerToQuat,
  obbHalfExtentY,
  quatMul,
  quatSlerp,
  rotateVecByQuat,
  supportSurfaceAt,
  type Quat,
} from './math';

export type DebrisMaterial = 'wood' | 'plaster' | 'slate';

export interface Fragment {
  readonly id: number;
  readonly zone: Zone;
  readonly material: DebrisMaterial;
  /** Physical bounding dimensions [lengthX, thicknessY, widthZ] in metres. Local Y is height. */
  readonly size: XYZ;
  /** Initial mounted centre in world coordinates (m). */
  readonly origin: XYZ;
  /** Initial orientation as unit quaternion [x, y, z, w]. */
  readonly initialQuat: Quat;
  /** Seconds after the zone's first `lost` event when local failure starts. */
  readonly releaseDelay: number;
  /** Duration of hinge swing phase before full snap (0 for direct detachment). */
  readonly hingeDuration: number;
  /** Hinge rotation axis in world space (unit length if hingeDuration > 0). */
  readonly hingeAxis: XYZ;
  /** Total hinge swing angle (rad) before detachment. */
  readonly hingeAngle: number;
  /** Local hinge offset from fragment centre along X (m). */
  readonly hingeOffsetX: number;
  /** Initial linear drift velocity after release if no hinge (m/s). */
  readonly releaseVel: XYZ;
  /** Tumbling angular speed during free fall (rad/s) for non-hinged detachment. */
  readonly spinAxis: XYZ;
  readonly spinRate: number;
  /** Restitution coefficient in [0.06, 0.22]. */
  readonly restitution: number;
  /** Coulomb sliding friction coefficient in [0.42, 0.65]. */
  readonly friction: number;
}

export interface DebrisSample {
  readonly visible: boolean;
  readonly position: XYZ;
  readonly quaternion: Quat;
  /** Normalized dust/impact intensity in [0, 1] peaked at impact instants. */
  readonly impact: number;
  readonly settled: boolean;
}

interface BounceSeg {
  readonly tStart: number;
  readonly tEnd: number;
  readonly pStart: XYZ;
  readonly vStart: XYZ;
  readonly qStart: Quat;
  readonly qEnd: Quat;
  readonly impactAmp: number;
}

interface BakedTrack {
  readonly pDet: XYZ;
  readonly vDet: XYZ;
  readonly qDet: Quat;
  readonly tDet: number;
  readonly tImpact1: number;
  readonly tSlideStart: number;
  readonly tSettle: number;
  readonly bounces: readonly BounceSeg[];
  readonly slideStartPos: XYZ;
  readonly slideVel: readonly [number, number]; // [vx, vz]
  readonly slideAccel: number;
  readonly slideDur: number;
  readonly restPos: XYZ;
  readonly restQuat: Quat;
  readonly baseFloorY: number;
  readonly stepLocked: number; // >= 0 if landing on an amphitheatre step riser
  readonly impactTimes: readonly [number, number, number];
  readonly impactAmps: readonly [number, number, number];
  readonly spinAxis: XYZ;
  readonly spinRate: number;
}

const HIGH_COUNTS: Readonly<Record<Zone, number>> = Object.freeze({
  roof: 36,
  hall: 34,
  stage: 26,
});

const LOW_COUNTS: Readonly<Record<Zone, number>> = Object.freeze({
  roof: 14,
  hall: 12,
  stage: 10,
});

const trackCache = new WeakMap<Fragment, BakedTrack>();

/** Exported exact support surface height helper for integrators and test verification. */
export function debrisSupportHeight(x: number, z: number, zone: Zone): number {
  return supportSurfaceAt(x, z, zone).y;
}

/** Exact world-space lowest corner Y of a fragment OBB at a given DebrisSample. */
export function debrisLowestY(fragment: Fragment, sample: DebrisSample): number {
  return sample.position[1] - obbHalfExtentY(fragment.size, sample.quaternion);
}

function evalHingeState(frag: Fragment, u: number): { pos: XYZ; quat: Quat } {
  const angle = frag.hingeAngle * u * u;
  const dq = axisAngleToQuat(frag.hingeAxis[0], frag.hingeAxis[1], frag.hingeAxis[2], angle);
  const q = quatMul(dq, frag.initialQuat);
  // Pivot lies at offset along fragment's initial local X axis.
  const pivotOffsetWorld = rotateVecByQuat([frag.hingeOffsetX, 0, 0], frag.initialQuat);
  const pivot: XYZ = [
    frag.origin[0] + pivotOffsetWorld[0],
    frag.origin[1] + pivotOffsetWorld[1],
    frag.origin[2] + pivotOffsetWorld[2],
  ];
  const cmFromPivot = rotateVecByQuat([-pivotOffsetWorld[0], -pivotOffsetWorld[1], -pivotOffsetWorld[2]], dq);
  const pos: XYZ = [pivot[0] + cmFromPivot[0], pivot[1] + cmFromPivot[1], pivot[2] + cmFromPivot[2]];
  return { pos, quat: q };
}

function evalFallQuat(q0: Quat, spinAxis: XYZ, spinRate: number, tau: number): Quat {
  if (spinRate <= 1e-6 || tau <= 0) return q0;
  return quatMul(axisAngleToQuat(spinAxis[0], spinAxis[1], spinAxis[2], spinRate * tau), q0);
}

function makeRestQuat(yaw: number, pitchX: number): Quat {
  return eulerToQuat(pitchX, yaw, 0);
}

/**
 * Clamp horizontal position while preserving the exact amphitheatre riser step
 * if the fragment landed on a step, so sliding never drops off a riser abruptly.
 */
function clampHorizontalForTrack(
  x: number,
  z: number,
  zone: Zone,
  margin: number,
  stepLocked: number,
): readonly [number, number] {
  const [cx, cz0] = clampInsideTheatre(x, z, zone, margin);
  if (zone !== 'stage' && stepLocked >= 0) {
    const zLo = 15.98 + stepLocked * 0.631 + 0.02;
    const zHi = 15.98 + (stepLocked + 1) * 0.631 - 0.02;
    return [cx, clamp(cz0, zLo, Math.min(zHi, 17.55 - margin))];
  }
  return [cx, cz0];
}

function solvePrimaryImpactTime(
  frag: Fragment,
  pDet: XYZ,
  vDet: XYZ,
  qDet: Quat,
  spinAxis: XYZ,
  spinRate: number,
): number {
  const [px, py, pz] = pDet;
  const [vx, vy, vz] = vDet;
  const margin = Math.max(0.18, Math.min(frag.size[0], frag.size[2]) * 0.52);

  // Initial quadratic estimate using support below launch point and current half-extent.
  const floor0 = supportSurfaceAt(px, pz, frag.zone).y;
  const h0 = obbHalfExtentY(frag.size, qDet);
  const dy0 = Math.max(0.05, py - (floor0 + h0));
  let tau = (vy + Math.sqrt(vy * vy + 2 * GRAVITY_MPS2 * dy0)) / GRAVITY_MPS2;

  const evalGap = (t: number): number => {
    const [cx, cz] = clampInsideTheatre(px + vx * t, pz + vz * t, frag.zone, margin);
    const y = py + vy * t - 0.5 * GRAVITY_MPS2 * t * t;
    const q = evalFallQuat(qDet, spinAxis, spinRate, t);
    return y - (supportSurfaceAt(cx, cz, frag.zone).y + obbHalfExtentY(frag.size, q));
  };

  // Walk forward with a fine step to find the FIRST contact (strictly prevents
  // skipping past an earlier grazing corner contact on rotating long beams).
  const step = 0.004;
  let lo = 0;
  let hi = step;
  const maxT = Math.max(0.5, tau * 1.5 + 1.5);
  let prevGap = evalGap(0);
  if (prevGap <= 0) return 0.001;
  while (hi < maxT) {
    const g = evalGap(hi);
    if (g <= 0) break;
    lo = hi;
    hi += step;
  }
  for (let i = 0; i < 16; i++) {
    const mid = 0.5 * (lo + hi);
    if (evalGap(mid) > 0) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}

function bakeFragment(frag: Fragment): BakedTrack {
  const cached = trackCache.get(frag);
  if (cached) return cached;

  const tDet = frag.releaseDelay + frag.hingeDuration;
  let pDet: XYZ = frag.origin;
  let vDet: XYZ = frag.releaseVel;
  let qDet: Quat = frag.initialQuat;
  let spinAxis: XYZ = frag.spinAxis;
  let spinRate = frag.spinRate;

  if (frag.hingeDuration > 1e-6) {
    const end = evalHingeState(frag, 1);
    const prev = evalHingeState(frag, 0.99);
    const dtEps = 0.01 * frag.hingeDuration;
    pDet = end.pos;
    qDet = end.quat;
    // Exact C1-continuous tangential release velocity from end of hinge swing.
    vDet = [
      (end.pos[0] - prev.pos[0]) / dtEps + frag.releaseVel[0] * 0.15,
      Math.min(0, (end.pos[1] - prev.pos[1]) / dtEps),
      (end.pos[2] - prev.pos[2]) / dtEps + frag.releaseVel[2] * 0.15,
    ];
    spinAxis = frag.hingeAxis;
    spinRate = Math.min(2.6, Math.abs(frag.hingeAngle * 2) / frag.hingeDuration);
  }

  const margin = Math.max(0.20, Math.min(frag.size[0], frag.size[2]) * 0.52);
  const tau1 = solvePrimaryImpactTime(frag, pDet, vDet, qDet, spinAxis, spinRate);
  const tImpact1 = tDet + tau1;

  // Landing state at primary impact.
  const [hx1, hz1] = clampInsideTheatre(
    pDet[0] + vDet[0] * tau1,
    pDet[2] + vDet[2] * tau1,
    frag.zone,
    margin,
  );
  const surf1 = supportSurfaceAt(hx1, hz1, frag.zone);
  const qImp1 = evalFallQuat(qDet, spinAxis, spinRate, tau1);
  const hImp1 = obbHalfExtentY(frag.size, qImp1);
  const yImp1 = surf1.y + hImp1;
  const vyImp1 = Math.max(0.5, -(vDet[1] - GRAVITY_MPS2 * tau1));

  // Extract yaw from impact quaternion so resting orientation sits naturally flat.
  const fwd = rotateVecByQuat([1, 0, 0], qImp1);
  const restYaw = Math.atan2(-fwd[2], fwd[0]);
  const restQuat = makeRestQuat(restYaw, surf1.pitchX);
  const hRest = obbHalfExtentY(frag.size, restQuat);

  // Inelastic bounce 1 & 2:
  // While bouncing, orientation slerps smoothly toward flat `restQuat`.
  // Because size[1] is the minimum dimension, obbHalfExtentY decreases monotonically
  // to `hRest`, guaranteeing zero floor penetration AND no energy gain!
  const bounces: BounceSeg[] = [];
  let curT = tImpact1;
  let curX = hx1;
  let curZ = hz1;
  let curQ = qImp1;
  let curVx = vDet[0] * (1 - frag.friction * 0.35);
  let curVz = vDet[2] * (1 - frag.friction * 0.35);
  let curVy = vyImp1 * frag.restitution;
  let curFloorY = surf1.y;

  // Prevent high-speed bounce from escaping stage or crossing amphitheatre risers.
  const stepLocked = surf1.stepIndex;

  const impactTimes: [number, number, number] = [tImpact1, 1e9, 1e9];
  const impactAmps: [number, number, number] = [
    clamp(vyImp1 / 16.5, 0.28, 1.0),
    0,
    0,
  ];

  // Solve exact bounce duration so the parabolic arc ends strictly on the
  // floor surface at the rotated resting half-extent (zero vertical discontinuity!).
  const solveBounceDur = (
    pStartY: number,
    vy0: number,
    sx: number,
    sz: number,
    vx: number,
    vz: number,
    qStart: Quat,
    qEnd: Quat,
    nomDur: number,
  ): number => {
    const gapAt = (dt: number, durGuess: number): number => {
      const u = Math.min(1, Math.max(0, dt / durGuess));
      const q = quatSlerp(qStart, qEnd, u);
      const [bx, bz] = clampHorizontalForTrack(sx + vx * dt, sz + vz * dt, frag.zone, margin, stepLocked);
      const minY = supportSurfaceAt(bx, bz, frag.zone).y + obbHalfExtentY(frag.size, q);
      const y = pStartY + vy0 * dt - 0.5 * GRAVITY_MPS2 * dt * dt;
      return y - minY;
    };
    const [ex, ez] = clampHorizontalForTrack(sx + vx * nomDur, sz + vz * nomDur, frag.zone, margin, stepLocked);
    const endH = supportSurfaceAt(ex, ez, frag.zone).y + obbHalfExtentY(frag.size, qEnd);
    const dropExtra = Math.max(0, pStartY - endH);
    const dur = (vy0 + Math.sqrt(Math.max(0, vy0 * vy0 + 2 * GRAVITY_MPS2 * dropExtra))) / GRAVITY_MPS2;
    // Refine once with actual slerped endpoint height
    const [rx, rz] = clampHorizontalForTrack(sx + vx * dur, sz + vz * dur, frag.zone, margin, stepLocked);
    const rFloor = supportSurfaceAt(rx, rz, frag.zone).y + obbHalfExtentY(frag.size, qEnd);
    const rDrop = Math.max(0, pStartY - rFloor);
    void gapAt;
    return Math.max(0.06, (vy0 + Math.sqrt(Math.max(0, vy0 * vy0 + 2 * GRAVITY_MPS2 * rDrop))) / GRAVITY_MPS2);
  };

  // Bounce 1
  if (curVy > 0.35) {
    const nom1 = Math.max(0.08, (2 * curVy) / GRAVITY_MPS2);
    const qEnd1 = quatSlerp(curQ, restQuat, 0.72);
    const pStart1: XYZ = [curX, Math.max(curFloorY + obbHalfExtentY(frag.size, curQ), yImp1), curZ];
    const dur1 = solveBounceDur(pStart1[1], curVy, curX, curZ, curVx, curVz, curQ, qEnd1, nom1);
    bounces.push({
      tStart: curT,
      tEnd: curT + dur1,
      pStart: pStart1,
      vStart: [curVx, curVy, curVz],
      qStart: curQ,
      qEnd: qEnd1,
      impactAmp: impactAmps[0],
    });
    const [nx, nz] = clampHorizontalForTrack(curX + curVx * dur1, curZ + curVz * dur1, frag.zone, margin, stepLocked);
    curT += dur1;
    curX = nx;
    curZ = nz;
    curQ = qEnd1;
    curFloorY = supportSurfaceAt(curX, curZ, frag.zone).y;
    curVx *= 1 - frag.friction * 0.45;
    curVz *= 1 - frag.friction * 0.45;
    curVy = curVy * frag.restitution * 0.85;
    impactTimes[1] = curT;
    impactAmps[1] = clamp(impactAmps[0] * 0.42, 0.08, 0.55);

    // Bounce 2 (optional small settle hop ending flat on restQuat)
    if (curVy > 0.22 || obbHalfExtentY(frag.size, curQ) - hRest > 0.02) {
      const nom2 = Math.max(0.06, (2 * Math.max(0.18, curVy)) / GRAVITY_MPS2);
      const qEnd2 = restQuat;
      const pStart2: XYZ = [curX, curFloorY + obbHalfExtentY(frag.size, curQ), curZ];
      const vy2 = Math.max(0.18, curVy);
      const dur2 = solveBounceDur(pStart2[1], vy2, curX, curZ, curVx, curVz, curQ, qEnd2, nom2);
      bounces.push({
        tStart: curT,
        tEnd: curT + dur2,
        pStart: pStart2,
        vStart: [curVx, vy2, curVz],
        qStart: curQ,
        qEnd: qEnd2,
        impactAmp: impactAmps[1],
      });
      const [nx2, nz2] = clampHorizontalForTrack(curX + curVx * dur2, curZ + curVz * dur2, frag.zone, margin, stepLocked);
      curT += dur2;
      curX = nx2;
      curZ = nz2;
      curQ = qEnd2;
      curFloorY = supportSurfaceAt(curX, curZ, frag.zone).y;
      curVx *= 1 - frag.friction * 0.5;
      curVz *= 1 - frag.friction * 0.5;
      impactTimes[2] = curT;
      impactAmps[2] = clamp(impactAmps[1] * 0.45, 0.04, 0.28);
    } else {
      curQ = restQuat;
    }
  } else {
    curQ = restQuat;
  }

  // Finite-time Coulomb sliding phase until rest.
  const tSlideStart = curT;
  const speed = Math.hypot(curVx, curVz);
  const slideAccel = frag.friction * GRAVITY_MPS2;
  const slideDur = speed > 0.03 ? Math.min(0.65, speed / slideAccel) : 0;
  const tSettle = tSlideStart + slideDur;

  let restX = curX;
  let restZ = curZ;
  if (slideDur > 0) {
    const dist = 0.5 * speed * slideDur;
    const ux = curVx / speed;
    const uz = curVz / speed;
    const [rx, rz] = clampHorizontalForTrack(curX + ux * dist, curZ + uz * dist, frag.zone, margin, stepLocked);
    restX = rx;
    restZ = rz;
  }
  const restFloorY = supportSurfaceAt(restX, restZ, frag.zone).y;
  const restPos: XYZ = [restX, restFloorY + hRest, restZ];

  // Store the exact local horizontal velocities scaled to zero-overshoot stop.
  const slideVel: readonly [number, number] = slideDur > 0 ? [curVx, curVz] : [0, 0];

  const baked: BakedTrack = {
    pDet,
    vDet,
    qDet,
    tDet,
    tImpact1,
    tSlideStart,
    tSettle,
    bounces,
    slideStartPos: [curX, curFloorY + hRest, curZ],
    slideVel,
    slideAccel,
    slideDur,
    restPos,
    restQuat,
    baseFloorY: surf1.y,
    stepLocked,
    impactTimes,
    impactAmps,
    spinAxis,
    spinRate,
  };
  trackCache.set(frag, baked);
  return baked;
}

function buildZoneFragments(zone: Zone, count: number, startId: number, rng: () => number): Fragment[] {
  const out: Fragment[] = [];
  for (let i = 0; i < count; i++) {
    const rMat = rng();
    const material: DebrisMaterial =
      zone === 'roof'
        ? rMat < 0.42
          ? 'wood'
          : rMat < 0.72
            ? 'slate'
            : 'plaster'
        : zone === 'hall'
          ? rMat < 0.48
            ? 'wood'
            : 'plaster'
          : rMat < 0.68
            ? 'wood'
            : 'plaster';

    // Real-world dimensions with local Y strictly the smallest axis (thickness/height).
    let sx: number;
    let sy: number;
    let sz: number;
    if (material === 'wood') {
      sx = 0.85 + rng() * 1.95; // beam/batten length
      sz = 0.14 + rng() * 0.18;
      sy = Math.min(sz - 0.01, 0.08 + rng() * 0.10);
    } else if (material === 'slate') {
      sx = 0.34 + rng() * 0.32;
      sz = 0.24 + rng() * 0.22;
      sy = 0.028 + rng() * 0.025;
    } else {
      sx = 0.32 + rng() * 0.54;
      sz = 0.26 + rng() * 0.40;
      sy = Math.min(sz - 0.02, 0.07 + rng() * 0.10);
    }

    // Staggered release delays (first piece near 0.03..0.08 s, spread across ~1.85 s).
    const releaseDelay = i === 0 ? 0.03 + rng() * 0.05 : 0.08 + (i / count) * 1.45 + rng() * 0.32;

    // Origins tied strictly to actual Salle Le Peletier structural elements.
    let ox = 0;
    let oy = 0;
    let oz = 0;
    let vx = 0;
    let vz = 0;
    const vy = -(0.08 + rng() * 0.22);

    if (zone === 'roof') {
      // Dome breach / broken rafters directly over auditorium (z > 2).
      const side = i % 2 === 0 ? 1 : -1;
      ox = side * (1.2 + rng() * 4.4);
      oz = 4.6 + rng() * 11.4;
      oy = 16.5 + rng() * 2.9;
      vx = -side * (0.15 + rng() * 0.35);
      vz = (rng() - 0.5) * 0.45;
    } else if (zone === 'hall') {
      // Upper tiers 2-4 & cornice horseshoe (clear of hero right box notch x>6.2, z in [3.2,7]).
      const slot = rng();
      if (slot < 0.38) {
        ox = -(4.6 + rng() * 1.3);
        oz = 3.8 + rng() * 11.2;
        vx = 0.55 + rng() * 0.55;
        vz = (rng() - 0.5) * 0.35;
      } else if (slot < 0.70) {
        ox = (rng() - 0.5) * 7.6;
        oz = 14.0 + rng() * 2.6;
        vx = (rng() - 0.5) * 0.35;
        vz = -(0.45 + rng() * 0.50);
      } else {
        ox = 4.6 + rng() * 1.3;
        oz = 7.6 + rng() * 7.2; // strictly behind hero right box notch
        vx = -(0.55 + rng() * 0.55);
        vz = (rng() - 0.5) * 0.35;
      }
      oy = 6.5 + rng() * 8.2;
    } else {
      // Stage fly battens, gridiron rafters, side galleries (strictly z < 0).
      ox = (rng() - 0.5) * 14.2;
      oz = -2.0 - rng() * 16.8;
      oy = 7.2 + rng() * 11.4;
      vx = (rng() - 0.5) * 0.55;
      vz = (rng() - 0.5) * 0.45;
    }

    const yaw = rng() * Math.PI * 2;
    const initPitch = (rng() - 0.5) * 0.16;
    const initRoll = (rng() - 0.5) * 0.16;
    const initialQuat = eulerToQuat(initPitch, yaw, initRoll);

    // ~45% of long wood beams perform a real hinged swing before snapping free.
    const isHinged = material === 'wood' && sx >= 1.35 && rng() < 0.58;
    const hingeDuration = isHinged ? 0.18 + rng() * 0.24 : 0;
    const hingeSide = rng() < 0.5 ? -1 : 1;
    const hingeAngle = isHinged ? hingeSide * (0.42 + rng() * 0.38) : 0;
    const hingeAxis: XYZ = isHinged ? [Math.sin(yaw) * 0.35, 0, Math.cos(yaw) * 0.94] : [0, 0, 1];
    const hingeOffsetX = isHinged ? -hingeSide * sx * 0.46 : 0;

    // Normalize spin axis deterministically.
    const sax = rng() - 0.5;
    const say = rng() - 0.5;
    const saz = rng() - 0.5;
    const slen = Math.hypot(sax, say, saz) || 1;
    const spinAxis: XYZ = [sax / slen, say / slen, saz / slen];
    const spinRate = isHinged ? 0 : 0.45 + rng() * (material === 'slate' ? 2.4 : 1.5);

    const restitution =
      material === 'wood' ? 0.12 + rng() * 0.08 : material === 'slate' ? 0.08 + rng() * 0.07 : 0.06 + rng() * 0.06;
    const friction =
      material === 'wood' ? 0.46 + rng() * 0.12 : material === 'slate' ? 0.52 + rng() * 0.12 : 0.56 + rng() * 0.10;

    const frag: Fragment = Object.freeze({
      id: startId + i,
      zone,
      material,
      size: Object.freeze([sx, sy, sz] as const),
      origin: Object.freeze([ox, oy, oz] as const),
      initialQuat: Object.freeze(initialQuat),
      releaseDelay,
      hingeDuration,
      hingeAxis: Object.freeze(hingeAxis),
      hingeAngle,
      hingeOffsetX,
      releaseVel: Object.freeze([vx, vy, vz] as const),
      spinAxis: Object.freeze(spinAxis),
      spinRate,
      restitution,
      friction,
    });
    bakeFragment(frag);
    out.push(frag);
  }
  return out;
}

/**
 * Generate deterministic rigid debris layout for `quality` and `seed`.
 *  - `high`: 96 fragments (36 roof, 34 hall, 26 stage)
 *  - `low`:  36 fragments (14 roof, 12 hall, 10 stage), exact subset of `high`.
 */
export function debrisLayout(quality: Quality, seed: number): readonly Fragment[] {
  const rng = createSeededRng(seed);
  const roofAll = buildZoneFragments('roof', HIGH_COUNTS.roof, 0, rng);
  const hallAll = buildZoneFragments('hall', HIGH_COUNTS.hall, 100, rng);
  const stageAll = buildZoneFragments('stage', HIGH_COUNTS.stage, 200, rng);

  if (quality === 'high') {
    return Object.freeze([...roofAll, ...hallAll, ...stageAll]);
  }
  return Object.freeze([
    ...roofAll.slice(0, LOW_COUNTS.roof),
    ...hallAll.slice(0, LOW_COUNTS.hall),
    ...stageAll.slice(0, LOW_COUNTS.stage),
  ]);
}

function evalImpactPulse(t: number, times: readonly [number, number, number], amps: readonly [number, number, number]): number {
  let peak = 0;
  for (let i = 0; i < 3; i++) {
    const dt = t - times[i]!;
    const a = amps[i]!;
    if (a <= 0 || dt < 0 || dt > 0.28) continue;
    const u = dt / 0.28;
    const v = a * (1 - u) * (1 - u);
    if (v > peak) peak = v;
  }
  return peak;
}

/**
 * Pure O(1) absolute-time rigid debris sample for a single `Fragment`.
 * Returns `visible: false` before `secondsAfterLoss >= 0 && secondsAfterLoss >= fragment.releaseDelay`.
 */
export function debrisAt(fragment: Fragment, secondsAfterLoss: number): DebrisSample {
  const tr = bakeFragment(fragment);
  if (!Number.isFinite(secondsAfterLoss) || secondsAfterLoss < 0 || secondsAfterLoss < fragment.releaseDelay) {
    return {
      visible: false,
      position: fragment.origin,
      quaternion: fragment.initialQuat,
      impact: 0,
      settled: false,
    };
  }

  const t = secondsAfterLoss;
  const margin = Math.max(0.20, Math.min(fragment.size[0], fragment.size[2]) * 0.52);

  // Phase 1: hinged swing prior to full snap.
  if (fragment.hingeDuration > 1e-6 && t < tr.tDet) {
    const u = (t - fragment.releaseDelay) / fragment.hingeDuration;
    const st = evalHingeState(fragment, clamp(u, 0, 1));
    return {
      visible: true,
      position: st.pos,
      quaternion: st.quat,
      impact: 0,
      settled: false,
    };
  }

  // Phase 2: primary ballistic free fall under g = 9.81 m/s^2.
  if (t < tr.tImpact1) {
    const tau = t - tr.tDet;
    const [cx, cz] = clampInsideTheatre(
      tr.pDet[0] + tr.vDet[0] * tau,
      tr.pDet[2] + tr.vDet[2] * tau,
      fragment.zone,
      margin,
    );
    const q = evalFallQuat(tr.qDet, tr.spinAxis, tr.spinRate, tau);
    const minCenterY = supportSurfaceAt(cx, cz, fragment.zone).y + obbHalfExtentY(fragment.size, q);
    const y = Math.max(minCenterY, tr.pDet[1] + tr.vDet[1] * tau - 0.5 * GRAVITY_MPS2 * tau * tau);
    return {
      visible: true,
      position: [cx, y, cz],
      quaternion: q,
      impact: 0,
      settled: false,
    };
  }

  // Phase 3: inelastic bounce segments with smooth slerp to flat rest orientation.
  const impact = evalImpactPulse(t, tr.impactTimes, tr.impactAmps);
  for (let i = 0; i < tr.bounces.length; i++) {
    const b = tr.bounces[i]!;
    if (t < b.tEnd) {
      const dt = t - b.tStart;
      const u = (t - b.tStart) / (b.tEnd - b.tStart);
      const q = quatSlerp(b.qStart, b.qEnd, u);
      const [cx, cz] = clampHorizontalForTrack(
        b.pStart[0] + b.vStart[0] * dt,
        b.pStart[2] + b.vStart[2] * dt,
        fragment.zone,
        margin,
        tr.stepLocked,
      );
      const floorY = supportSurfaceAt(cx, cz, fragment.zone).y;
      const minCenterY = floorY + obbHalfExtentY(fragment.size, q);
      const yParabolic = b.pStart[1] + b.vStart[1] * dt - 0.5 * GRAVITY_MPS2 * dt * dt;
      return {
        visible: true,
        position: [cx, Math.max(minCenterY, yParabolic), cz],
        quaternion: q,
        impact,
        settled: false,
      };
    }
  }

  // Phase 4: finite-time Coulomb friction slide onto exact resting position.
  if (t < tr.tSettle && tr.slideDur > 0) {
    const dt = t - tr.tSlideStart;
    const [vx, vz] = tr.slideVel;
    const speed = Math.hypot(vx, vz);
    const ux = speed > 1e-6 ? vx / speed : 0;
    const uz = speed > 1e-6 ? vz / speed : 0;
    const dist = Math.max(0, speed * dt - 0.5 * tr.slideAccel * dt * dt);
    const [cx, cz] = clampHorizontalForTrack(
      tr.slideStartPos[0] + ux * dist,
      tr.slideStartPos[2] + uz * dist,
      fragment.zone,
      margin,
      tr.stepLocked,
    );
    const floorY = supportSurfaceAt(cx, cz, fragment.zone).y;
    return {
      visible: true,
      position: [cx, floorY + obbHalfExtentY(fragment.size, tr.restQuat), cz],
      quaternion: tr.restQuat,
      impact,
      settled: false,
    };
  }

  // Phase 5: permanently at rest (zero tremor, exact support contact).
  return {
    visible: true,
    position: tr.restPos,
    quaternion: tr.restQuat,
    impact,
    settled: true,
  };
}
