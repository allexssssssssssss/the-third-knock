import { GRAVITY_MPS2 as G, smoothstep01 } from '../kinetics/math';
import { clamp01, stageFloorY } from './geom';
import {
  ARBOR_STOP, EYE_HEIGHT, HEEL_Z, PIECE_BOT_MIN, PIECE_CX, PIECE_H, PIECE_W,
  RIG_ARBOR_TOP_AT_ZERO, RIG_EYE_A_X, RIG_SHEAVE_Y, RIG_TRAVEL, Z_MID,
} from './flyLayout';
import { REST_PITCH, STAY_OPEN } from './flyStay';

// Artistic mechanical hypothesis for the lost stage. Its sole clock is the local
// stage envelope. Invert the three branches of evalZoneEnvelope('stage') in
// kinetics/fracture so that a metre of ballistic travel has the same duration
// here as in the other collapses. No absolute tick, previous frame or run state.
export function flySeconds(f: number): number {
  if (f <= 0.08) return 0.35 * Math.sqrt(f / 0.08);
  if (f <= 0.86) return 0.35 + 1.7 * (0.5 - Math.sin(Math.asin(1 - 2 * ((f - 0.08) / 0.78)) / 3));
  return 3.2 - 1.15 * Math.sqrt((1 - f) / 0.14);
}

export const SNAP_B = 0.18;
export const SNAP_A = 0.42;
const SLIP = 0.024;
const HW = PIECE_W / 2, HH = PIECE_H / 2;
const ARM = PIECE_CX - RIG_EYE_A_X, OFFSET = EYE_HEIGHT - HH;
// Half a tenth of a micrometre covers the Float32 rounding of the folded
// stock and its rotating shoe corners at the simultaneous four-point stop.
const DECK = stageFloorY(Z_MID + HEEL_Z) + 5e-8;
// Approximate initial moment about the surviving bridle of a rectangular flat.
const ALPHA = G * ARM / ((PIECE_W ** 2 + PIECE_H ** 2) / 12 + ARM ** 2 + OFFSET ** 2);
const OMEGA = ALPHA * (SNAP_A - SNAP_B);
const THETA = OMEGA * (SNAP_A - SNAP_B) / 2;
const SA = Math.sin(THETA), CA = Math.cos(THETA);
const DX = ARM * (1 - CA) + OFFSET * SA;
const VX = OMEGA * (ARM * SA + OFFSET * CA);
const DAMPING = 1.12;
const ARBOR_G = G * 0.8;

function angleInFlight(dt: number): number {
  return THETA + OMEGA * (1 - Math.exp(-DAMPING * dt)) / DAMPING;
}

function hop(t: number, speed: number, g = G): number {
  return t > 0 ? Math.max(0, t * (speed - 0.5 * g * t)) : 0;
}

function rock(u: number): number {
  return u > 0 && u < 1 ? 4 * u * (1 - u) : 0;
}

/** One scratch pose per rig. Every changing field is rederived on a seek. */
export class FlyMotion {
  x = PIECE_CX;
  y = PIECE_BOT_MIN;
  z = Z_MID;
  pitch = 0;
  roll = 0;
  stay = 0;
  arborTop = RIG_ARBOR_TOP_AT_ZERO;
  dropLength = 0;
  eyeAX = RIG_EYE_A_X;
  eyeAY = 0;
  seconds = 0;
  sheaveTravel = 0;
  private lift = NaN;
  private fall = NaN;
  private plannedLift = NaN;
  private cy = 0;
  private vy = 0;
  private hitAngle = 0;
  private hitSpeed = 0;
  private releaseLength = 0;
  private strike = 0;
  private stop = 0;

  // Solve the first corner/deck contact once per release height. The tilted
  // rectangle's lowest point descends faster than the centre of mass.
  private plan(lift: number, length: number, arbor: number): void {
    this.plannedLift = lift;
    this.releaseLength = length;
    const dy = Math.sqrt(length * length - DX * DX);
    this.cy = RIG_SHEAVE_Y - dy - ARM * SA - OFFSET * CA;
    this.vy = DX * VX / dy - OMEGA * (ARM * CA - OFFSET * SA);
    this.stop = Math.sqrt(2 * (arbor - ARBOR_STOP) / ARBOR_G);
    let lo = 0, hi = 2;
    for (let i = 0; i < 32; ++i) {
      const t = (lo + hi) / 2;
      const a = angleInFlight(t);
      const h = this.cy + (this.vy - G * t / 2) * t - HH * Math.cos(a) - HW * Math.sin(a);
      if (h > DECK) lo = t;
      else hi = t;
    }
    this.strike = hi;
    this.hitAngle = angleInFlight(hi);
    this.hitSpeed = G * hi - this.vy;
  }

