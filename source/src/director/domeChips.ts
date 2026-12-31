import * as T from 'three';
import { SITE, type Quality } from '../contracts';
import { GRAVITY_MPS2 } from '../kinetics';
import { seeded } from './math';

type Release = readonly [at: number, angle: number, kind: 'grit'|'plaster'|'lath',
  millimetres: number, vx: number, down: number, vz: number];

// Three short cracks on the audience side of the gilded ring. A few
// crumbs precede the pull on the keys. The final split sheds a long lath.
// Azimuth in degrees from +X towards +Z, velocities in metres per second.
const releases: readonly Release[] = [
  [.120,  27.00, 'grit',     29,   .43, 1.63, 2.15],
  [.141,  25.00, 'plaster',  74,   .63,  .73, 1.79],
  [.154,  23.45, 'grit',     19,   .83, 1.94, 2.61],
  [.173,  21.14, 'plaster', 144,   .91,  .36, 1.86],
  [.197,  18.40, 'plaster',  56,   .45,  .67, 2.34],
  [.228,  16.89, 'grit',     24,   .23, 1.29, 2.47],
  [.250,  13.83, 'lath',    205,  1.34,  .68, 2.14],
  [.282,   9.89, 'plaster',  86,   .65,  .45, 2.59],
  [.300,   8.01, 'plaster',  43,  1.23,  .81, 2.44],

  [.268, 147.20, 'grit',     24,  -.36, 1.68, 1.98],
  [.277, 149.40, 'plaster', 127,  -.65,  .67, 1.59],
  [.295, 152.10, 'plaster',  54,  -.97,  .42, 1.73],
  [.320, 155.34, 'lath',    183,  -.41,  .65, 1.92],
  [.340, 158.80, 'plaster',  72,  -.85,  .79, 1.88],
  [.348, 160.30, 'grit',     21, -1.31, 1.28, 1.65],
  [.389, 162.65, 'plaster', 139, -1.38,  .57, 1.76],
  [.406, 165.12, 'plaster',  41, -1.01,  .71, 2.02],
  [.420, 166.37, 'grit',     22,  -.88, 1.56, 2.37],

  [.374,  59.80, 'grit',     25,   .45, 1.52, 1.74],
  [.391,  61.10, 'plaster',  48,   .68,  .34, 1.21],
  [.412,  63.87, 'plaster', 161,   .41,  .47, 1.11],
  [.440,  66.70, 'grit',     32,   .13,  1.9, 1.39],
  [.465,  70.19, 'lath',    231,  -.06,  .54,  .93],
  [.486,  73.74, 'plaster',  41,   .43,  .52, 1.18],
  [.519,  76.39, 'plaster', 133,   .12,  .51,  .69],
  [.534,  78.80, 'grit',     17,  -.45, 1.33,  .88],
  [.541,  80.40, 'plaster',  70,  -.14,   .6,   .6],
  [.561,  82.06, 'plaster',  39,  -.88,  .46,  .44],
  [.586,  83.19, 'grit',     20, -1.28, 1.88,  .97],
];

type Chip = {
  at: number; origin: T.Vector3; velocity: T.Vector3; axis: T.Vector3; spin: number;
  from: number; to: number; end: number;
};

