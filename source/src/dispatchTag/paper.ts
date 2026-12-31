import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';

// Local frame on the front of the rack. All pattern measurements below are millimetres.
// +u runs towards the painted arch, +d down the tag, +n out towards the eye.
const S = Math.sin(.43), C = Math.cos(.43);
export function sheet(out: Vector3, u: number, d: number, n: number, pull: number, sent: boolean) {
  const t = sent ? .55 : pull;
  const h = Math.max(0, d - 38) / 262;
  const edge = u / 95;
  // The pierced part remains flat. The foot uncurls and is drawn away from the timber.
  const wave = edge * edge * (3 + 7 * h) + h * (12 * edge + 6 * Math.sin(6 * h));
  n += t * 9 + (1 - t) * wave + (sent ? 203 * Math.min(.195, h) ** 2 : 46 * h * t);
  const x = u - h * (sent ? -8 : 10 - 15 * pull);
  const y = 1542 - 49 * t - d - u * (.034 - .026 * t) + 4 * h * t;
  return out.set(.434 + (n * C - x * S) * .001, y * .001, .788 - (n * S + x * C) * .001);
}

/** Two different paper faces, a real punched eye, bridge tabs across cut slots,
 *  and edge faces with their own normals. One index range for each tearing state. */
export function tagPaper() {
  const cols = 24, mid = cols / 2;
  const head = [0, 15, 19, 22, 27, 32, 35, 44, 64, 77, 85];
  const body = [85, 92, 113, 142, 175, 205, 235, 260, 280, 300];
  const index: number[] = [], uv: number[] = [], color: number[] = [];
  const samples: {u: number; d: number; n: number; torn: number; strain: number}[] = [];
  const width = cols + 1;
  const grip = [0, 0];
  const slit = (i: number) => i > 0 && i < cols && i % 3 === 0;
  const cap: number[] = [];
  function vertex(u: number, d: number, n: number, torn: number, tone: number, rim = false, strain = 0) {
    samples.push({u, d, n, torn, strain});
    uv.push(rim ? .77 : (n < 0 ? .75 : .25) + u / 384, Math.max(.005, Math.min(.995, d / 300)));
    color.push(tone, tone, tone);
    return samples.length - 1;
  }
  function section(rows: number[], stub: boolean) {
    const start = samples.length;
    const at = (col: number, row: number) => start + (row * width + col) * 2;
    const last = rows.length - 1;
    for (let j = 0; j <= last; ++j) {
      for (let i = 0; i <= cols; ++i) {
        const col = i - mid;
        let d = rows[j], u = (d === 0 ? 78 : 95) * col / mid;
        // Chamfer the top corners and round off the eye, including its return inside.
        if (d >= 19 && d <= 35 && Math.abs(col) === 1) {
          u = col * (Math.abs(d - 27) === 8 ? 2.8 : Math.abs(d - 27) === 5 ? 6.7 : 8.4);
        }
        let torn = 0, strain = 0;
        if (d === 85) {
          const fibre = Math.sin(i * 5.37) - .6 * Math.cos(i * 1.96);
          d += .7 * fibre;
          if (slit(i)) {
            d += stub ? -.42 : .42;
            strain = stub ? -.99 : .99;
          }
          if (stub) torn = 2.85 * fibre + (slit(i) ? -1.6 : 0);
        }
        if (d === 300) d += .28 * Math.sin(i * 3.5);
        if (col === 0 && (d === 64 || d === 280)) grip[stub ? 1 : 0] = at(i, j);
        const wear = 1 - .09 * (Math.abs(col) === mid ? 1 : 0) - (d > 79 && d < 89 ? .17 : 0);
        vertex(u, d, .32, torn, wear, false, strain);
        vertex(u, d, -.32, torn, wear * .94, false, strain);
      }
    }
    function edge(a: number, b: number, target = index) {
      const p = samples[a], q = samples[b], f = samples.length;
      for (const v of [p, q]) {
        vertex(v.u, v.d, .32, v.torn, .84, true, v.strain);
        vertex(v.u, v.d, -.32, v.torn, .71, true, v.strain);
      }
      target.push(f, f + 1, f + 3, f, f + 3, f + 2);
    }
    for (let j = 0; j < last; ++j) {
      for (let i = 0; i < cols; ++i) {
        if (stub && i >= mid - 1 && i < mid + 1 && j >= 2 && j < 6) continue;
        const a = at(i, j), b = at(i, j + 1), c = b + 2, d = a + 2;
        index.push(a,b,c, a,c,d, a+1,c+1,b+1, a+1,d+1,c+1);
        if (i === 0 || (stub && i === mid + 1 && j >= 2 && j < 6)) edge(a, b);
        if (i === cols - 1 || (stub && i === mid - 2 && j >= 2 && j < 6)) edge(c, d);
        const eye = stub && i >= mid - 1 && i < mid + 1;
        const bridge = !slit(i) && !slit(i + 1);
        if ((j === 0 && (stub || !bridge)) || (eye && j === 6)) edge(d, a);
        if ((j === last - 1 && (!stub || !bridge)) || (eye && j === 1)) edge(b, c);
        if (j === last - 1 && stub && bridge) edge(b, c, cap);
      }
    }
  }
  section(head, true);
  const shortCount = index.length + cap.length;
  section(body, false);
  // Expose the formerly joined ends of the bridge tabs only after severing them.
  const geometry = new BufferGeometry();
  geometry.setIndex(cap.concat(index));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setAttribute('color', new Float32BufferAttribute(color, 3));
  const position = new Float32BufferAttribute(new Float32Array(samples.length * 3), 3);
  geometry.setAttribute('position', position);
  const p = new Vector3();
  function pose(t: number, sent: boolean) {
    for (let i = 0; i < samples.length; ++i) {
      const v = samples[i];
      sheet(p, v.u, v.d + (sent ? v.torn : v.strain * t), v.n, t, sent);
      position.setXYZ(i, p.x, p.y, p.z);
    }
  }
  const capCount = cap.length, fullCount = index.length;
  function select(handle: Vector3, sent: boolean) {
    geometry.setDrawRange(sent ? 0 : capCount, sent ? shortCount : fullCount);
    // Keep the mark just inside a front triangle. A sight ray through the exact
    // shared vertex can fall between adjacent faces after a world transform.
    const a = grip[sent ? 1 : 0], b = a + 2 * width;
    handle.fromBufferAttribute(position, a).multiplyScalar(.985)
      .addScaledVector(p.fromBufferAttribute(position, b), .01)
      .addScaledVector(p.fromBufferAttribute(position, b + 2), .005);
  }
  return { geometry, pose, select };
}
