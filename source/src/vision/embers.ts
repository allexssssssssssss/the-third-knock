import {
  BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Euler,
  Group, Mesh, MeshBasicMaterial, Quaternion, Sphere, Vector3,
} from 'three';
import type { Quality } from '../contracts';
import { DOOR_CENTER_Z, DOOR_TOP_Y, DOOR_WALL_INNER_X } from '../boxpassage/collision';
import { ease } from '../director/math';
import type { VisitPose } from './path';

// Staged fragments in the imagined corridor, independent of the fire solver.
// The two warnings catch one draught at different times. Pieces already
// airborne at the first cut have negative or early release times.
type Scrap = readonly [
  lengthMM: number, widthMM: number, phase: number, hotEdge: number,
  release: number, offsetZ: number, reachX: number, speedZ: number, fall: number,
];
const carried: readonly Scrap[] = [
  [73, 34, 1.2, 1.25, -.46, -.09, .89, 1.78, .45],
  [42, 10, 4.1, 0,    -.13,  .25, .31, 1.49, .54],
  [66, 31, 5.6, 1.17,  .16,  .04, .82, 1.61, .34],
  [44, 12, 3.2, 0,     .43, -.24, .27,  .82, .63],
  [31, 17, 7.5, 0,     .85,  .28, .74, 1.86, .52],
  [53, 11, 2.3, .32,  1.16,  .17, .32, 1.31, .73],
  [58, 29, 6.9, 1.06, 1.48, -.12, .65,  .85, .39],
  [36, 14, 0.4, 0,    1.73,  .11, .82, 1.66, .26],
  [37, 18, 2.6, .55,  2.66,  .24, .44, 1.35, .50],
  [27,  8, 5.1, 0,    2.77, -.26, .61,  .91, .74],
];
// Later, four cold scales in the lee of the frame. Heights and offsets
// describe an already suspended layer, with no heat or rising current.
const settled = [
  [24, 12, 3.4,  9.81, 4.91, 5.20, .32],
  [16,  7, 1.5, 10.26, 4.48, 5.82, .26],
  [22,  8, 2.7, 10.26, 5.12, 4.89, .38],
  [13,  6, 0.2,  9.71, 4.02, 5.52, .46],
] as const;

