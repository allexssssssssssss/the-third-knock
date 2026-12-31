import { Matrix4, Quaternion, Vector3, type BufferGeometry, type Mesh, type Object3D } from 'three';
import { RAKE_ANGLE, smoothstep, stageFloorY } from './geom';

// Tangent to the boards at the toe. A world-Z axle would still bury the
// upstage corner of a thick timber as soon as the flat starts leaning.
const axle = new Vector3(0, -Math.sin(RAKE_ANGLE), Math.cos(RAKE_ANGLE));

/** A weighted iron stays put. The head of the brace can slip down the
 * guide fixed across the toggle, but the timber itself cannot stretch. */
export class Brace {
  readonly rod = new Matrix4();
  readonly head = new Matrix4();
  private readonly axis = new Vector3();
  private readonly offset = new Vector3();
  private readonly rotated = new Vector3();
  private readonly swing = new Quaternion();
  private readonly direction: Vector3;
  private readonly lengthSq: number;

  constructor(private readonly top: Vector3, private readonly pin: Vector3) {
    this.direction = top.clone().sub(pin);
    this.lengthSq = this.direction.lengthSq();
    this.direction.normalize();
  }

  pose(body: Matrix4) {
    // Intersect the moving guide with a sphere about the stationary pin.
    const e = body.elements;
    const axis = this.axis.set(e[4], e[5], e[6]);
    const d = this.offset.copy(this.top).applyMatrix4(body).sub(this.pin);
    const along = d.dot(axis);
    const slip = Math.sqrt(this.lengthSq - d.lengthSq() + along * along) - along;
    this.head.copy(body);
    const h = this.head.elements;
    h[12] += axis.x * slip; h[13] += axis.y * slip; h[14] += axis.z * slip;
    this.swing.setFromUnitVectors(this.direction, d.addScaledVector(axis, slip).normalize());
    this.rod.makeRotationFromQuaternion(this.swing)
      .setPosition(this.rotated.copy(this.pin).applyQuaternion(this.swing).negate().add(this.pin));
  }
}

export class FlatBearing {
  readonly body = new Matrix4();
  readonly braces: Brace[] = [];
  private readonly pivot: Vector3;
  private readonly delta = new Vector3();
  private readonly delay: number;

  constructor(readonly side: -1 | 1, readonly index: number, readonly inner: number, readonly z: number) {
    this.pivot = new Vector3(side * inner, stageFloorY(z), z);
    // A short stagger from the proscenium upstage. The motion is a pure
    // function of collapse, including on the other side of a split view.
    this.delay = .044 * index + (side === 1 ? .023 : 0);
  }

  pose(f: number) {
    const k = smoothstep(this.delay, this.delay + .845, f);
    this.body.makeRotationAxis(axle, this.side * .24 * k);
    this.delta.copy(this.pivot).applyMatrix4(this.body).negate().add(this.pivot);
    this.body.setPosition(this.delta);
    for (const brace of this.braces) brace.pose(this.body);
  }

  /** Trim only the underside. The high front rail originally overhangs
   * the stile by 50 mm. Bevel that inner end back to the same bearing. */
  fitToe(g: BufferGeometry, first = 0, end = g.attributes.position.count) {
    const p = g.attributes.position;
    for (let i = first; i < end; i++) {
      const bottom = stageFloorY(p.getZ(i));
      if (p.getY(i) > bottom + 1e-6) continue;
      p.setY(i, bottom);
      if (Math.abs(p.getX(i)) < this.inner - .01) p.setX(i, this.side * this.inner);
    }
  }
}

type Span = { start: number; end: number; matrix: Matrix4 };

/** Keep the original material batches. Each rigid part owns a consecutive
 * span of vertices. Static irons and bags are omitted from the update. */
export function spans(parts: BufferGeometry[], motion: Map<BufferGeometry, Matrix4>) {
  const ranges: Span[] = [];
  let start = 0;
  for (const part of parts) {
    const end = start + 3 * part.attributes.position.count;
    const matrix = motion.get(part);
    if (matrix) {
      const prev = ranges[ranges.length - 1];
      if (prev && prev.matrix === matrix && prev.end === start) prev.end = end;
      else ranges.push({start, end, matrix});
    }
    start = end;
  }
  return ranges;
}

function refresh(g: BufferGeometry) {
  g.attributes.position.needsUpdate = true;
  g.attributes.normal.needsUpdate = true;
  g.computeBoundingBox();
  g.computeBoundingSphere();
}

export class FlatBatch {
  private readonly rest: Float32Array;
  private readonly normals: Float32Array;
  constructor(private readonly g: BufferGeometry, private readonly ranges: Span[],
              private readonly origin = new Vector3()) {
    this.rest = (g.attributes.position.array as Float32Array).slice();
    this.normals = (g.attributes.normal.array as Float32Array).slice();
  }

  pose() {
    const p = this.g.attributes.position.array, n = this.g.attributes.normal.array;
    const o = this.origin, src = this.rest, norm = this.normals;
    for (const span of this.ranges) {
      const e = span.matrix.elements;
      const tx = e[12] + e[0]*o.x + e[4]*o.y + e[8]*o.z - o.x;
      const ty = e[13] + e[1]*o.x + e[5]*o.y + e[9]*o.z - o.y;
      const tz = e[14] + e[2]*o.x + e[6]*o.y + e[10]*o.z - o.z;
      for (let i = span.start; i < span.end; i += 3) {
        const x = src[i], y = src[i+1], z = src[i+2];
        p[i]   = e[0]*x + e[4]*y + e[8]*z + tx;
        p[i+1] = e[1]*x + e[5]*y + e[9]*z + ty;
        p[i+2] = e[2]*x + e[6]*y + e[10]*z + tz;
        const a = norm[i], b = norm[i+1], c = norm[i+2];
        n[i]   = e[0]*a + e[4]*b + e[8]*c;
        n[i+1] = e[1]*a + e[5]*b + e[9]*c;
        n[i+2] = e[2]*a + e[6]*b + e[10]*c;
      }
    }
    refresh(this.g);
  }
}

/** The front meshes belong to the theatre. Restore their original buffers
 * on unmount, without cloning materials or taking ownership of disposal. */
export function bindFronts(theatre: Object3D, side: 'left' | 'right', rows: FlatBearing[],
                           batches: FlatBatch[], releases: (() => void)[]) {
  for (const part of ['canvas', 'frames']) {
    const obj = theatre.getObjectByName('stage_' + side + '_wings_' + part) as Mesh | undefined;
    if (!obj) continue; // Low omits the second layer of framing.
    const g = obj.geometry, p = g.attributes.position, n = g.attributes.normal;
    const before = p.array.slice(), normals = n.array.slice();
    const count = p.count / rows.length;
    const ranges: Span[] = [];
    // stage.ts merges one plane and (high) three equal-section pieces
    // per depth, in the same downstage-to-upstage order as the backs.
    for (const row of rows) {
      const start = row.index * count, end = start + count;
      if (!Number.isInteger(count) || Math.abs(p.getZ(start) - row.z) > .2)
        throw new Error('Unpaired painted wing at depth ' + row.z);
      if (part === 'frames') row.fitToe(g, start, end);
      ranges.push({start: 3 * start, end: 3 * end, matrix: row.body});
    }
    if (part === 'frames') g.computeVertexNormals();
    batches.push(new FlatBatch(g, ranges));
    releases.push(() => {
      p.array.set(before);
      n.array.set(normals);
      refresh(g);
    });
  }
}
