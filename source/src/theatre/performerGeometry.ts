/** Organic procedural Three.js r180 geometry for articulated first-person hand,
 *  curved linen cuff, folded period & modern sleeves, identity accents,
 *  French theatre baton (brigadier), and unbranded smartphone.
 *  Units: real metres. Pure math, zero DOM, smooth-normal lofted silhouettes. */
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  LatheGeometry,
  Shape,
  ExtrudeGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import type { Quality } from '../contracts/index';
import { mergeNormalized, normalizeGeometry } from './geometry';
import { tailor as coat,fastenings } from './performerTailoring';
export {coat};

export interface RingPoint {
  x: number;
  y: number;
  z: number;
}

/** Build a closed smooth-normal lofted BufferGeometry from cross-section rings.
 *  Each ring must have the same vertex count, ordered CCW when viewed from +Y. */
export function createLoftedGeometry(
  rings: RingPoint[][],
  capStart = true,
  capEnd = true,
  uvRepeatU = 1,
  uvRepeatV = 1,
): BufferGeometry {
  const numRings = rings.length;
  const segs = rings[0].length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < numRings; r++) {
    const v = numRings > 1 ? (r / (numRings - 1)) * uvRepeatV : 0;
    const ring = rings[r];
    for (let s = 0; s <= segs; s++) {
      const p = ring[s % segs];
      positions.push(p.x, p.y, p.z);
      uvs.push((s / segs) * uvRepeatU, v);
    }
  }

  const stride = segs + 1;
  for (let r = 0; r < numRings - 1; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = (r + 1) * stride + s;
      const d = c + 1;
      // Outward CCW winding when rings advance along +Y and wind from +X toward -Z
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  if (capStart) {
    const startCenter = new Vector3();
    for (const p of rings[0]) startCenter.add(p as Vector3);
    startCenter.multiplyScalar(1 / segs);
    const centerIdx = positions.length / 3;
    positions.push(startCenter.x, startCenter.y, startCenter.z);
    uvs.push(0.5, 0);
    for (let s = 0; s < segs; s++) {
      indices.push(centerIdx, s, s + 1);
    }
  }

  if (capEnd) {
    const last = rings[numRings - 1];
    const endCenter = new Vector3();
    for (const p of last) endCenter.add(p as Vector3);
    endCenter.multiplyScalar(1 / segs);
    const centerIdx = positions.length / 3;
    const base = (numRings - 1) * stride;
    positions.push(endCenter.x, endCenter.y, endCenter.z);
    uvs.push(0.5, uvRepeatV);
    for (let s = 0; s < segs; s++) {
      indices.push(centerIdx, base + s + 1, base + s);
    }
  }

  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // Sanity verify outward normals via dot with vector away from centerline on mid ring
  const midRing = Math.floor(numRings * 0.5);
  const testV = rings[midRing][0];
  const center = new Vector3();
  for (const p of rings[midRing]) center.add(p as Vector3);
  center.multiplyScalar(1 / segs);
  const outward = new Vector3(testV.x - center.x, testV.y - center.y, testV.z - center.z);
  const nrm = geo.getAttribute('normal') as BufferAttribute;
  const idx = midRing * stride;
  const dot = outward.x * nrm.getX(idx) + outward.y * nrm.getY(idx) + outward.z * nrm.getZ(idx);
  if (dot < 0) {
    // Reverse winding if ring order went opposite
    const ix = geo.getIndex()!;
    for (let i = 0; i < ix.count; i += 3) {
      const tmp = ix.getX(i + 1);
      ix.setX(i + 1, ix.getX(i + 2));
      ix.setX(i + 2, tmp);
    }
    ix.needsUpdate = true;
    geo.computeVertexNormals();
  }

  return normalizeGeometry(geo);
}

