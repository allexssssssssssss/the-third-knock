// Design space is 200 × 250. These are illustrated cuttings, not curtain geometry.
export type Point = readonly [number, number];
export type Sample = {char: number; breachFrac: number};
export function random(seed: number) {
  let n = seed >>> 0;
  return () => {
    n ^= n << 13;
    n ^= n >>> 17;
    n ^= n << 5;
    return (n >>> 0) / 4294967296;
  };
}

export function area(p: readonly Point[]) {
  let x = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    x += p[j][0] * p[i][1] - p[j][1] * p[i][0];
  }
  return .5 * Math.abs(x);
}

const {sin, PI} = Math;
export function cloth(u: number, v: number): Point {
  const x = 20 + 160*u - 5*v + sin(PI*v)*(1.2 + 1.7*sin(v*9 - 3*u)) + 3*u*v;
  const y = 22 - 4.7*u + (202 + 7*u)*v + sin(PI*u)*(
    v*(2.9*sin(12*u+2)-1.9*sin(23*u)+2) + (1-v)*(-4.3 + 2.2*sin(7*u))
  );
  return [x, y];
}

function swatch() {
  const r = random(18210816), p: Point[] = [];
  for (let edge = 0; edge < 4; edge++) {
    const n = edge%2 ? 110 : 92;
    for (let i = 0; i < n; i++) {
      const t = i/n;
      const dx = (r()-.5) * (edge === 3 ? .003 : .012);
      const dy = (r()-.5) * (edge === 2 ? .017 : .009);
      p.push(edge===0 ? cloth(t,dy) : edge===1 ? cloth(1+dx,t)
        : edge===2 ? cloth(1-t,1+dy) : cloth(dx,1-t));
    }
  }
  return p;
}

export const outline = swatch();
export const surface = area(outline);
export const centre: Point = [99, 126];

function edgeOfBurn() {
  const r = random(197373), n = 256;
  const scales = [8, 16, 32, 64, 128, 256].map(size =>
    Array.from({length:size}, () => r() - .5));
  const result: Point[] = [];
  for (let i = 0; i < n; i++) {
    const phase = i/n, theta = phase*PI*2;
    let m = 1 + .071*sin(3*theta+.2) + .053*sin(5*theta+3.1)
              + .045*sin(4*theta-.9) + .047*sin(2*theta+.72);
    scales.forEach((octave,j) => {
      const v = phase*octave.length, k = Math.floor(v), a = v-k;
      m += (octave[k]*(1-a)+octave[(k+1)%octave.length]*a)*(.181 * .8**j);
    });
    if (r() < .087) m -= .037 + .065*r();
    const direction = theta-75*2*PI/n;
    const y = m*1.065*sin(direction);
    result.push([m*.937*Math.cos(direction)-y*.102, y]);
  }
  return result;
}

export const damage = edgeOfBurn();
const equalAreaScale = Math.sqrt(surface/area(damage));
const bound = (x:number,max:number) => Number.isFinite(x) ? Math.min(max, Math.max(x,0)) : 0;

export function study({char, breachFrac}: Sample) {
  const strength = bound(char,1), lost = bound(breachFrac,.26);
  // A few broken yarn ends survive inside the cutting. The small allowance
  // compensates for them and for fringe outside the main body's polygon.
  const hole = Math.sqrt(lost)*equalAreaScale*1.019;
  const stain = Math.max(hole*1.17, equalAreaScale*Math.sqrt(strength));
  return {strength, hole, stain};
}