// Tangential bites out of the painted underside, just beyond the outer
// moulding (R 2.30 + 0.18). Cut faces have their own colour and normal.
function makeChips(q: Quality) {
  const xyz: number[] = [], rgb: number[] = [], indices: number[] = [];
  const chips: Chip[] = [];
  // Keep the leading grit of each crack and the same larger shapes on Low.
  const sorted = releases.filter(([at,,,mm]) => q==='high' || at===.12 || at===.268 || at===.374 || mm>72);
  for (const [at,deg,kind,mm,vx,down,vz] of sorted.sort((a,b) => a[0]-b[0])) {
    const rand = seeded(6900 + Math.round(at*1000)*471);
    const lath = kind==='lath', grit = kind==='grit';
    const length = mm*.001, width = length*(lath ? .115 : .46+.31*rand());
    const thickness = grit ? length*.42 : lath ? .012 : .007+.074*length;
    const n = grit ? 3 : lath ? 5 : 7;
    const a = deg*Math.PI/180, c = Math.cos(a), s = Math.sin(a);
    const r = 2.59+.025*rand(), x = r*c, z = r*s;
    // Stay under the coarser of the two faceted frescoes on release.
    const rise = (Math.hypot(x/8.6,z/10.2)-.24)/.76;
    const origin = new T.Vector3(SITE.rosette[0]+x,18.48-.36*rise-.003-thickness*.5,SITE.rosette[2]+z);
    const from = xyz.length/3;
    const coat = new T.Color(lath ? 0x735039 : rand()>.46 ? 0xad9171 : 0x837565);
    const cut = new T.Color(lath ? 0xc29256 : 0xe6d8bc);
    const back = new T.Color(lath ? 0x99683e : 0xd6c2a3);
    const put = (u: number, h: number, v: number, tint: T.Color) => {
      xyz.push(u*s+v*c,h,v*s-u*c);
      const light = .69+.31*rand();
      rgb.push(tint.r*light,tint.g*light,tint.b*light);
    };
    put(0,-.5*thickness,0,coat);
    put(0,.5*thickness,0,back);
    for (let i=0;i<n;i++) {
      const t = (i+.33*(rand()-.5))*Math.PI*2/n;
      const radius = .36+.14*rand();
      const u = Math.cos(t)*length*radius;
      const v = Math.sin(t)*width*radius*(lath ? 1-.72*Math.cos(t) : 1);
      const depth = thickness*(.28+.23*rand());
      const bevel = .83+.15*rand();
      put(u,-depth,v,coat);
      put(u*bevel,depth,v*bevel,back);
      put(u,-depth,v,cut);
      put(u*bevel,depth,v*bevel,cut);
      const j = from+2+i*4, k = from+2+(i+1)%n*4;
      indices.push(from,j,k, from+1,k+1,j+1, j+2,j+3,k+2, k+2,j+3,k+3);
    }
    const tilt = rand()*Math.PI*2;
    const axis = new T.Vector3(Math.cos(tilt),rand()-.5,Math.sin(tilt)).normalize();
    const spin = Math.min((grit?13:4)+rand()*6,1.75*down/length);
    chips.push({at,origin,velocity:new T.Vector3(vx,-down,vz),axis,spin,
      from,to:xyz.length/3,end:indices.length});
  }
  const local = new Float32Array(xyz);
  const position = new T.BufferAttribute(new Float32Array(local.length),3).setUsage(T.DynamicDrawUsage);
  const g = new T.BufferGeometry();
  g.setAttribute('position',position);
  g.setAttribute('color',new T.Uint8BufferAttribute(rgb.map(k=>Math.round(k*255)),3,true));
  g.setIndex(indices);
  g.setDrawRange(0,0);
  g.boundingSphere = new T.Sphere(new T.Vector3(0,11.8,SITE.rosette[2]+2.5),9.1);
  return {chips,local,position,g};
}

/** A brief stage direction during the opening rewind, independent of the
 * simulated collapse. All fragments clear the opening lens before 1.60 s. */
export class DomeChips {
  readonly root = new T.Group();
  private readonly batch: ReturnType<typeof makeChips>;
  private readonly material = new T.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.96});
  private readonly rotation = new T.Quaternion();
  private readonly center = new T.Vector3();
  private readonly point = new T.Vector3();
  private dead = false;

  constructor(q: Quality) {
    this.batch = makeChips(q);
    const mesh = new T.Mesh(this.batch.g,this.material);
    this.root.name = 'opening_dome_chips';
    mesh.name = 'plaster_keys_and_laths';
    this.root.add(mesh);
    this.root.visible = false;
    this.root.traverse(node => Object.assign(node.userData,{evidence:'invented',basis:'Staged loss of plaster keys at the ceiling ring'}));
  }

  apply(time: number) {
    if (this.dead) return;
    const {g,position,local,chips} = this.batch;
    if (!(time>=chips[0].at && time<1.6)) {
      if (this.root.visible) {
        this.root.visible = false;
        g.setDrawRange(0,0);
        position.array.fill(0);
      }
      return;
    }
    let count = 0, end = 0;
    for (const chip of chips) {
      const u = time-chip.at;
      if (u<0) break;
      this.center.copy(chip.origin).addScaledVector(chip.velocity,u);
      this.center.y -= .5*GRAVITY_MPS2*u*u;
      this.rotation.setFromAxisAngle(chip.axis,chip.spin*u);
      for (let i=chip.from;i<chip.to;i++) {
        const p = this.point.fromArray(local,i*3).applyQuaternion(this.rotation).add(this.center);
        position.setXYZ(i,p.x,p.y,p.z);
      }
      count = chip.end;
      end = chip.to*3;
    }
    position.array.fill(0,end);
    position.needsUpdate = true;
    g.setDrawRange(0,count);
    this.root.visible = true;
  }

  dispose() {
    if (this.dead) return;
    this.dead = true;
    this.root.visible = false;
    this.root.removeFromParent();
    this.root.clear();
    this.batch.g.dispose();
    this.material.dispose();
  }
}
