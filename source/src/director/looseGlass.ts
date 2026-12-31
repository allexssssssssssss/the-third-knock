import * as T from 'three';
import { SITE, type Quality } from '../contracts';
import { createGlassChip } from '../glasswork/chip';
import { GRAVITY_MPS2 as g, LAMP_FREEFALL_SEC as span } from '../kinetics';
import { ease } from './math';

// Top of the box in Parterre, not its midplane. The front of the pit
// meets the horizontal floor. No chip in this spray reaches the risers.
const rake = .014 / .553;
const base = -1.016 + .1035 * Math.hypot(1, rake) - 11.66 * rake;
const seam = (SITE.floor - base) / rake;
const pitch = Math.atan(rake);
const sx = .63, sy = 1.83, sz = .56;
const originZ = SITE.lamp[2];
const axis = new T.Vector3(1, 0, 0);
const down = new T.Quaternion().setFromAxisAngle(axis, -Math.PI / 2);
const up = new T.Vector3(0, 1, 0);
const guard = 3e-7; // rounding of the instance matrix to Float32

type Chip = {
  theta:number, radius:number, start:number, out:number, size:number, spin:number,
  dx:number, dz:number, y0:number, vy:number,
  hit:number, contactY:number, rebound:number, slide:number, duration:number, restY:number,
  impact:T.Quaternion, rest:T.Quaternion
};

// The supplied flat-shaded hull repeats vertices per face. Keep only the
// actual, anisotropically scaled support points of this quality.
function profile(geometry:T.BufferGeometry) {
  const pos = geometry.getAttribute('position');
  const points:number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) * sx, y = pos.getY(i) * sy, z = pos.getZ(i) * sz;
    let j = 0;
    while (j < points.length && (points[j] !== x || points[j+1] !== y || points[j+2] !== z)) j += 3;
    if (j === points.length) points.push(x, y, z);
  }
  return points;
}

/** A single instanced spray. The small chips can leave sight behind a bench.
 * Only the boards stop them. Large authored pendants have their own GlassBed.
 * Pose is a function of seconds since suspension release, even on a reverse seek. */
export class LooseGlass {
  readonly mesh:T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>;
  private chips:Chip[] = [];
  private vertices:number[];
  private mat = new T.Matrix4();
  private e = new T.Euler();
  private q = new T.Quaternion();
  private p = new T.Vector3();
  private scale = new T.Vector3();
  private tint = new T.Color();
  private balance = 0;
  private pending:number;
  private lastStop = 0;
  private time = NaN;
  private fade = NaN;
  private opening = false;

  constructor(quality:Quality, rand:()=>number) {
    const n = this.pending = quality === 'high' ? 211 : 107;
    const geometry = createGlassChip(quality);
    this.vertices = profile(geometry);
    const inst = this.mesh = new T.InstancedMesh(geometry, new T.MeshStandardMaterial({
      color:0xffebc0, emissive:0x381a05, metalness:.26, roughness:.085, flatShading:true
    }), n);
    inst.frustumCulled = false;
    inst.name = 'cascade_loose_prisms';
    // Allocate before warming the shader. Keep the original sequence of
    // seven draws per chip: Cascade uses the same stream for its sparks.
    inst.setColorAt(0, this.tint);
    inst.instanceColor!.setUsage(T.DynamicDrawUsage);
    inst.instanceMatrix.setUsage(T.DynamicDrawUsage);
    for (let i = 0; i < n; i++) {
      const theta = rand()*6.28318, radius = .26+rand()*1.42, start = rand()*1.25-.042;
      const out = .06+rand()*1.95, lift = rand()*4.38+.2, size = .012+rand()*.028, spin = rand()*13+1;
      const release = Math.max(start, 0);
      this.chips.push({
        theta, radius, start, out, size, spin, dx:Math.sin(theta), dz:Math.cos(theta),
        y0:SITE.lampBottom+.12+radius*.69-.5*g*release*release, vy:lift-g*release,
        hit:NaN, contactY:0, rebound:0, slide:0, duration:0, restY:0,
        impact:new T.Quaternion(), rest:new T.Quaternion()
      });
    }
  }

  private spin(c:Chip, age:number, out:T.Quaternion) {
    const turn = c.spin * age;
    const angle = Math.min(1, Math.max(0, (c.start + age) / span));
    return out.setFromEuler(this.e.set(c.theta + turn, turn, c.theta + angle));
  }

  // Maximum of both support planes at EVERY vertex. This also covers a chip
  // bridging the change of slope, and a shrinking piece during the final fade.
  private floor(z:number, q:T.Quaternion, b:number) {
    // Only the Y and Z rows of the rotation enter the two plane equations.
    const a = this.vertices, i = q.x, j = q.y, k = q.z, w = q.w;
    const yx = 2*(i*j + k*w), yy = 1 - 2*(i*i + k*k), yz = 2*(j*k - i*w);
    const zx = 2*(i*k - j*w), zy = 2*(j*k + i*w), zz = 1 - 2*(i*i + j*j);
    let flat = 0, ramp = 0;
    for (let n = 0; n < a.length; n += 3) {
      const dy = yx*a[n] + yy*a[n+1] + yz*a[n+2];
      const dz = zx*a[n] + zy*a[n+1] + zz*a[n+2];
      flat = Math.max(flat, -dy);
      ramp = Math.max(ramp, rake*dz - dy);
    }
    const aY = SITE.floor + b*flat, bY = base + rake*z + b*ramp;
    this.balance = bY - aY;
    return Math.max(aY, bY) + guard;
  }

