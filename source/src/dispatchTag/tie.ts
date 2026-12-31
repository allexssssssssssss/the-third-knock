import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from 'three';
import { sheet } from './paper';

// A square turn about the 76 mm post, a running bight passing through the
// upper part of the eye and two close turns pinching the loose end.
export function tagCord() {
  const sides = 7, points: Vector3[] = [];
  const color: number[] = [], index: number[] = [];
  const strands: { start: number; count: number; radius: number; axis: Vector3 }[] = [];
  const hemp = new Color(0xc39c63);
  function strand(count: number, radius: number, axis: Vector3) {
    const start = points.length;
    strands.push({start, count, radius, axis});
    for (let i = 0; i < count; ++i) {
      points.push(new Vector3());
      for (let j = 0; j < sides; ++j) {
        const gain = .78 + .19 * Math.cos(j * 2.8 - i * 1.87);
        color.push(hemp.r * gain, hemp.g * gain, hemp.b * gain);
        if (!i) continue;
        const a = (start + i - 1) * sides + j, b = a + (j + 1) % sides - j;
        index.push(a,b,b+sides, a,b+sides,a+sides);
      }
    }
    return points.slice(start);
  }

  const up = new Vector3(0, 1, 0), across = new Vector3(0, 0, 1);
  const wrap = strand(21, .0027, up);
  wrap[0].set(.407701, 1.601, .788);
  for (let i = 0; i < 4; ++i) {
    const x = i === 1 || i === 2 ? .329 : .405, z = i < 2 ? .837 : .761;
    for (let k = 0; k < 4; ++k) {
      const a = Math.PI / 2 * (i + k / 3);
      wrap[1 + i * 5 + k].set(x + .00286 * Math.cos(a), 1.601, z + .00286 * Math.sin(a));
    }
  }
  wrap[5].set(.367, 1.601, .839701);
  wrap[10].set(.326299, 1.601, .799);
  wrap[15].set(.367, 1.601, .758299);
  wrap[20].copy(wrap[0]);
  const knot = strand(21, .0029, across);
  for (let i = 0; i < knot.length; ++i) {
    const a = i * Math.PI / 5;
    knot[i].set(.415 - .0067 * Math.cos(a), 1.601 + .0067 * Math.sin(a), .782 + .0006 * i);
  }
  const bight = strand(11, .00255, across);
  bight[0].set(.412, 1.601, .788);
  bight[10].set(.418, 1.601, .788);
  const tail = strand(7, .0025, new Vector3(1, 0, 0));
  tail[0].set(.414, 1.6, .793);
  const end = (points.length - 1) * sides;
  for (let j = 1; j < sides - 1; ++j) index.push(end, end + j, end + j + 1);
  const geometry = new BufferGeometry();
  geometry.setIndex(index);
  const position = new Float32BufferAttribute(new Float32Array(points.length * sides * 3), 3);
  geometry.setAttribute('position', position);
  geometry.setAttribute('color', new Float32BufferAttribute(color, 3));
  const tangent = new Vector3(), a = new Vector3(), b = new Vector3();
  function pose(t: number, sent: boolean) {
    sheet(bight[1], 0, -11, -13, t, sent);
    sheet(bight[2], 0, 10, -10, t, sent);
    sheet(bight[3], 0, 18.5, -8, t, sent);
    sheet(bight[4], 0, 21.551, -5, t, sent);
    sheet(bight[5], 0, 21.551, 0, t, sent);
    sheet(bight[6], 0, 21.551, 5, t, sent);
    sheet(bight[7], 0, 18.5, 8, t, sent);
    sheet(bight[8], 0, 10, 9, t, sent);
    sheet(bight[9], 0, -11, 9, t, sent);
    // Slack feeds into the lengthening bight. The cord itself does not stretch.
    for (let i = 1; i < tail.length; ++i) {
      const f = i / 6, slack = 1 - .648 * (sent ? .55 : t);
      tail[i].set(.414 + .004 * slack * Math.sin(f * 4), 1.6 - .143 * f * slack, .793 + .032 * slack * Math.sin(2.4 * f));
    }
    for (const {start, count, radius, axis} of strands) {
      for (let i = 0; i < count; ++i) {
        const k = start + i, p = points[k];
        tangent.subVectors(points[k + (i < count - 1 ? 1 : 0)], points[k - (i ? 1 : 0)]).normalize();
        b.crossVectors(tangent, axis).normalize();
        a.crossVectors(b, tangent);
        for (let j = 0; j < sides; ++j) {
          const angle = j * Math.PI * 2 / sides + (axis === up ? 1 : -1) * Math.PI / 2;
          const u = radius * Math.cos(angle), v = radius * Math.sin(angle);
          position.setXYZ(k * sides + j, p.x + a.x*u + b.x*v, p.y + a.y*u + b.y*v, p.z + a.z*u + b.z*v);
        }
      }
    }
  }
  return {geometry, pose};
}