  private land(dt: number): void {
    const swing = 0.26 + 0.39 * this.hitAngle;
    const u = Math.min(1, dt / swing);
    // First the B corner, then the opposite edge. Successive short rocking
    // arcs are supported alternately by the corresponding rail ends.
    const a = this.hitAngle * (1 - u) * (1 + 0.37 * u)
      - 0.044 * rock((dt - swing) / 0.19) + 0.009 * rock((dt - swing - 0.19) / 0.105);
    const bounce = hop(dt, this.hitSpeed * 0.105) + hop(dt - swing, 0.52);
    const skid = 0.022 * this.hitSpeed * smoothstep01(dt / 0.26);
    const heelX = PIECE_CX - HH * Math.sin(this.hitAngle) + HW * Math.cos(this.hitAngle);
    this.x = heelX - HW + Math.sign(a) * HW * (1 - Math.cos(a)) + skid;
    this.roll = -a;

    // The impact uncatches the rear jack. It reaches its stops before the
    // backward tip catches its feet. Residual bounce is about the heel.
    this.stay = STAY_OPEN * smoothstep01((dt - 0.025) / 0.57);
    const v = Math.min(1, dt / 0.91);
    this.pitch = REST_PITCH * v * (0.38 + 0.62 * v)
      + 0.025 * rock((dt - 0.91) / 0.17) + 0.004 * rock((dt - 1.08) / 0.084);
    const s = Math.sin(this.pitch), c = Math.cos(this.pitch);
    const lowY = -HW * Math.abs(Math.sin(a));
    // Rx(pitch) Rz(roll) applied to the physical rear lower edge of the rail.
    this.y = DECK - c * lowY + s * HEEL_Z + bounce;
    this.z = Z_MID + HEEL_Z - s * lowY - c * HEEL_Z;
  }

  set(rawLift: number, rawFall: number): boolean {
    const lift = clamp01(rawLift), f = clamp01(rawFall);
    if (lift === this.lift && f === this.fall) return false;
    this.lift = lift;
    this.fall = f;
    const t = this.seconds = flySeconds(f);
    const travel = RIG_TRAVEL * lift;
    const slip = SLIP * smoothstep01(t / SNAP_B);
    const bot = PIECE_BOT_MIN + travel - slip;
    const arbor = RIG_ARBOR_TOP_AT_ZERO - travel + slip;
    const length = RIG_SHEAVE_Y - (bot + EYE_HEIGHT);
    this.arborTop = arbor;
    this.x = PIECE_CX;
    this.y = bot;
    this.z = Z_MID;
    this.roll = this.pitch = this.stay = 0;
    this.eyeAX = RIG_EYE_A_X;
    this.eyeAY = bot + EYE_HEIGHT;
    if (t > SNAP_B && t <= SNAP_A) {
      // A remains taut. Allow it to swing under the block: prescribing both
      // its x coordinate and the centre of the flat would stretch the line.
      const a = ALPHA * (t - SNAP_B) ** 2 / 2;
      const s = Math.sin(a), c = Math.cos(a);
      const dx = ARM * (1 - c) + OFFSET * s;
      this.eyeAX += dx;
      this.eyeAY = RIG_SHEAVE_Y - Math.sqrt(length * length - dx * dx);
      this.roll = -a;
      this.x -= HH * s;
      this.y = this.eyeAY - ARM * s - EYE_HEIGHT * c;
    } else if (t > SNAP_A) {
      if (lift !== this.plannedLift) this.plan(lift, length, arbor);
      const dt = t - SNAP_A;
      const speed = this.stop * ARBOR_G * 0.1;
      this.arborTop = dt < this.stop ? arbor - ARBOR_G * dt * dt / 2
        : ARBOR_STOP + hop(dt - this.stop, speed, ARBOR_G);
      if (dt < this.strike) {
        const a = angleInFlight(dt);
        this.roll = -a;
        this.x -= HH * Math.sin(a);
        this.y = this.cy + (this.vy - G * dt / 2) * dt - HH * Math.cos(a);
      } else {
        this.land(dt - this.strike);
      }
    }
    this.sheaveTravel = travel - slip + (arbor - this.arborTop);
    this.dropLength = length - (arbor - this.arborTop);
    return true;
  }

  /** Shape the released hemp as equal-length links under the outlet. A keeps
   * its angle and transverse speed at release. The free ends carry a travelling
   * bend and a second, smaller pulse when the counterweight bottoms out. */
  readonly points = new Float64Array(3 * FLY_LINKS);
  freeLine(isA: boolean, outletX: number, outletZ: number): void {
    const t = this.seconds, age = t - (isA ? SNAP_A : SNAP_B);
    const length = this.dropLength, dl = length / FLY_LINKS;
    const omega = 1.28 * Math.sqrt(G / length);
    const damping = Math.exp(-1.04 * age) * smoothstep01((3.2 - t) / 0.72);
    const initialAngle = isA ? Math.asin(DX / this.releaseLength) : 0;
    const speed = isA ? VX / Math.sqrt(this.releaseLength ** 2 - DX ** 2) + 1.04 * initialAngle : 0.42;
    const swing = initialAngle * Math.cos(omega * age) + speed * Math.sin(omega * age) / omega;
    const side = isA ? -1 : 1;
    const depth = side * 0.175 * Math.sin(1.33 * omega * age);
    const wave = 0.15 * smoothstep01(age / 0.12) * Math.exp(-1.6 * age);
    const brakeAge = t > SNAP_A ? Math.max(0, t - SNAP_A - this.stop) : 0;
    const brake = 0.095 * Math.sin(19 * brakeAge) * Math.exp(-4.4 * brakeAge);
    let x = outletX, y = RIG_SHEAVE_Y, z = outletZ;
    for (let k = 0; k < FLY_LINKS; ++k) {
      const u = (k + 0.5) / FLY_LINKS;
      const bend = u * wave * Math.sin(14 * age - 5 * u);
      const a = damping * (swing + side * bend + brake * (1 - 2 * u));
      const b = damping * (depth + 0.5 * bend + side * u * brake);
      const yz = dl * Math.cos(a);
      this.points[3 * k] = x += dl * Math.sin(a);
      this.points[3 * k + 1] = y -= yz * Math.cos(b);
      this.points[3 * k + 2] = z += yz * Math.sin(b);
    }
  }
}

export const FLY_LINKS = 8;