export function createAccessoryGeometries(lining?:BufferGeometry,jacket?:BufferGeometry){
 const linen=lining??coat('high','linen'), sleeve=jacket??coat('high','period');
 const cuffButtonGeo=fastenings(linen,sleeve);
 if(!lining)linen.dispose();
 if(!jacket)sleeve.dispose();
 const weddingBandGeo=normalizeGeometry(new LatheGeometry([
  new Vector2(.009,.011),new Vector2(.0106,.011),new Vector2(.0111,.012),
  new Vector2(.0111,.0156),new Vector2(.0106,.016),new Vector2(.009,.016)
 ],20));
 const pintucks:BufferGeometry[]=[];
 for(const x of [-.014,0,.014]){
  const points=[.012,.03,.049,.064,.079].map(y=>new Vector3(x*(.64+4.3*y),y,.0182+.001*Math.sin(90*y)-x*x*2.8+.0007));
  pintucks.push(new TubeGeometry(new CatmullRomCurve3(points),12,.0009,5))
 }
 const threadCurve=new CatmullRomCurve3([new Vector3(-.022,.088,.011),new Vector3(-.036,.080,.024),
  new Vector3(-.044,.062,.036),new Vector3(-.038,.042,.048)]);
 const snaggedThreadGeo=normalizeGeometry(new TubeGeometry(threadCurve,14,.00066,5));
 const lace:BufferGeometry[]=[];
 for(const y of [-.0745,-.0708]){
  const edge=new TorusGeometry(.044,.0012,5,26).rotateX(Math.PI*.5);
  edge.scale(1.08,1,.87);edge.translate(0,y,0);lace.push(edge)
 }
 return {cuffButtonGeo,weddingBandGeo,glovePintuckGeo:mergeNormalized(pintucks),
  snaggedThreadGeo,laceTrimGeo:mergeNormalized(lace)}
}

/** One worn walnut brigadier across the timeline. The brass heel is closed
 * at y=0, with a 2.2 mm knock on the outward (+Z) face of the shoe. */
export function createBatonGeometries(q:Quality){
 const high=q==='high',seg=high?28:16;
 const turn=(pairs:[number,number][],steps=seg)=>new LatheGeometry(pairs.map(([r,y])=>new Vector2(.001*r,.001*y)),steps);
 const woodGeo=normalizeGeometry(turn([[14.8,24],[15,36],[14.9,57],[15,68],[15.7,83],[15.8,96],
  [15,102],[15.7,115],[16.2,149],[16.5,204],[15.7,212],[15.6,401],[16.2,413],[16.5,448],
  [16.1,522],[16.9,535],[19.1,542],[17,547],[17.6,555],[20,559],[21,565],
  [18.3,570],[20,575],[23,590],[23.5,599],[22,612],[18,622],[14,628],[5,632]]));
 const foot=turn([[0,0],[13.7,0],[15.6,.5],[16,2.1],[16.1,5.4],[15.5,7.8],[15.7,11],
  [15.6,19],[15.7,26],[16.3,27],[16.3,30],[14.9,31]],high?64:32);
 const p=foot.getAttribute('position');
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),z=p.getZ(i),y=p.getY(i),a=Math.atan2(x,z);
  const dip=Math.max(0,1-(a/.226)**2)*Math.max(0,1-(y/.023)**1.35);
  p.setZ(i,z-.0022*dip);p.setX(i,x-.00068*dip)
 }
 foot.computeVertexNormals();
 const brass:BufferGeometry[]=[foot,turn([[13.7,626],[16.5,627],[15,632],[11,637],[5,640],[0,641]])];
 for(const [y,r,b] of [[34,15.4,1.8],[39,15,1.1],[71,15.6,1.5],[75,15.6,.87],[210,16.5,1.4],
  [215,17,1.8],[402,17.4,1.6],[407,16.4,.94],[544,18.8,1.54],[553,19,1.6],[569,19,1.22]]){
  brass.push(turn([[r-1,y-b],[r+.3,y-b],[r+b,y-b*.46],[r+b,y+b*.46],[r+.3,y+b],[r-1,y+b]]))
 }
 const wrap=turn([[15.6,215],[17.4,216],[17.9,220],[18.3,254],[18.1,313],[18.2,362],[17.9,398],[17.2,402],[16,402]]);
 return {woodGeo,brassGeo:mergeNormalized(brass),velvetGeo:normalizeGeometry(wrap)}
}

/** Thin beveled unbranded smartphone (0.072 × 0.148 × 0.0082 m). Zero text/branding! */
export function createPhoneGeometries(quality: Quality): {
  bodyGeo: BufferGeometry;
  screenGeo: BufferGeometry;
} {
  const r = 0.0075;
  const hw = 0.036;
  const hh = 0.074;
  const shape = new Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const body = new ExtrudeGeometry(shape, {
    depth: 0.0062,
    bevelEnabled: true,
    bevelThickness: 0.001,
    bevelSize: 0.0008,
    bevelSegments: quality === 'high' ? 2 : 1,
    curveSegments: quality === 'high' ? 6 : 4,
  });
  body.translate(0, 0, -0.0031);

  // Subtle unbranded flush dark glass front screen facing +Z
  const screen = new BoxGeometry(0.066, 0.138, 0.0012);
  screen.translate(0, 0, 0.0040);

  return {
    bodyGeo: normalizeGeometry(body),
    screenGeo: normalizeGeometry(screen),
  };
}
