import { BufferAttribute, BufferGeometry } from 'three';
import { inflateSync } from 'fflate';
import { casting } from './gold.generated';
import { reliefShade } from './reliefShade.generated';
import { EAST_WALL_INNER_X } from './collision';

// A new fictional detail in the corridor. The original fixture, its two
// flames and the guest path are unmodified. The back sits on the plaster.
export const reliefSite = { x: EAST_WALL_INNER_X, y: 4.44, z: 11.55 } as const;

// The G channel already holds the physical roughness. Red and blue
// separately encode contact occlusion and loss of light from the globes.
// Low detail integrates the same patch, including its transparent border.
export function packWallContact(rgba: Uint8Array, size: number) {
  const src=inflateSync(Uint8Array.from(atob(reliefShade), ch=>ch.charCodeAt(0)));
  if ((size!==64&&size!==128)||rgba.length!==4*size*size||src.length!==128*128*2)
    throw new RangeError('Expected 128 or 64 square plaster map');
  const scale=128/size,weight=255/(63*scale*scale);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    let ao=0,lamps=0;
    for(let oy=0;oy<scale;oy++)for(let ox=0;ox<scale;ox++){
      const j=((y*scale+oy)*128+x*scale+ox)*2;
      ao+=src[j];lamps+=src[j+1]
    }
    const k=(y*size+x)*4;
    rgba[k]=Math.round(ao*weight);rgba[k+2]=Math.round(lamps*weight)
  }
}

export const castShadow=`
  vec2 reliefUV=(vPassPos.zy-vec2(11.55,4.44)+vec2(.40,.52))/.80;
  if(abs(vPassPos.x-12.08)<.003 && all(greaterThanEqual(reliefUV,vec2(0.))) && all(lessThanEqual(reliefUV,vec2(1.)))){
    vec2 occult=texture2D(roughnessMap,clamp(reliefUV,.002,.998)).rb;
    float pose=1.-smoothstep(.42,.50,max(abs(reliefUV.x-.5),abs(reliefUV.y-.5)));
    diffuseColor.rgb *= mix(vec3(1.),(1.-.86*occult.r)*(vec3(1.)-vec3(.75,.78,.72)*occult.g*clamp(uCue.z,0.,1.)),pose);
  }
`;

export function makeMascaron(): BufferGeometry {
  const bytes = inflateSync(Uint8Array.from(atob(casting), ch => ch.charCodeAt(0)));
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const points = view.getUint16(0, true);
  const triangles = view.getUint16(2, true);
  const xyz = new Float32Array(points * 3);
  const rgb = new Float32Array(points * 3);
  const indices = new Uint16Array(triangles * 3);
  const p = reliefSite;
  const q = 1 / 80000;
  const shade = 4 + 6 * points;
  for (let i = 0, a = 4; i < points; i++, a += 6) {
    const j = 3 * i;
    // Rotate the gold leaf from +Z towards the hall (-X) before computing
    // normals. Bed the reverse 0.25 mm into the plaster for a clean seam.
    const depth = view.getInt16(a + 4, true) * q;
    xyz[j] = p.x + .00025 - depth;
    xyz[j + 1] = p.y + view.getInt16(a + 2, true) * q;
    xyz[j + 2] = p.z + view.getInt16(a, true) * q;
    const occlusion = bytes[shade + i] / 255;
    const exposure = Math.min(1, occlusion * .82 + depth * 2.1);
    const patina = .13 + .87 * occlusion ** 2.36;
    rgb[j] = (.46 + .38 * exposure) * patina;
    rgb[j + 1] = (.163 + .30 * exposure) * patina;
    rgb[j + 2] = (.033 + .105 * exposure) * patina;
  }
  for (let i = 0; i < indices.length; i++) {
    indices[i] = view.getUint16(shade + points + i * 2, true);
  }
  const mesh = new BufferGeometry();
  mesh.setAttribute('position', new BufferAttribute(xyz, 3));
  mesh.setAttribute('color', new BufferAttribute(rgb, 3));
  mesh.setIndex(new BufferAttribute(indices, 1));
  mesh.computeVertexNormals();
  return mesh;
}