export function createForetasteAsh(quality: Quality) {
  const root = new Group();
  root.name = 'foretaste_ash';
  root.visible = false;
  const high = quality === 'high';
  const steps = high ? 6 : 4, stride = (steps + 1) * 4;
  const n = stride * carried.length;
  const position = new BufferAttribute(new Float32Array(3*n),3).setUsage(DynamicDrawUsage);
  const color = new BufferAttribute(new Float32Array(3*n),3).setUsage(DynamicDrawUsage);
  const geometry = new BufferGeometry();
  const ix: number[] = [];
  for (let j = 0; j < carried.length; j++) {
    for (let k = 0; k < steps; k++) {
      for (let i = 0; i < 3; i++) {
        const s = j*stride + k*4 + i;
        ix.push(s,s+4,s+1, s+1,s+4,s+5);
      }
    }
  }
  const count = ix.length / carried.length;
  geometry.setIndex(ix);
  geometry.setAttribute('position',position);
  geometry.setAttribute('color',color);
  geometry.boundingSphere = new Sphere(new Vector3(10,4.4,6.6),3.1);
  geometry.setDrawRange(0,0);
  const mat = new MeshBasicMaterial({ side: DoubleSide, vertexColors: true });
  const mesh = new Mesh(geometry,mat);
  mesh.name = 'charred_paper_and_splinters';
  root.add(mesh);
  root.traverse(node => {
    node.userData.evidence = 'invented';
    node.userData.basis = 'Loose paper and splinters in a premonition, no extra ignition in the fire model.';
  });

  // A curl, a dark crease and a ragged lip. Only part of one lip can
  // smoulder. All colours are linear and pass through the same fog as the room.
  const point = new Vector3(), center = new Vector3(), spin = new Quaternion(), angles = new Euler();
  const { sin, cos, exp } = Math;
  function draw(index: number, length: number, width: number, phase: number, age: number,
    fire: number, cold: boolean) {
    const sliver = width / length < .31;
    const t = phase + age * (cold ? .84 : 2.55 + .55*cos(phase));
    angles.set((sliver ? .46 : .95)*sin(1.13*t), .76*cos(.89*t),
      .67*phase + .42*sin(1.43*t) + (sliver ? -.43 : .48)*t, 'ZXY');
    spin.setFromEuler(angles);
    const face = .57 + .43*cos(angles.x)*cos(angles.y);
    for (let k = 0; k <= steps; k++) {
      const u = k/steps, along = u - .5;
      const torn = .13*sin(phase+u*18.2);
      const span = .95 - 1.77*along*along + torn;
      const tip = .56 + .16*cos(phase);
      const glow = fire*(1-ease(.115,.40,Math.abs(u-tip)));
      for (let col = 0; col < 4; col++) {
        const j = index*stride + k*4 + col;
        const edge = col === 3;
        const s = col === 0 ? -.50 : col === 1 ? -.16 : col === 2 ? .24 : .50;
        const nick = .038*sin(phase + 3.5*col + 10*u);
        const x = (along + nick)*length;
        const y = (s*span + .071*sin(phase+9*u) + (edge ? torn*.64 : 0))*width;
        const z = width*(s*s*.68 + (sliver ? .26 : .97)*along*along + .14*s*sin(phase+6*u));
        point.set(.001*x,.001*y,.001*z).applyQuaternion(spin).add(center);
        position.setXYZ(j,point.x,point.y,point.z);
        const rim = col === 0 ? .94 : col === 1 ? .38 : col === 2 ? .17 : .63;
        const tint = face*rim*(.8 + .19*cos(phase+u*9.6));
        if (cold) {
          const grey = .018 + tint*.168;
          color.setXYZ(j,grey,grey*.95,grey*.86);
        } else {
          const coal = glow*(edge ? 1 : col === 2 ? .42 : 0);
          const paper = tint*(sliver ? .093 : .185);
          color.setXYZ(j,.009+paper+coal*3.38,.005+paper*.45+coal*.47,.003+paper*.19+coal*.031);
        }
      }
    }
  }

  let dead = false;
  function apply(p: VisitPose) {
    if (dead) return;
    const cold = p.moment === 'ashes', warning = p.moment === 'warning';
    if (!cold && !warning) {
      if (root.visible) {
        root.visible = false;
        geometry.setDrawRange(0,0);
        position.array.fill(0);
        color.array.fill(0);
      }
      return;
    }
    let size = cold ? settled.length : carried.length;
    if (warning) while (size && p.t < carried[size-1][4]) size--;
    for (let i = 0; i < size; i++) {
      if (cold) {
        const [l,w,phase,x,y,z,fall] = settled[i];
        const u = p.t - 5.53;
        center.set(x+.042*sin(phase+u*2.1), y-fall*u, z+.064*u+.014*cos(phase+3*u));
        draw(i,l,w,phase,u,0,true);
      } else {
        const [l,w,phase,heat,release,z,reach,speed,fall] = carried[i];
        const u = p.t - release;
        const lift = 1-exp(-2.2*u);
        const eddy = phase + 4.1*u;
        // The initial gust quickly loses speed across the corridor, then
        // carries the pieces down its length. Settling approaches terminal speed.
        center.set(
          DOOR_WALL_INNER_X+.137+reach*(1-exp(-1.24*u))+.085*sin(eddy)*lift,
          DOOR_TOP_Y+.204+.122*lift-fall*(u-lift/2.2)+.049*cos(eddy*.85)*lift,
          DOOR_CENTER_Z+z+speed*(1-exp(-.42*u))/.42+.056*sin(eddy*.63)*lift,
        );
        const fire = heat*(1-ease(1.64,4.72,u))*(.89+.11*sin(6.3*u+phase));
        draw(i,l,w,phase,u,fire,false);
      }
    }
    position.array.fill(0,size*stride*3);
    color.array.fill(0,size*stride*3);
    position.needsUpdate = color.needsUpdate = true;
    geometry.setDrawRange(0,size*count);
    root.visible = true;
  }
  function dispose() {
    if (dead) return;
    dead = true;
    root.visible = false;
    root.removeFromParent();
    root.clear();
    geometry.dispose();
    mat.dispose();
  }
  return {root,apply,dispose};
}