  // A monotone descending root near the deck. Solve only once, on demand,
  // from the original release, never by advancing a previous frame. Local
  // point speeds from rotation are much smaller than the descent speed here.
  private contact(c:Chip) {
    let d = (c.vy + Math.sqrt(c.vy*c.vy + 2*g*(c.y0 - SITE.floor))) / g;
    for (let k = 0; k < 8; k++) {
      const z = originZ + c.dz * (c.radius + c.out*d);
      const h = this.floor(z, this.spin(c, d, c.impact), c.size);
      const dt = (c.y0 + d*(c.vy - .5*g*d) - h) / (g*d - c.vy);
      c.contactY = h;
      if (Math.abs(dt) < 1e-10) break;
      d += dt;
    }
    c.hit = d;
    const speed = g*d - c.vy;
    c.rebound = speed * (.052 + .0016*c.spin);
    c.duration = .28 + .0066*c.spin + c.size;
    c.slide = .5 * .52*c.out*c.duration;
    this.pending--;
    this.lastStop = Math.max(this.lastStop, c.start + d + c.duration);

    // Keep the heading of the long axis as the fracture facet settles.
    this.p.set(0, 1, 0).applyQuaternion(c.impact);
    const yaw = Math.atan2(-this.p.x, -this.p.z);
    const level = this.q.setFromAxisAngle(up, yaw).multiply(down);
    const endZ = originZ + c.dz*(c.radius + c.out*d + c.slide);
    let tilt = endZ > seam ? pitch : 0;
    if (Math.abs(endZ - seam) < 2*c.size) {
      // If the rest face straddles the seam, balance the supporting edges
      // on both sides. Otherwise the optimum is exactly one board normal.
      let lo = 0, hi = pitch;
      for (let i = 0; i < 14; i++) {
        c.rest.setFromAxisAngle(axis, -tilt).multiply(level);
        this.floor(endZ, c.rest, c.size);
        if (this.balance > 0) lo = tilt;
        else hi = tilt;
        if (lo === hi) break;
        tilt = (lo + hi) / 2;
      }
    }
    c.rest.setFromAxisAngle(axis, -tilt).multiply(level);
    c.restY = this.floor(endZ, c.rest, c.size);
  }
  apply(time:number, fade:number, opening:boolean) {
    // The parent and spark uniforms are restored separately by Cascade.
    const holding = !this.pending && this.time >= this.lastStop && time >= this.lastStop;
    if ((time === this.time || holding) && fade === this.fade && opening === this.opening) return;
    this.time = time;
    this.fade = fade;
    this.opening = opening;
    const mesh = this.mesh;
    mesh.material.emissiveIntensity = 1 - ease(span, span+.16, time);
    let count = 0;
    for (let i = 0; i < this.chips.length; i++) {
      const c = this.chips[i], age = time - c.start;
      if (age < 0) continue;
      const b = c.size * fade * ease(0, .068, age);
      let r = c.radius + c.out*age;
      let y = c.y0 + age*(c.vy - .5*g*age);
      let glint = 1;
      // No board lies this high in the spray footprint. The opening never
      // reaches this band. An arbitrary first seek after the fall works too.
      if (y < -.54 && Number.isNaN(c.hit)) this.contact(c);
      if (age >= c.hit) {
        const t = age - c.hit, u = Math.min(1, t / c.duration);
        const settle = u*(2-u);
        r = c.radius + c.out*c.hit + c.slide*settle;
        if (u === 1) {
          this.q.copy(c.rest);
          y = fade === 1 ? c.restY : this.floor(originZ + c.dz*r, c.rest, b);
        } else {
          this.q.slerpQuaternions(c.impact, c.rest, settle);
          const support = this.floor(originZ + c.dz*r, this.q, b);
          // Ballistic centre until the turning facet meets the boards again.
          y = Math.max(support, c.contactY + t*(c.rebound - .5*g*t));
        }
        glint = (1-u)*(1-u);
      } else {
        this.spin(c, age, this.q);
      }
      const x = c.dx*r, z = originZ + c.dz*r;
      // Keep the opening's hand-to-pendant corridor free even at the tips.
      if (opening && z + 2*b > 13.5 && Math.abs(x) < .79 + 2*b) continue;
      this.p.set(x, y, z);
      this.scale.set(b*sx, b*sy, b*sz);
      mesh.setMatrixAt(count, this.mat.compose(this.p, this.q, this.scale));
      const wave = glint ? .5 + .5*Math.cos(c.spin*age + 43.1*c.theta) : 0;
      const cube = wave*wave*wave;
      const shine = glint*cube*cube*cube;
      mesh.setColorAt(count++, this.tint.setRGB(.7+shine*7.4, .67+shine*6.2, .6+shine*4.8));
    }
    if (count < mesh.count) {
      mesh.instanceMatrix.array.fill(0, count*16);
      mesh.instanceColor!.array.fill(0, count*3);
    }
    mesh.count = count;
    mesh.visible = count > 0;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor!.needsUpdate = true;
  }

  dispose() {
    this.mesh.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
